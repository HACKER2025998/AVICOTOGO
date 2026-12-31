package tg.avicotogo.core;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

@Component
public class Mailer {

    private static final Logger log = LoggerFactory.getLogger(Mailer.class);
    private final ObjectProvider<JavaMailSender> sender;
    private final AppProps props;

    public Mailer(ObjectProvider<JavaMailSender> sender, AppProps props) {
        this.sender = sender;
        this.props = props;
    }

    /** Envoie le code de connexion dans la langue de la personne. */
    public void code(String to, String code, String lang) {
        boolean fr = !"en".equals(lang);
        send(
            to,
            (fr ? "Votre code AVICOTOGO : " : "Your AVICOTOGO code: ") + code,
            """
            <div style="font-family:Arial,sans-serif;max-width:460px;margin:auto;padding:28px;background:#f4f6ee;border-radius:20px;color:#1d2a14">
            <h2 style="margin:0 0 12px">AVICOTOGO</h2><p>%s</p>
            <p style="font-size:34px;font-weight:700;letter-spacing:8px;margin:18px 0">%s</p><p style="color:#5d6a54;font-size:14px">%s</p></div>""".formatted(
                fr ? "Voici votre code de connexion :" : "Here is your sign-in code:",
                code,
                fr
                    ? "Il est valable 10 minutes. Ne le donnez à personne, même à une personne de la ferme."
                    : "It is valid for 10 minutes. Never share it with anyone."
            )
        );
    }

    /** Envoi en arrière-plan : une panne du serveur d'e-mails ne bloque pas le site. */
    private void send(String to, String subject, String html) {
        if (!props.hasMail()) return;
        Thread.startVirtualThread(() -> {
            try {
                var s = sender.getObject();
                var m = s.createMimeMessage();
                var h = new MimeMessageHelper(m, "UTF-8");
                h.setFrom(props.mailFrom(), "AVICOTOGO");
                h.setTo(to);
                h.setSubject(subject);
                h.setText(html, true);
                s.send(m);
            } catch (Exception e) {
                log.warn("E-mail non envoyé : {}", e.getClass().getSimpleName());
            }
        });
    }
}
