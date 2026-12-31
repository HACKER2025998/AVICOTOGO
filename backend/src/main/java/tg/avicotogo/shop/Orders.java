package tg.avicotogo.shop;

import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tg.avicotogo.core.*;
import tg.avicotogo.farm.Stock;

/** Vie d'une commande : NOUVELLE, PRETE, PRISE, EN_ROUTE, LIVREE (ou ANNULEE). Chaque étape verrouille la ligne. */
@Service
public class Orders {

    private final Db db;
    private final Stock stock;
    private final Audit audit;

    Orders(Db db, Stock stock, Audit audit) {
        this.db = db;
        this.stock = stock;
        this.audit = audit;
    }

    /** Verrouille la commande pendant la transaction. */
    Map<String, Object> lock(long id) {
        return db.one("select * from orders where id=? for update", id);
    }

    /** Vérifie que la commande est dans un des états attendus. */
    static void expect(Map<String, Object> o, String... states) {
        for (String s : states) if (s.equals(o.get("status"))) return;
        throw ApiError.conflict("Cette commande a déjà changé d'état. Actualisez la page.");
    }

    /** Encaisse une commande : une seule écriture comptable, même si l'action est répétée. */
    @Transactional
    public void paid(long id) {
        var o = lock(id);
        if ("PAYE".equals(o.get("payment_status")) || "ANNULEE".equals(o.get("status"))) throw ApiError.conflict(
            "Cette commande a déjà changé d'état. Actualisez la page."
        );
        db.run("update orders set payment_status='PAYE' where id=?", id);
        db.run(
            "insert into ledger(direction,category,label,amount,method,ref,user_id) values ('IN','VENTE EN LIGNE',?,?,?,?,?)",
            "Commande " + o.get("code"),
            o.get("total"),
            switch (Db.s(o, "payment_method")) {
                case "MOBILE" -> "MOBILE";
                case "VIREMENT" -> "VIREMENT";
                default -> "ESPECES";
            },
            o.get("code"),
            Me.get().id()
        );
        audit.log("ENCAISSEMENT", Db.s(o, "code"), o.get("total") + " FCFA");
    }

    /** Annule, remet la marchandise en stock et signale le remboursement s'il y a eu paiement. */
    @Transactional
    public void cancel(long id) {
        var o = lock(id);
        expect(o, "NOUVELLE", "PRETE", "PRISE", "EN_ROUTE");
        stock.giveBack(id, Db.s(o, "code"), Me.get().id());
        db.run(
            "update orders set status='ANNULEE',cancelled_at=now(),payment_status=case when payment_status in ('PAYE','DECLARE') then 'REMBOURSER' else payment_status end where id=?",
            id
        );
        audit.log("COMMANDE ANNULÉE", Db.s(o, "code"), null);
    }

    /** Distance entre deux points du globe (formule de haversine). */
    static double km(double a, double b, double c, double d) {
        double p = Math.toRadians(c - a),
            q = Math.toRadians(d - b),
            h =
                Math.pow(Math.sin(p / 2), 2) +
                Math.cos(Math.toRadians(a)) * Math.cos(Math.toRadians(c)) * Math.pow(Math.sin(q / 2), 2);
        return 12742 * Math.asin(Math.sqrt(h));
    }
}
