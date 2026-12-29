package dev.rupom.project.airbnb.config;

import dev.rupom.project.airbnb.entity.AuditEntry;
import dev.rupom.project.airbnb.repository.AuditRepository;
import dev.rupom.project.airbnb.security.CustomUserDetails;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class ActivityLog implements WebMvcConfigurer, HandlerInterceptor {
    private final AuditRepository audit;
    private static final String START = ActivityLog.class.getName() + ".start";

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/v1/**");
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (Set.of("POST", "PUT", "PATCH", "DELETE").contains(request.getMethod())) {
            request.setAttribute(START, System.nanoTime());
        }
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        if (!(request.getAttribute(START) instanceof Long start) || !(handler instanceof HandlerMethod method)) return;
        var auth = SecurityContextHolder.getContext().getAuthentication();
        Long actor = auth != null && auth.getPrincipal() instanceof CustomUserDetails user
                ? user.getId() : (Long) request.getAttribute("signedInUser");
        String category = method.getBeanType().getSimpleName().replace("Controller", "");
        String route = String.valueOf(request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE));
        // Only substitute numeric resource identifiers. Never persist request bodies or query strings.
        if (request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE) instanceof Map<?, ?> vars) {
            for (var item : vars.entrySet()) {
                String value = String.valueOf(item.getValue());
                if (value.matches("[0-9]{1,19}")) route = route.replace("{" + item.getKey() + "}", value);
            }
        }
        int status = ex == null ? response.getStatus() : 500;
        if (category.equals("Access") && status < 400) return; // Already logged in the same transaction.
        try {
            audit.save(new AuditEntry(actor, category, method.getMethod().getName(), route, status,
                    (System.nanoTime() - start) / 1_000_000, requestId()));
        } catch (RuntimeException failure) {
            log.error("Could not record activity for {}", method.getMethod().getName(), failure);
        }
    }

    public static String requestId() {
        String id = MDC.get("correlationId");
        return id != null && id.matches("[A-Za-z0-9_-]{1,64}") ? id : UUID.randomUUID().toString();
    }
}
