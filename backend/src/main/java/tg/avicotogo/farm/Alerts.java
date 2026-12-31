package tg.avicotogo.farm;

import java.math.BigDecimal;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tg.avicotogo.core.Db;

/** Une seule alerte ouverte par problème, refermée d'elle-même quand tout revient à la normale. */
@Component
public class Alerts {

    private final Db db;

    public Alerts(Db db) {
        this.db = db;
    }

    /** Ouvre une alerte. La clé évite les doublons : un même problème ne crée qu'une alerte à la fois. */
    public void open(String key, String level, String title, String detail, Long room) {
        db.run(
            "insert into alerts(key,level,title,detail,room_id) values (?,?,?,?,?) on conflict (key) where resolved_at is null do update set detail=excluded.detail,level=excluded.level",
            key,
            level,
            title,
            detail,
            room
        );
    }

    /** Le problème a disparu : l'alerte se ferme toute seule. */
    public void close(String key) {
        db.run("update alerts set resolved_at=now() where key=? and resolved_at is null", key);
    }

    /** Compare une mesure aux limites de la chambre. */
    public void climate(long room, BigDecimal temp, BigDecimal hum, BigDecimal nh3) {
        var r = db.one("select name,temp_min,temp_max,hum_min,hum_max from rooms where id=?", room);
        BigDecimal lo = (BigDecimal) r.get("temp_min"),
            hi = (BigDecimal) r.get("temp_max");
        if (temp.compareTo(lo) < 0 || temp.compareTo(hi) > 0) {
            boolean critical = temp.subtract(hi).doubleValue() >= 3 || lo.subtract(temp).doubleValue() >= 3;
            open(
                "temp:" + room,
                critical ? "CRITICAL" : "WARNING",
                temp.compareTo(hi) > 0 ? "Température trop haute" : "Température trop basse",
                temp + " °C (" + lo + " – " + hi + " °C)",
                room
            );
        } else close("temp:" + room);
        if (hum != null) {
            BigDecimal a = (BigDecimal) r.get("hum_min"),
                b = (BigDecimal) r.get("hum_max");
            if (hum.compareTo(a) < 0 || hum.compareTo(b) > 0) open(
                "hum:" + room,
                "WARNING",
                "Humidité hors limites",
                hum + " % (" + a + " – " + b + " %)",
                room
            );
            else close("hum:" + room);
        }
        if (nh3 != null) if (nh3.doubleValue() > 20) open(
            "nh3:" + room,
            "CRITICAL",
            "Ammoniac élevé",
            nh3 + " ppm (max 20)",
            room
        );
        else close("nh3:" + room);
    }

    /** Chaque minute : stocks bas et capteurs qui ne parlent plus depuis 10 minutes. */
    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    void watch() {
        for (var i : db.list("select id,name,qty,min_qty,unit from items where min_qty>0 and qty<=min_qty"))
            open(
                "stock:" + i.get("id"),
                "WARNING",
                "Stock bas",
                i.get("name") + " : " + ((BigDecimal) i.get("qty")).stripTrailingZeros().toPlainString() + " " + i.get("unit"),
                null
            );
        db.run(
            "update alerts a set resolved_at=now() where resolved_at is null and key like 'stock:%' and not exists(select 1 from items i where a.key='stock:'||i.id and i.min_qty>0 and i.qty<=i.min_qty)"
        );
        for (var d : db.list(
            "select id,name,room_id from devices where kind='SENSOR' and active and last_seen<now()-interval '10 minutes'"
        ))
            open("off:" + d.get("id"), "WARNING", "Capteur muet", d.get("name").toString(), (Long) d.get("room_id"));
        db.run(
            "update alerts a set resolved_at=now() where resolved_at is null and key like 'off:%' and not exists(select 1 from devices d where a.key='off:'||d.id and d.active and d.last_seen<now()-interval '10 minutes')"
        );
    }
}
