package tg.avicotogo.core;

import org.springframework.stereotype.Component;

/** Journal : qui a fait quoi. Aucune route ne permet de le modifier. */
@Component
public class Audit {

    private final Db db;

    public Audit(Db db) {
        this.db = db;
    }

    /** Inscrit une action de la personne connectée. */
    public void log(String action, String target, String detail) {
        log(Me.get(), action, target, detail);
    }

    /** Même chose quand la session n'est pas encore ouverte, à la connexion. */
    public void log(Me me, String action, String target, String detail) {
        db.run(
            "insert into audit(user_id,user_name,role,action,target,detail) values (?,?,?,?,?,?)",
            me == null ? null : me.id(),
            me == null ? "Système" : me.name(),
            me == null ? null : me.role(),
            action,
            target,
            detail
        );
    }
}
