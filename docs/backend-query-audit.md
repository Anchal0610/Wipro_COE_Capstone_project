# Backend request and query audit

## Request path

1. The gateway routes the HTTP request and validates bearer tokens using Auth's JWKS endpoint. It checks the expected issuer and audience and leaves public routes such as the catalog and certificate verification accessible. Course and Enrollment validate the bearer independently. Controllers enforce role or record ownership and apply Jakarta validation to incoming parameters and bodies.
2. Catalog uses a JPA specification for published status, filters and search. Admin management uses the same endpoint with an explicit admin check. Optional keyword matching is a case-insensitive substring search across title and summary. The database applies the sort and page limit before the response is mapped.
3. My Enrollments reads through Spring Data JPA. The authenticated subject supplies the learner ID, and the query returns at most 100 rows ordered by enrollment time and ID descending. It acquires no advisory lock and does not reserve a seat.
4. Enrollment creation checks Course over HTTP using the learner's bearer token, checks prerequisite completion, and takes a PostgreSQL transaction-scoped advisory lock for that course. Inside that transaction it checks duplicates and active seats, writes the enrollment, and inserts an outbox event. The lock serializes competing reservations for the same course. The scheduled sender retries failed notification deliveries, and Realtime persists events before broadcasting them. Ownership checks protect enrollment and certificate endpoints.

## PostgreSQL measurements

Ran `EXPLAIN (ANALYZE, BUFFERS)` on PostgreSQL 16.16 using temporary copies of the existing table and index definitions. The fixtures held 12,000 courses across eight categories and 96,400 enrollments, including 12 rows per typical learner and 400 for a heavy case. These are single local execution times with synthetic data.

| Read | Observed plan | Time | Buffers |
| --- | --- | ---: | --- |
| Catalog, published category and difficulty, keyword, top rated, limit 12 | Catalog bitmap index, keyword heap filter, top-N sort on rating and ID | 0.751 ms | 272 local hits |
| Catalog, broad published keyword count | Sequential scan, 964 matches from 12,000 rows | 8.408 ms | 273 local hits |
| My Enrollments, typical learner | Existing user/course unique index, bitmap heap scan, sort of 12 rows | 0.199 ms | 11 local hits, 4 reads |
| My Enrollments, heavy learner | Same index, 400 rows, top-N sort for the latest 100 | 0.372 ms | 7 local hits, 3 reads |
| Seat count, one course | Existing partial capacity index, index-only scan, 145 matching seats and zero heap fetches | 0.075 ms | 1 local hit, 2 reads |

A temporary index on `(user_id, enrolled_at DESC, id DESC)` removed the heavy-case sort and measured 0.134 ms. The typical query still sorted its 12 rows. The existing read times did not justify another index on the write path at this scale. Broad substring searches still scan the table. Reassess a trigram index if catalog volume or observed latency grows.

The reads measured were the following, against the temporary copies.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM benchmark_courses
WHERE status = 'PUBLISHED' AND category_id = 3 AND difficulty = 'BEGINNER'
  AND (lower(title) LIKE '%postgresql%' OR lower(short_description) LIKE '%postgresql%')
ORDER BY rating DESC, id DESC LIMIT 12;

EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM benchmark_courses
WHERE status = 'PUBLISHED'
  AND (lower(title) LIKE '%postgresql%' OR lower(short_description) LIKE '%postgresql%');

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, user_id, course_id, status, progress, enrolled_at, completed_at
FROM benchmark_enrollments WHERE user_id = 42
ORDER BY enrolled_at DESC, id DESC LIMIT 100;

EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM benchmark_enrollments
WHERE course_id = 42 AND status <> 'CANCELLED';
```

## Defect and regression

Deleting an unpublished course used as another course's prerequisite reached PostgreSQL's foreign key and produced HTTP 500. The delete path now uses the same advisory lock as prerequisite assignment and returns HTTP 409 before attempting the delete. The smoke test checks that the referenced course survives, then removes the dependency and verifies that deletion succeeds. It also verifies that a learner with an incomplete prerequisite is blocked and that completing it allows enrollment.

Run the Maven reactor with `mvn -B test`. With the Compose stack and local admin running, set `VERIFY_NOTIFICATIONS=true` and run `npm run test:integration` for gateway authorization, draft visibility, concurrent enrollment capacity, cross-user ownership, certificate verification, private files, and notification delivery.

## Dependency recovery and migrations

- Queried the gateway's JWKS route and confirmed it returned an RSA signing key. Before the restart, published a unique test course through the gateway.
- Stopped the local Course service and sent an authenticated enrollment request directly to Enrollment. It returned HTTP 503, and My Enrollments remained empty for the new learner.
- Restarted Course against the existing demo database. The same published course remained visible, enrollment through the gateway returned HTTP 201, the enrollment appeared in My Enrollments, and the learner's notification arrived.
- Started Auth, Course, and Enrollment against separate empty PostgreSQL databases owned by their service roles. Their Flyway histories recorded 5, 7, and 4 successful migrations respectively, and all three health endpoints returned UP.
