# Data ownership

| Database | Tables |
| --- | --- |
| auth_db | users, refresh_tokens, login_throttle, auth_audit |
| course_db | categories, courses, course_modules, lessons, assessments |
| enrollment_db | enrollments, lesson_progress, assessment_attempts, certificates, notification_outbox |
| notifications_db | notifications |

```mermaid
erDiagram
  USERS ||--o{ REFRESH_TOKENS : owns
  CATEGORIES ||--o{ COURSES : groups
  COURSES ||--o{ COURSE_MODULES : contains
  COURSE_MODULES ||--o{ LESSONS : contains
  COURSES ||--o| ASSESSMENTS : defines
  ENROLLMENTS ||--o{ LESSON_PROGRESS : records
  ENROLLMENTS ||--o{ ASSESSMENT_ATTEMPTS : records
  ENROLLMENTS ||--o| CERTIFICATES : earns
```

User, course, lesson and assessment IDs crossing database boundaries are logical IDs. The enrollment table has one row per employee and course. Cancelling frees a seat and clears incomplete lesson progress. Completed enrollments retain their certificate. Certificate metadata and assessment attempts are persisted. PDFs are rendered from certificate metadata and cached in the owner’s private storage after first download when storage is available. S3 stores uploaded files with opaque keys scoped to their authenticated owner.
