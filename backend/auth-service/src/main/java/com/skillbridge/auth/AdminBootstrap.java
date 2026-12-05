package com.skillbridge.auth;

import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

@Configuration(proxyBeanMethods = false)
class AdminBootstrap {
    @Bean
    ApplicationRunner bootstrapAdmin(Accounts accounts, BCryptPasswordEncoder passwords,
        @Value("${DEMO_ADMIN_EMAIL:}") String email, @Value("${DEMO_ADMIN_PASSWORD:}") String password,
        @Value("${DEMO_EMPLOYEE_PASSWORD:}") String learnerPassword) {
        return args -> {
            if (!email.isBlank() || !password.isBlank()) {
                if (email.isBlank() || password.length() < 10) {
                    throw new IllegalArgumentException("Set DEMO_ADMIN_EMAIL and a DEMO_ADMIN_PASSWORD of at least 10 characters");
                }
                add(accounts, passwords, email, password, "SkillBridge", "Administrator", "ADMIN");
            }
            if (!learnerPassword.isBlank()) {
                if (learnerPassword.length() < 10) throw new IllegalArgumentException("Set a demo employee password of at least 10 characters");
                for (int i = 1; i <= 5; i++) {
                    add(accounts, passwords, "learner" + i + "@example.test", learnerPassword, "Demo", "Learner " + i, "EMPLOYEE");
                }
            }
        };
    }

    private void add(Accounts accounts, BCryptPasswordEncoder passwords, String email, String password,
                     String first, String last, String role) {
        if (accounts.findByEmailIgnoreCase(email.strip()).isPresent()) return;
        var account = new Account();
        AuthController.setNames(account, first, last);
        account.email = email.strip().toLowerCase(Locale.ROOT);
        account.role = role;
        account.active = true;
        account.passwordHash = passwords.encode(AuthController.checkedPassword(password));
        accounts.saveAndFlush(account);
    }
}
