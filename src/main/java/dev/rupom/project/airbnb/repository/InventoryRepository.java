package dev.rupom.project.airbnb.repository;

import dev.rupom.project.airbnb.entity.Inventory;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface InventoryRepository extends JpaRepository<Inventory, Long> {


    @Query("""
        select i from Inventory i join fetch i.hotel h join fetch i.room r
        where (:owner is null or h.owner.id = :owner) and (:hotel is null or h.id = :hotel)
        and i.date between :start and :end order by h.name, h.id, r.id, i.date
        """)
    List<Inventory> calendar(Long owner, Long hotel, LocalDate start, LocalDate end);

    @Query("""
        select i from Inventory i join fetch i.hotel h
        where (:owner is null or h.owner.id = :owner) and i.id in :ids order by i.id
        """)
    List<Inventory> editable(Long owner, java.util.Set<Long> ids);

    interface Capacity {
        LocalDate getNight();
        Long getCapacity();
        Long getReserved();
        Long getBlocked();
    }

    @Query("""
        select i.date as night, sum(i.totalCount) as capacity, sum(i.bookedCount) as reserved,
               sum(case when i.closed = true then i.totalCount - i.bookedCount else 0 end) as blocked
        from Inventory i where (:owner is null or i.hotel.owner.id = :owner)
            and i.date between :start and :end
        group by i.date order by i.date
        """)
    List<Capacity> capacity(Long owner, LocalDate start, LocalDate end);

    Optional<Inventory> findByHotelIdAndRoomIdAndDate(Long hotelId, Long roomId, LocalDate date);

    boolean existsByHotelIdAndRoomIdAndDate(Long hotelId, Long roomId, LocalDate date);

    @Query("SELECT i FROM Inventory i WHERE i.room.id = :roomId AND i.date >= :startDate AND i.date <= :endDate ORDER BY i.date ASC")
    List<Inventory> findByRoomIdAndDateBetween(
            @Param("roomId") Long roomId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Inventory i WHERE i.room.id = :roomId AND i.date >= :startDate AND i.date < :endDate ORDER BY i.date ASC")
    List<Inventory> findAndLockByRoomIdAndDateRange(
            @Param("roomId") Long roomId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate
    );

    @Query("SELECT i FROM Inventory i WHERE i.room.id = :roomId AND i.date >= :startDate AND i.date < :endDate ORDER BY i.date ASC")
    List<Inventory> findByRoomIdAndDateRange(
            @Param("roomId") Long roomId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<Inventory> findByRoomIdAndDateGreaterThanEqualOrderByDateAsc(Long roomId, LocalDate date);

    void deleteByHotelIdAndDateGreaterThanEqual(Long hotelId, LocalDate date);

    void deleteByRoomIdAndDateGreaterThanEqual(Long roomId, LocalDate date);

    void deleteByHotelId(Long hotelId);

    void deleteByRoomId(Long roomId);
}
