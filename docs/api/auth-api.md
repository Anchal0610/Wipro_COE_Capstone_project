# Auth API

See the [route map](API.md). The public status route is `GET /api/auth/status`.

Registration always creates an employee. Passwords use BCrypt and login attempts are rate-limited by normalized email digest. Access JWTs contain a numeric subject and an employee or administrator role. They expire after 15 minutes. Refresh cookies hold random opaque values and rotate when redeemed. PostgreSQL stores only their hashes. Setting the secure-cookie flag requires HTTPS. When an account changes role or status or changes its password, its refresh tokens are revoked. Already issued access JWTs retain their short lifetime.
