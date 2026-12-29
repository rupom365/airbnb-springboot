package dev.rupom.project.airbnb.config;

import dev.rupom.project.airbnb.repository.ConversationRepository;
import dev.rupom.project.airbnb.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.security.core.Authentication;

import java.util.regex.Pattern;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@RequiredArgsConstructor
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final ConversationRepository conversations;
    private static final Pattern THREAD = Pattern.compile("/topic/conversations/([0-9]{1,18})");

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                var headers = message.getHeaders();
                var type = SimpMessageHeaderAccessor.getMessageType(headers);
                // Writes go through the REST service, which persists and validates each message.
                if (type == SimpMessageType.MESSAGE) return null;
                if (type != SimpMessageType.SUBSCRIBE) return message;
                var principal = SimpMessageHeaderAccessor.getUser(headers);
                if (!(principal instanceof Authentication auth)
                        || !(auth.getPrincipal() instanceof CustomUserDetails user)) return null;
                var destination = SimpMessageHeaderAccessor.getDestination(headers);
                if (destination == null) return null;
                var match = THREAD.matcher(destination);
                if (!match.matches()) return null;
                long id = Long.parseLong(match.group(1));
                return conversations.countForParticipant(id, user.getId()) == 1 ? message : null;
            }
        });
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        // In-memory message broker for broadcasting to /topic and direct to /queue
        config.enableSimpleBroker("/topic", "/queue");
        config.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // Register WebSocket endpoint with and without SockJS fallback
        registry.addEndpoint("/api/v1/ws")
                .withSockJS();

        registry.addEndpoint("/api/v1/ws");
    }
}
