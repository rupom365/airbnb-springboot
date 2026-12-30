package dev.rupom.project.airbnb.repository;

import dev.rupom.project.airbnb.entity.AuditEntry;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AuditRepository extends JpaRepository<AuditEntry, Long> {
    java.util.List<AuditEntry> findTop5ByActorIdAndCategoryAndActionAndStatusOrderByIdDesc(
            Long actorId, String category, String action, int status);

    interface Volume {
        String getCategory();
        long getEvents();
    }

    @Query("""
        select a.category as category, count(a) as events from AuditEntry a
        where a.occurredAt >= :since group by a.category order by count(a) desc
        """)
    java.util.List<Volume> volume(java.time.Instant since);

    @Query("""
        select a from AuditEntry a
        where (:category = '' or a.category = :category)
        and (:requestId = '' or a.requestId = :requestId)
        and (:actor is null or a.actorId = :actor)
        and (:errors = false or a.status >= 400)
        order by a.id desc
        """)
    Page<AuditEntry> history(String category, String requestId, Long actor, boolean errors, Pageable pageable);
}
