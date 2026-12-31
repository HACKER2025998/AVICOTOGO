package tg.avicotogo.farm;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;
import tg.avicotogo.core.*;
import tools.jackson.databind.json.JsonMapper;

/** Vidéo des caméras et du drone. Le serveur vidéo reste interne : chaque segment passe par la session de l'utilisateur. */
@RestController
public class Media {

    private final Db db;
    private final AppProps props;
    private final JsonMapper json;
    private final String auth;
    private final HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(3))
        .followRedirects(HttpClient.Redirect.NEVER)
        .build();

    Media(Db db, AppProps props, JsonMapper json) {
        this.db = db;
        this.props = props;
        this.json = json;
        this.auth =
            "Basic " + Base64.getEncoder().encodeToString(("avicotogo:" + props.media().key()).getBytes(StandardCharsets.UTF_8));
    }

    /** Relaie un morceau de vidéo, après contrôle du rôle. */
    @GetMapping("/api/media/{id}/{file:[A-Za-z0-9_.-]+}")
    ResponseEntity<byte[]> stream(@PathVariable long id, @PathVariable String file, HttpServletRequest q) {
        String path = Db.s(
            db.one("select stream_path from devices where id=? and active and kind in ('CAMERA','DRONE')", id),
            "stream_path"
        );
        if (path == null) throw ApiError.notFound();
        String query = q.getQueryString();
        if (query != null && !query.matches("[A-Za-z0-9_=&.%-]*")) throw ApiError.bad("Demande impossible");
        // Sans cookie, le serveur vidéo suit la lecture par un paramètre "session" dans l'adresse.
        if (file.equals("index.m3u8")) query = "cookieCheck=1";
        try {
            var r = http.send(
                HttpRequest.newBuilder(
                    URI.create(props.media().hls() + "/" + path + "/" + file + (query == null ? "" : "?" + query))
                )
                    .header("Authorization", auth)
                    .timeout(Duration.ofSeconds(15))
                    .build(),
                HttpResponse.BodyHandlers.ofByteArray()
            );
            if (r.statusCode() != 200) throw new ApiError(404, "Pas de signal");
            return ResponseEntity.ok()
                .header("Content-Type", r.headers().firstValue("Content-Type").orElse("application/octet-stream"))
                .header("Cache-Control", "no-store")
                .body(r.body());
        } catch (java.io.IOException e) {
            throw new ApiError(404, "Pas de signal");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiError(503, "Pas de signal");
        }
    }

    /** Une adresse RTSP saisie par l'administrateur est branchée toute seule sur le serveur vidéo. */
    @Scheduled(fixedDelay = 30_000, initialDelay = 10_000)
    void sync() {
        for (var d : db.list(
            "select stream_path,source_url from devices where kind in ('CAMERA','DRONE') and active and stream_path is not null and source_url is not null and source_url<>''"
        )) {
            String path = Db.s(d, "stream_path"),
                source = Db.s(d, "source_url");
            if (!path.matches("[a-z0-9-]+") || !source.matches("(?i)rtsps?://.+")) continue;
            try {
                var cur = call("GET", "/v3/config/paths/get/" + path, null);
                String conf = json.writeValueAsString(Map.of("source", source, "sourceOnDemand", true));
                if (cur.statusCode() == 404) call("POST", "/v3/config/paths/add/" + path, conf);
                else if (cur.statusCode() == 200 && !source.equals(json.readTree(cur.body()).path("source").asString())) call(
                    "PATCH",
                    "/v3/config/paths/patch/" + path,
                    conf
                );
            } catch (Exception e) {
                LoggerFactory.getLogger(Media.class).warn("Serveur vidéo injoignable");
                return;
            }
        }
    }

    /** Appel à l'API interne du serveur vidéo. */
    private HttpResponse<String> call(String method, String uri, String body) throws Exception {
        return http.send(
            HttpRequest.newBuilder(URI.create(props.media().api() + uri))
                .header("Authorization", auth)
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(5))
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
    }
}
