package tg.avicotogo.shop;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.core.*;
import tg.avicotogo.farm.Stock;

/** Caisse, reçus, commandes, journal des entrées et sorties d'argent, budget. */
@RestController
@RequestMapping("/api/finance")
public class FinanceController {

    record Line(@NotNull Long productId, @Min(1) @Max(100_000) int qty) {}

    record Sale(
        @NotEmpty @Size(max = 40) List<@Valid Line> lines,
        @Size(max = 80) String customer,
        @Size(max = 24) String phone,
        @NotNull @Pattern(regexp = "ESPECES|MOBILE|VIREMENT") String method,
        @PositiveOrZero Long given
    ) {}

    record Entry(
        @NotNull @Pattern(regexp = "IN|OUT") String direction,
        @NotBlank @Size(max = 40) String category,
        @NotBlank @Size(max = 160) String label,
        @Min(1) @Max(100_000_000_000L) long amount,
        @NotNull @Pattern(regexp = "ESPECES|MOBILE|VIREMENT") String method
    ) {}

    record Budget(
        @NotNull LocalDate month,
        @NotBlank @Size(max = 40) String category,
        @Min(0) @Max(100_000_000_000L) long amount
    ) {}

    private final Db db;
    private final Stock stock;
    private final Orders orders;
    private final Audit audit;

    FinanceController(Db db, Stock stock, Orders orders, Audit audit) {
        this.db = db;
        this.stock = stock;
        this.orders = orders;
        this.audit = audit;
    }

    /** Tous les chiffres de l'écran Finances. Les totaux viennent du journal, la seule source comptable. */
    @GetMapping("/summary")
    Map<String, Object> summary() {
        var o = new LinkedHashMap<String, Object>();
        o.put(
            "month",
            db.one(
                """
                select coalesce(sum(amount) filter (where direction='IN' and at>=m),0) income, coalesce(sum(amount) filter (where direction='OUT' and at>=m),0) expense,
                  coalesce(sum(amount) filter (where direction='IN' and at<m),0) prev_income, coalesce(sum(amount) filter (where direction='OUT' and at<m),0) prev_expense
                from ledger, (select date_trunc('month',now()) m) x where at>=m-interval '1 month'"""
            )
        );
        o.put(
            "today",
            db.one(
                "select coalesce(sum(amount) filter (where direction='IN'),0) income,coalesce(sum(amount) filter (where direction='OUT'),0) expense,coalesce(sum(amount) filter (where direction='IN' and method='ESPECES'),0) cash from ledger where at::date=current_date"
            )
        );
        o.put("balance", db.num("select coalesce(sum(case direction when 'IN' then amount else -amount end),0) from ledger"));
        o.put(
            "days",
            db.list(
                "select d::date \"day\",coalesce(sum(l.amount) filter (where direction='IN'),0) income,coalesce(sum(l.amount) filter (where direction='OUT'),0) expense from generate_series(current_date-29,current_date,'1 day') d left join ledger l on l.at::date=d::date group by d order by d"
            )
        );
        o.put(
            "months",
            db.list(
                "select d::date \"month\",coalesce(sum(l.amount) filter (where direction='IN'),0) income,coalesce(sum(l.amount) filter (where direction='OUT'),0) expense from generate_series(date_trunc('month',current_date)-interval '11 months',date_trunc('month',current_date),'1 month') d left join ledger l on date_trunc('month',l.at)=d group by d order by d"
            )
        );
        o.put(
            "categories",
            db.list(
                "select direction,category,sum(amount) amount from ledger where at>=date_trunc('month',now()) group by 1,2 order by 3 desc"
            )
        );
        o.put("budgets", budgets(LocalDate.now()));
        o.put("orders", db.list("select status,count(*) n from orders group by status"));
        return o;
    }

    /** Budgets du mois, comparés aux dépenses réelles. */
    @GetMapping("/budgets")
    List<Map<String, Object>> budgets(@RequestParam LocalDate month) {
        return db.list(
            "select b.id,b.category,b.amount,coalesce((select sum(amount) from ledger where direction='OUT' and category=b.category and at>=b.month and at<b.month+interval '1 month'),0) spent from budgets b where b.month=? order by b.amount desc",
            month.withDayOfMonth(1)
        );
    }

    /** Fixe ou remplace le budget d'une catégorie. */
    @PostMapping("/budgets")
    void budget(@Valid @RequestBody Budget b) {
        db.run(
            "insert into budgets(month,category,amount) values (?,?,?) on conflict (month,category) do update set amount=excluded.amount",
            b.month.withDayOfMonth(1),
            b.category.trim().toUpperCase(),
            b.amount
        );
        audit.log("BUDGET", b.category, b.amount + " FCFA");
    }

    /** Journal comptable entre deux dates. */
    @GetMapping("/ledger")
    List<Map<String, Object>> ledger(@RequestParam LocalDate from, @RequestParam LocalDate to) {
        return db.list(
            "select l.*,coalesce(u.name,'Automatique') user_name from ledger l left join users u on u.id=l.user_id where l.at::date between ? and ? order by l.at desc,l.id desc limit 2000",
            from,
            to
        );
    }

    /** Entrée d'argent ou dépense saisie à la main. */
    @PostMapping("/ledger")
    void entry(@Valid @RequestBody Entry b) {
        db.run(
            "insert into ledger(direction,category,label,amount,method,user_id) values (?,?,?,?,?,?)",
            b.direction,
            b.category.trim().toUpperCase(),
            b.label.trim(),
            b.amount,
            b.method,
            Me.get().id()
        );
        audit.log(b.direction.equals("IN") ? "ENTRÉE D'ARGENT" : "DÉPENSE", b.category, b.amount + " FCFA · " + b.label);
    }

    // --- Caisse ---
    @GetMapping("/products")
    List<Map<String, Object>> products() {
        return db.list(
            "select p.id,p.name,p.unit,p.price,p.category,p.photo," +
                Stock.AVAILABLE +
                " available from products p where p.active order by p.sort,p.name"
        );
    }

    /** Dernières ventes de la caisse. */
    @GetMapping("/sales")
    List<Map<String, Object>> sales() {
        return db.list(
            "select s.*,(select string_agg(qty||' × '||name,', ' order by id) from sale_lines where sale_id=s.id) summary from sales s order by s.id desc limit 100"
        );
    }

    /** Une vente complète, pour réimprimer son reçu. */
    @GetMapping("/sales/{id}")
    Map<String, Object> sale(@PathVariable long id) {
        var s = db.one("select * from sales where id=?", id);
        s.put("lines", db.list("select name,unit,qty,price from sale_lines where sale_id=? order by id", id));
        return s;
    }

    /**
     * Vente à la caisse, tout ou rien : stock, lignes, numéro de reçu et journal.
     * Les prix viennent de la base, jamais du navigateur.
     */
    @PostMapping("/sales")
    @Transactional
    Map<String, Object> sell(@Valid @RequestBody Sale b) {
        var me = Me.get();
        String no = "R-" + LocalDate.now().getYear() + "-" + String.format("%06d", db.num("select nextval('receipt_seq')"));
        long total = 0,
            id = db.insert(
                "insert into sales(receipt_no,customer,phone,method,total,given,user_id,user_name) values (?,?,?,?,0,?,?,?) returning id",
                no,
                b.customer,
                b.phone,
                b.method,
                b.given,
                me.id(),
                me.name()
            );
        var seen = new HashSet<Long>();
        for (var l : b.lines
            .stream()
            .sorted((x, y) -> x.productId.compareTo(y.productId))
            .toList()) {
            if (!seen.add(l.productId)) throw ApiError.bad("Vérifiez les champs du formulaire");
            var p = db.one("select * from products where id=? and active", l.productId);
            stock.take(p, l.qty, no, me.id());
            db.run(
                "insert into sale_lines(sale_id,product_id,name,unit,qty,price) values (?,?,?,?,?,?)",
                id,
                l.productId,
                p.get("name"),
                p.get("unit"),
                l.qty,
                p.get("price")
            );
            total += Db.l(p, "price") * l.qty;
        }
        if (b.given != null && b.method.equals("ESPECES") && b.given < total) throw ApiError.bad(
            "Le montant reçu est inférieur au total"
        );
        db.run("update sales set total=? where id=?", total, id);
        db.run(
            "insert into ledger(direction,category,label,amount,method,ref,user_id) values ('IN','VENTE CAISSE',?,?,?,?,?)",
            "Reçu " + no,
            total,
            b.method,
            no,
            me.id()
        );
        audit.log("VENTE", no, total + " FCFA");
        return sale(id);
    }

    // --- Commandes en ligne ---
    @GetMapping("/orders")
    List<Map<String, Object>> list() {
        return db.list(
            """
            select o.id,o.code,o.status,o.payment_method,o.payment_status,o.payment_ref,o.subtotal,o.fee,o.total,o.distance_km,o.name,o.phone,o.address,o.note,o.created_at,o.delivered_at,d.name driver,
              (select string_agg(qty||' × '||name,', ' order by id) from order_lines where order_id=o.id) summary from orders o left join users d on d.id=o.driver_id
            order by array_position(array['NOUVELLE','PRETE','PRISE','EN_ROUTE','LIVREE','ANNULEE'],o.status),o.id desc limit 200"""
        );
    }

    /** Suite d'une commande : paiement reçu, prête, annulée, remboursée. */
    @PostMapping("/orders/{id}/{action}")
    @Transactional
    void act(@PathVariable long id, @PathVariable String action) {
        var o = orders.lock(id);
        switch (action) {
            case "paid" -> {
                if ("LIVRAISON".equals(o.get("payment_method"))) throw ApiError.conflict("Cette commande se paie à la livraison");
                orders.paid(id);
            }
            case "ready" -> {
                Orders.expect(o, "NOUVELLE");
                if (
                    !"LIVRAISON".equals(o.get("payment_method")) && !"PAYE".equals(o.get("payment_status"))
                ) throw ApiError.conflict("Validez d'abord le paiement");
                db.run("update orders set status='PRETE',ready_at=now() where id=?", id);
                audit.log("COMMANDE PRÊTE", Db.s(o, "code"), null);
            }
            case "cancel" -> orders.cancel(id);
            case "refunded" -> {
                if (!"REMBOURSER".equals(o.get("payment_status"))) throw ApiError.conflict(
                    "Cette commande a déjà changé d'état. Actualisez la page."
                );
                db.run("update orders set payment_status='REMBOURSE' where id=?", id);
                // Seul un paiement réellement encaissé ressort de la caisse.
                if (db.num("select count(*) from ledger where ref=? and direction='IN'", o.get("code")) > 0) db.run(
                    "insert into ledger(direction,category,label,amount,method,ref,user_id) values ('OUT','REMBOURSEMENT',?,?,?,?,?)",
                    "Commande " + o.get("code"),
                    o.get("total"),
                    "MOBILE".equals(o.get("payment_method")) ? "MOBILE" : "VIREMENT",
                    o.get("code"),
                    Me.get().id()
                );
                audit.log("REMBOURSEMENT", Db.s(o, "code"), o.get("total") + " FCFA");
            }
            default -> throw ApiError.notFound();
        }
    }
}
