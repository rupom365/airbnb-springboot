package dev.rupom.project.airbnb.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import java.time.Instant;

@Entity
@Getter
@NoArgsConstructor
@Table(name = "audit_log", indexes = {
        @Index(name = "audit_request", columnList = "request_id"),
        @Index(name = "audit_actor", columnList = "actor_id,id"),
        @Index(name = "audit_category", columnList = "category,id")
})
public class AuditEntry {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, updatable = false)
    private Instant occurredAt;
    @Column(name = "actor_id")
    private Long actorId;
    private String category;
    private String action;
    private String resource;
    private int status;
    private long durationMs;
    private String requestId;

    public AuditEntry(Long actorId, String category, String action, String resource,
                      int status, long durationMs, String requestId) {
        this.occurredAt = Instant.now();
        this.actorId = actorId;
        this.category = category;
        this.action = action;
        this.resource = resource;
        this.status = status;
        this.durationMs = durationMs;
        this.requestId = requestId;
    }
}
