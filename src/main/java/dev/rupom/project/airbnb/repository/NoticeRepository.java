package dev.rupom.project.airbnb.repository;

import dev.rupom.project.airbnb.entity.AccountNotice;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import java.time.Instant;

public interface NoticeRepository extends JpaRepository<AccountNotice, Long> {
    boolean existsByEventId(String eventId);
    long countByRecipientIdAndReadAtIsNull(Long recipientId);

    @Query("""
        select n from AccountNotice n where n.recipientId = :recipient
        and (:unread = false or n.readAt is null) order by n.id desc
        """)
    Page<AccountNotice> inbox(Long recipient, boolean unread, Pageable pageable);

    @Modifying
    @Query("update AccountNotice n set n.readAt = :time where n.recipientId = :recipient and n.id = :id")
    int mark(Long recipient, Long id, Instant time);

    @Modifying
    @Query("update AccountNotice n set n.readAt = :time where n.recipientId = :recipient and n.readAt is null")
    int markAll(Long recipient, Instant time);
}
