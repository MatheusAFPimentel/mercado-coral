package com.scoutcoral.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI scoutCoralOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("ScoutCoral API")
                        .version("v1")
                        .description("API de inteligência de mercado, diagnóstico de elenco e recomendação de contratações — Foco Santa Cruz FC (Building in Public).")
                        .contact(new Contact().name("ScoutCoral Engineering")))
                .components(new Components().addSecuritySchemes(
                        "bearerAuth",
                        new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")
                ));
    }
}
