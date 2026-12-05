# Course API

See the [route map](API.md). The public status route is `GET /api/courses/status`.

The catalog returns published courses and supports title search, category, difficulty, duration and rating filters. Administrators can draft, edit, publish and archive, and can attach prerequisites, modules, lessons and a draft assessment. The course service calls Enrollment Service before allowing an employee to open restricted content or submit a review. Correct assessment options stay in Course Service.
