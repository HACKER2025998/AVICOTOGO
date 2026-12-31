package tg.avicotogo.core;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.util.Optional;
import org.springframework.http.ResponseCookie;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Sessions côté serveur : seul le hachage du jeton est en base, et une session se coupe à tout moment. */
@Component
public class Sessions {

    private final Db db;
    private final AppProps props;

    public Sessions(Db db, AppProps props) {
        this.db = db;
        this.props = props;
    }

    /** Adresse du visiteur, transmise par notre serveur web (voir frontend/client-ip.cjs). */
    public static String ip(HttpServletRequest q) {
        String f = q.getHeader("X-Forwarded-For");
        String ip = f == null || f.isBlank() ? q.getRemoteAddr() : f.split(",")[0].trim();
        return ip.length() > 60 ? ip.substring(0, 60) : ip;
    }

    /** Ouvre une session : 30 jours pour un client, 12 heures pour l'équipe. */
    public void open(long userId, String role, HttpServletRequest q, HttpServletResponse r) {
        String token = Crypto.token();
        var ttl = role.equals("CLIENT") ? Duration.ofDays(30) : Duration.ofHours(12);
        String agent = q.getHeader("User-Agent");
        db.run(
            "insert into sessions(token_hash,user_id,ip,agent,expires_at) values (?,?,?,?,now()+make_interval(secs=>?))",
            Crypto.sha256(token),
            userId,
            ip(q),
            agent == null ? "" : agent.substring(0, Math.min(200, agent.length())),
            (double) ttl.toSeconds()
        );
        cookie(r, token, ttl);
    }

    /** Retrouve la personne à partir du cookie. Un compte coupé perd l'accès à la requête suivante. */
    public Optional<Me> find(String token) {
        var row = db.first(
            """
            select s.id sid, s.last_seen < now()-interval '30 seconds' stale, u.id, u.email, u.name, u.role from sessions s join users u on u.id=s.user_id
            where s.token_hash=? and s.expires_at>now() and u.active and (u.expires_at is null or u.expires_at>=current_date)""",
            Crypto.sha256(token)
        );
        return row.map(x -> {
            if (Boolean.TRUE.equals(x.get("stale"))) db.run("update sessions set last_seen=now() where id=?", x.get("sid"));
            return new Me(Db.l(x, "id"), Db.s(x, "email"), Db.s(x, "name"), Db.s(x, "role"), Db.l(x, "sid"));
        });
    }

    /** Ferme une session et efface le cookie. */
    public void close(long sessionId, HttpServletResponse r) {
        db.run("delete from sessions where id=?", sessionId);
        cookie(r, "", Duration.ZERO);
    }

    /** Cookie illisible par JavaScript (HttpOnly) et non envoyé par les autres sites (SameSite). */
    private void cookie(HttpServletResponse r, String value, Duration ttl) {
        r.addHeader(
            "Set-Cookie",
            ResponseCookie.from(SecurityConfig.COOKIE, value)
                .httpOnly(true)
                .secure(props.cookieSecure())
                .sameSite("Lax")
                .path("/")
                .maxAge(ttl)
                .build()
                .toString()
        );
    }

    /** Toutes les heures : efface les sessions et codes périmés, et les mesures de plus de 90 jours. */
    @Scheduled(fixedDelay = 3_600_000)
    void clean() {
        db.run("delete from sessions where expires_at<now()");
        db.run("delete from otp where created_at<now()-interval '1 day'");
        db.run("delete from readings where at<now()-interval '90 days'");
    }
}
