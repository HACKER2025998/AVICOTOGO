package tg.avicotogo.farm;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.core.*;

/** Alimentation : programmes par chambre, exécutés à l'heure par le distributeur, ou servis à la main. */
@RestController
@RequestMapping("/api/farm/feeding")
public class Feeding {

    record Plan(
        @NotNull Long roomId,
        @NotNull Long itemId,
        @NotNull LocalTime at,
        @NotNull @DecimalMin("0.1") @DecimalMax("100000") BigDecimal qty,
        boolean automatic
    ) {}

    record Serve(@NotNull Long roomId, @NotNull Long itemId, @NotNull @DecimalMin("0.1") @DecimalMax("100000") BigDecimal qty) {}

    private final Db db;
    private final Stock stock;
    private final Audit audit;
    private final Alerts alerts;
    private final AppProps props;
    private final TransactionTemplate tx;

    Feeding(Db db, Stock stock, Audit audit, Alerts alerts, AppProps props, TransactionTemplate tx) {
        this.db = db;
        this.stock = stock;
        this.audit = audit;
        this.alerts = alerts;
        this.props = props;
        this.tx = tx;
    }

    /** Programmes, derniers repas et quantités des sept derniers jours. */
    @GetMapping
    Map<String, Object> all() {
        return Map.of(
            "plans",
            db.list(
                "select f.*,r.name room,i.name item,i.unit,i.qty stock,exists(select 1 from devices d where d.room_id=r.id and d.kind='FEEDER' and d.active) feeder from feed_plans f join rooms r on r.id=f.room_id join items i on i.id=f.item_id order by f.at_time,r.name"
            ),
            "runs",
            db.list(
                "select x.id,x.qty,x.status,x.automatic,x.at,r.name room,i.name item,i.unit,u.name user_name from feed_runs x join rooms r on r.id=x.room_id join items i on i.id=x.item_id left join users u on u.id=x.user_id order by x.at desc limit 60"
            ),
            "days",
            db.list(
                "select d::date \"day\",coalesce(sum(x.qty),0) qty from generate_series(current_date-6,current_date,'1 day') d left join feed_runs x on x.at::date=d::date and x.status<>'STOCK_VIDE' group by d order by d"
            )
        );
    }

    /** Refuse de servir autre chose qu'un aliment (un vaccin, par exemple). */
    private void feedItem(long item) {
        if (!"ALIMENT".equals(db.one("select category from items where id=?", item).get("category"))) throw ApiError.bad(
            "Choisissez un aliment"
        );
    }

    /** Le distributeur de la chambre, ou null si on y nourrit à la main. */
    private Map<String, Object> feeder(long room) {
        return db
            .first("select id,simulated from devices where room_id=? and kind='FEEDER' and active limit 1", room)
            .orElse(null);
    }

    /** Programme un repas quotidien. */
    @PostMapping
    void add(@Valid @RequestBody Plan b) {
        feedItem(b.itemId);
        if (b.automatic && feeder(b.roomId) == null) throw ApiError.bad("Cette chambre n'a pas de distributeur automatique");
        db.run(
            "insert into feed_plans(room_id,item_id,at_time,qty,automatic) values (?,?,?,?,?)",
            b.roomId,
            b.itemId,
            b.at,
            b.qty,
            b.automatic
        );
        audit.log("PROGRAMME ALIMENTATION", "chambre " + b.roomId, b.at + " · " + b.qty);
    }

    /** Met un repas en pause ou le relance. */
    @PostMapping("/{id}/toggle")
    void toggle(@PathVariable long id) {
        db.run("update feed_plans set active=not active where id=?", id);
        audit.log("PROGRAMME ALIMENTATION", "programme " + id, "activé ou coupé");
    }

    /** Supprime un repas programmé. */
    @DeleteMapping("/{id}")
    void delete(@PathVariable long id) {
        db.run("delete from feed_plans where id=?", id);
        audit.log("SUPPRESSION", "programme " + id, null);
    }

    /** Sert un repas tout de suite. */
    @PostMapping("/serve")
    void serve(@Valid @RequestBody Serve b) {
        feedItem(b.itemId);
        tx.executeWithoutResult(t -> distribute(null, b.roomId, b.itemId, b.qty, false, Me.get().id()));
        audit.log("ALIMENTATION", "chambre " + b.roomId, b.qty + " servis");
    }

    /** Sort l'aliment du stock, puis commande le distributeur s'il y en a un. "SERVI" n'est écrit que sur confirmation. */
    private void distribute(Long plan, long room, long item, BigDecimal qty, boolean automatic, Long user) {
        stock.out(item, qty, "Alimentation", null, user);
        var f = feeder(room);
        long run = db.insert(
            "insert into feed_runs(plan_id,room_id,item_id,qty,status,automatic,user_id) values (?,?,?,?,?,?,?) returning id",
            plan,
            room,
            item,
            qty,
            f == null ? "SERVI" : "ENVOYE",
            automatic,
            user
        );
        if (f != null) db.run(
            "insert into device_commands(device_id,command,payload,user_id) values (?,'FEED',?,?)",
            f.get("id"),
            run + ":" + qty.toPlainString(),
            user
        );
    }

    /**
     * Toutes les 20 secondes : lance les repas dont l'heure est passée depuis moins de deux heures.
     * « last_run » garantit un seul service par jour, même après un redémarrage.
     */
    @Scheduled(fixedDelay = 20_000, initialDelay = 15_000)
    void run() {
        var now = LocalTime.now(props.zone());
        for (var p : db.list(
            "select * from feed_plans where active and automatic and at_time<=? and at_time>? and (last_run is null or last_run<current_date)",
            now,
            now.minusHours(2).isAfter(now) ? LocalTime.MIN : now.minusHours(2)
        )) {
            long id = Db.l(p, "id"),
                room = Db.l(p, "room_id"),
                item = Db.l(p, "item_id");
            if (
                db.run(
                    "update feed_plans set last_run=current_date where id=? and (last_run is null or last_run<current_date)",
                    id
                ) == 0
            ) continue;
            var qty = (BigDecimal) p.get("qty");
            try {
                tx.executeWithoutResult(t -> distribute(id, room, item, qty, true, null));
            } catch (ApiError e) {
                db.run(
                    "insert into feed_runs(plan_id,room_id,item_id,qty,status,automatic) values (?,?,?,?,'STOCK_VIDE',true)",
                    id,
                    room,
                    item,
                    qty
                );
                alerts.open(
                    "feed:" + id + ":" + java.time.LocalDate.now(props.zone()),
                    "CRITICAL",
                    "Repas non distribué",
                    e.getMessage(),
                    room
                );
            } catch (Exception e) {
                LoggerFactory.getLogger(Feeding.class).error("Alimentation", e);
            }
        }
    }
}
