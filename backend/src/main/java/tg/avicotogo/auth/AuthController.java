package tg.avicotogo.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tg.avicotogo.core.*;
import tools.jackson.databind.json.JsonMapper;

/**
 * Clients : e-mail + code à usage unique, ou Google.
 * Équipe : e-mail + mot de passe, puis code à usage unique à chaque connexion.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public static final String PHONE = "^\\+?[0-9 ()-]{6,20}$";

    record Register(
        @NotBlank @Email @Size(max = 160) String email,
        @NotBlank @Size(max = 80) String name,
        @NotBlank @Pattern(regexp = PHONE) String phone,
        @NotBlank @Pattern(regexp = "[A-Z]{2}") String country,
        @Size(max = 5) String lang
    ) {}

    record Login(@NotBlank @Email @Size(max = 160) String email) {}

    record Staff(@NotBlank @Email @Size(max = 160) String email, @NotBlank @Size(max = 72) String password) {}

    record Verify(@NotBlank String id, @NotBlank @Pattern(regexp = "[0-9]{6}") String code) {}

    record Google(
        @NotBlank @Size(max = 4096) String credential,
        @Pattern(regexp = PHONE) String phone,
        @Pattern(regexp = "[A-Z]{2}") String country,
        @Size(max = 5) String lang
    ) {}

    private final Db db;
    private final AppProps props;
    private final Sessions sessions;
    private final Mailer mailer;
    private final RateLimit limit;
    private final Audit audit;
    private final PasswordEncoder encoder;
    private final JsonMapper json;
    private final String dummyHash;
    private final NimbusJwtDecoder google = NimbusJwtDecoder.withJwkSetUri("https://www.googleapis.com/oauth2/v3/certs").build();

    AuthController(
        Db db,
        AppProps props,
        Sessions sessions,
        Mailer mailer,
        RateLimit limit,
        Audit audit,
        PasswordEncoder encoder,
        JsonMapper json
    ) {
        this.db = db;
        this.props = props;
        this.sessions = sessions;
        this.mailer = mailer;
        this.limit = limit;
        this.audit = audit;
        this.encoder = encoder;
        this.json = json;
        this.dummyHash = encoder.encode(Crypto.token());
    }

    /** Un même e-mail écrit avec des majuscules ou des espaces reste le même compte. */
    private static String mail(String e) {
        return e.trim().toLowerCase(Locale.ROOT);
    }

    /** Cherche un compte par e-mail ; null s'il n'existe pas. */
    private Map<String, Object> user(String email) {
        return db.first("select * from users where email=?", email).orElse(null);
    }

    /** Inscription d'un client : le compte n'est créé qu'une fois le code vérifié. */
    @PostMapping("/register")
    Map<String, Object> register(@Valid @RequestBody Register b, HttpServletRequest q) {
        String email = mail(b.email);
        var known = user(email);
        // Même réponse que le compte existe ou non : on ne révèle pas qui est inscrit.
        if (known != null) return challenge(email, "CLIENT".equals(known.get("role")) ? "LOGIN" : null, null, known, q);
        return challenge(email, "REGISTER", json.writeValueAsString(b), null, q);
    }

    /** Connexion d'un client : un code par e-mail, sans mot de passe. */
    @PostMapping("/login")
    Map<String, Object> login(@Valid @RequestBody Login b, HttpServletRequest q) {
        var u = user(mail(b.email));
        return challenge(mail(b.email), u != null && "CLIENT".equals(u.get("role")) ? "LOGIN" : null, null, u, q);
    }

    /**
     * Connexion de l'équipe : mot de passe, puis code. Sans compte, on compare quand même avec un faux hachage,
     * sinon le temps de réponse révélerait quels e-mails existent.
     */
    @PostMapping("/staff")
    Map<String, Object> staff(@Valid @RequestBody Staff b, HttpServletRequest q) {
        String email = mail(b.email);
        var u = user(email);
        limit.check("pw:" + email, shared(u) ? 100 : 8, 900);
        limit.check("pwip:" + Sessions.ip(q), 40, 900);
        String hash = u == null || u.get("password_hash") == null ? dummyHash : Db.s(u, "password_hash");
        if (!encoder.matches(b.password, hash) || u == null || "CLIENT".equals(u.get("role"))) throw new ApiError(
            401,
            "E-mail ou mot de passe incorrect"
        );
        if (!usable(u)) throw new ApiError(403, "Ce compte est désactivé ou expiré. Contactez l'administrateur.");
        return challenge(email, "LOGIN", null, u, q);
    }

    /** Compte de démonstration : toute une équipe l'utilise en même temps, il a donc droit à plus de connexions. */
    private boolean shared(Map<String, Object> u) {
        return props.demo() && u != null && Boolean.TRUE.equals(u.get("demo"));
    }

    /** Un compte coupé ou arrivé à sa date de fin (stagiaire, temporaire) ne peut plus entrer. */
    private boolean usable(Map<String, Object> u) {
        return (
            Boolean.TRUE.equals(u.get("active")) &&
            db.num("select count(*) from users where id=? and (expires_at is null or expires_at>=current_date)", u.get("id")) == 1
        );
    }

    /** Crée un code. purpose nul : aucun code n'est envoyé, mais la réponse est identique. */
    private Map<String, Object> challenge(
        String email,
        String purpose,
        String payload,
        Map<String, Object> u,
        HttpServletRequest q
    ) {
        limit.check("otp:" + email, shared(u) ? 100 : 5, 900);
        limit.check("otpip:" + Sessions.ip(q), 30, 900);
        var id = UUID.randomUUID();
        var out = new HashMap<String, Object>(Map.of("id", id.toString()));
        if (purpose == null || (u != null && !usable(u))) return out;
        String code = Crypto.digits(6);
        // Un nouveau code annule le précédent, sauf sur un compte de démo partagé par plusieurs testeurs.
        if (!shared(u)) db.run("delete from otp where email=?", email);
        db.run(
            "insert into otp(id,email,code_hash,payload,purpose,expires_at) values (?,?,?,?,?,now()+interval '10 minutes')",
            id,
            email,
            Crypto.hmac(props.secret(), id + code),
            payload,
            purpose
        );
        boolean demoUser = u != null && Boolean.TRUE.equals(u.get("demo"));
        if (props.demo() && (!props.hasMail() || demoUser)) out.put("demoCode", code);
        else mailer.code(email, code, u == null ? "fr" : Db.s(u, "lang"));
        return out;
    }

    /** Dernière étape : le bon code ouvre la session. Cinq essais au maximum, et un code ne sert qu'une fois. */
    @PostMapping("/verify")
    Map<String, Object> verify(@Valid @RequestBody Verify b, HttpServletRequest q, HttpServletResponse r) {
        UUID id;
        try {
            id = UUID.fromString(b.id);
        } catch (IllegalArgumentException e) {
            throw ApiError.bad("Code incorrect ou expiré");
        }
        limit.check("verify:" + Sessions.ip(q), 60, 900);
        // L'essai est compté avant la comparaison : deux requêtes simultanées ne peuvent pas contourner la limite.
        var o = db
            .first("update otp set attempts=attempts+1 where id=? and attempts<5 and expires_at>now() returning *", id)
            .orElseThrow(() -> ApiError.bad("Code incorrect ou expiré"));
        if (!Crypto.same(Db.s(o, "code_hash"), Crypto.hmac(props.secret(), id + b.code))) throw ApiError.bad(
            "Code incorrect ou expiré"
        );
        if (db.run("delete from otp where id=?", id) != 1) throw ApiError.bad("Code incorrect ou expiré");
        String email = Db.s(o, "email");
        if ("REGISTER".equals(o.get("purpose")) && user(email) == null) {
            var p = json.readValue(Db.s(o, "payload"), Register.class);
            create(email, p.name, p.phone, p.country, p.lang, null);
        }
        return enter(user(email), q, r);
    }

    /** Crée un compte client. */
    private void create(String email, String name, String phone, String country, String lang, String sub) {
        db.run(
            "insert into users(email,name,phone,country,role,contract,lang,google_sub) values (?,?,?,?,'CLIENT','CLIENT',?,?)",
            email,
            name.trim(),
            phone.trim(),
            country,
            lang == null ? "fr" : lang,
            sub
        );
    }

    /** Ouvre la session et l'inscrit au journal. */
    private Map<String, Object> enter(Map<String, Object> u, HttpServletRequest q, HttpServletResponse r) {
        if (u == null || !usable(u)) throw new ApiError(403, "Ce compte est désactivé ou expiré. Contactez l'administrateur.");
        sessions.open(Db.l(u, "id"), Db.s(u, "role"), q, r);
        audit.log(new Me(Db.l(u, "id"), Db.s(u, "email"), Db.s(u, "name"), Db.s(u, "role"), 0), "CONNEXION", null, null);
        return Map.of("role", u.get("role"), "name", u.get("name"));
    }

    /**
     * Connexion avec Google : la signature, le destinataire et l'e-mail vérifié du jeton sont contrôlés.
     * Les comptes de l'équipe sont refusés ici, pour ne pas contourner leur mot de passe.
     */
    @PostMapping("/google")
    Map<String, Object> google(@Valid @RequestBody Google b, HttpServletRequest q, HttpServletResponse r) {
        String client = props.googleClientId();
        if (client == null || client.isBlank()) throw ApiError.notFound();
        limit.check("google:" + Sessions.ip(q), 30, 900);
        Jwt jwt;
        try {
            jwt = google.decode(b.credential);
        } catch (JwtException e) {
            throw new ApiError(401, "Connexion Google refusée");
        }
        String iss = jwt.getClaimAsString("iss");
        if (
            !jwt.getAudience().contains(client) ||
            !("https://accounts.google.com".equals(iss) || "accounts.google.com".equals(iss)) ||
            !Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified"))
        ) throw new ApiError(401, "Connexion Google refusée");
        String email = mail(jwt.getClaimAsString("email")),
            name = jwt.getClaimAsString("name");
        var u = db.first("select * from users where google_sub=?", jwt.getSubject()).orElse(user(email));
        if (u != null && !"CLIENT".equals(u.get("role"))) throw new ApiError(
            403,
            "Les comptes de l'équipe se connectent par l'espace équipe"
        );
        if (u == null) {
            if (b.phone == null || b.country == null) return Map.of(
                "needProfile",
                true,
                "email",
                email,
                "name",
                name == null ? "" : name
            );
            create(email, name == null ? email : name, b.phone, b.country, b.lang, jwt.getSubject());
            u = user(email);
        } else if (u.get("google_sub") == null) db.run("update users set google_sub=? where id=?", jwt.getSubject(), u.get("id"));
        return enter(u, q, r);
    }

    /** Ferme la session dans la base et efface le cookie. */
    @PostMapping("/logout")
    void logout(HttpServletResponse r) {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        sessions.close(auth != null && auth.getPrincipal() instanceof Me me ? me.sessionId() : -1, r);
    }
}
