package tg.avicotogo.core;

/** Erreur métier : le message est affiché tel quel à l'utilisateur. */
public class ApiError extends RuntimeException {

    public final int status;

    public ApiError(int status, String message) {
        super(message);
        this.status = status;
    }

    /** 400 : la demande est mal remplie. */
    public static ApiError bad(String m) {
        return new ApiError(400, m);
    }

    /** 409 : la demande est correcte, mais l'état a changé entre-temps. */
    public static ApiError conflict(String m) {
        return new ApiError(409, m);
    }

    /** 404 : n'existe pas, ou n'appartient pas à cette personne. On ne dit pas lequel des deux. */
    public static ApiError notFound() {
        return new ApiError(404, "Introuvable");
    }
}
