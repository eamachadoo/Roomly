.PHONY: generate run-gateway run-household run kill run-frontend

BACKEND_DIR = backend
FRONTEND_DIR = frontend

generate:
	@echo "Generating Go code from Proto..."
	protoc --proto_path=. \
		   --go_out=$(BACKEND_DIR) --go_opt=paths=source_relative \
	       --go-grpc_out=$(BACKEND_DIR) --go-grpc_opt=paths=source_relative \
	       proto/household/v1/household.proto

run-gateway:
	cd $(BACKEND_DIR) && go run cmd/api-gateway/main.go

run-household:
	cd $(BACKEND_DIR) && go run cmd/household-service/main.go

run-frontend:
	@echo "Starting Roomly Expo Development Server..."
	cd $(FRONTEND_DIR) && npx expo start

run:
	@echo "Starting Database..."
	docker compose up -d
	@echo "Starting Household Service (background)..."
	$(MAKE) run-household &
	@sleep 2
	@echo "Starting API Gateway (background)..."
	$(MAKE) run-gateway &
	@sleep 2
	@echo "Starting Expo Frontend..."
	$(MAKE) run-frontend
	@echo "All services running! Use 'make kill' to terminate them."

kill:
	@echo "Stopping Database..."
	docker compose stop
	@echo "Searching and destroying leaked Go services..."
	-lsof -ti :50052 | xargs kill -9 2>/dev/null || true
	-lsof -ti :8080 | xargs kill -9 2>/dev/null || true
	@echo "Cleanup complete."
