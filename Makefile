dev:
	npm run dev
up:
	docker compose up --build
down:
	docker compose down
test:
	mvn -B verify
