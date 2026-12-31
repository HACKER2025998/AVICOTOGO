package tg.avicotogo.farm;

import java.math.BigDecimal;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tg.avicotogo.core.*;

/** Tout ce qui entre et sort passe par ici : une quantité ne change jamais sans mouvement signé. */
@Service
public class Stock {

    /** Disponible à la vente pour un produit "p" (articles en stock ou animaux en bonne santé). */
    public static final String AVAILABLE = """
    greatest(0, floor(case when p.item_id is not null then (select qty from items where id=p.item_id)
    when p.species_id is not null then (select coalesce(sum(count-sick),0) from batches where species_id=p.species_id and active) else 0 end / p.per_unit))::int""";

    private final Db db;

    public Stock(Db db) {
        this.db = db;
    }

    /** Entrée en stock. */
    @Transactional
    public void in(long item, BigDecimal qty, String reason, String ref, Long user) {
        move(item, qty, true, reason, ref, user);
    }

    /** Sortie de stock ; refusée si la quantité manque. */
    @Transactional
    public void out(long item, BigDecimal qty, String reason, String ref, Long user) {
        move(item, qty, false, reason, ref, user);
    }

    /** Change la quantité et écrit le mouvement avec le reste : l'historique explique toujours le stock. */
    private void move(long item, BigDecimal qty, boolean in, String reason, String ref, Long user) {
        if (qty.signum() <= 0) throw ApiError.bad("La quantité doit être positive");
        var delta = in ? qty : qty.negate();
        var row = db.first("update items set qty=qty+? where id=? and qty+?>=0 returning qty", delta, item, delta).orElse(null);
        if (row == null) {
            var i = db.one("select name,qty,unit from items where id=?", item);
            throw ApiError.conflict(
                "Stock insuffisant : " +
                    i.get("name") +
                    " (" +
                    ((BigDecimal) i.get("qty")).stripTrailingZeros().toPlainString() +
                    " " +
                    i.get("unit") +
                    ")"
            );
        }
        db.run(
            "insert into movements(item_id,direction,qty,balance,reason,ref,user_id) values (?,?,?,?,?,?,?)",
            item,
            in ? "IN" : "OUT",
            qty,
            row.get("qty"),
            reason,
            ref,
            user
        );
    }

    /** Retire un produit vendu : du stock, ou des lots d'animaux les plus anciens. */
    @Transactional
    public void take(Map<String, Object> product, int qty, String ref, Long user) {
        var need = ((BigDecimal) product.get("per_unit")).multiply(BigDecimal.valueOf(qty));
        if (product.get("item_id") != null) {
            out(Db.l(product, "item_id"), need, "Vente", ref, user);
            return;
        }
        if (product.get("species_id") == null) throw ApiError.conflict("Produit indisponible : " + product.get("name"));
        int left = need.intValueExact();
        for (var b : db.list(
            "select id,count-sick free from batches where species_id=? and active and count>sick order by arrived_on,id for update",
            product.get("species_id")
        )) {
            int n = (int) Math.min(left, Db.l(b, "free"));
            if (n == 0) break;
            db.run("update batches set count=count-? where id=?", n, b.get("id"));
            db.run(
                "insert into batch_events(batch_id,kind,qty,note,user_id) values (?,'VENTE',?,?,?)",
                b.get("id"),
                n,
                ref,
                user
            );
            left -= n;
        }
        if (left > 0) throw ApiError.conflict("Stock insuffisant : " + product.get("name"));
    }

    /** Remet en place ce qu'une commande annulée avait réservé. */
    @Transactional
    public void giveBack(long orderId, String code, Long user) {
        for (var l : db.list(
            "select l.qty, p.* from (select product_id,qty from order_lines where order_id=?) l join products p on p.id=l.product_id",
            orderId
        ))
            if (l.get("item_id") != null) in(
                Db.l(l, "item_id"),
                ((BigDecimal) l.get("per_unit")).multiply(BigDecimal.valueOf(Db.l(l, "qty"))),
                "Commande annulée",
                code,
                user
            );
        for (var e : db.list(
            "select batch_id,sum(qty) n from batch_events where kind='VENTE' and note=? group by batch_id",
            code
        )) {
            db.run("update batches set count=count+? where id=?", Db.l(e, "n"), e.get("batch_id"));
            db.run(
                "insert into batch_events(batch_id,kind,qty,note,user_id) values (?,'RETOUR',?,?,?)",
                e.get("batch_id"),
                Db.l(e, "n"),
                code,
                user
            );
        }
    }
}
