.PHONY: generate run-gateway run-household run kill run-frontend build test

generate:
	protoc --go_out=. --go_opt=paths=source_relative \
	       --go-grpc_out=. --go-grpc_opt=paths=source_relative \
	       proto/household/v1/household.proto
	protoc --go_out=. --go_opt=paths=source_relative \
	       --go-grpc_out=. --go-grpc_opt=paths=source_relative \
	       proto/chore/v1/chore.proto
	protoc --go_out=. --go_opt=paths=source_relative \
	       --go-grpc_out=. --go-grpc_opt=paths=source_relative \
	       proto/finance/v1/finance.proto
	protoc --go_out=. --go_opt=paths=source_relative \
	       --go-grpc_out=. --go-grpc_opt=paths=source_relative \
	       proto/notification/v1/notification.proto

build:
	docker compose build

run-gateway:
	go run cmd/api-gateway/main.go

run-household:
	go run cmd/household-service/main.go

run-chore:
	go run cmd/chore-service/main.go

run-finance:
	go run cmd/finance-service/main.go

run-frontend:
	@echo "Starting barebones frontend on http://localhost:3000"
	python3 -m http.server 3000 --directory scripts/frontend

run:
	@echo "Starting all services via Docker Compose..."
	docker compose up -d --build
	@echo "All services running! Use 'make kill' to terminate them."

kill:
	@echo "Stopping all services..."
	docker compose down

test:
	@echo "Running all backend tests..."
	go test ./... -v -cover
