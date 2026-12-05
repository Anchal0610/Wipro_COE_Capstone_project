# Enrollment API

See the [route map](API.md). The public status route is `GET /api/enrollments/status`.

The service fetches the course snapshot over REST, enforces completed prerequisites, then serializes enrollment by course ID while reading capacity and writing the row. Course capacity is counted from committed enrollments. The user-course uniqueness constraint also protects retries. Completed lessons and grades are stored by enrollment, and certificates require all lessons and a passing grade when an assessment exists.
