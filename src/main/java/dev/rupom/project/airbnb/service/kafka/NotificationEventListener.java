package dev.rupom.project.airbnb.service.kafka;

import dev.rupom.project.airbnb.config.KafkaConfig;
import dev.rupom.project.airbnb.dto.event.NotificationEvent;
import dev.rupom.project.airbnb.entity.AccountNotice;
import dev.rupom.project.airbnb.repository.NoticeRepository;
import dev.rupom.project.airbnb.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class NotificationEventListener {
    private final NoticeRepository notices;
    private final UserRepository users;

    @Transactional
    @EventListener
    @KafkaListener(topics = KafkaConfig.NOTIFICATION_TOPIC, groupId = "airbnb-group")
    public void handleNotificationEvent(NotificationEvent event) {
        if (event.getRecipientEmail() == null || event.getEventId() == null ||
                notices.existsByEventId(event.getEventId())) return;
        users.findByEmail(event.getRecipientEmail()).ifPresent(user ->
                notices.save(new AccountNotice(user.getId(), event.getEventId(),
                        String.valueOf(event.getNotificationType()), event.getDestination(),
                        event.getSubject(), event.getMessage())));
    }
}
