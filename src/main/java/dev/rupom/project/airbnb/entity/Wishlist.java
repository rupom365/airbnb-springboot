package dev.rupom.project.airbnb.entity;

import dev.rupom.project.airbnb.config.DatabaseActivity;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@EntityListeners(DatabaseActivity.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Table(
        name = "wishlist",
        uniqueConstraints = @UniqueConstraint(
                name = "unique_user_hotel_wishlist",
                columnNames = {"user_id", "hotel_id"}
        )
)
public class Wishlist {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "hotel_id", nullable = false)
    private Hotel hotel;

    @Column(updatable = false)
    @CreationTimestamp
    private LocalDateTime createdAt;
}
