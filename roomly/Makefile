.PHONY: run

build:
	$(MAKE) -C backend build

run:
	$(MAKE) build
	$(MAKE) -C backend run
	@./backend/scripts/seed_demo.sh
	$(MAKE) -C frontend run

kill:
	@echo "Stopping all services (frontend and backend)..."
	docker compose -f backend/docker-compose.yml down
