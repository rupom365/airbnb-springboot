package dev.rupom.project.airbnb.controller;

import org.springframework.cache.annotation.CacheEvict;
import dev.rupom.project.airbnb.config.ActivityLog;
import dev.rupom.project.airbnb.dto.ResultPage;
import dev.rupom.project.airbnb.entity.AuditEntry;
import dev.rupom.project.airbnb.entity.User;
import dev.rupom.project.airbnb.entity.AccountNotice;
import dev.rupom.project.airbnb.entity.enums.UserRole;
import dev.rupom.project.airbnb.exception.ConflictException;
import dev.rupom.project.airbnb.exception.ResourceNotFoundException;
import dev.rupom.project.airbnb.repository.*;
import dev.rupom.project.airbnb.util.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.Set;

@RestController
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AccessController {
    private final NoticeRepository notices;
    private final UserRepository users;
    private final HotelRepository hotels;
    private final AuditRepository audit;

    public record Account(Long id, String name, String email, Set<UserRole> roles, LocalDateTime createdAt,
                          LocalDateTime hostingRequestedAt, LocalDateTime hostingDeclinedAt) {
        static Account of(User u) {
            return new Account(u.getId(), u.getName(), u.getEmail(), Set.copyOf(u.getRoles()), u.getCreatedAt(),
                    u.getHostingRequestedAt(), u.getHostingDeclinedAt());
        }
    }

    @GetMapping("/workspace/me")
    public Account account() {
        return Account.of(users.findById(SecurityUtils.getCurrentUserId()).orElseThrow());
    }

    @GetMapping("/workspace/sign-ins")
    public java.util.List<java.time.Instant> signIns() {
        return audit.findTop5ByActorIdAndCategoryAndActionAndStatusOrderByIdDesc(
                SecurityUtils.getCurrentUserId(), "Auth", "login", 200)
                .stream().map(AuditEntry::getOccurredAt).toList();
    }

    @GetMapping("/admin/accounts")
    @PreAuthorize("hasRole('ADMIN')")
    public ResultPage<Account> directory(@RequestParam(defaultValue = "") String term,
                                         @RequestParam(defaultValue = "false") boolean pending,
                                         @RequestParam(defaultValue = "All") String role,
                                         @RequestParam(defaultValue = "12") int size,
                                         @RequestParam(defaultValue = "0") int page) {
        return ResultPage.from(users.directory(term.strip(), pending, role,
                PageRequest.of(Math.max(0, page), Math.clamp(size, 1, 100))).map(Account::of));
    }

    @PostMapping("/workspace/hosting-request")
    @Transactional
    public Account requestHosting() {
        User user = locked(SecurityUtils.getCurrentUserId());
        if (isHost(user) || user.getHostingRequestedAt() != null) {
            throw new ConflictException("Hosting is already enabled or awaiting review.");
        }
        user.setHostingRequestedAt(LocalDateTime.now());
        user.setHostingDeclinedAt(null);
        for (User admin : users.findByRolesContaining(UserRole.Admin)) {
            notifyAccount(admin, "accounts", "New hosting application", user.getName() + " requested host access.");
        }
        notifyAccount(user, "overview", "Application submitted", "An administrator will review your hosting request.");
        return record(user, "requestHosting");
    }

    public enum Decision { GRANT, DECLINE, REVOKE }

    @PostMapping("/admin/accounts/{id}/hosting/{decision}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    @CacheEvict(value = "userProfiles", key = "#id")
    public Account decide(@PathVariable Long id, @PathVariable Decision decision) {
        User target = locked(id);
        if (target.getRoles().contains(UserRole.Admin) || id.equals(SecurityUtils.getCurrentUserId())) {
            throw new ConflictException("Administrator access cannot be changed here.");
        }
        switch (decision) {
            case GRANT -> {
                if (isHost(target)) throw new ConflictException("Already a host.");
                target.getRoles().add(UserRole.Manager);
            }
            case DECLINE -> {
                if (target.getHostingRequestedAt() == null) throw new ConflictException("No open application.");
            }
            case REVOKE -> {
                if (!isHost(target)) throw new ConflictException("Already a guest.");
                if (hotels.existsByOwnerId(id)) throw new ConflictException("This host still owns properties.");
                target.getRoles().remove(UserRole.Manager);
            }
        }
        target.setHostingRequestedAt(null);
        target.setHostingDeclinedAt(decision == Decision.DECLINE ? LocalDateTime.now() : null);
        notifyAccount(target, "overview", "Hosting access updated", switch (decision) {
            case GRANT -> "Your host dashboard is ready. Add a property to start hosting.";
            case DECLINE -> "Your application was declined. You can apply again from your dashboard.";
            case REVOKE -> "Hosting access was removed. Your personal trips are still available.";
        });
        return record(target, decision.name().toLowerCase(java.util.Locale.ROOT) + "Hosting");
    }

    private void notifyAccount(User user, String destination, String title, String body) {
        notices.save(new AccountNotice(user.getId(), java.util.UUID.randomUUID().toString(), "HOSTING",
                destination, title, body));
    }

    @GetMapping("/admin/accounts/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public Member member(@PathVariable Long id) {
        User user = users.findById(id).orElseThrow(() -> new ResourceNotFoundException("Account not found."));
        return new Member(Account.of(user), user.getCity(), user.getCountry(), user.getOccupation(),
                user.getLanguages(), user.getBio());
    }

    public record Member(Account account, String city, String country, String occupation,
                         String languages, String bio) {}

    private boolean isHost(User user) {
        return user.getRoles().contains(UserRole.Manager) || user.getRoles().contains(UserRole.Admin);
    }

    private User locked(Long id) {
        return users.lockAccount(id).orElseThrow(() -> new ResourceNotFoundException("Account not found."));
    }

    private Account record(User user, String action) {
        audit.save(new AuditEntry(SecurityUtils.getCurrentUserId(), "Access", action, "Account #" + user.getId(),
                200, 0, ActivityLog.requestId()));
        return Account.of(user);
    }
}
