package tg.avicotogo.shop;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Map;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.core.*;

/** Côté livreur : prendre une course libre, partir, partager sa position, remettre contre le code du client. */
@RestController
@RequestMapping("/api/delivery")
public class DeliveryController {

    record Position(
        @NotNull @DecimalMin("-90") @DecimalMax("90") Double lat,
        @NotNull @DecimalMin("-180") @DecimalMax("180") Double lng
    ) {}

    record Pin(@NotBlank @Pattern(regexp = "[0-9]{4}") String pin) {}

    private final Db db;
    private final Orders orders;
    private final Audit audit;
    private final TransactionTemplate tx;

    DeliveryController(Db db, Orders orders, Audit audit, TransactionTemplate tx) {
        this.db = db;
        this.orders = orders;
        this.audit = audit;
        this.tx = tx;
    }

    private static final String LINES =
        "(select string_agg(qty||' × '||name,', ' order by id) from order_lines where order_id=o.id) summary";

    /** L'écran du livreur : courses libres, en cours, terminées et chiffres du jour. */
    @GetMapping
    Map<String, Object> board() {
        long me = Me.get().id();
        return Map.of(
            // Avant d'accepter : ni nom ni téléphone du client.
            "available",
            db.list(
                "select o.id,o.code,o.address,o.lat,o.lng,o.distance_km,o.fee,o.total,o.payment_method,o.ready_at," +
                    LINES +
                    " from orders o where o.status='PRETE' and o.driver_id is null order by o.ready_at"
            ),
            "mine",
            db.list(
                "select o.id,o.code,o.status,o.name,o.phone,o.address,o.lat,o.lng,o.distance_km,o.fee,o.total,o.payment_method,o.payment_status,o.note," +
                    LINES +
                    " from orders o where o.driver_id=? and o.status in ('PRISE','EN_ROUTE') order by o.taken_at",
                me
            ),
            "done",
            db.list(
                "select o.id,o.code,o.address,o.fee,o.total,o.payment_method,o.delivered_at from orders o where o.driver_id=? and o.status='LIVREE' order by o.delivered_at desc limit 50",
                me
            ),
            "stats",
            db.one(
                "select count(*) n,coalesce(sum(fee),0) fees,coalesce(sum(total) filter (where payment_method='LIVRAISON'),0) cash from orders where driver_id=? and status='LIVREE' and delivered_at::date=current_date",
                me
            )
        );
    }

    /**
     * Prend une course. La condition « driver_id is null » est dans l'UPDATE :
     * si deux livreurs touchent en même temps, un seul gagne. Trois courses au maximum à la fois.
     */
    @PostMapping("/{id}/accept")
    void accept(@PathVariable long id) {
        long me = Me.get().id();
        if (
            db.num("select count(*) from orders where driver_id=? and status in ('PRISE','EN_ROUTE')", me) >= 3
        ) throw ApiError.conflict("Terminez d'abord vos livraisons en cours");
        if (
            db.run(
                "update orders set driver_id=?,status='PRISE',taken_at=now() where id=? and status='PRETE' and driver_id is null",
                me,
                id
            ) == 0
        ) throw ApiError.conflict("Un autre livreur a déjà pris cette commande");
        audit.log("COURSE ACCEPTÉE", "commande " + id, null);
    }

    /** Aucune ligne modifiée : l'état de la course a déjà changé. */
    private void step(int changed) {
        if (changed == 0) throw ApiError.conflict("Cette commande a déjà changé d'état. Actualisez la page.");
    }

    /** Rend une course avant d'avoir pris la marchandise. */
    @PostMapping("/{id}/release")
    void release(@PathVariable long id) {
        step(
            db.run(
                "update orders set driver_id=null,status='PRETE',driver_lat=null,driver_lng=null where id=? and driver_id=? and status='PRISE'",
                id,
                Me.get().id()
            )
        );
        audit.log("COURSE RENDUE", "commande " + id, null);
    }

    /** La marchandise est récupérée, le livreur part. */
    @PostMapping("/{id}/start")
    void start(@PathVariable long id) {
        step(
            db.run(
                "update orders set status='EN_ROUTE',picked_at=now() where id=? and driver_id=? and status='PRISE'",
                id,
                Me.get().id()
            )
        );
        audit.log("COURSE PARTIE", "commande " + id, null);
    }

    /** Position GPS du livreur, visible du client pendant la course seulement. */
    @PostMapping("/position")
    void position(@Valid @RequestBody Position b) {
        db.run(
            "update orders set driver_lat=?,driver_lng=?,driver_at=now() where driver_id=? and status in ('PRISE','EN_ROUTE')",
            b.lat,
            b.lng,
            Me.get().id()
        );
    }

    /** Remise contre le code à 4 chiffres du client. L'essai est compté avant la comparaison, six au maximum. */
    @PostMapping("/{id}/deliver")
    void deliver(@PathVariable long id, @Valid @RequestBody Pin b) {
        long me = Me.get().id();
        var o = db
            .first(
                "update orders set pin_attempts=pin_attempts+1 where id=? and driver_id=? and status='EN_ROUTE' and pin_attempts<6 returning pin",
                id,
                me
            )
            .orElseThrow(() -> ApiError.conflict("Trop d'essais ou course terminée. Appelez la ferme."));
        if (!Crypto.same(Db.s(o, "pin"), b.pin)) throw ApiError.bad("Code de livraison incorrect");
        tx.executeWithoutResult(t -> finish(id, me));
    }

    /** Termine la course et, si le client paie à la livraison, encaisse. */
    private void finish(long id, long me) {
        step(
            db.run(
                "update orders set status='LIVREE',delivered_at=now() where id=? and driver_id=? and status='EN_ROUTE'",
                id,
                me
            )
        );
        if ("LIVRAISON".equals(db.one("select payment_method from orders where id=?", id).get("payment_method"))) orders.paid(id);
        audit.log("COURSE LIVRÉE", "commande " + id, null);
    }
}
