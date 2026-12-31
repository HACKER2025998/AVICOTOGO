package tg.avicotogo.shop;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.core.*;
import tg.avicotogo.farm.Stock;

/** Ce que tout visiteur peut voir. */
@RestController
@RequestMapping("/api/public")
public class PublicController {

    private final Db db;
    private final AppProps props;

    PublicController(Db db, AppProps props) {
        this.db = db;
        this.props = props;
    }

    /** Réglages publics du site. Les numéros de paiement n'y sont pas. */
    @GetMapping("/config")
    Map<String, Object> config() {
        var o = new HashMap<String, Object>();
        for (var s : db.list(
            "select key,value from settings where key in ('farm_name','farm_phone','farm_email','farm_address','farm_lat','farm_lng','delivery_base','delivery_per_km','delivery_max_km')"
        ))
            o.put(Db.s(s, "key"), s.get("value"));
        o.put("mobile", db.num("select count(*) from settings where key in ('mobile_yas','mobile_moov') and value<>''") > 0);
        o.put("bank", db.num("select count(*) from settings where key='bank_iban' and value<>''") > 0);
        o.put("google", props.googleClientId() == null ? "" : props.googleClientId());
        o.put("demo", props.demo());
        return o;
    }

    /** Produits en vente avec le stock réellement disponible. */
    @GetMapping("/products")
    List<Map<String, Object>> products() {
        return db.list(
            "select p.id,p.name,p.description,p.category,p.unit,p.price,p.photo," +
                Stock.AVAILABLE +
                " available from products p where p.active order by p.sort,p.name"
        );
    }

    /** Photo d'un produit envoyée par l'administrateur. */
    @GetMapping("/files/{id}")
    ResponseEntity<byte[]> file(@PathVariable UUID id) {
        var f = db.one("select mime,data from files where id=?", id);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(Db.s(f, "mime")))
            .cacheControl(CacheControl.maxAge(java.time.Duration.ofDays(365)).cachePublic().immutable())
            .body((byte[]) f.get("data"));
    }
}
