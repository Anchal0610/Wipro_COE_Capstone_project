# System architecture

```mermaid
flowchart LR
  Browser --> Nginx
  Nginx --> Gateway
  Gateway --> Auth
  Gateway --> Course
  Gateway --> Enrollment
  Gateway --> SocketIO
  Gateway --> Storage
  Auth --> AuthDB[(auth_db)]
  Course --> CourseDB[(course_db)]
  Enrollment --> EnrollmentDB[(enrollment_db)]
  Course -->|Verify learner access| Enrollment
  Enrollment -->|Catalog, lessons, grading| Course
  Enrollment -->|Retry durable outbox| SocketIO
  SocketIO --> NotificationsDB[(notifications_db)]
  SocketIO --> Redis[(Redis)]
  Storage --> S3[(Private S3 bucket)]
```

The gateway and business services verify signatures, issuer and audience. Each service checks the roles or ownership required for its own data. The enrollment transaction locks by course ID in PostgreSQL so capacity checks remain correct under concurrency. Course state is a REST snapshot. A later capacity edit affects new joins and does not displace existing learners. Learner lesson completion, assessment scoring and notification outbox writes share Enrollment Service's transaction.

```mermaid
sequenceDiagram
  participant UI as React
  participant A as Auth
  participant E as Enrollment
  participant C as Course
  participant N as Notifications
  UI->>A: Login
  A-->>UI: Access JWT and HttpOnly cookie
  UI->>E: Enroll with access JWT
  E->>C: Request published course and capacity
  C-->>E: Current catalog snapshot
  E->>E: Lock course and insert enrollment plus outbox event
  E-->>UI: Enrollment created
  E->>N: Retry authenticated notification publish
  N->>N: Persist once by event ID
  N-->>UI: Socket.IO user room event
```
