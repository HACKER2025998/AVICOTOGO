package tg.avicotogo.core;

import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Limite le nombre d'essais par clé (e-mail, adresse IP) sur une fenêtre glissante simple. */
@Component
public class RateLimit {

    private record Window(long until, int count) {}

    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();

    /** Compte un essai ; au-delà de max essais dans la fenêtre, la requête est refusée (429). */
    public void check(String key, int max, int seconds) {
        long now = System.currentTimeMillis();
        var w = windows.compute(key, (k, old) ->
            old == null || old.until < now ? new Window(now + seconds * 1000L, 1) : new Window(old.until, old.count + 1)
        );
        if (w.count > max) throw new ApiError(429, "Trop d'essais. Patientez quelques minutes.");
    }

    /** Oublie les fenêtres terminées pour ne pas remplir la mémoire. */
    @Scheduled(fixedDelay = 300_000)
    void clean() {
        long now = System.currentTimeMillis();
        windows.values().removeIf(w -> w.until < now);
    }
}
