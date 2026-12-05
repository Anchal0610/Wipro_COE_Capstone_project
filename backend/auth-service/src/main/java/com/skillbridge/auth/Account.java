package com.skillbridge.auth;

import jakarta.persistence.*;

@Entity
@Table(name = "users")
class Account {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    String email;
    String name;
    String firstName;
    String lastName;
    String passwordHash;
    String role;
    boolean active;

    Profile profile() {
        return new Profile(id, email, firstName, lastName, role, active);
    }

    record Profile(Long id, String email, String firstName, String lastName, String role, boolean active) {}
}
