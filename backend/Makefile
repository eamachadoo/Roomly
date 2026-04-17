.PHONY: generate run-gateway run-household run kill run-frontend

generate:
	protoc --go_out=. --go_opt=paths=source_relative \
	       --go-grpc_out=. --go-grpc_opt=paths=source_relative \
	       proto/household/v1/household.proto

run-gateway:
	go run cmd/api-gateway/main.go

run-household:
	go run cmd/household-service/main.go

run-frontend:
	@echo "Starting barebones frontend on http://localhost:3000"
	python3 -m http.server 3000 --directory scripts/frontend

run:
	@echo "Starting Database..."
	docker compose up -d
	@echo "Starting Household Service (background)..."
	$(MAKE) run-household &
	@sleep 2
	@echo "Starting API Gateway (background)..."
	$(MAKE) run-gateway &
	@echo "All services running! Use 'make kill' to terminate them."

kill:
	@echo "Stopping Database..."
	docker compose stop
	@echo "Searching and destroying leaked Go services..."
	-lsof -ti :50052 | xargs kill -9 2>/dev/null || true
	-lsof -ti :8080 | xargs kill -9 2>/dev/null || true
	@echo "Cleanup complete."
