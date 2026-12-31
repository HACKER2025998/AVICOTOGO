package tg.avicotogo.farm;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.core.*;

/** Équipements de la ferme. Les appareils s'annoncent avec leur propre clé (en-tête X-Device-Key). */
@RestController
public class Devices {

    record Reading(
        @NotNull @DecimalMin("-30") @DecimalMax("80") BigDecimal temp,
        @DecimalMin("0") @DecimalMax("100") BigDecimal hum,
        @DecimalMin("0") @DecimalMax("999") BigDecimal nh3
    ) {}

    record Telemetry(
        @NotNull @DecimalMin("0") @DecimalMax("100") BigDecimal battery,
        @NotNull @DecimalMin("-90") @DecimalMax("90") Double lat,
        @NotNull @DecimalMin("-180") @DecimalMax("180") Double lng,
        @NotNull @DecimalMin("-100") @DecimalMax("5000") BigDecimal alt,
        @NotNull @DecimalMin("0") @DecimalMax("200") BigDecimal speed
    ) {}

    record Ack(@NotNull Long id) {}

    private final Db db;
    private final Alerts alerts;
    private final Audit audit;
    private final RateLimit limit;

    Devices(Db db, Alerts alerts, Audit audit, RateLimit limit) {
        this.db = db;
        this.alerts = alerts;
        this.audit = audit;
        this.limit = limit;
    }

    private static final String PUBLIC =
        "d.id,d.name,d.kind,d.room_id,r.name room,d.simulated,d.state,d.last_seen,d.battery,d.lat,d.lng,d.alt,d.speed,d.flight_started,d.stream_path is not null has_stream,d.last_seen>now()-interval '10 minutes' online";

    /** Les appareils, filtrés par type (CAMERA, DRONE, SENSOR, FEEDER). Aucun secret n'est renvoyé. */
    @GetMapping("/api/farm/devices")
    List<Map<String, Object>> list(@RequestParam(required = false) String kind) {
        return db.list(
            "select " +
                PUBLIC +
                " from devices d left join rooms r on r.id=d.room_id where d.active and (cast(? as text) is null or d.kind=?) order by d.kind,d.name",
            kind,
            kind
        );
    }

    /** Ordre de décollage ou de retour. L'ordre est mis en file ; l'appareil vient le chercher. */
    @PostMapping("/api/farm/drones/{id}/{action}")
    void drone(@PathVariable long id, @PathVariable String action) {
        var d = db.one("select * from devices where id=? and kind='DRONE' and active", id);
        String state = Db.s(d, "state");
        switch (action) {
            case "start" -> {
                if (!state.equals("IDLE")) throw ApiError.conflict("Le drone est déjà en mission");
                if (d.get("battery") != null && Db.d(d, "battery") < 25) throw ApiError.conflict(
                    "Batterie trop faible pour décoller"
                );
                if (
                    !Boolean.TRUE.equals(d.get("simulated")) &&
                    !Boolean.TRUE.equals(
                        db
                            .one("select coalesce(last_seen>now()-interval '2 minutes',false) ok from devices where id=?", id)
                            .get("ok")
                    )
                ) throw ApiError.conflict("Le drone n'est pas connecté");
                db.run("update devices set state='STARTING',flight_started=now() where id=?", id);
                db.run("insert into device_commands(device_id,command,user_id) values (?,'START',?)", id, Me.get().id());
            }
            case "land" -> {
                if (state.equals("IDLE")) throw ApiError.conflict("Le drone est déjà au sol");
                db.run("update devices set state='LANDING' where id=?", id);
                db.run("insert into device_commands(device_id,command,user_id) values (?,'LAND',?)", id, Me.get().id());
            }
            default -> throw ApiError.notFound();
        }
        audit.log(action.equals("start") ? "DRONE DÉCOLLAGE" : "DRONE RETOUR", Db.s(d, "name"), null);
    }

    // --- Côté appareils ---
    private Map<String, Object> device(String key) {
        limit.check("dev:" + (key == null ? "" : Crypto.sha256(key)), 240, 60);
        return key == null
            ? deny()
            : db
                  .first("update devices set last_seen=now() where key_hash=? and active returning *", Crypto.sha256(key))
                  .orElseGet(Devices::deny);
    }

    /** Clé absente, fausse ou appareil désactivé. */
    private static Map<String, Object> deny() {
        throw new ApiError(401, "Clé d'appareil refusée");
    }

    /** Un capteur envoie température, humidité et ammoniac. */
    @PostMapping("/api/iot/readings")
    void reading(@RequestHeader(value = "X-Device-Key", required = false) String key, @Valid @RequestBody Reading b) {
        var d = device(key);
        if (!"SENSOR".equals(d.get("kind")) || d.get("room_id") == null) throw ApiError.bad(
            "Cet appareil n'est pas un capteur de chambre"
        );
        record(d, b.temp, b.hum, b.nh3);
    }

    /** Enregistre la mesure puis vérifie les limites. Sert aussi au simulateur. */
    void record(Map<String, Object> d, BigDecimal temp, BigDecimal hum, BigDecimal nh3) {
        long room = Db.l(d, "room_id");
        db.run("insert into readings(device_id,room_id,temp,hum,nh3) values (?,?,?,?,?)", d.get("id"), room, temp, hum, nh3);
        alerts.climate(room, temp, hum, nh3);
    }

    /** Le drone envoie sa position, son altitude et sa batterie. Son état se déduit de l'altitude. */
    @PostMapping("/api/iot/telemetry")
    void telemetry(@RequestHeader(value = "X-Device-Key", required = false) String key, @Valid @RequestBody Telemetry b) {
        var d = device(key);
        if (!"DRONE".equals(d.get("kind"))) throw ApiError.bad("Cet appareil n'est pas un drone");
        boolean flying = b.alt.doubleValue() > 1;
        String s = Db.s(d, "state"),
            next = flying ? (s.equals("LANDING") ? s : "FLYING") : s.equals("STARTING") ? s : "IDLE";
        db.run(
            "update devices set battery=?,lat=?,lng=?,alt=?,speed=?,state=?,flight_started=case when ?='IDLE' then null else coalesce(flight_started,now()) end where id=?",
            b.battery,
            b.lat,
            b.lng,
            b.alt,
            b.speed,
            next,
            next,
            d.get("id")
        );
    }

    /** L'appareil demande ses ordres. Chaque ordre n'est donné qu'une fois et périme après deux heures. */
    @GetMapping("/api/iot/commands")
    List<Map<String, Object>> commands(@RequestHeader(value = "X-Device-Key", required = false) String key) {
        return db.list(
            "update device_commands set taken_at=now() where device_id=? and taken_at is null and created_at>now()-interval '2 hours' returning id,command,payload,created_at",
            device(key).get("id")
        );
    }

    /** Le distributeur confirme que le repas est servi. */
    @PostMapping("/api/iot/ack")
    void ack(@RequestHeader(value = "X-Device-Key", required = false) String key, @Valid @RequestBody Ack b) {
        ack(Db.l(device(key), "id"), b.id);
    }

    /** Passe le repas à SERVI, seulement si cet appareil avait bien reçu l'ordre. */
    void ack(long device, long command) {
        var c = db.one("select command,payload from device_commands where id=? and device_id=?", command, device);
        if ("FEED".equals(c.get("command"))) db.run(
            "update feed_runs set status='SERVI' where id=? and status='ENVOYE'",
            Long.parseLong(Db.s(c, "payload").split(":")[0])
        );
    }
}
