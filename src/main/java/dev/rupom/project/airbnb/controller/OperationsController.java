package dev.rupom.project.airbnb.controller;

import dev.rupom.project.airbnb.dto.ResultPage;
import dev.rupom.project.airbnb.entity.AuditEntry;
import dev.rupom.project.airbnb.entity.Booking;
import dev.rupom.project.airbnb.entity.enums.BookingStatus;
import dev.rupom.project.airbnb.repository.*;
import dev.rupom.project.airbnb.util.SecurityUtils;
import jakarta.persistence.EntityManagerFactory;
import dev.rupom.project.airbnb.config.ActivityLog;
import dev.rupom.project.airbnb.entity.Inventory;
import dev.rupom.project.airbnb.exception.BadRequestException;
import dev.rupom.project.airbnb.exception.ConflictException;
import java.util.HashMap;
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


    public record Slot(Long id, long version, Long hotelId, String hotel, Long roomId, String room,
                       LocalDate date, int total, int reserved, boolean closed, BigDecimal rate) {
        static Slot of(Inventory i) {
            return new Slot(i.getId(), i.getVersion(), i.getHotel().getId(), i.getHotel().getName(),
                    i.getRoom().getId(), i.getRoom().getType(), i.getDate(), i.getTotalCount(),
                    i.getBookedCount(), i.getClosed(), i.getPrice());
        }
    }

    @GetMapping("/calendar")
    public List<Slot> calendar(@RequestParam LocalDate start, @RequestParam(defaultValue = "7") int days,
                               @RequestParam(required = false) Long hotel) {
        if (days < 1 || days > 31) throw new BadRequestException("Choose between 1 and 31 days.");
        return inventory.calendar(owner(), hotel, start, start.plusDays(days - 1)).stream().map(Slot::of).toList();
    }

    public record Selection(Long id, Long version) {}
    public record Batch(List<Selection> slots, Boolean closed) {}

    @PatchMapping("/calendar")
    @Transactional
    public Map<String, Integer> changeAvailability(@RequestBody Batch batch) {
        if (batch.closed() == null || batch.slots() == null || batch.slots().isEmpty() || batch.slots().size() > 100)
            throw new BadRequestException("Select 1 to 100 dates and an availability status.");
        var versions = new HashMap<Long, Long>();
        for (var slot : batch.slots()) {
            if (slot == null || slot.id() == null || slot.version() == null ||
                    versions.put(slot.id(), slot.version()) != null)
                throw new BadRequestException("Each date must have a unique ID and a version.");
        }
        var selected = inventory.editable(owner(), versions.keySet());
        if (selected.size() != versions.size()) throw new BadRequestException("Invalid inventory selection.");
        LocalDate today = LocalDate.now();
        int changed = 0;
        for (Inventory i : selected) {
            if (i.getDate().isBefore(today)) throw new BadRequestException("Past dates cannot be changed.");
            if (i.getVersion() != versions.get(i.getId()))
                throw new ConflictException("Availability changed. Refresh the calendar and try again.");
            if (i.getClosed().equals(batch.closed())) continue;
            i.setClosed(batch.closed());
            changed++;
            audit.save(new AuditEntry(SecurityUtils.getCurrentUserId(), "Database",
                    batch.closed() ? "CLOSE" : "OPEN", "Inventory #" + i.getId() + " / room #" +
                    i.getRoom().getId() + " / " + i.getDate(), 200, 0, ActivityLog.requestId()));
        }
        inventory.flush();
        return Map.of("changed", changed);
    }

    public record Report(List<BookingRepository.Performance> properties, List<InventoryRepository.Capacity> daily) {}

    @GetMapping("/performance")
    public Report performance(@RequestParam LocalDate start,
                                                           @RequestParam(defaultValue = "30") int days) {
        if (days < 1 || days > 366) throw new BadRequestException("Choose between 1 and 366 days.");
        LocalDate end = start.plusDays(days - 1);
        return new Report(bookings.performance(owner(), start, end), inventory.capacity(owner(), start, end));
    }

    public record Overview(List<BookingRepository.Summary> totals, List<BookingRepository.Day> arrivals,
                           LocalDate today, Long applications) {}

    @GetMapping("/activity-mix")
    @PreAuthorize("hasRole('ADMIN')")
    public List<AuditRepository.Volume> activityMix() {
        return audit.volume(java.time.Instant.now().minus(java.time.Duration.ofDays(7)));
    }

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
                                         @RequestParam(defaultValue = "12") int size,
                                         @RequestParam(defaultValue = "0") int page) {
        return ResultPage.from(bookings.ledger(owner(), hotel, status, term.strip(),
                PageRequest.of(Math.max(0, page), Math.clamp(size, 1, 100))).map(Reservation::of));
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
