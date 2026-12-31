package tg.avicotogo.core;

import java.time.ZoneId;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("app")
public record AppProps(
    boolean demo,
    String demoPassword,
    String adminEmail,
    String adminPassword,
    boolean cookieSecure,
    String googleClientId,
    String mailFrom,
    String smtpHost,
    String secret,
    ZoneId zone,
    Media media
) {
    public record Media(String hls, String api, String key) {}

    /** Vrai si un serveur d'e-mails est configuré. */
    public boolean hasMail() {
        return smtpHost != null && !smtpHost.isBlank();
    }
}
