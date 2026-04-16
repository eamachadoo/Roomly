# Roomly - Context and Implementation Guidelines

This document provides the full context, domain definition, project organization, and architectural guidelines for implementing **Roomly**. It is designed to act as the primary context file (`context.md`) for AI agents assisting in the development process.

## 1. Product Vision & Domain
**Roomly** is an academic startup developed in the context of LGP 2025/26. It targets students and young professionals sharing accommodation. 

* **Startup Mission:** To make the experience of shared living fair, frictionless, and stress-free by channeling household management into one intelligent platform that adapts to people's real lives.
* **Startup Vision:** A world where every shared home runs like a well-coordinated team.
* **Slogan:** "Where housemates become teammates."
* **The Problem:** Currently, housemates rely on fragmented tools—WhatsApp for chores, Excel/Splitwise for bills, and phone notes for groceries. This creates tension, frustration, and recurring conflicts.
* **The Solution:** Roomly is a shared living operating system that uniquely unites chores, expenses, and groceries into one platform.

### Minimum Viable Product (MVP) Scope
The MVP focuses on three core modules and uses a **rule-based allocation engine** instead of complex AI to ensure feasible delivery within the academic timeline.

1. **Smart Chore Distribution:** A rule-based allocation algorithm that distributes household chores fairly based on users' weekly availability, schedules, and task difficulty. It prevents bias towards efficient members and features a "Fairness Score".
2. **Expense Management:** An automated expense tracker where shared costs are logged, auto-split based on configured household rules, and synced with a live household balance. 
3. **Shared Grocery List:** A real-time shared list where requested items have their per-item costs auto-assigned to the requester and logged directly into the expenses module once purchased.

---

## 2. Project Organization & Sprints
The project is built by a multidisciplinary LGP team of 12 members. 

* **Team Coordination:** The team uses a hybrid coordination model where management work is freely organized around academic deliverables, while technical implementation is strictly structured into **4 Agile sprints of 15 days each**.
* **Key Roles:**
  * **Head Project Manager:** Margarida Silva
  * **CEO / Planning Manager:** Miguel Silva
  * **Planning / Docs / Marketing:** Diogo Costa
  * **Process & Support Managers:** Luna Cunha, Eduardo Cunha
  * **Head Technical Manager:** Eduardo Machado
  * **Implementation Managers:** Ricardo Ramos, Bruno Pereira
  * **Implementation & Architecture:** Tiago Ferreira
  * **Design & Test Managers:** Dinis Galvão, Tiago Teixeira, Yuka Sakai
* **Current Status:** The team has completed the "Review Phase" and is actively transitioning into the Build-Measure-Learn (BML) phase and the first technical sprint.

---

## 3. Target Architecture: gRPC Microservices in Go
Following the official architectural guidance ("gRPC Microservices in Go" by Hüseyin Babal), Roomly will be developed as a suite of cloud-native microservices. 

### 3.1. General Microservice Guidelines
* **Language & Framework:** Go (Golang) using gRPC and Protocol Buffers (Protobuf) for all interservice communication.
* **Domain Decomposition:** The application must be decomposed based on business capabilities (e.g., `ChoreService`, `ExpenseService`, `GroceryService`).
* **Data Consistency:** Because data state is spread across services, use the **Saga Pattern** (Choreography or Orchestrator-based) to maintain data consistency instead of standard monolithic distributed transactions.
* **Service Discovery & Deployment:** Services will be deployed inside a Kubernetes container runtime, utilizing Kubernetes' native service discovery and load balancing.

### 3.2. Hexagonal Architecture (Ports and Adapters)
Every microservice within Roomly must strictly adhere to Hexagonal Architecture to isolate the application core from external dependencies.

* **Application Core:** Contains the technology-agnostic business logic (Domain Models) and APIs (Core Functionalities). 
* **Ports:** Interfaces defining contracts for how the application interacts with external entities (e.g., `DBPort`, `PaymentPort`).
* **Adapters:** Concrete implementations of ports. For Roomly, this means gRPC adapters for handling incoming/outgoing remote procedures, and Database adapters (using GORM) for persistence.

#### Required Directory Structure per Microservice
When generating code for any Roomly microservice, use the following standard Go project layout (represented visually below):

    <service_name>/
    ├── cmd/
    │   └── main.go                             # Dependency injection and application entry point
    ├── config/                                 # Application configurations (12-factor env vars)
    ├── internal/
    │   ├── adapters/
    │   │   ├── db/
    │   │   │   └── db.go                       # GORM Database adapter concrete implementation
    │   │   └── grpc/
    │   │       ├── grpc.go                     # gRPC adapter handlers
    │   │       └── server.go                   # gRPC server setup
    │   ├── application/
    │   │   └── core/
    │   │       ├── api/
    │   │       │   └── api.go                  # Core application functionalities/use-cases
    │   │       └── domain/
    │   │           └── <domain_model>.go       # Business entities and logic
    │   └── ports/
    │       ├── api.go                          # Interface for the core API
    │       └── db.go                           # Interface for Database actions
    ├── go.mod
    └── Dockerfile

### 3.3. Interservice Communication (gRPC & Protobuf)
* **Protocol Buffers:** Define all message contracts (Requests/Responses) in `.proto` files using `proto3` syntax. Ensure both forward and backward compatibility (do not change field numbers; use the `reserved` keyword when deprecating fields).
* **Proto Repository:** Maintain a centralized schema for `.proto` files so that Go stubs can be generated and imported by different microservices.
* **Error Handling:** Do not return raw errors over gRPC. Always use the `google.golang.org/grpc/status` package to return structured errors with precise gRPC Status Codes (e.g., `InvalidArgument`, `NotFound`) and attach `ErrorDetails` (e.g., `BadRequest_FieldViolation`) for validation failures.

### 3.4. Resiliency & Observability
* **Resiliency Patterns:** To prevent cascading failures across the chore, expense, and grocery modules, implement:
  * **Timeouts/Deadlines:** Propagate `context.WithTimeout` across service boundaries.
  * **Retries:** Use `go-grpc-middleware/retry` to auto-retry on transient faults like `Unavailable` or `ResourceExhausted`.
  * **Circuit Breakers:** Implement `gobreaker` to fail-fast if a dependent service crashes.
* **Observability:** Instrument all microservices with **OpenTelemetry** for Go. 
  * Ensure Context metadata propagates **Trace IDs** across service boundaries (e.g., tracking a Grocery purchase translating into an Expense).
  * Centralize logging (e.g., ELK Stack) and inject trace/span IDs into structured JSON log outputs using `logrus`.

### 3.5. Persistence
* Use **GORM** as the Object Relational Mapper for database adapters.
* Leverage GORM's `gorm.Model` to auto-manage structural fields (`ID`, `CreatedAt`, `UpdatedAt`, `DeletedAt`) and gracefully map relationships between entities (like linking a `GroceryItem` to an `Expense` or `User`).