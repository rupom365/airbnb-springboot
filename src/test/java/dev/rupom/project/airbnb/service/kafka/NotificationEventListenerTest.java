package dev.rupom.project.airbnb.service.kafka;

import dev.rupom.project.airbnb.dto.event.NotificationEvent;
import dev.rupom.project.airbnb.dto.event.NotificationType;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.mockito.Mockito.*;
import dev.rupom.project.airbnb.entity.User;
import dev.rupom.project.airbnb.repository.NoticeRepository;
import dev.rupom.project.airbnb.repository.UserRepository;

class NotificationEventListenerTest {

    private final NoticeRepository notices = mock(NoticeRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final NotificationEventListener listener = new NotificationEventListener(notices, users);

    @Test
    void handleNotificationEvent_PersistsRecipientNotice() {
        NotificationEvent event = NotificationEvent.builder()
                .eventId("notif-1")
                .recipientEmail("user@example.com")
                .recipientName("Alice")
                .subject("Test Notification")
                .message("This is a test notification message.")
                .notificationType(NotificationType.BOOKING_CONFIRMED)
                .timestamp(Instant.now())
                .build();

        when(users.findByEmail("user@example.com")).thenReturn(java.util.Optional.of(User.builder().id(9L).build()));
        listener.handleNotificationEvent(event);
        verify(notices).save(argThat(n -> n.getRecipientId().equals(9L) && n.getSubject().equals("Test Notification")));
    }
}
