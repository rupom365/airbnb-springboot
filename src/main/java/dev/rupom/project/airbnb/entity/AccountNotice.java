package dev.rupom.project.airbnb.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import java.time.Instant;

@Entity
@Getter
@NoArgsConstructor
@Table(name = "account_notice", indexes = {
        @Index(name = "notice_inbox", columnList = "recipient_id,id"),
        @Index(name = "notice_unread", columnList = "recipient_id,read_at")
})
public class AccountNotice {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "recipient_id", nullable = false)
    private Long recipientId;
    @Column(unique = true, nullable = false)
    private String eventId;
    private String kind;
    private String destination;
    @Column(columnDefinition = "text")
    private String subject;
    @Column(columnDefinition = "text")
    private String message;
    private Instant createdAt;
    @Column(name = "read_at")
    private Instant readAt;

    public AccountNotice(Long recipientId, String eventId, String kind, String destination,
                         String subject, String message) {
        this.recipientId = recipientId;
        this.eventId = eventId;
        this.kind = kind;
        this.destination = destination;
        this.subject = subject;
        this.message = message;
        this.createdAt = Instant.now();
    }
}
