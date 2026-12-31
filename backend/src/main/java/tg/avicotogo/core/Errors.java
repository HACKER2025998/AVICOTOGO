package tg.avicotogo.core;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice
public class Errors {

    private static final Logger log = LoggerFactory.getLogger(Errors.class);

    /** Toutes les erreurs ont la même forme : { "error": "phrase claire" }. */
    private static ResponseEntity<Map<String, Object>> body(int status, String message) {
        return ResponseEntity.status(status).body(Map.of("error", message));
    }

    /** Erreurs prévues par le code. */
    @ExceptionHandler
    ResponseEntity<?> api(ApiError e) {
        return body(e.status, e.getMessage());
    }

    /** Champ manquant ou hors limites. */
    @ExceptionHandler
    ResponseEntity<?> invalid(MethodArgumentNotValidException e) {
        var field = e.getBindingResult().getFieldError();
        return ResponseEntity.badRequest().body(
            Map.of("error", "Vérifiez les champs du formulaire", "field", field == null ? "" : field.getField())
        );
    }

    /** JSON illisible ou paramètre du mauvais type. */
    @ExceptionHandler({ HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class })
    ResponseEntity<?> unreadable(Exception e) {
        return body(400, "Vérifiez les champs du formulaire");
    }

    /** Règle de la base non respectée : doublon, ou ligne encore utilisée ailleurs. */
    @ExceptionHandler
    ResponseEntity<?> integrity(DataIntegrityViolationException e) {
        String m = String.valueOf(e.getMostSpecificCause().getMessage());
        if (m.contains("duplicate key")) return body(409, "Cet élément existe déjà");
        if (m.contains("foreign key")) return body(409, "Cet élément est encore utilisé ailleurs");
        return body(400, "Vérifiez les champs du formulaire");
    }

    /** Imprévu : le détail va dans les journaux du serveur, jamais à l'écran. */
    @ExceptionHandler
    ResponseEntity<?> other(Exception e) {
        if (e instanceof ErrorResponse r) return body(r.getStatusCode().value(), "Demande impossible");
        log.error("Erreur inattendue", e);
        return body(500, "Une erreur est survenue. Réessayez.");
    }
}
