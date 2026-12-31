package tg.avicotogo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@ConfigurationPropertiesScan
public class AvicotogoApplication {

    /** Point d'entrée : Spring crée la base (Flyway), les contrôleurs et les tâches planifiées. */
    public static void main(String[] args) {
        SpringApplication.run(AvicotogoApplication.class, args);
    }
}
