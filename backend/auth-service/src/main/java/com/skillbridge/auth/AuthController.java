package com.skillbridge.auth;

import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class AuthController {
    private static final String COOKIE = "skillbridge_refresh";
    private static final Duration REFRESH_TTL = Duration.ofDays(14);
    private final Accounts accounts;
    private final AuthAudit audit;
    private final BCryptPasswordEncoder passwords;
    private final JdbcClient db;
    private final JwtEncoder encoder;
    private final RSAKey key;
    private final boolean secureCookie;
    private final ProfileImages images;
    private final SecureRandom random = new SecureRandom();
    private final String missingAccountHash;
    private final String googleClientId;
    private volatile JwtDecoder googleDecoder;

    AuthController(Accounts accounts, AuthAudit audit, BCryptPasswordEncoder passwords, JdbcClient db, JwtEncoder encoder,
                   RSAKey key, ProfileImages images, @Value("${AUTH_SECURE_COOKIE:false}") boolean secureCookie,
                   @Value("${GOOGLE_CLIENT_ID:}") String googleClientId) {
        this.accounts = accounts;
        this.audit = audit;
        this.passwords = passwords;
        this.db = db;
        this.encoder = encoder;
        this.key = key;
        this.secureCookie = secureCookie;
        this.images = images;
        this.googleClientId = googleClientId == null ? "" : googleClientId.strip();
        missingAccountHash = passwords.encode(java.util.UUID.randomUUID().toString());
    }

    record Registration(@NotBlank @Size(max = 60) String firstName, @NotBlank @Size(max = 60) String lastName,
                        @NotBlank @Email @Size(max = 255) String email, @NotBlank @Size(min = 10, max = 72) String password) {}
    record Credentials(@NotBlank @Email @Size(max = 255) String email, @NotBlank @Size(max = 72) String password) {}
    record GoogleCredentials(@NotBlank @Size(max = 4096) String credential) {}
    record Names(@NotBlank @Size(max = 60) String firstName, @NotBlank @Size(max = 60) String lastName,
                 @Size(max = 100) String department, @Size(max = 100) String designation, @Size(max = 1000) String bio) {}
    record PasswordChange(@NotBlank @Size(max = 72) String currentPassword,
                          @NotBlank @Size(min = 10, max = 72) String newPassword) {}
    record Session(String accessToken, Account.Profile user) {}
    record Status(@NotNull Boolean active) {}
    record Role(@NotBlank @Pattern(regexp = "EMPLOYEE|ADMIN") String role) {}

    @GetMapping("/api/auth/jwks")
    java.util.Map<String, Object> jwks() {
        return new JWKSet(key.toPublicJWK()).toJSONObject();
    }

    @PostMapping("/api/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    Account.Profile register(@Valid @RequestBody Registration input) {
        var account = new Account();
        account.email = input.email().strip().toLowerCase(Locale.ROOT);
        setNames(account, input.firstName(), input.lastName());
        account.passwordHash = passwords.encode(checkedPassword(input.password()));
        account.role = "EMPLOYEE";
        account.active = true;
        try {
            return accounts.saveAndFlush(account).profile();
        } catch (DataIntegrityViolationException duplicate) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account already exists for this email");
        }
    }

    @PostMapping("/api/auth/login")
    @Transactional
    ResponseEntity<Session> login(@Valid @RequestBody Credentials input) {
        audit.countAttempt(hash(input.email().strip().toLowerCase(Locale.ROOT)));
        var account = accounts.findByEmailIgnoreCase(input.email()).orElse(null);
        boolean verified = passwords.matches(checkedPassword(input.password()), account == null ? missingAccountHash : account.passwordHash);
        if (!verified || account == null || !account.active) {
            audit.record(account == null ? null : account.id, "LOGIN_FAILED");
            throw unauthorized();
        }
        audit.record(account.id, "LOGIN_SUCCEEDED");
        return session(account);
    }

    @GetMapping("/api/auth/google/config")
    java.util.Map<String, Object> googleConfig() {
        return java.util.Map.of("enabled", !googleClientId.isBlank(), "clientId", googleClientId);
    }

    @PostMapping("/api/auth/google")
    @Transactional
    ResponseEntity<Session> googleLogin(@Valid @RequestBody GoogleCredentials input) {
        if (googleClientId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Google sign-in is not configured");
        }
        Jwt idToken;
        try {
            idToken = googleJwtDecoder().decode(input.credential());
        } catch (JwtException invalid) {
            throw unauthorized();
        }
        Boolean verified = idToken.getClaim("email_verified");
        String rawEmail = idToken.getClaimAsString("email");
        if (!Boolean.TRUE.equals(verified) || rawEmail == null || rawEmail.isBlank()) {
            throw unauthorized();
        }
        String email = rawEmail.strip().toLowerCase(Locale.ROOT);
        audit.countAttempt(hash(email));
        var account = accounts.findByEmailIgnoreCase(email).orElseGet(() -> {
            var created = new Account();
            created.email = email;
            String first = idToken.getClaimAsString("given_name");
            String last = idToken.getClaimAsString("family_name");
            setNames(created, first == null || first.isBlank() ? "SkillBridge" : first.substring(0, Math.min(first.length(), 60)),
                last == null || last.isBlank() ? "Learner" : last.substring(0, Math.min(last.length(), 60)));
            created.passwordHash = passwords.encode(java.util.UUID.randomUUID().toString());
            created.role = "EMPLOYEE";
            created.active = true;
            return accounts.saveAndFlush(created);
        });
        if (!account.active) {
            audit.record(account.id, "LOGIN_FAILED");
            throw unauthorized();
        }
        audit.record(account.id, "LOGIN_SUCCEEDED");
        return session(account);
    }

    private JwtDecoder googleJwtDecoder() {
        if (googleDecoder != null) return googleDecoder;
        synchronized (this) {
            if (googleDecoder == null) {
                var decoder = NimbusJwtDecoder.withJwkSetUri("https://www.googleapis.com/oauth2/v3/certs").build();
                var issuerValidator = new org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator<>(
                    new JwtTimestampValidator(),
                    new JwtClaimValidator<Object>("iss", iss -> iss != null && ("https://accounts.google.com".equals(iss.toString()) || "accounts.google.com".equals(iss.toString()))),
                    new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains(googleClientId))
                );
                decoder.setJwtValidator(issuerValidator);
                googleDecoder = decoder;
            }
        }
        return googleDecoder;
    }

    @PostMapping(value = "/api/auth/refresh", headers = "X-SkillBridge-Session=1")
    @Transactional
    ResponseEntity<Session> refresh(@CookieValue(name = COOKIE, required = false) String token) {
        if (token == null || token.length() != 43) throw unauthorized();
        var owner = db.sql("DELETE FROM refresh_tokens WHERE token_hash = :hash AND expires_at > now() RETURNING user_id")
            .param("hash", hash(token)).query(Long.class).optional().orElseThrow(AuthController::unauthorized);
        var account = accounts.findById(owner).filter(a -> a.active).orElseThrow(AuthController::unauthorized);
        return session(account);
    }

    @PostMapping(value = "/api/auth/logout", headers = "X-SkillBridge-Session=1")
    ResponseEntity<Void> logout(@CookieValue(name = COOKIE, required = false) String token) {
        if (token != null && token.length() == 43) {
            db.sql("DELETE FROM refresh_tokens WHERE token_hash = :hash").param("hash", hash(token)).update();
        }
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString()).build();
    }

    @GetMapping("/api/auth/me")
    Account.Profile me(@org.springframework.security.core.annotation.AuthenticationPrincipal Jwt jwt) {
        return activeAccount(jwt).profile();
    }

    @PutMapping("/api/auth/profile")
    @Transactional
    Account.Profile profile(@org.springframework.security.core.annotation.AuthenticationPrincipal Jwt jwt,
                            @Valid @RequestBody Names names) {
        var account = activeAccount(jwt);
        setNames(account, names.firstName(), names.lastName());
        account.department = names.department();
        account.designation = names.designation();
        account.bio = names.bio();
        return account.profile();
    }

    record ProfileImage(@NotBlank @Size(max=80) String key) {}

    @PutMapping("/api/auth/profile/image")
    @Transactional
    Account.Profile setProfileImage(@org.springframework.security.core.annotation.AuthenticationPrincipal Jwt jwt,
                                   @Valid @RequestBody ProfileImage image) {
        var account = activeAccount(jwt);
        images.validate(image.key(), jwt);
        account.profileImageKey = image.key();
        return account.profile();
    }

    @PutMapping("/api/auth/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void password(@org.springframework.security.core.annotation.AuthenticationPrincipal Jwt jwt,
                  @Valid @RequestBody PasswordChange input) {
        var account = activeAccount(jwt);
        if (!passwords.matches(checkedPassword(input.currentPassword()), account.passwordHash)) throw unauthorized();
        account.passwordHash = passwords.encode(checkedPassword(input.newPassword()));
        revoke(account.id);
    }

    @GetMapping("/api/users")
    Page<Account.Profile> users(@RequestParam(defaultValue = "0") @Min(0) int page) {
        return accounts.findAll(PageRequest.of(page, 30)).map(Account::profile);
    }

    record SeedUserSpec(String email, String firstName, String lastName, String role,
                        String department, String designation, String bio) {}
    record SeedUsersResult(int usersCreated, int totalDemoUsers, List<Account.Profile> users) {}

    private static final List<SeedUserSpec> DEMO_USERS = List.of(
        new SeedUserSpec("priya.nair@skillbridge.demo", "Priya", "Nair", "EMPLOYEE",
            "Platform Engineering", "Senior Backend Engineer",
            "Building resilient Java & Spring Boot microservices for enterprise scale."),
        new SeedUserSpec("arjun.mehta@skillbridge.demo", "Arjun", "Mehta", "EMPLOYEE",
            "Cloud & DevOps", "Site Reliability Engineer",
            "Focused on Kubernetes, Docker optimization, and zero-downtime CI/CD pipelines."),
        new SeedUserSpec("sneha.kapoor@skillbridge.demo", "Sneha", "Kapoor", "EMPLOYEE",
            "Product Design & UI", "Staff Frontend Engineer",
            "Designing accessible React 19 interfaces and modern CSS design systems."),
        new SeedUserSpec("rohan.verma@skillbridge.demo", "Rohan", "Verma", "EMPLOYEE",
            "Security & Compliance", "Application Security Specialist",
            "Securing APIs, JWT auth flows, and cloud-native workloads."),
        new SeedUserSpec("ananya.iyer@skillbridge.demo", "Ananya", "Iyer", "EMPLOYEE",
            "Data Engineering", "Lead Database Architect",
            "PostgreSQL performance tuning, query planning, and distributed caching."),
        new SeedUserSpec("kabir.sharma@skillbridge.demo", "Kabir", "Sharma", "EMPLOYEE",
            "Delivery Excellence", "Engineering Manager",
            "Coaching agile teams on technical leadership and crisp stakeholder communication."),
        new SeedUserSpec("ops.admin@skillbridge.demo", "Meera", "Kulkarni", "ADMIN",
            "Learning & Development", "L&D Program Director",
            "Curating SkillBridge enterprise learning paths and certification programs.")
    );

    @PostMapping("/api/users/seed")
    @Transactional
    SeedUsersResult seedUsers() {
        int created = 0;
        var profiles = new java.util.ArrayList<Account.Profile>();
        String defaultHash = passwords.encode("SkillBridge@Demo2026");
        for (var spec : DEMO_USERS) {
            var existing = accounts.findByEmailIgnoreCase(spec.email());
            if (existing.isPresent()) {
                profiles.add(existing.get().profile());
                continue;
            }
            var account = new Account();
            account.email = spec.email();
            setNames(account, spec.firstName(), spec.lastName());
            account.passwordHash = defaultHash;
            account.role = spec.role();
            account.active = true;
            account.department = spec.department();
            account.designation = spec.designation();
            account.bio = spec.bio();
            profiles.add(accounts.save(account).profile());
            created++;
        }
        return new SeedUsersResult(created, DEMO_USERS.size(), profiles);
    }

    @GetMapping("/api/users/{id}")
    Account.Profile user(@PathVariable long id) {
        return find(id).profile();
    }

    @PatchMapping("/api/users/{id}/status")
    @Transactional
    Account.Profile status(@PathVariable long id, @Valid @RequestBody Status status,
                           @org.springframework.security.core.annotation.AuthenticationPrincipal Jwt jwt) {
        checkNotSelf(id, jwt);
        var account = find(id);
        account.active = status.active();
        revoke(id);
        return account.profile();
    }

    @PatchMapping("/api/users/{id}/role")
    @Transactional
    Account.Profile role(@PathVariable long id, @Valid @RequestBody Role role,
                         @org.springframework.security.core.annotation.AuthenticationPrincipal Jwt jwt) {
        checkNotSelf(id, jwt);
        var account = find(id);
        account.role = role.role();
        revoke(id);
        return account.profile();
    }

    private static void checkNotSelf(long id, Jwt jwt) {
        if (Long.toString(id).equals(jwt.getSubject())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You cannot change your own access");
        }
    }

    private void revoke(long id) {
        db.sql("DELETE FROM refresh_tokens WHERE user_id = :id").param("id", id).update();
    }

    private Account activeAccount(Jwt jwt) {
        return accounts.findById(Long.valueOf(jwt.getSubject())).filter(a -> a.active).orElseThrow(AuthController::unauthorized);
    }

    private Account find(long id) {
        return accounts.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private ResponseEntity<Session> session(Account account) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        db.sql("INSERT INTO refresh_tokens(token_hash, user_id, expires_at) VALUES (:hash, :id, now() + interval '14 days')")
            .param("hash", hash(refresh)).param("id", account.id).update();
        var now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer(AuthSecurity.ISSUER).audience(List.of(AuthSecurity.AUDIENCE))
            .subject(account.id.toString()).issuedAt(now).expiresAt(now.plusSeconds(900))
            .claim("role", account.role).claim("name", account.name).build();
        String access = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(org.springframework.security.oauth2.jose.jws.SignatureAlgorithm.RS256)
            .keyId(key.getKeyID()).build(), claims)).getTokenValue();
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie(refresh, REFRESH_TTL).toString())
            .cacheControl(CacheControl.noStore()).body(new Session(access, account.profile()));
    }

    private ResponseCookie cookie(String value, Duration duration) {
        return ResponseCookie.from(COOKIE, value).httpOnly(true).secure(secureCookie).sameSite("Strict")
            .path("/api/auth").maxAge(duration).build();
    }

    static String checkedPassword(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password exceeds 72 UTF-8 bytes");
        }
        return password;
    }

    static void setNames(Account account, String first, String last) {
        account.firstName = first.strip();
        account.lastName = last.strip();
        account.name = account.firstName + " " + account.lastName;
    }

    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials or session");
    }
}
