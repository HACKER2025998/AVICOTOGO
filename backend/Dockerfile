# Étape 1 : compiler. Le cache évite de retélécharger les bibliothèques à chaque fois.
FROM maven:3-eclipse-temurin-25 AS build
WORKDIR /src
COPY pom.xml .
COPY src src
RUN --mount=type=cache,target=/root/.m2 mvn -q -B package -DskipTests && java -Djarmode=tools -jar target/avicotogo-1.0.0.jar extract --layers --launcher --destination out

# Étape 2 : l'image finale, sans outils de compilation et sans droits administrateur.
FROM eclipse-temurin:25-jre-alpine
RUN adduser -D -H app
WORKDIR /app
COPY --from=build /src/out/dependencies/ ./
COPY --from=build /src/out/spring-boot-loader/ ./
COPY --from=build /src/out/application/ ./
USER app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=60 -Djava.awt.headless=true"
EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=3s --start-period=60s --retries=20 CMD wget -qO- http://127.0.0.1:8080/actuator/health || exit 1
ENTRYPOINT ["java","org.springframework.boot.loader.launch.JarLauncher"]
