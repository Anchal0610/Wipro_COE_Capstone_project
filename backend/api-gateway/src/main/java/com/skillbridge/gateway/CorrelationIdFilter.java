package com.skillbridge.gateway;

import java.util.UUID;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;

@Configuration(proxyBeanMethods = false)
class CorrelationIdFilter {
    private static final String HEADER = "X-Correlation-Id";

    @Bean
    @Order(-100)
    GlobalFilter correlationId() {
        return (exchange, chain) -> {
            String supplied = exchange.getRequest().getHeaders().getFirst(HEADER);
            String id = supplied != null && supplied.matches("[A-Za-z0-9_-]{1,64}") ? supplied : UUID.randomUUID().toString();
            exchange.getResponse().getHeaders().set(HEADER, id);
            return chain.filter(exchange.mutate().request(request -> request.headers(headers -> headers.set(HEADER, id))).build());
        };
    }
}
