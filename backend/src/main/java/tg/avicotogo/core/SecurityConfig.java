package tg.avicotogo.core;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Droits par rôle, vérifiés ici et non dans l'interface.
 * Le DG (DG) n'a que des lectures : toute écriture lui est refusée, sauf son propre profil.
 */
@Configuration
public class SecurityConfig {

    public static final String COOKIE = "avico_session";
    private static final String[] FARM_READ = { "ADMIN", "DG", "AGRONOMIST" },
        FARM_WRITE = { "ADMIN", "AGRONOMIST" };
    private static final String[] MONEY_READ = { "ADMIN", "DG", "ACCOUNTANT" },
        MONEY_WRITE = { "ADMIN", "ACCOUNTANT" };

    /** BCrypt, volontairement lent : un vol de la base ne donne pas les mots de passe. */
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    /** Pas de compte par défaut de Spring : les connexions passent par AuthController. */
    @Bean
    UserDetailsService noDefaultUser() {
        return name -> {
            throw new UsernameNotFoundException(name);
        };
    }

    /** La table des droits. Elle se lit de haut en bas : la première règle qui correspond gagne. */
    @Bean
    SecurityFilterChain chain(HttpSecurity http, Sessions sessions) throws Exception {
        http
            .csrf(c -> c.disable()) // remplacé par l'en-tête exigé dans SessionFilter + cookie SameSite
            .httpBasic(c -> c.disable())
            .formLogin(c -> c.disable())
            .logout(c -> c.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .addFilterBefore(new SessionFilter(sessions), UsernamePasswordAuthenticationFilter.class)
            .exceptionHandling(x ->
                x
                    .authenticationEntryPoint((q, r, e) -> deny(r, 401, "Connectez-vous pour continuer"))
                    .accessDeniedHandler((q, r, e) -> deny(r, 403, "Votre rôle ne permet pas cette action"))
            )
            .authorizeHttpRequests(a ->
                a
                    .requestMatchers("/actuator/health", "/api/public/**", "/api/auth/**", "/api/iot/**")
                    .permitAll()
                    .requestMatchers("/api/me/**")
                    .authenticated()
                    .requestMatchers(HttpMethod.GET, "/api/admin/presence", "/api/admin/audit")
                    .hasAnyRole("ADMIN", "DG")
                    .requestMatchers("/api/admin/**")
                    .hasRole("ADMIN")
                    .requestMatchers(HttpMethod.GET, "/api/farm/**", "/api/media/**")
                    .hasAnyRole(FARM_READ)
                    .requestMatchers("/api/farm/**")
                    .hasAnyRole(FARM_WRITE)
                    .requestMatchers(HttpMethod.GET, "/api/stock/**")
                    .hasAnyRole("ADMIN", "DG", "AGRONOMIST", "ACCOUNTANT")
                    .requestMatchers("/api/stock/**")
                    .hasAnyRole("ADMIN", "AGRONOMIST", "ACCOUNTANT")
                    .requestMatchers(HttpMethod.GET, "/api/finance/**")
                    .hasAnyRole(MONEY_READ)
                    .requestMatchers("/api/finance/**")
                    .hasAnyRole(MONEY_WRITE)
                    .requestMatchers("/api/delivery/**")
                    .hasAnyRole("DRIVER", "ADMIN")
                    .requestMatchers("/api/orders/**")
                    .hasAnyRole("CLIENT", "ADMIN")
                    .anyRequest()
                    .denyAll()
            );
        return http.build();
    }

    /** Refus au même format JSON que les autres erreurs. */
    static void deny(HttpServletResponse r, int status, String message) throws IOException {
        r.setStatus(status);
        r.setContentType("application/json;charset=UTF-8");
        r.getWriter().write("{\"error\":\"" + message + "\"}");
    }

    /** Lit le cookie de session et refuse les écritures sans l'en-tête X-Avico (protection CSRF). */
    static class SessionFilter extends OncePerRequestFilter {

        private final Sessions sessions;

        SessionFilter(Sessions sessions) {
            this.sessions = sessions;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest q, HttpServletResponse r, FilterChain chain)
            throws ServletException, IOException
        {
            boolean read = "GET".equals(q.getMethod()) || "HEAD".equals(q.getMethod());
            if (!read && !q.getRequestURI().startsWith("/api/iot/") && q.getHeader("X-Avico") == null) {
                deny(r, 403, "Demande refusée");
                return;
            }
            if (q.getCookies() != null) for (var c : q.getCookies())
                if (COOKIE.equals(c.getName())) sessions
                    .find(c.getValue())
                    .ifPresent(me ->
                        SecurityContextHolder.getContext().setAuthentication(
                            new UsernamePasswordAuthenticationToken(
                                me,
                                null,
                                List.of(new SimpleGrantedAuthority("ROLE_" + me.role()))
                            )
                        )
                    );
            chain.doFilter(q, r);
        }
    }
}
