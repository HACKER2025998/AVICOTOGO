package tg.avicotogo.farm;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.core.*;

@RestController
@RequestMapping("/api/stock")
public class StockController {

    record Move(
        @NotNull Long itemId,
        @NotNull @Pattern(regexp = "IN|OUT") String direction,
        @NotNull @DecimalMin("0.01") @DecimalMax("9999999") BigDecimal qty,
        @NotBlank @Size(max = 120) String reason
    ) {}

    record Item(
        @NotBlank @Size(max = 80) String name,
        @NotBlank @Pattern(regexp = "ALIMENT|OEUF|RECOLTE|SANTE|INTRANT|MATERIEL") String category,
        @NotBlank @Size(max = 20) String unit,
        @NotNull @PositiveOrZero BigDecimal minQty,
        @PositiveOrZero long unitCost
    ) {}

    private final Db db;
    private final Stock stock;
    private final Audit audit;

    StockController(Db db, Stock stock, Audit audit) {
        this.db = db;
        this.stock = stock;
        this.audit = audit;
    }

    /** Inventaire, avec le signal « bas » sous le minimum. */
    @GetMapping
    List<Map<String, Object>> items() {
        return db.list("select *, qty<=min_qty low from items order by category,name");
    }

    /** Nouvel article, à zéro : la quantité vient ensuite par une entrée. */
    @PostMapping
    void create(@Valid @RequestBody Item b) {
        db.run(
            "insert into items(name,category,unit,min_qty,unit_cost) values (?,?,?,?,?)",
            b.name,
            b.category,
            b.unit,
            b.minQty,
            b.unitCost
        );
        audit.log("CRÉATION", "stock", b.name);
    }

    /** Dernières entrées et sorties. */
    @GetMapping("/movements")
    List<Map<String, Object>> movements(@RequestParam(required = false) Long item) {
        return db.list(
            """
            select m.id,m.direction,m.qty,m.balance,m.reason,m.ref,m.at,i.name item,i.unit,coalesce(u.name,'Automatique') user_name from movements m join items i on i.id=m.item_id
            left join users u on u.id=m.user_id where cast(? as bigint) is null or m.item_id=? order by m.at desc,m.id desc limit 200""",
            item,
            item
        );
    }

    /** Entrée ou sortie à la main, avec un motif obligatoire. */
    @PostMapping("/movements")
    void move(@Valid @RequestBody Move b) {
        long me = Me.get().id();
        if (b.direction.equals("IN")) stock.in(b.itemId, b.qty, b.reason, null, me);
        else stock.out(b.itemId, b.qty, b.reason, null, me);
        audit.log(b.direction.equals("IN") ? "ENTRÉE STOCK" : "SORTIE STOCK", "article " + b.itemId, b.qty + " · " + b.reason);
    }
}
