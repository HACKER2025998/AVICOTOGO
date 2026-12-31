package tg.avicotogo.core;

import org.springframework.security.core.context.SecurityContextHolder;

/** Personne connectée. */
public record Me(long id, String email, String name, String role, long sessionId) {
    /** Vrai si la personne a ce rôle. */
    public boolean is(String r) {
        return role.equals(r);
    }

    /** La personne connectée pour la requête en cours. */
    public static Me get() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Me me) return me;
        throw new ApiError(401, "Connectez-vous pour continuer");
    }
}
