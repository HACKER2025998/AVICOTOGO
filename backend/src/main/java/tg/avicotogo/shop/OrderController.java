package tg.avicotogo.shop;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.auth.AuthController;
import tg.avicotogo.core.*;
import tg.avicotogo.farm.Stock;

/** Côté client : commander, payer, suivre, annuler. Un client ne voit que ses commandes. */
@RestController
@RequestMapping("/api/orders")
public class OrderController {

    record Line(@NotNull Long productId, @Min(1) @Max(10_000) int qty) {}

    record NewOrder(
        @NotEmpty @Size(max = 40) List<@Valid Line> lines,
        @NotBlank @Size(max = 80) String name,
        @NotBlank @Pattern(regexp = AuthController.PHONE) String phone,
        @NotBlank @Size(max = 200) String address,
        @NotNull @DecimalMin("-90") @DecimalMax("90") Double lat,
        @NotNull @DecimalMin("-180") @DecimalMax("180") Double lng,
        @Size(max = 300) String note,
        @NotNull @Pattern(regexp = "MOBILE|VIREMENT|LIVRAISON") String payment
    ) {}

    record Payment(@NotBlank @Size(min = 4, max = 60) String ref) {}

    private final Db db;
    private final Stock stock;
    private final Orders orders;
    private final RateLimit limit;

    OrderController(Db db, Stock stock, Orders orders, RateLimit limit) {
        this.db = db;
        this.stock = stock;
        this.orders = orders;
        this.limit = limit;
    }

    /** Un réglage numérique de la ferme. */
    private double setting(String key) {
        return Double.parseDouble(Db.s(db.one("select value from settings where key=?", key), "value"));
    }

    /** Prix de la livraison : départ + kilomètres, arrondi à 50 FCFA. */
    private long fee(double km) {
        if (km > setting("delivery_max_km")) throw ApiError.bad("Cette adresse est trop loin pour la livraison");
        return Math.round((setting("delivery_base") + km * setting("delivery_per_km")) / 50) * 50;
    }

    /** Distance à vol d'oiseau depuis la ferme. */
    private double distance(double lat, double lng) {
        return Orders.km(setting("farm_lat"), setting("farm_lng"), lat, lng);
    }

    /** Prix de livraison affiché avant de commander. */
    @GetMapping("/quote")
    Map<String, Object> quote(@RequestParam double lat, @RequestParam double lng) {
        double km = distance(lat, lng);
        return Map.of("km", Math.round(km * 10) / 10.0, "fee", fee(km));
    }

    /** Crée la commande et réserve le stock dans la même transaction : si un produit manque, rien n'est gardé. */
    @PostMapping
    @Transactional
    Map<String, Object> create(@Valid @RequestBody NewOrder b) {
        var me = Me.get();
        limit.check("order:" + me.id(), 10, 3600);
        if (
            (b.payment.equals("MOBILE") &&
                db.num("select count(*) from settings where key in ('mobile_yas','mobile_moov') and value<>''") == 0) ||
            (b.payment.equals("VIREMENT") && db.num("select count(*) from settings where key='bank_iban' and value<>''") == 0)
        ) throw ApiError.bad("Ce moyen de paiement n'est pas disponible");
        double km = distance(b.lat, b.lng);
        long fee = fee(km),
            subtotal = 0;
        String code = "AV-" + String.format("%05d", db.num("select nextval('order_seq')"));
        long id = db.insert(
            "insert into orders(code,user_id,payment_method,subtotal,fee,total,distance_km,name,phone,address,lat,lng,note,pin) values (?,?,?,0,?,?,?,?,?,?,?,?,?,?) returning id",
            code,
            me.id(),
            b.payment,
            fee,
            fee,
            km,
            b.name.trim(),
            b.phone.trim(),
            b.address.trim(),
            b.lat,
            b.lng,
            b.note,
            Crypto.digits(4)
        );
        var seen = new HashSet<Long>();
        // Ordre fixe des produits : deux commandes simultanées ne se bloquent pas.
        for (var l : b.lines
            .stream()
            .sorted((x, y) -> x.productId.compareTo(y.productId))
            .toList()) {
            if (!seen.add(l.productId)) throw ApiError.bad("Vérifiez les champs du formulaire");
            var p = db.one("select * from products where id=? and active", l.productId); // le prix vient toujours de la base
            stock.take(p, l.qty, code, me.id());
            db.run(
                "insert into order_lines(order_id,product_id,name,unit,qty,price) values (?,?,?,?,?,?)",
                id,
                l.productId,
                p.get("name"),
                p.get("unit"),
                l.qty,
                p.get("price")
            );
            subtotal += Db.l(p, "price") * l.qty;
        }
        db.run("update orders set subtotal=?,total=? where id=?", subtotal, subtotal + fee, id);
        return Map.of("id", id, "code", code);
    }

    /** Les commandes de la personne connectée. */
    @GetMapping
    List<Map<String, Object>> mine() {
        return db.list(
            "select o.id,o.code,o.status,o.payment_method,o.payment_status,o.total,o.created_at,(select string_agg(qty||' × '||name,', ' order by id) from order_lines where order_id=o.id) summary from orders o where user_id=? order by id desc limit 100",
            Me.get().id()
        );
    }

    /** Une commande de cette personne ; celle d'un autre est « introuvable ». */
    private Map<String, Object> own(long id) {
        return db.one("select * from orders where id=? and user_id=?", id, Me.get().id());
    }

    /** Suivi d'une commande. La position et le téléphone du livreur ne sont visibles que pendant la course. */
    @GetMapping("/{id}")
    Map<String, Object> get(@PathVariable long id) {
        var o = own(id);
        o.remove("pin_attempts");
        boolean moving = "PRISE".equals(o.get("status")) || "EN_ROUTE".equals(o.get("status"));
        if (!moving) {
            o.remove("driver_lat");
            o.remove("driver_lng");
        }
        o.put(
            "driver",
            moving && o.get("driver_id") != null ? db.one("select name,phone from users where id=?", o.get("driver_id")) : null
        );
        o.put("lines", db.list("select product_id,name,unit,qty,price from order_lines where order_id=? order by id", id));
        if (!"LIVRAISON".equals(o.get("payment_method"))) o.put(
            "pay_to",
            db.list(
                "select key,value from settings where value<>'' and key like ?",
                "MOBILE".equals(o.get("payment_method")) ? "mobile_%" : "bank_%"
            )
        );
        return o;
    }

    /** Le client déclare son paiement ; il n'est validé que par la comptabilité. */
    @PostMapping("/{id}/payment")
    @Transactional
    void declare(@PathVariable long id, @Valid @RequestBody Payment b) {
        own(id);
        if (
            db.run(
                "update orders set payment_ref=?,payment_status='DECLARE' where id=? and payment_method<>'LIVRAISON' and payment_status in ('ATTENTE','DECLARE') and status='NOUVELLE'",
                b.ref.trim(),
                id
            ) == 0
        ) throw ApiError.conflict("Cette commande a déjà changé d'état. Actualisez la page.");
    }

    /** Annulation par le client, tant que la ferme n'a pas fini de préparer. */
    @PostMapping("/{id}/cancel")
    @Transactional
    void cancel(@PathVariable long id) {
        own(id);
        Orders.expect(orders.lock(id), "NOUVELLE");
        orders.cancel(id);
    }
}
