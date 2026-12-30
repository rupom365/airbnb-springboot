package dev.rupom.project.airbnb.controller;

import dev.rupom.project.airbnb.dto.ResultPage;
import dev.rupom.project.airbnb.entity.AccountNotice;
import dev.rupom.project.airbnb.exception.ResourceNotFoundException;
import dev.rupom.project.airbnb.repository.NoticeRepository;
import dev.rupom.project.airbnb.util.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.Instant;

@RestController
@RequestMapping("/notifications")
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NotificationController {
    private final NoticeRepository notices;

    public record Item(Long id, String kind, String destination, String subject, String message,
                       Instant createdAt, Instant readAt) {
        static Item from(AccountNotice n) {
            return new Item(n.getId(), n.getKind(), n.getDestination(), n.getSubject(), n.getMessage(),
                    n.getCreatedAt(), n.getReadAt());
        }
    }

    @GetMapping
    public ResultPage<Item> inbox(@RequestParam(defaultValue = "false") boolean unread,
                                  @RequestParam(defaultValue = "0") int page) {
        return ResultPage.from(notices.inbox(SecurityUtils.getCurrentUserId(), unread,
                PageRequest.of(Math.max(0, page), 15)).map(Item::from));
    }

    @GetMapping("/unread")
    public long unread() {
        return notices.countByRecipientIdAndReadAtIsNull(SecurityUtils.getCurrentUserId());
    }

    @PatchMapping("/{id}")
    @Transactional
    public long mark(@PathVariable Long id, @RequestParam boolean read) {
        if (notices.mark(SecurityUtils.getCurrentUserId(), id, read ? Instant.now() : null) == 0)
            throw new ResourceNotFoundException("Notification not found.");
        return unread();
    }

    @PostMapping("/read-all")
    @Transactional
    public long markAll() {
        notices.markAll(SecurityUtils.getCurrentUserId(), Instant.now());
        return unread();
    }
}
