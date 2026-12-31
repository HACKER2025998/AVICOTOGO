package tg.avicotogo.admin;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;
import tg.avicotogo.core.*;

/** Décrit les tables que l'administrateur peut gérer. Colonnes, types, choix et liens sont lus dans la base : l'écran suit le schéma tout seul. */
@Component
public class Catalog {

    public record Column(String name, String type, boolean required, List<String> choices, String ref) {}

    public record Table(String name, String pk, String label, List<Column> columns) {
        Column column(String n) {
            return columns
                .stream()
                .filter(c -> c.name.equals(n))
                .findFirst()
                .orElseThrow(() -> ApiError.bad("Champ inconnu : " + n));
        }
    }

    /** Table → colonne qui sert de nom. */
    private static final Map<String, String> TABLES = new LinkedHashMap<>();

    static {
        String[][] t = {
            { "users", "name" },
            { "species", "name" },
            { "rooms", "name" },
            { "batches", "code" },
            { "batch_events", "id" },
            { "egg_collections", "id" },
            { "items", "name" },
            { "movements", "id" },
            { "parcels", "name" },
            { "crop_events", "id" },
            { "tasks", "title" },
            { "devices", "name" },
            { "alerts", "title" },
            { "feed_plans", "id" },
            { "feed_runs", "id" },
            { "products", "name" },
            { "orders", "code" },
            { "order_lines", "name" },
            { "sales", "receipt_no" },
            { "sale_lines", "name" },
            { "ledger", "label" },
            { "budgets", "category" },
            { "settings", "key" },
        };
        for (var x : t) TABLES.put(x[0], x[1]);
    }

    /** Jamais montrés ni modifiables : secrets et champs techniques. */
    private static final Set<String> HIDDEN = Set.of(
        "users.password_hash",
        "users.google_sub",
        "users.demo",
        "devices.key_hash",
        "orders.pin",
        "orders.pin_attempts"
    );

    private final Db db;
    private volatile Map<String, Table> cache;

    Catalog(Db db) {
        this.db = db;
    }

    /** Donne une table autorisée ; toute autre table est « introuvable ». */
    public Table get(String name) {
        var t = all().get(name);
        if (t == null) throw ApiError.notFound();
        return t;
    }

    /** Toutes les tables gérables, lues une fois puis gardées en mémoire. */
    public Map<String, Table> all() {
        if (cache != null) return cache;
        var out = new LinkedHashMap<String, Table>();
        for (var e : TABLES.entrySet()) {
            String t = e.getKey(),
                pk = t.equals("settings") ? "key" : "id";
            var refs = new LinkedHashMap<String, String>();
            var choices = new LinkedHashMap<String, List<String>>();
            for (var c : db.list(
                "select contype::text t,pg_get_constraintdef(oid) def from pg_constraint where conrelid=cast(? as regclass)",
                t
            )) {
                String def = Db.s(c, "def");
                var fk = Pattern.compile("FOREIGN KEY \\((\\w+)\\) REFERENCES (\\w+)").matcher(def);
                if (fk.find()) refs.put(fk.group(1), fk.group(2));
                var ch = Pattern.compile("\\(\\((\\w+) = ANY \\(ARRAY\\[(.*)]\\)").matcher(def);
                if (ch.find()) choices.put(
                    ch.group(1),
                    Pattern.compile("'([^']+)'")
                        .matcher(ch.group(2))
                        .results()
                        .map(m -> m.group(1))
                        .toList()
                );
            }
            var cols = new ArrayList<Column>();
            for (var c : db.list(
                "select column_name n,data_type t,is_nullable='NO' and column_default is null required from information_schema.columns where table_schema='public' and table_name=? order by ordinal_position",
                t
            )) {
                String n = Db.s(c, "n");
                if (!HIDDEN.contains(t + "." + n)) cols.add(
                    new Column(n, Db.s(c, "t"), Boolean.TRUE.equals(c.get("required")), choices.get(n), refs.get(n))
                );
            }
            out.put(t, new Table(t, pk, e.getValue(), cols));
        }
        return (cache = out);
    }
}
