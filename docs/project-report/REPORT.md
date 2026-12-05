# SkillBridge capstone report

## Abstract and problem

Employees need a consistent place to find training, enroll, track work and prove course completion. Administrators need to publish course materials and see participation without collating separate spreadsheets or exchanging files by email.

## Objective and scope

SkillBridge implements that workflow in a React application with separate Java services for identity, course catalog and enrollment. Supporting services handle private files and live notifications. The [demo guide](DEMO.md) describes the presentation workflow.

## Proposed system and design

The API Gateway routes traffic to independently deployable services. PostgreSQL owns persistent business data by service. Redis fans out Socket.IO events. SeaweedFS stores private uploads behind an S3-compatible adapter. See the [system design](../architecture/system-architecture.md), [data design](../architecture/database-design.md), [workflows](../diagrams/workflows.md), and [API map](../api/API.md).

## Implementation and security

Employees authenticate with BCrypt-backed credentials and rotate opaque refresh cookies. Auth signs short-lived RSA JWTs; downstream services validate them. The gateway removes client identity headers, and the business services authorize roles and resource ownership. Enrollment serializes capacity decisions per course with a PostgreSQL advisory transaction lock and uses uniqueness constraints independently of the application checks. The enrollment outbox is committed with the workflow, retried asynchronously, and deduplicated by the notification service. Storage validates size, format and file signatures and applies ownership to opaque keys.

## Testing, results and limitations

[Verification and progress](../PROGRESS.md) records the environments and checks executed. The [coverage matrix](../REQUIREMENTS.md) distinguishes demonstrated requirements from follow-up work. The [landing screenshot](../screenshots/landing.png) was captured from the running application.

## Conclusion

The core capstone journey demonstrates independent services, authenticated REST communication, database-backed progress, assessment scoring, and certificate issuance. The remaining items in the progress log describe where broader feature coverage, deployment verification, and operational hardening are still needed.
