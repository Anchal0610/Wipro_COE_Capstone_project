# syntax=docker/dockerfile:1
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
ENV MAVEN_OPTS="-Xmx384m -XX:+UseSerialGC"
COPY pom.xml .
COPY backend/enrollment-service/pom.xml backend/enrollment-service/pom.xml
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -Dmaven.artifact.threads=2 -Dmaven.wagon.http.retryHandler.count=5 -f backend/enrollment-service/pom.xml dependency:go-offline
COPY backend/enrollment-service/src backend/enrollment-service/src
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -f backend/enrollment-service/pom.xml package -DskipTests
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --uid 10001 appuser
COPY --from=build /app/backend/enrollment-service/target/enrollment-service-0.1.0-SNAPSHOT.jar app.jar
USER 10001
EXPOSE 8083
ENTRYPOINT ["java","-jar","app.jar"]
