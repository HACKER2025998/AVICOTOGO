package tg.avicotogo.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Map;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.core.*;

@RestController
@RequestMapping("/api/me")
public class MeController {

    record Profile(
        @NotBlank @Size(max = 80) String name,
        @NotBlank @Pattern(regexp = AuthController.PHONE) String phone,
        @NotBlank @Pattern(regexp = "[A-Z]{2}") String country,
        @NotBlank @Pattern(regexp = "[a-z]{2,3}") String lang,
        @Size(max = 200) String address,
        @DecimalMin("-90") @DecimalMax("90") Double lat,
        @DecimalMin("-180") @DecimalMax("180") Double lng
    ) {}

    record Password(@NotBlank @Size(max = 72) String current, @NotBlank @Size(min = 10, max = 72) String next) {}

    private final Db db;
    private final PasswordEncoder encoder;
    private final Audit audit;
    private final RateLimit limit;

    MeController(Db db, PasswordEncoder encoder, Audit audit, RateLimit limit) {
        this.db = db;
        this.encoder = encoder;
        this.audit = audit;
        this.limit = limit;
    }

    /** La personne connectée. C'est ce que le site demande en premier. */
    @GetMapping
    Map<String, Object> me() {
        return db.one(
            "select id,email,name,phone,country,role,lang,contract,expires_at,address,lat,lng,password_hash is not null has_password from users where id=?",
            Me.get().id()
        );
    }

    /** Modifie son nom, son téléphone, sa langue ou son adresse. Le rôle et l'e-mail ne se changent pas ici. */
    @PutMapping
    Map<String, Object> save(@Valid @RequestBody Profile b) {
        db.run(
            "update users set name=?,phone=?,country=?,lang=?,address=?,lat=?,lng=? where id=?",
            b.name.trim(),
            b.phone.trim(),
            b.country,
            b.lang,
            b.address,
            b.lat,
            b.lng,
            Me.get().id()
        );
        return me();
    }

    /** Change son mot de passe et ferme ses autres sessions. */
    @PostMapping("/password")
    void password(@Valid @RequestBody Password b) {
        var me = Me.get();
        limit.check("chpw:" + me.id(), 8, 900);
        String hash = Db.s(db.one("select password_hash from users where id=?", me.id()), "password_hash");
        if (hash == null || !encoder.matches(b.current, hash)) throw ApiError.bad("Mot de passe actuel incorrect");
        db.run("update users set password_hash=? where id=?", encoder.encode(b.next), me.id());
        db.run("delete from sessions where user_id=? and id<>?", me.id(), me.sessionId());
        audit.log("MOT DE PASSE", null, null);
    }

    /** Les appareils où la personne est connectée. */
    @GetMapping("/sessions")
    List<Map<String, Object>> sessions() {
        var me = Me.get();
        return db.list(
            "select id,ip,agent,created_at,last_seen,id=? current from sessions where user_id=? and expires_at>now() order by last_seen desc",
            me.sessionId(),
            me.id()
        );
    }

    /** Déconnecte un de ses propres appareils. */
    @DeleteMapping("/sessions/{id}")
    void end(@PathVariable long id) {
        db.run("delete from sessions where id=? and user_id=?", id, Me.get().id());
    }
}
