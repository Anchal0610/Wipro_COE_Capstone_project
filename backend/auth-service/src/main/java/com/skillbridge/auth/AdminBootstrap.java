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
        @Value("${DEMO_ADMIN_EMAIL:}") String email, @Value("${DEMO_ADMIN_PASSWORD:}") String password) {
        return args -> {
            if (email.isBlank() && password.isBlank()) return;
            if (email.isBlank() || password.length() < 10) {
                throw new IllegalArgumentException("Set DEMO_ADMIN_EMAIL and a DEMO_ADMIN_PASSWORD of at least 10 characters");
            }
            if (accounts.findByEmailIgnoreCase(email.strip()).isPresent()) return;
            var account = new Account();
            AuthController.setNames(account, "SkillBridge", "Administrator");
            account.email = email.strip().toLowerCase(Locale.ROOT);
            account.role = "ADMIN";
            account.active = true;
            account.passwordHash = passwords.encode(AuthController.checkedPassword(password));
            accounts.saveAndFlush(account);
        };
    }
}
