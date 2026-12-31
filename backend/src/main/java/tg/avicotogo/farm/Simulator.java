package tg.avicotogo.farm;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalTime;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tg.avicotogo.core.*;

/** Mode démonstration : fait vivre les appareils marqués "simulated". N'existe pas quand DEMO=false. */
@Component
@ConditionalOnProperty(name = "app.demo", havingValue = "true")
public class Simulator {

    private static final double M = 1 / 111_320.0; // un mètre en degrés
    private final Db db;
    private final Devices devices;
    private final AppProps props;

    Simulator(Db db, Devices devices, AppProps props) {
        this.db = db;
        this.devices = devices;
        this.props = props;
    }

    /** Arrondi à une décimale. */
    private static BigDecimal dec(double v) {
        return BigDecimal.valueOf(v).setScale(1, RoundingMode.HALF_UP);
    }

    /** Toutes les 30 secondes : une température qui suit l'heure du jour. */
    @Scheduled(fixedDelay = 30_000, initialDelay = 20_000)
    void sensors() {
        double h = LocalTime.now(props.zone()).toSecondOfDay() / 3600.0,
            day = Math.sin(((h - 9) / 24) * 2 * Math.PI);
        for (var d : db.list(
            "select d.*,(r.temp_min+r.temp_max)/2 mid from devices d join rooms r on r.id=d.room_id where d.kind='SENSOR' and d.simulated and d.active"
        )) {
            var rnd = ThreadLocalRandom.current();
            double hot = Db.l(d, "id") % 4 == 0 ? 3.4 : 0; // une chambre chauffe, pour montrer une alerte
            db.run("update devices set last_seen=now() where id=?", d.get("id"));
            devices.record(
                d,
                dec(Db.d(d, "mid") + day * 2.6 + hot + rnd.nextDouble(-.4, .4)),
                dec(63 - day * 9 + rnd.nextDouble(-1.5, 1.5)),
                dec(7 + rnd.nextDouble(-2, 3))
            );
        }
    }

    /** Toutes les 2 secondes : confirme les repas et fait avancer le drone. */
    @Scheduled(fixedDelay = 2_000, initialDelay = 20_000)
    void actuators() {
        for (var c : db.list(
            "select c.id,c.device_id from device_commands c join devices d on d.id=c.device_id where d.simulated and d.kind='FEEDER' and c.taken_at is null and c.created_at<now()-interval '4 seconds'"
        )) {
            db.run("update device_commands set taken_at=now() where id=?", c.get("id"));
            devices.ack(Db.l(c, "device_id"), Db.l(c, "id"));
        }
        for (var d : db.list(
            "select d.*,extract(epoch from now()-flight_started) t,(select value::float from settings where key='farm_lat') hlat,(select value::float from settings where key='farm_lng') hlng from devices d where kind='DRONE' and simulated and active"
        ))
            fly(d);
    }

    /** Un pas de vol : décollage, balayage des parcelles, retour quand la batterie est basse. */
    private void fly(java.util.Map<String, Object> d) {
        String state = Db.s(d, "state");
        double bat = Db.d(d, "battery"),
            alt = Db.d(d, "alt"),
            hlat = Db.d(d, "hlat"),
            hlng = Db.d(d, "hlng"),
            lat = d.get("lat") == null ? hlat : Db.d(d, "lat"),
            lng = d.get("lng") == null ? hlng : Db.d(d, "lng"),
            speed = 0;
        switch (state) {
            case "IDLE" -> {
                alt = 0;
                bat = Math.min(100, bat + .4);
            }
            case "STARTING" -> {
                alt += 6;
                if (alt >= 40) state = "FLYING";
            }
            case "FLYING" -> {
                // Balayage en bandes au-dessus des parcelles, 8 m/s.
                double dist = Db.d(d, "t") * 8,
                    w = 320,
                    lane = 45,
                    cycle = w + lane;
                int n = (int) (dist / cycle) % 8;
                double x = Math.min(dist % cycle, w),
                    y = n * lane + Math.max(0, (dist % cycle) - w);
                double tlat = hlat + (60 + y) * M,
                    tlng = hlng + ((n % 2 == 0 ? x : w - x) - w / 2) * M,
                    k = Math.min(1, 24 / Math.max(24, Math.hypot(tlat - lat, tlng - lng) / M));
                lat += (tlat - lat) * k;
                lng += (tlng - lng) * k;
                speed = 8;
                bat -= .12;
                alt = 40 + Math.sin(dist / 60) * 1.5;
                if (bat <= 20) state = "LANDING";
            }
            default -> {
                double r = Math.hypot(hlat - lat, hlng - lng) / M;
                if (r > 5) {
                    double k = Math.min(1, 24 / r);
                    lat += (hlat - lat) * k;
                    lng += (hlng - lng) * k;
                    speed = 12;
                } else {
                    alt -= 6;
                    if (alt <= 0) {
                        alt = 0;
                        state = "IDLE";
                    }
                }
            }
        }
        db.run(
            "update devices set last_seen=now(),battery=?,alt=?,lat=?,lng=?,speed=?,state=?,flight_started=case when ?='IDLE' then null else flight_started end where id=? and state=?",
            dec(bat),
            dec(alt),
            lat,
            lng,
            dec(speed),
            state,
            state,
            d.get("id"),
            d.get("state")
        );
    }
}
