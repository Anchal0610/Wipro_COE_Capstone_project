dev:
	docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
up:
	docker compose up --build
down:
	docker compose down
test:
	mvn -B verify
