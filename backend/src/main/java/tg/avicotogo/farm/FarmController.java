package tg.avicotogo.farm;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.core.*;

@RestController
@RequestMapping("/api/farm")
public class FarmController {

    record Batch(
        @NotBlank @Size(max = 40) String code,
        @NotNull Long speciesId,
        @NotNull Long roomId,
        @NotNull LocalDate arrivedOn,
        @Min(1) @Max(1_000_000) int count,
        @Size(max = 120) String source,
        @PositiveOrZero long unitCost
    ) {}

    record Event(
        @NotNull @Pattern(regexp = "ARRIVEE|NAISSANCE|MORT|MALADE|GUERI|SORTIE|VACCIN") String kind,
        @Min(1) @Max(1_000_000) int qty,
        @Size(max = 300) String note
    ) {}

    record Eggs(
        @NotNull Long roomId,
        @NotNull Long itemId,
        @PositiveOrZero @Max(1_000_000) int good,
        @PositiveOrZero @Max(1_000_000) int broken
    ) {}

    record Task(
        @NotBlank @Size(max = 120) String title,
        @NotNull @Pattern(regexp = "ALIMENTATION|SOIN|NETTOYAGE|CULTURE|RECOLTE|AUTRE") String kind,
        @NotNull LocalDate dueOn,
        LocalTime dueTime,
        @NotNull @DecimalMin("0.5") @DecimalMax("24") BigDecimal hours,
        Long roomId,
        Long parcelId,
        Long assigneeId
    ) {}

    record CropEvent(
        @NotNull @Pattern(regexp = "SEMIS|ENGRAIS|TRAITEMENT|IRRIGATION|DESHERBAGE|OBSERVATION|RECOLTE") String kind,
        @Min(0) @Max(100) Integer score,
        @PositiveOrZero BigDecimal qty,
        Long itemId,
        @Size(max = 300) String note
    ) {}

    record Soil(
        @Min(0) @Max(100) int n,
        @Min(0) @Max(100) int p,
        @Min(0) @Max(100) int k,
        @Min(0) @Max(100) int ph,
        @Min(0) @Max(100) int om,
        @Min(0) @Max(100) int moisture,
        @NotNull @Pattern(regexp = "PREPARATION|SEMIS|CROISSANCE|FLORAISON|MATURITE|RECOLTE") String stage
    ) {}

    private final Db db;
    private final Stock stock;
    private final Audit audit;

    FarmController(Db db, Stock stock, Audit audit) {
        this.db = db;
        this.stock = stock;
        this.audit = audit;
    }

    /** Tout l'écran d'accueil de la ferme en un seul appel. */
    @GetMapping("/overview")
    Map<String, Object> overview() {
        var o = new LinkedHashMap<String, Object>();
        o.put(
            "species",
            db.list(
                """
                select s.id,s.name,s.family,s.icon,coalesce(sum(b.count),0) count,coalesce(sum(b.sick),0) sick,
                  (select coalesce(sum(e.qty),0) from batch_events e join batches x on x.id=e.batch_id where x.species_id=s.id and e.kind='MORT' and e.at>=date_trunc('month',now())) deaths
                from species s left join batches b on b.species_id=s.id and b.active group by s.id order by s.id"""
            )
        );
        o.put(
            "eggs",
            db.list(
                """
                select d::date "day",coalesce(sum(c.good),0) good,coalesce(sum(c.broken),0) broken from generate_series(current_date-13,current_date,'1 day') d
                left join egg_collections c on c.collected_on=d::date group by d order by d"""
            )
        );
        o.put(
            "deaths",
            db.list(
                """
                select d::date "day",coalesce(sum(e.qty),0) n from generate_series(current_date-29,current_date,'1 day') d
                left join batch_events e on e.kind='MORT' and e.at::date=d::date group by d order by d"""
            )
        );
        o.put("alerts", alerts());
        o.put("low", db.list("select id,name,qty,min_qty,unit from items where qty<=min_qty order by name"));
        o.put(
            "tasks",
            db.one(
                "select count(*) total,count(done_at) done from tasks where due_on between date_trunc('week',current_date)::date and date_trunc('week',current_date)::date+6"
            )
        );
        o.put(
            "climate",
            db.list(
                """
                select date_trunc('hour',at) at,round(avg(temp),1) temp,round(avg(hum),1) hum from readings where at>now()-interval '24 hours' group by 1 order by 1"""
            )
        );
        return o;
    }

    /** Alertes encore ouvertes. */
    @GetMapping("/alerts")
    List<Map<String, Object>> alerts() {
        return db.list(
            "select a.id,a.level,a.title,a.detail,a.at,r.name room from alerts a left join rooms r on r.id=a.room_id where a.resolved_at is null order by a.level,a.at desc"
        );
    }

    /** Marque une alerte comme traitée. Si le problème continue, elle reviendra. */
    @PostMapping("/alerts/{id}/resolve")
    void resolve(@PathVariable long id) {
        db.run("update alerts set resolved_at=now(),resolved_by=? where id=? and resolved_at is null", Me.get().id(), id);
        audit.log("ALERTE TRAITÉE", "alerte " + id, null);
    }

    /** Espèces élevées, pour les menus. */
    @GetMapping("/species")
    List<Map<String, Object>> species() {
        return db.list("select * from species order by id");
    }

    // --- Chambres ---
    @GetMapping("/rooms")
    List<Map<String, Object>> rooms() {
        return db.list(
            """
            select r.*,s.name species,s.icon,coalesce(b.count,0) count,coalesce(b.sick,0) sick,x.temp,x.hum,x.nh3,x.at,
              x.at is not null and x.at>now()-interval '10 minutes' live, exists(select 1 from devices d where d.room_id=r.id and d.kind='FEEDER' and d.active) feeder,
              coalesce(x.simulated,false) simulated
            from rooms r left join species s on s.id=r.species_id
            left join lateral (select sum(count) count,sum(sick) sick from batches where room_id=r.id and active) b on true
            left join lateral (select q.temp,q.hum,q.nh3,q.at,d.simulated from readings q join devices d on d.id=q.device_id where q.room_id=r.id order by q.at desc limit 1) x on true
            order by r.name"""
        );
    }

    /** Courbes d'une chambre. Les mesures sont regroupées pour rester légères sur téléphone. */
    @GetMapping("/rooms/{id}/readings")
    List<Map<String, Object>> readings(@PathVariable long id, @RequestParam(defaultValue = "24") int hours) {
        int h = Math.clamp(hours, 1, 720);
        return db.list(
            """
            select to_timestamp(floor(extract(epoch from at)/?)*?) at,round(avg(temp),1) temp,round(avg(hum),1) hum,round(avg(nh3),1) nh3
            from readings where room_id=? and at>now()-make_interval(hours=>?) group by 1 order by 1""",
            h * 75.0,
            h * 75.0,
            id,
            h
        );
    }

    // --- Lots d'animaux ---
    @GetMapping("/batches")
    List<Map<String, Object>> batches() {
        return db.list(
            """
            select b.*,s.name species,s.icon,r.name room,(select coalesce(sum(qty),0) from batch_events where batch_id=b.id and kind='MORT') deaths
            from batches b join species s on s.id=b.species_id left join rooms r on r.id=b.room_id where b.active order by s.id,b.arrived_on desc"""
        );
    }

    /** Dernières déclarations, pour un lot ou pour toute la ferme. */
    @GetMapping("/events")
    List<Map<String, Object>> events(@RequestParam(required = false) Long batch) {
        return db.list(
            """
            select e.id,e.kind,e.qty,e.note,e.at,b.code,s.name species,coalesce(u.name,'Automatique') user_name from batch_events e join batches b on b.id=e.batch_id
            join species s on s.id=b.species_id left join users u on u.id=e.user_id where cast(? as bigint) is null or e.batch_id=? order by e.at desc,e.id desc limit 100""",
            batch,
            batch
        );
    }

    /** Ajoute un lot d'animaux et note son arrivée. */
    @PostMapping("/batches")
    @Transactional
    void addBatch(@Valid @RequestBody Batch b) {
        if (b.arrivedOn.isAfter(LocalDate.now())) throw ApiError.bad("La date d'arrivée est dans le futur");
        long id = db.insert(
            "insert into batches(code,species_id,room_id,arrived_on,source,initial_count,count,unit_cost) values (?,?,?,?,?,?,?,?) returning id",
            b.code.trim(),
            b.speciesId,
            b.roomId,
            b.arrivedOn,
            b.source,
            b.count,
            b.count,
            b.unitCost
        );
        db.run(
            "insert into batch_events(batch_id,kind,qty,note,user_id) values (?,'ARRIVEE',?,?,?)",
            id,
            b.count,
            b.source,
            Me.get().id()
        );
        audit.log("NOUVEAU LOT", b.code, b.count + " sujets");
    }

    /**
     * Déclaration sur un lot : mort, malade, guéri, naissance, arrivée, sortie, vaccin.
     * Le lot est verrouillé pendant le calcul, donc les nombres restent justes même à plusieurs.
     */
    @PostMapping("/batches/{id}/events")
    @Transactional
    void event(@PathVariable long id, @Valid @RequestBody Event b) {
        var x = db.one("select * from batches where id=? for update", id);
        long count = Db.l(x, "count"),
            sick = Db.l(x, "sick");
        switch (b.kind) {
            case "ARRIVEE", "NAISSANCE" -> count += b.qty;
            // Un décès est d'abord retiré des malades déclarés.
            case "MORT" -> {
                count -= b.qty;
                sick = Math.max(0, sick - b.qty);
            }
            case "MALADE" -> sick += b.qty;
            case "GUERI" -> sick -= b.qty;
            case "SORTIE" -> {
                count -= b.qty;
                sick = Math.min(sick, Math.max(count, 0));
            }
            default -> {
            }
        }
        if (count < 0) throw ApiError.bad("Ce lot n'a pas autant de sujets");
        if (sick < 0 || sick > count) throw ApiError.bad("Le nombre de malades ne correspond pas à ce lot");
        db.run("update batches set count=?,sick=? where id=?", count, sick, id);
        db.run(
            "insert into batch_events(batch_id,kind,qty,note,user_id) values (?,?,?,?,?)",
            id,
            b.kind,
            b.qty,
            b.note,
            Me.get().id()
        );
        audit.log("DÉCLARATION " + b.kind, Db.s(x, "code"), b.qty + (b.note == null || b.note.isBlank() ? "" : " · " + b.note));
    }

    /** Ramassage : les bons œufs entrent directement dans le stock, les cassés sont seulement comptés. */
    @PostMapping("/eggs")
    @Transactional
    void eggs(@Valid @RequestBody Eggs b) {
        if (b.good + b.broken == 0) throw ApiError.bad("La quantité doit être positive");
        if (!"OEUF".equals(db.one("select category from items where id=?", b.itemId).get("category"))) throw ApiError.bad(
            "Choisissez un stock d'œufs"
        );
        long me = Me.get().id();
        db.run(
            "insert into egg_collections(room_id,good,broken,item_id,user_id) values (?,?,?,?,?)",
            b.roomId,
            b.good,
            b.broken,
            b.itemId,
            me
        );
        if (b.good > 0) stock.in(b.itemId, BigDecimal.valueOf(b.good), "Ramassage", null, me);
        audit.log("RAMASSAGE ŒUFS", "chambre " + b.roomId, b.good + " bons, " + b.broken + " cassés");
    }

    // --- Planning ---
    @GetMapping("/tasks")
    List<Map<String, Object>> tasks(@RequestParam LocalDate from, @RequestParam LocalDate to) {
        return db.list(
            """
            select t.*,r.name room,p.name parcel,u.name assignee from tasks t left join rooms r on r.id=t.room_id left join parcels p on p.id=t.parcel_id left join users u on u.id=t.assignee_id
            where t.due_on between ? and ? order by t.due_on,t.due_time nulls last,t.id""",
            from,
            to
        );
    }

    /** Personnes à qui confier une tâche. */
    @GetMapping("/team")
    List<Map<String, Object>> team() {
        return db.list("select id,name,role from users where role not in ('CLIENT','DG') and active order by name");
    }

    /** Ajoute une tâche au planning. */
    @PostMapping("/tasks")
    void addTask(@Valid @RequestBody Task b) {
        db.run(
            "insert into tasks(title,kind,due_on,due_time,hours,room_id,parcel_id,assignee_id) values (?,?,?,?,?,?,?,?)",
            b.title,
            b.kind,
            b.dueOn,
            b.dueTime,
            b.hours,
            b.roomId,
            b.parcelId,
            b.assigneeId
        );
    }

    /** Coche ou décoche une tâche. */
    @PostMapping("/tasks/{id}/toggle")
    void toggle(@PathVariable long id) {
        db.run("update tasks set done_at=case when done_at is null then now() end where id=?", id);
    }

    /** Supprime une tâche. */
    @DeleteMapping("/tasks/{id}")
    void delTask(@PathVariable long id) {
        db.run("delete from tasks where id=?", id);
    }

    // --- Cultures ---
    @GetMapping("/parcels")
    List<Map<String, Object>> parcels() {
        return db.list(
            """
            select p.*,(select score from crop_events where parcel_id=p.id and score is not null order by at desc limit 1) score,
              (select coalesce(sum(qty),0) from crop_events where parcel_id=p.id and kind='RECOLTE') harvested from parcels p order by p.name"""
        );
    }

    /** Historique d'une parcelle. */
    @GetMapping("/parcels/{id}/events")
    List<Map<String, Object>> cropEvents(@PathVariable long id) {
        return db.list(
            "select e.id,e.kind,e.score,e.qty,e.note,e.at,coalesce(u.name,'Automatique') user_name from crop_events e left join users u on u.id=e.user_id where parcel_id=? order by at desc limit 80",
            id
        );
    }

    /** Action sur une parcelle. Une récolte entre directement dans le stock choisi. */
    @PostMapping("/parcels/{id}/events")
    @Transactional
    void cropEvent(@PathVariable long id, @Valid @RequestBody CropEvent b) {
        var p = db.one("select name from parcels where id=?", id);
        long me = Me.get().id();
        if (b.kind.equals("RECOLTE")) {
            if (b.itemId == null || b.qty == null || b.qty.signum() <= 0) throw ApiError.bad(
                "Indiquez la quantité récoltée et le stock de destination"
            );
            stock.in(b.itemId, b.qty, "Récolte", Db.s(p, "name"), me);
        }
        db.run(
            "insert into crop_events(parcel_id,kind,score,qty,note,user_id) values (?,?,?,?,?,?)",
            id,
            b.kind,
            b.score,
            b.qty,
            b.note,
            me
        );
        audit.log("CULTURE " + b.kind, Db.s(p, "name"), b.note);
    }

    /** Nouvelle analyse de sol, notée de 0 à 100. */
    @PutMapping("/parcels/{id}/soil")
    void soil(@PathVariable long id, @Valid @RequestBody Soil b) {
        db.run(
            "update parcels set n=?,p=?,k=?,ph=?,om=?,moisture=?,stage=? where id=?",
            b.n,
            b.p,
            b.k,
            b.ph,
            b.om,
            b.moisture,
            b.stage,
            id
        );
        audit.log("ANALYSE DE SOL", "parcelle " + id, b.stage);
    }
}
