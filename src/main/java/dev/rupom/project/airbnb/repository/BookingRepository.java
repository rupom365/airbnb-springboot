package dev.rupom.project.airbnb.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import dev.rupom.project.airbnb.entity.Booking;
import dev.rupom.project.airbnb.entity.enums.BookingStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface BookingRepository extends JpaRepository<Booking, Long> {
    @EntityGraph(attributePaths = {"hotel", "user", "room"})
    @Query("""
            select b from Booking b join b.hotel h
            where (:owner is null or h.owner.id = :owner)
              and (:hotel is null or h.id = :hotel)
              and (:status is null or b.status = :status)
              and (lower(h.name) like lower(concat('%', :term, '%'))
                or lower(b.user.name) like lower(concat('%', :term, '%')))
            order by b.id desc
            """)
    Page<Booking> ledger(Long owner, Long hotel, BookingStatus status,
            String term, Pageable page);


    interface Performance {
        Long getPropertyId();
        String getPropertyName();
        Long getArrivals();
        java.math.BigDecimal getAmount();
        Long getNights();
    }

    @Query("""
        select b.hotel.id as propertyId, b.hotel.name as propertyName,
            count(b) as arrivals, sum(b.totalPrice) as amount,
            sum(((b.checkOutDate - b.checkInDate) by day) * b.roomsCount) as nights
        from Booking b where (:owner is null or b.hotel.owner.id = :owner)
            and b.status = dev.rupom.project.airbnb.entity.enums.BookingStatus.CONFIRMED
            and b.checkInDate between :start and :end
        group by b.hotel.id, b.hotel.name order by sum(b.totalPrice) desc
        """)
    List<Performance> performance(Long owner, LocalDate start, LocalDate end);

    interface Summary {
        BookingStatus getState();
        long getQuantity();
        java.math.BigDecimal getAmount();
    }

    @Query("""
        select b.status as state, count(b) as quantity, sum(b.totalPrice) as amount
        from Booking b where (:owner is null or b.hotel.owner.id = :owner)
        group by b.status
        """)
    List<Summary> totals(Long owner);

    interface Day {
        java.time.LocalDate getArrival();
        long getQuantity();
        java.math.BigDecimal getAmount();
    }

    @Query("""
        select b.checkInDate as arrival, count(b) as quantity, sum(b.totalPrice) as amount from Booking b
        where (:owner is null or b.hotel.owner.id = :owner)
          and b.status = dev.rupom.project.airbnb.entity.enums.BookingStatus.CONFIRMED
          and b.checkInDate between :start and :end
        group by b.checkInDate order by b.checkInDate
        """)
    List<Day> arrivals(Long owner, java.time.LocalDate start, java.time.LocalDate end);

    List<Booking> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<Booking> findByHotelIdOrderByCreatedAtDesc(Long hotelId);
    Optional<Booking> findByIdAndUserId(Long id, Long userId);
    List<Booking> findByStatus(BookingStatus status);
    List<Booking> findByStatusAndUpdatedAtBefore(BookingStatus status, LocalDateTime threshold);
}
