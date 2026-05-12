# Roomly Backend

Microservices-based backend for the **Roomly** household management application. Built with Go, gRPC for inter-service communication, and a Gin-based REST API gateway for client consumption.

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────┐
│                      Clients (REST)                      │
│                    http://localhost:8080                 │
└──────────────────────┬───────────────────────────────────┘
                       │
                       ▼
              ┌────────────────┐
              │  API Gateway   │  Gin + JWT Auth Middleware
              │    :8080       │
              └──┬──────┬──────┘
        gRPC     │      │      │    gRPC
       ┌─────────┘      │      └──────────┐
       ▼                ▼                  ▼
┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│  Household   │ │    Chore     │ │   Finance    │
│   Service    │ │   Service    │ │   Service    │
│   :50052     │ │   :50053     │ │   :50054     │
└──────┬───────┘ └──────┬───────┘ └──────┬───────┘
       │                │                │
       └────────────────┼────────────────┘
                        ▼
               ┌────────────────┐
               │   PostgreSQL   │
               │    :5432       │
               └────────────────┘
```

The system follows a **microservices architecture** with four deployable units:

| Service              | Port    | Protocol | Responsibility                                      |
|----------------------|---------|----------|------------------------------------------------------|
| **API Gateway**      | `8080`  | REST     | Authentication, routing, request translation          |
| **Household Service**| `50052` | gRPC     | Users, households, membership, invitations            |
| **Chore Service**    | `50053` | gRPC     | Chore CRUD, scheduling, availability, completion      |
| **Finance Service**  | `50054` | gRPC     | Expenses, balances, debt tracking, settlements        |

---

## Project Structure

```
backend/
├── cmd/                              # Service entrypoints
│   ├── api-gateway/
│   │   ├── main.go                   # REST gateway (Gin router + gRPC clients)
│   │   └── Dockerfile
│   ├── household-service/
│   │   ├── main.go                   # gRPC server for household domain
│   │   └── Dockerfile
│   ├── chore-service/
│   │   ├── main.go                   # gRPC server for chore domain
│   │   └── Dockerfile
│   └── finance-service/
│       ├── main.go                   # gRPC server for finance domain
│       └── Dockerfile
├── internal/                         # Private application code
│   ├── gateway/
│   │   ├── handlers/                 # REST handler functions (translate HTTP ↔ gRPC)
│   │   └── middleware/               # JWT auth & household membership middleware
│   ├── household/
│   │   ├── models.go                 # GORM models (User, Household)
│   │   ├── repository.go            # Database access layer
│   │   └── server.go                # gRPC server implementation
│   ├── chore/                        # Hexagonal architecture
│   │   ├── adapters/
│   │   │   ├── db/                   # Database adapter (GORM)
│   │   │   └── grpc/                 # gRPC adapter (server implementation)
│   │   ├── application/core/         # Business logic
│   │   └── ports/                    # Port interfaces
│   └── finance/                      # Hexagonal architecture
│       ├── adapters/
│       │   ├── db/                   # Database adapter (GORM)
│       │   └── grpc/                 # gRPC adapter (server implementation)
│       ├── application/core/         # Business logic
│       └── ports/                    # Port interfaces
├── pkg/                              # Shared public packages
│   └── auth/                         # JWT generation & validation
├── proto/                            # Protobuf definitions & generated code
│   ├── household/v1/
│   │   └── household.proto
│   ├── chore/v1/
│   │   └── chore.proto
│   └── finance/v1/
│       └── finance.proto
├── scripts/
│   ├── frontend/                     # Barebones test frontend
│   ├── test_sprint1_backend.sh       # Sprint 1 integration test script
│   └── test_sprint2_backend.sh       # Sprint 2 integration test script
├── docker-compose.yml                # Full stack orchestration
├── Makefile                          # Build & run targets
├── go.mod
└── go.sum
```

> **Note:** The `chore` and `finance` services follow **Hexagonal Architecture** (ports & adapters), while `household` uses a simpler layered approach.

---

## Prerequisites

| Tool          | Version    | Purpose                        |
|---------------|------------|--------------------------------|
| **Go**        | ≥ 1.26     | Build & run services           |
| **Docker**    | ≥ 20.x     | Containerized deployment       |
| **Docker Compose** | ≥ 2.x | Multi-container orchestration  |
| **protoc**    | ≥ 3.x     | Protobuf code generation       |
| **protoc-gen-go** | latest | Go protobuf plugin            |
| **protoc-gen-go-grpc** | latest | Go gRPC plugin          |

### Installing Protobuf Plugins

```bash
go install google.golang.org/protobuf/cmd/protoc-gen-go@latest
go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest
```

Ensure `$GOPATH/bin` is in your `$PATH`.

---

## Getting Started

### 1. Clone & Install Dependencies

```bash
cd backend
go mod download
```

### 2. Start with Docker Compose (recommended)

This spins up **PostgreSQL + all four services**:

```bash
make run
```

The API will be available at `http://localhost:8080/api/v1`.

To stop everything:

```bash
make kill
```

### 3. Run Services Individually (for development)

First, start PostgreSQL separately (or via Docker Compose's `db` service):

```bash
docker compose up -d db
```

Then run each service in its own terminal:

```bash
# Terminal 1 — Household Service
make run-household

# Terminal 2 — Chore Service
make run-chore

# Terminal 3 — Finance Service
make run-finance

# Terminal 4 — API Gateway
make run-gateway
```

---

## Makefile Targets

| Target           | Command                  | Description                                      |
|------------------|--------------------------|--------------------------------------------------|
| `make generate`  | `protoc ...`             | Regenerate Go code from `.proto` files            |
| `make build`     | `docker compose build`   | Build all Docker images                           |
| `make run`       | `docker compose up -d`   | Start all services in background                  |
| `make kill`      | `docker compose down`    | Stop and remove all containers                    |
| `make run-gateway`    | `go run cmd/api-gateway/main.go`    | Run API gateway locally        |
| `make run-household`  | `go run cmd/household-service/main.go` | Run household service locally |
| `make run-chore`      | `go run cmd/chore-service/main.go`     | Run chore service locally     |
| `make run-finance`    | `go run cmd/finance-service/main.go`   | Run finance service locally   |
| `make run-frontend`   | `python3 -m http.server ...` | Serve test frontend on `:3000`            |
| `make test`      | `go test ./... -v -cover`| Run all tests with coverage                       |

---

## Testing

Run the full test suite:

```bash
make test
```

This runs unit tests across all packages with verbose output and coverage reporting.

### Test Coverage by Package

| Package                             | Coverage |
|-------------------------------------|----------|
| `internal/finance/application/core/api` | ~94%     |
| `internal/gateway/handlers`         | ~83%     |
| `pkg/auth`                          | ~92%     |
| `internal/gateway/middleware`       | ~42%     |
| `internal/household`               | ~23%     |

### Integration Test Scripts

For end-to-end testing against running services:

```bash
# Sprint 1 endpoints
bash scripts/test_sprint1_backend.sh

# Sprint 2 endpoints
bash scripts/test_sprint2_backend.sh
```

> These scripts require all services to be running (`make run`).

---

## API Reference

Base URL: `http://localhost:8080/api/v1`

### Authentication

All protected routes require a `Bearer` token in the `Authorization` header:

```
Authorization: Bearer <jwt_token>
```

Tokens are obtained from the `/login` endpoint.

### Public Endpoints

| Method | Path         | Description            |
|--------|-------------|------------------------|
| POST   | `/register` | Create a new account   |
| POST   | `/login`    | Authenticate & get JWT |

### Protected Endpoints

| Method | Path                                                      | Description                     |
|--------|-----------------------------------------------------------|---------------------------------|
| PUT    | `/account`                                                | Update account profile          |
| POST   | `/households`                                             | Create a new household          |

### Household-Scoped Endpoints

All routes under `/households/:household_id` require the authenticated user to be a member of the household.

| Method | Path                                                  | Description                     |
|--------|-------------------------------------------------------|---------------------------------|
| GET    | `/households/:household_id`                           | Get household details & members |
| POST   | `/households/:household_id/invite`                    | Invite a user by email          |
| PUT    | `/households/:household_id/config`                    | Update household configuration  |
| POST   | `/households/:household_id/chores`                    | Create a new chore              |
| GET    | `/households/:household_id/chores`                    | List all household chores       |
| GET    | `/households/:household_id/chores/schedule?week=`     | Get chore schedule for a week   |
| POST   | `/households/:household_id/chores/availability`       | Set user availability           |
| POST   | `/households/:household_id/chores/assignments/:id/complete` | Mark a chore as completed |
| POST   | `/households/:household_id/expenses`                  | Log an expense                  |
| GET    | `/households/:household_id/expenses/balances`         | Get household balance sheet     |
| GET    | `/households/:household_id/expenses/debts`            | Get user's debts                |
| POST   | `/households/:household_id/expenses/settle`           | Settle a debt                   |

---

## Environment Variables

| Variable         | Default            | Used By         | Description                        |
|------------------|--------------------|-----------------|------------------------------------|
| `DB_HOST`        | `localhost`        | All services    | PostgreSQL host                    |
| `HOUSEHOLD_HOST` | `localhost:50052`  | API Gateway     | Household service gRPC address     |
| `CHORE_HOST`     | `localhost:50053`  | API Gateway     | Chore service gRPC address         |
| `FINANCE_HOST`   | `localhost:50054`  | API Gateway     | Finance service gRPC address       |
| `JWT_SECRET`     | *(hardcoded)*      | Auth package    | Secret key for JWT signing         |

### Database Configuration

Default DSN used by all services:

```
host=<DB_HOST> user=roomly password=roomly_password dbname=roomly port=5432 sslmode=disable TimeZone=UTC
```

---

## Protobuf Code Generation

After modifying any `.proto` file, regenerate the Go bindings:

```bash
make generate
```

Proto files are organized by service under `proto/<service>/v1/`:

- `proto/household/v1/household.proto` — User & household management RPCs
- `proto/chore/v1/chore.proto` — Chore scheduling & assignment RPCs
- `proto/finance/v1/finance.proto` — Expense tracking & debt RPCs

---

## Docker

Each service has a multi-stage Dockerfile in its `cmd/` directory. The build stage compiles a static Go binary, and the runtime stage uses `alpine:latest` for a minimal image.

### Build All Images

```bash
make build
```

### Run Full Stack

```bash
make run        # Start all containers (detached)
make kill       # Stop all containers
```

### Service Dependencies

```
api-gateway → household-service, chore-service, finance-service
household-service → db (PostgreSQL)
chore-service → db (PostgreSQL)
finance-service → db (PostgreSQL)
```

The database container includes a health check — services wait for PostgreSQL to be ready before starting.
