package dev.rupom.project.airbnb.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class ApiIndexController {
    @GetMapping({"", "/"})
    public Map<String, String> index() {
        return Map.of("openapi", "/api/v1/v3/api-docs", "swagger", "/api/v1/swagger-ui/index.html");
    }
}
