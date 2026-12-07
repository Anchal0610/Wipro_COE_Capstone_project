package com.skillbridge.course;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "skillbridge.demo.catalog", havingValue = "true")
class DemoCatalog implements ApplicationRunner {
    private final CatalogSeeder seeder;

    DemoCatalog(CatalogSeeder seeder) {
        this.seeder = seeder;
    }

    @Override
    public void run(ApplicationArguments args) {
        seeder.seed(0L);
    }
}
