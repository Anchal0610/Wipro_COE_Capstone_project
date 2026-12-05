# Capstone demonstration

## Objective

Show a single employee learning workflow across separately deployed services with PostgreSQL persistence and an administrative publishing workflow.

## Sequence

1. Start the stack with a configured test administrator and notification token.
2. Sign in as the administrator and create a draft course. Add a module, one text lesson and an assessment. Publish the course.
3. Register an employee in a separate browser session. Search for the course and enroll. Review the administrator enrollment list from the other session.
4. Open the course, complete the lesson and submit an incorrect assessment answer. Verify that a certificate is unavailable. Submit the correct answer and download the issued PDF.
5. Open the public verification page to check the ID, title and issue date. Show the notification history and the enrollment and completion events.
6. Upload a PDF on the private files screen and download it by file key. Explain that authorization is enforced by Storage Service.
7. Describe the service boundaries, the advisory lock protecting capacity, API tests, and the limitations in PROGRESS.md.

## Result and scope

The demonstration covers registration, role-aware navigation, course lifecycle, enrollment, progress, assessment, PDF generation and storage as implemented. See the recorded verification and open work in the project progress document.
