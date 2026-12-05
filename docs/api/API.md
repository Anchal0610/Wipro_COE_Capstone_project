# API map

The frontend reaches these routes through API Gateway. Offer a bearer access token for protected routes. Login returns the short-lived access token and sets an HttpOnly refresh cookie. Refresh and logout receive the cookie and require `X-SkillBridge-Session: 1`.

| Service | Path | Methods and access |
| --- | --- | --- |
| Auth | /api/auth/register, /login | POST public |
| Auth | /api/auth/refresh, /logout | POST with refresh cookie |
| Auth | /api/auth/jwks | GET public signing keys |
| Auth | /api/auth/me, /profile, /password | GET me, PUT profile/password for current account |
| Auth | /api/users, /api/users/{id} | GET admin |
| Auth | /api/users/{id}/status, /role | PATCH admin |
| Course | /api/courses, /api/courses/search | GET published catalog. POST /api/courses admin |
| Course | /api/courses/{id} | GET published or admin. PUT and DELETE admin |
| Course | /api/courses/{id}/publish, /archive | PATCH admin |
| Course | /api/categories, /api/categories/{id} | GET collection, POST admin, PUT and DELETE by ID admin |
| Course | /api/courses/{id}/modules | GET enrolled employee or admin. POST admin |
| Course | /api/modules/{id}, /api/lessons/{id} | PUT and DELETE admin |
| Course | /api/modules/{id}/lessons | POST admin |
| Course | /api/courses/{id}/assessment | GET enrolled employee or admin. POST admin while draft |
| Enrollment | /api/enrollments | POST employee. GET admin |
| Enrollment | /api/enrollments/me, /{id}, /{id}/progress | GET current learner or admin for ID |
| Enrollment | /api/enrollments/{id}/cancel | PATCH owner/admin before completion |
| Enrollment | /api/enrollments/{id}/lessons/{lessonId}/complete | POST owner |
| Enrollment | /api/enrollments/{id}/assessments/{assessmentId}/submit | POST owner, zero-based choices array |
| Enrollment | /api/enrollments/{id}/assessment-attempts | GET owner or admin |
| Enrollment | /api/certificates/me, /{id}, /{id}/download | GET owner, or admin by ID |
| Enrollment | /api/certificates/verify/{id} | GET public certificate ID, title and date |
| Storage | /api/storage/files | POST authenticated PNG, JPEG or PDF as raw bytes, using Content-Type and optional X-File-Name |
| Storage | /api/storage/files/{key} | GET or DELETE owner |
| Storage | /api/storage/files/{key}/metadata, /signed-url | GET owner |
| Socket.IO | /api/notifications | GET current user's history and unread count |
| Socket.IO | /api/notifications/{id}/read, /read-all | PATCH current user's messages |

Catalog queries accept `q`, `categoryId`, `difficulty`, `maxDuration`, `page` and `size`. Admins can pass `manage=true` to include drafts and archived courses. Enrollment returns 409 for duplicate or full courses. The public gateway has no routes for internal grading or notification publishing.

Additional routes include PUT `/api/auth/profile/image` (attach a verified private PNG or JPEG key), GET/POST `/api/courses/{id}/reviews` (published reviews and enrolled-employee submission), GET `/api/enrollments/summary` (admin aggregates), and GET/POST `/api/notifications/announcements` (admin history and delivery). Catalog also accepts `minRating` and `sort` (`newest`, `title`, `shortest`, or `rating`).

Springdoc generates OpenAPI at each Spring business service's `/v3/api-docs` endpoint. Supply an admin bearer token on a direct development port. These endpoints stay off the public gateway routing table.
