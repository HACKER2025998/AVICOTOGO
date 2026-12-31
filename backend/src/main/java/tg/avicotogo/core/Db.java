package tg.avicotogo.core;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.sql.Timestamp;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Accès SQL court et explicite. Les valeurs passent toujours en paramètres, jamais par concaténation. */
@Component
public class Db {

    private final JdbcTemplate jdbc;

    public Db(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Une ligne de résultat devient une Map, prête à partir en JSON. */
    private static Map<String, Object> row(ResultSet rs, int n) throws SQLException {
        var meta = rs.getMetaData();
        var out = new LinkedHashMap<String, Object>();
        for (int i = 1; i <= meta.getColumnCount(); i++) {
            Object v = rs.getObject(i);
            out.put(
                meta.getColumnLabel(i),
                switch (v) {
                    case Timestamp t -> t.toInstant().toString();
                    case Date d -> d.toString();
                    case Time t -> t.toString().substring(0, 5);
                    case null, default -> v;
                }
            );
        }
        return out;
    }

    /** Plusieurs lignes. Les valeurs passent toujours par « ? », jamais collées dans le SQL. */
    public List<Map<String, Object>> list(String sql, Object... args) {
        return jdbc.query(sql, Db::row, args);
    }

    /** La première ligne, ou rien. */
    public Optional<Map<String, Object>> first(String sql, Object... args) {
        return list(sql, args).stream().findFirst();
    }

    /** Une ligne obligatoire : sinon erreur 404. */
    public Map<String, Object> one(String sql, Object... args) {
        return first(sql, args).orElseThrow(ApiError::notFound);
    }

    /** Modification : renvoie le nombre de lignes touchées. 0 veut souvent dire « quelqu'un est passé avant ». */
    public int run(String sql, Object... args) {
        return jdbc.update(sql, args);
    }

    /** Un seul nombre, pour les count(*). */
    public long num(String sql, Object... args) {
        Number n = jdbc.queryForObject(sql, Number.class, args);
        return n == null ? 0 : n.longValue();
    }

    /** Requête se terminant par "returning id". */
    public long insert(String sql, Object... args) {
        return num(sql, args);
    }

    /** Exécute un fichier SQL entier (données de démonstration). */
    public void script(String sql) {
        jdbc.execute(sql);
    }

    /** Lecture d'un entier dans une ligne. */
    public static long l(Map<String, Object> row, String key) {
        return row.get(key) instanceof Number n ? n.longValue() : 0;
    }

    /** Lecture d'un nombre décimal dans une ligne. */
    public static double d(Map<String, Object> row, String key) {
        return row.get(key) instanceof Number n ? n.doubleValue() : 0;
    }

    /** Lecture d'un texte dans une ligne. */
    public static String s(Map<String, Object> row, String key) {
        return row.get(key) == null ? null : row.get(key).toString();
    }
}
