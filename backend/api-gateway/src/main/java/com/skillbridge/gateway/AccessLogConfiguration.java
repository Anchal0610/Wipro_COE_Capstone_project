package com.skillbridge.gateway;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.web.embedded.netty.NettyReactiveWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import reactor.netty.http.server.logging.AccessLog;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "skillbridge.http-access-log.enabled", havingValue = "true")
class AccessLogConfiguration {
    @Bean
    WebServerFactoryCustomizer<NettyReactiveWebServerFactory> gatewayAccessLog() {
        return factory -> factory.addServerCustomizers(server -> server.accessLog(true, request ->
            AccessLog.create("{} {} {} {}ms", request.method(),
                request.uri().toString().split("\\?", 2)[0], request.status(), request.duration())));
    }
}
