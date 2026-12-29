package dev.rupom.project.airbnb.controller;

import org.springframework.cache.annotation.CacheEvict;
import dev.rupom.project.airbnb.config.ActivityLog;
import dev.rupom.project.airbnb.dto.ResultPage;
import dev.rupom.project.airbnb.entity.AuditEntry;
import dev.rupom.project.airbnb.entity.User;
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

    @GetMapping("/admin/accounts")
    @PreAuthorize("hasRole('ADMIN')")
    public ResultPage<Account> directory(@RequestParam(defaultValue = "") String term,
                                         @RequestParam(defaultValue = "false") boolean pending,
                                         @RequestParam(defaultValue = "0") int page) {
        return ResultPage.from(users.directory(term.strip(), pending,
                PageRequest.of(Math.max(0, page), 12)).map(Account::of));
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
        return record(target, decision.name().toLowerCase(java.util.Locale.ROOT) + "Hosting");
    }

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
