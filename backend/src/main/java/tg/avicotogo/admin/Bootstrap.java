package tg.avicotogo.admin;

import java.nio.charset.StandardCharsets;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import tg.avicotogo.core.*;

/** Premier démarrage : compte administrateur, et données de démonstration si DEMO=true. */
@Component
public class Bootstrap implements ApplicationRunner {

    private final Db db;
    private final AppProps props;
    private final PasswordEncoder encoder;

    Bootstrap(Db db, AppProps props, PasswordEncoder encoder) {
        this.db = db;
        this.props = props;
        this.encoder = encoder;
    }

    /** Exécuté à chaque démarrage. En usage réel (DEMO=false), les comptes de test sont coupés. */
    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (props.secret().length() < 32 || props.media().key().length() < 24) throw new IllegalStateException(
            "APP_SECRET ou MEDIA_KEY trop court : lancez ./start.sh"
        );
        if (!props.demo()) {
            db.run("delete from sessions where user_id in (select id from users where demo)");
            db.run("update users set active=false where demo");
            admin();
            return;
        }
        LoggerFactory.getLogger(Bootstrap.class).warn(
            "MODE DÉMONSTRATION : comptes de test actifs et codes affichés à l'écran. Mettez DEMO=false avant d'ouvrir au public."
        );
        if (props.demoPassword() == null || props.demoPassword().length() < 10) throw new IllegalStateException(
            "DEMO_PASSWORD trop court : lancez ./start.sh"
        );
        if (db.num("select count(*) from users") == 0 && db.num("select count(*) from rooms") == 0) db.script(
            new ClassPathResource("db/demo.sql").getContentAsString(StandardCharsets.UTF_8)
        );
        db.run(
            "update users set active=true,password_hash=case when role<>'CLIENT' then ? end where demo",
            encoder.encode(props.demoPassword())
        );
        admin();
    }

    /** Crée le compte ADMIN_EMAIL s'il n'existe pas encore. Ne change jamais un mot de passe existant. */
    private void admin() {
        String email = props.adminEmail(),
            pw = props.adminPassword();
        if (email != null && !email.isBlank() && pw != null && pw.length() >= 10) db.run(
            "insert into users(email,name,role,password_hash) values (?,'Administrateur','ADMIN',?) on conflict (email) do nothing",
            email.trim().toLowerCase(),
            encoder.encode(pw)
        );
    }
}
