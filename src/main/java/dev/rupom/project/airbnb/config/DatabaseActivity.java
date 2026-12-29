package dev.rupom.project.airbnb.config;

import dev.rupom.project.airbnb.entity.*;
import dev.rupom.project.airbnb.security.CustomUserDetails;
import jakarta.persistence.PostPersist;
import jakarta.persistence.PostRemove;
import jakarta.persistence.PostUpdate;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * Write metadata through the transaction-bound JDBC connection, without recursively
 * flushing Hibernate. A rollback removes the change and its audit row together.
 */
@Component
@RequiredArgsConstructor
public class DatabaseActivity {
    private final JdbcTemplate jdbc;

    @PostPersist
    public void inserted(Object entity) { append(entity, "Insert"); }

    @PostUpdate
    public void updated(Object entity) { append(entity, "Update"); }

    @PostRemove
    public void deleted(Object entity) { append(entity, "Delete"); }

    private void append(Object entity, String action) {
        String reference = switch (entity) {
            case Booking b -> "Booking #" + b.getId() + " · " + b.getStatus();
            case Payment p -> "Payment #" + p.getId() + " · " + p.getStatus();
            case Payout p -> "Payout #" + p.getId() + " · " + p.getStatus();
            case Hotel h -> "Property #" + h.getId() + (Boolean.TRUE.equals(h.getActive()) ? " · Published" : " · Draft");
            case Room r -> "Room #" + r.getId();
            case User u -> "Account #" + u.getId();
            case Message m -> "Message #" + m.getId();
            case Review r -> "Review #" + r.getId();
            case Wishlist w -> "Wishlist #" + w.getId();
            default -> throw new IllegalArgumentException("Unregistered audit entity");
        };
        var auth = SecurityContextHolder.getContext().getAuthentication();
        Long actor = auth != null && auth.getPrincipal() instanceof CustomUserDetails user ? user.getId() : null;
        jdbc.update("""
                insert into audit_log (occurred_at, actor_id, category, action, resource, status, duration_ms, request_id)
                values (?, ?, 'Database', ?, ?, 0, 0, ?)
                """, OffsetDateTime.now(ZoneOffset.UTC), actor, action, reference, ActivityLog.requestId());
    }
}
