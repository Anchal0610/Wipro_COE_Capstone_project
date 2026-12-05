FROM maven:3.9-eclipse-temurin-21 AS build
 WORKDIR /app
 COPY pom.xml .
 COPY backend backend
 RUN mvn -B -pl backend/api-gateway -am package -DskipTests
 FROM eclipse-temurin:21-jre
 WORKDIR /app
 RUN useradd --system --uid 10001 appuser
 COPY --from=build /app/backend/api-gateway/target/api-gateway-0.1.0-SNAPSHOT.jar app.jar
 USER 10001
 EXPOSE 8080
 ENTRYPOINT ["java","-jar","app.jar"]
