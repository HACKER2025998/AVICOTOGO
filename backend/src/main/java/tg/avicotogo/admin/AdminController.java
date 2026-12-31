package tg.avicotogo.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import javax.imageio.ImageIO;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import tg.avicotogo.core.*;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    record Password(@NotBlank @Size(min = 10, max = 72) String password) {}

    private final Db db;
    private final Catalog catalog;
    private final Audit audit;
    private final PasswordEncoder encoder;
    private final AppProps props;

    AdminController(Db db, Catalog catalog, Audit audit, PasswordEncoder encoder, AppProps props) {
        this.db = db;
        this.catalog = catalog;
        this.audit = audit;
        this.encoder = encoder;
        this.props = props;
    }

    // --- Surveillance (aussi pour le DG) ---
    @GetMapping("/presence")
    List<Map<String, Object>> presence() {
        boolean admin = Me.get().is("ADMIN");
        var rows = db.list(
            "select s.id,u.id user_id,u.name,u.role,u.email,s.ip,s.agent,s.created_at,s.last_seen,s.last_seen>now()-interval '3 minutes' online from sessions s join users u on u.id=s.user_id where s.expires_at>now() order by s.last_seen desc limit 200"
        );
        if (!admin) rows.forEach(r -> {
            r.remove("ip");
            r.remove("agent");
            r.remove("email");
        });
        return rows;
    }

    /** Déconnecte quelqu'un tout de suite : sa session est supprimée de la base. */
    @DeleteMapping("/presence/{id}")
    void kick(@PathVariable long id) {
        db.run("delete from sessions where id=?", id);
        audit.log("SESSION COUPÉE", "session " + id, null);
    }

    /** Qui a fait quoi. Lecture seule : aucune route ne modifie ni n'efface ce journal. */
    @GetMapping("/audit")
    List<Map<String, Object>> audit(@RequestParam(defaultValue = "") String q) {
        return db.list(
            "select id,at,user_name,role,action,target,detail from audit where ?='' or position(lower(?) in lower(concat_ws(' ',user_name,action,target,detail)))>0 order by id desc limit 300",
            q,
            q
        );
    }

    // --- Gestion complète des données ---
    @GetMapping("/data")
    Object tables() {
        return catalog.all().values();
    }

    /** Une page de 50 lignes d'une table, avec recherche dans tous les champs texte. */
    @GetMapping("/data/{table}")
    Map<String, Object> rows(
        @PathVariable String table,
        @RequestParam(defaultValue = "") String q,
        @RequestParam(defaultValue = "0") int page
    ) {
        var t = catalog.get(table);
        String cols = t
            .columns()
            .stream()
            .map(c -> "\"" + c.name() + "\"")
            .collect(Collectors.joining(","));
        String where = " where ?='' or position(lower(?) in lower(concat_ws(' '," + cols + ")))>0";
        return Map.of(
            "rows",
            db.list(
                "select " +
                    cols +
                    " from " +
                    t.name() +
                    where +
                    " order by " +
                    t.pk() +
                    (t.pk().equals("id") ? " desc" : "") +
                    " limit 50 offset ?",
                q,
                q,
                Math.max(0, page) * 50L
            ),
            "total",
            db.num("select count(*) from " + t.name() + where, q, q)
        );
    }

    /** Liste courte (identifiant, nom) pour remplir les menus déroulants des formulaires. */
    @GetMapping("/options/{table}")
    List<Map<String, Object>> options(@PathVariable String table) {
        var t = catalog.get(table);
        String label = table.equals("users") ? "name||' · '||role" : t.label() + "::text";
        return db.list("select " + t.pk() + " id," + label + " as label from " + t.name() + " order by 2 limit 1000");
    }

    /** Les noms de colonnes viennent du catalogue, les valeurs passent en paramètres typés. */
    private LinkedHashMap<String, Object> clean(Catalog.Table t, Map<String, Object> body) {
        var out = new LinkedHashMap<String, Object>();
        body.forEach((k, v) -> {
            if (k.equals("password") && t.name().equals("users")) return;
            var c = t.column(k);
            if (k.equals("id") || (k.equals("created_at") && t.name().equals("users"))) return;
            String s = v == null ? null : v.toString().trim();
            out.put(
                c.name(),
                s == null || (s.isEmpty() && !c.type().equals("text"))
                    ? null
                    : s.isEmpty() && !c.required() && !t.name().equals("settings")
                      ? null
                      : s
            );
        });
        if (out.isEmpty()) throw ApiError.bad("Vérifiez les champs du formulaire");
        if (t.name().equals("users") && out.get("email") != null) out.put(
            "email",
            out.get("email").toString().toLowerCase(Locale.ROOT)
        );
        return out;
    }

    /** PostgreSQL convertit lui-même le texte du formulaire vers le type exact de la colonne. */
    private static String cast(Catalog.Table t, String column) {
        return "cast(? as " + t.column(column).type() + ")";
    }

    /** Ajoute une ligne. Seules les colonnes du catalogue sont acceptées : on ne peut pas injecter un nom de colonne. */
    @PostMapping("/data/{table}")
    @Transactional
    Map<String, Object> create(@PathVariable String table, @RequestBody Map<String, Object> body) {
        var t = catalog.get(table);
        var v = clean(t, body);
        v.values().removeIf(java.util.Objects::isNull); // laisse agir les valeurs par défaut
        String password = body.get("password") == null ? "" : body.get("password").toString();
        if (table.equals("users") && !"CLIENT".equals(v.get("role")) && password.length() < 10) throw ApiError.bad(
            "Donnez un mot de passe d'au moins 10 caractères"
        );
        var id = db
            .one(
                "insert into " +
                    t.name() +
                    "(" +
                    String.join(",", v.keySet()) +
                    ") values (" +
                    v
                        .keySet()
                        .stream()
                        .map(c -> cast(t, c))
                        .collect(Collectors.joining(",")) +
                    ") returning " +
                    t.pk() +
                    " id",
                v.values().toArray()
            )
            .get("id");
        if (table.equals("users") && !password.isEmpty()) db.run(
            "update users set password_hash=? where id=?",
            encoder.encode(password),
            id
        );
        audit.log("CRÉATION", table + " " + id, summary(v));
        return Map.of("id", id);
    }

    /** Modifie uniquement les champs envoyés, et garde une trace dans le journal. */
    @PutMapping("/data/{table}/{id}")
    @Transactional
    void update(@PathVariable String table, @PathVariable String id, @RequestBody Map<String, Object> body) {
        var t = catalog.get(table);
        var v = clean(t, body);
        if (table.equals("users")) {
            if (
                id.equals(String.valueOf(Me.get().id())) &&
                ((v.containsKey("role") && !"ADMIN".equals(v.get("role"))) ||
                    (v.containsKey("active") && !"true".equals(v.get("active"))) ||
                    v.get("expires_at") != null)
            ) throw ApiError.bad("Vous ne pouvez pas retirer vos propres droits");
        }
        var args = new ArrayList<Object>(v.values());
        args.add(id);
        if (
            db.run(
                "update " +
                    t.name() +
                    " set " +
                    v
                        .keySet()
                        .stream()
                        .map(c -> c + "=" + cast(t, c))
                        .collect(Collectors.joining(",")) +
                    " where " +
                    t.pk() +
                    "=" +
                    cast(t, t.pk()),
                args.toArray()
            ) == 0
        ) throw ApiError.notFound();
        audit.log("MODIFICATION", table + " " + id, summary(v));
    }

    /** Supprime une ligne. Si elle est utilisée ailleurs, la base refuse et l'écran l'explique. */
    @DeleteMapping("/data/{table}/{id}")
    void delete(@PathVariable String table, @PathVariable String id) {
        var t = catalog.get(table);
        if (table.equals("settings")) throw ApiError.bad("Un réglage se modifie mais ne se supprime pas");
        if (table.equals("users") && id.equals(String.valueOf(Me.get().id()))) throw ApiError.bad(
            "Vous ne pouvez pas supprimer votre propre compte"
        );
        var old = db.one("select " + t.label() + "::text n from " + t.name() + " where " + t.pk() + "=" + cast(t, t.pk()), id);
        db.run("delete from " + t.name() + " where " + t.pk() + "=" + cast(t, t.pk()), id);
        audit.log("SUPPRESSION", table + " " + id, Db.s(old, "n"));
    }

    /** Résumé pour le journal, sans jamais y écrire de mot de passe. */
    private static String summary(Map<String, Object> v) {
        String s = v
            .entrySet()
            .stream()
            .filter(e -> !e.getKey().equals("source_url"))
            .map(e -> e.getKey() + "=" + e.getValue())
            .collect(Collectors.joining(", "));
        return s.length() > 400 ? s.substring(0, 400) + "…" : s;
    }

    // --- Comptes ---
    @PostMapping("/users/{id}/password")
    @Transactional
    void password(@PathVariable long id, @Valid @RequestBody Password b) {
        if (
            db.run("update users set password_hash=? where id=? and role<>'CLIENT'", encoder.encode(b.password), id) == 0
        ) throw ApiError.notFound();
        db.run("delete from sessions where user_id=? and id<>?", id, Me.get().sessionId());
        audit.log("MOT DE PASSE", "users " + id, null);
    }

    // --- Appareils ---
    /** La clé n'est montrée qu'une fois : seule son empreinte est gardée. */
    @PostMapping("/devices/{id}/key")
    Map<String, Object> key(@PathVariable long id) {
        String key = Crypto.token();
        if (
            db.run("update devices set key_hash=?,simulated=false where id=?", Crypto.sha256(key), id) == 0
        ) throw ApiError.notFound();
        audit.log("CLÉ D'APPAREIL", "devices " + id, null);
        return Map.of("key", key);
    }

    /** Adresse RTMP secrète à saisir dans l'application du drone ou de la caméra. */
    @GetMapping("/devices/{id}/stream")
    Map<String, Object> stream(@PathVariable long id) {
        String path = Db.s(db.one("select stream_path from devices where id=?", id), "stream_path");
        if (path == null) throw ApiError.bad("Donnez d'abord un nom de flux (stream_path) à cet appareil");
        return Map.of("path", path, "query", "?user=avicotogo&pass=" + props.media().key());
    }

    // --- Photos ---
    /** L'image est décodée puis réécrite : rien d'autre que des pixels n'est conservé. */
    @PostMapping("/files")
    Map<String, Object> upload(@RequestParam MultipartFile file) throws Exception {
        BufferedImage src;
        try (var in = ImageIO.createImageInputStream(new ByteArrayInputStream(file.getBytes()))) {
            var readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) throw ApiError.bad("Image non reconnue (JPEG ou PNG)");
            var reader = readers.next();
            reader.setInput(in);
            if ((long) reader.getWidth(0) * reader.getHeight(0) > 40_000_000L) throw ApiError.bad("Image trop grande");
            src = reader.read(0);
            reader.dispose();
        } catch (java.io.IOException e) {
            throw ApiError.bad("Image non reconnue (JPEG ou PNG)");
        }
        double k = Math.min(1, 1400.0 / Math.max(src.getWidth(), src.getHeight()));
        var out = new BufferedImage(
            (int) Math.max(1, src.getWidth() * k),
            (int) Math.max(1, src.getHeight() * k),
            BufferedImage.TYPE_INT_RGB
        );
        var g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.drawImage(src, 0, 0, out.getWidth(), out.getHeight(), Color.WHITE, null);
        g.dispose();
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(out, "jpg", bytes);
        var id = UUID.randomUUID();
        db.run("insert into files(id,mime,data) values (?,'image/jpeg',?)", id, bytes.toByteArray());
        return Map.of("url", "/api/public/files/" + id);
    }
}
