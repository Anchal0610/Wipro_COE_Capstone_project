# Workflow diagrams

The [system diagram](../architecture/system-architecture.md) shows deployment boundaries and the [database diagram](../architecture/database-design.md) shows owned relationships.

## User and administrator

```mermaid
flowchart LR
  E[Employee] --> R[Register and sign in]
  E --> C[Search and enroll]
  E --> L[Complete lessons and assessment]
  E --> D[Download certificate]
  A[Administrator] --> M[Manage users and categories]
  A --> P[Draft and publish courses]
  A --> I[Review enrollments and publish announcements]
```

## Session lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Auth Service
  participant DB as Auth database
  B->>A: Email and password
  A->>DB: Read account and store refresh-token hash
  A-->>B: Bearer JWT and HttpOnly refresh cookie
  B->>A: Refresh cookie and session header
  A->>DB: Delete valid hash and insert replacement
  A-->>B: New bearer JWT and replacement cookie
```

## Certificate generation

```mermaid
sequenceDiagram
  participant Learner
  participant Enrollment
  participant Course
  participant Storage
  Learner->>Enrollment: Submit assessment
  Enrollment->>Course: Grade selected answers
  Course-->>Enrollment: Score and pass status
  Enrollment->>Enrollment: Store attempt and issue eligible certificate
  Learner->>Enrollment: Download PDF
  Enrollment->>Storage: Save PDF under learner ownership
  Enrollment-->>Learner: PDF attachment
```

## File upload

```mermaid
sequenceDiagram
  participant Browser
  participant Gateway
  participant Storage
  participant ObjectStore
  Browser->>Gateway: Bearer JWT and file bytes
  Gateway->>Storage: Authorized request
  Storage->>Storage: Validate size, signature and content type
  Storage->>ObjectStore: Put private object with owner-scoped key
  Storage-->>Browser: Opaque file key and metadata
```

## Real-time delivery

```mermaid
sequenceDiagram
  participant Enrollment
  participant Postgres
  participant SocketIO
  participant Redis
  participant Browser
  Enrollment->>Postgres: Commit enrollment and outbox event
  Enrollment->>SocketIO: Publish internal event with shared token
  SocketIO->>Postgres: Insert notification by unique event ID
  SocketIO->>Redis: Fan out through Socket.IO adapter
  Redis-->>Browser: Event on authenticated user room
  Browser->>SocketIO: Mark notification read
```
