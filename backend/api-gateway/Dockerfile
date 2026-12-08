# syntax=docker/dockerfile:1
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
ENV MAVEN_OPTS="-Xmx384m -XX:+UseSerialGC"
COPY pom.xml .
COPY backend/api-gateway/pom.xml backend/api-gateway/pom.xml
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -Dmaven.artifact.threads=2 -Dmaven.wagon.http.retryHandler.count=5 -f backend/api-gateway/pom.xml dependency:go-offline
COPY backend/api-gateway/src backend/api-gateway/src
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -f backend/api-gateway/pom.xml package -DskipTests
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --uid 10001 appuser
COPY --from=build /app/backend/api-gateway/target/api-gateway-0.1.0-SNAPSHOT.jar app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","app.jar"]
