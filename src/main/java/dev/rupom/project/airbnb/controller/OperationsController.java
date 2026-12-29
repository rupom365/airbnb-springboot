package dev.rupom.project.airbnb.controller;

import dev.rupom.project.airbnb.dto.ResultPage;
import dev.rupom.project.airbnb.entity.AuditEntry;
import dev.rupom.project.airbnb.entity.Booking;
import dev.rupom.project.airbnb.entity.enums.BookingStatus;
import dev.rupom.project.airbnb.repository.*;
import dev.rupom.project.airbnb.util.SecurityUtils;
import jakarta.persistence.EntityManagerFactory;
import lombok.RequiredArgsConstructor;
import org.hibernate.SessionFactory;
import org.springframework.core.env.Environment;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/admin/operations")
@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class OperationsController {
    private final BookingRepository bookings;
    private final UserRepository users;
    private final HotelRepository hotels;
    private final RoomRepository rooms;
    private final PaymentRepository payments;
    private final PayoutRepository payouts;
    private final InventoryRepository inventory;
    private final ReviewRepository reviews;
    private final AuditRepository audit;
    private final EntityManagerFactory factory;
    private final DataSource dataSource;
    private final Environment environment;

    // Only administrators receive platform-wide results. A host never supplies the owner filter.
    private Long owner() {
        return SecurityUtils.hasRole("ADMIN") ? null : SecurityUtils.getCurrentUserId();
    }

    public record Overview(List<BookingRepository.Summary> totals, List<BookingRepository.Day> arrivals,
                           LocalDate today, Long applications) {}

    @GetMapping("/overview")
    public Overview overview() {
        Long owner = owner();
        LocalDate today = LocalDate.now();
        return new Overview(bookings.totals(owner), bookings.arrivals(owner, today.minusDays(7), today.plusDays(6)),
                today, owner == null ? users.countByHostingRequestedAtIsNotNull() : null);
    }

    public record Reservation(Long id, Long hotelId, String hotel, String room, String guest, LocalDate checkIn,
                              LocalDate checkOut, int rooms, BookingStatus status, BigDecimal amount) {
        static Reservation of(Booking b) {
            return new Reservation(b.getId(), b.getHotel().getId(), b.getHotel().getName(), b.getRoom().getType(),
                    b.getUser().getName(), b.getCheckInDate(), b.getCheckOutDate(), b.getRoomsCount(),
                    b.getStatus(), b.getTotalPrice());
        }
    }

    @GetMapping("/reservations")
    public ResultPage<Reservation> ledger(@RequestParam(required = false) BookingStatus status,
                                         @RequestParam(required = false) Long hotel,
                                         @RequestParam(defaultValue = "") String term,
                                         @RequestParam(defaultValue = "0") int page) {
        return ResultPage.from(bookings.ledger(owner(), hotel, status, term.strip(),
                PageRequest.of(Math.max(0, page), 12)).map(Reservation::of));
    }

    @GetMapping("/audit")
    @PreAuthorize("hasRole('ADMIN')")
    public ResultPage<AuditEntry> history(@RequestParam(defaultValue = "") String category,
                                          @RequestParam(defaultValue = "") String requestId,
                                          @RequestParam(required = false) Long actor,
                                          @RequestParam(defaultValue = "false") boolean errors,
                                          @RequestParam(defaultValue = "0") int page) {
        return ResultPage.from(audit.history(category, requestId, actor, errors, PageRequest.of(Math.max(0, page), 20)));
    }

    public record Database(String engine, String storage, boolean connected, Map<String, Long> rows,
                           Map<String, Long> sinceStartup) {}

    @GetMapping("/database")
    @PreAuthorize("hasRole('ADMIN')")
    public Database database() throws SQLException {
        var stats = factory.unwrap(SessionFactory.class).getStatistics();
        var counts = Map.of("Accounts", users.count(), "Properties", hotels.count(), "Rooms", rooms.count(),
                "Inventory nights", inventory.count(), "Bookings", bookings.count(), "Payments", payments.count(),
                "Payouts", payouts.count(), "Reviews", reviews.count(), "Audit events", audit.count());
        try (var connection = dataSource.getConnection()) {
            var meta = connection.getMetaData();
            String engine = meta.getDatabaseProductName();
            String storage = environment.matchesProfiles("local") ? "Local file" :
                    environment.matchesProfiles("demo") ? "In memory" : "Database server";
            return new Database(engine, storage, connection.isValid(2), counts,
                    stats.isStatisticsEnabled() ? Map.of("Statements prepared", stats.getPrepareStatementCount(),
                        "Transactions", stats.getTransactionCount(), "Rows inserted", stats.getEntityInsertCount(),
                        "Rows updated", stats.getEntityUpdateCount(), "Rows deleted", stats.getEntityDeleteCount()) : Map.of());
        }
    }
}
