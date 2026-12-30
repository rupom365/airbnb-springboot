package dev.rupom.project.airbnb;

import dev.rupom.project.airbnb.repository.AuditRepository;
import dev.rupom.project.airbnb.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

@ActiveProfiles("demo")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:test;MODE=PostgreSQL",
        "spring.datasource.username=sa", "spring.datasource.password="
})
class AirBnbApplicationTests {
    @Value("${local.server.port}")
    private int port;
    private final HttpClient client = HttpClient.newHttpClient();
    private final ObjectMapper json = new ObjectMapper();

    private String call(String method, String path, String token, Object body, int expected) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + (path.startsWith("/") ? path : "/api/v1/" + path)));
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (body != null) request.header("Content-Type", "application/json");
        request.method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(expected, response.statusCode(), method + " " + path);
        return response.body();
    }

    private JsonNode post(String path, String token, Object body, int expected) throws Exception {
        return json.readTree(call("POST", path, token, body, expected));
    }

    @Test
    void servesWebClientAndApiContract() throws Exception {
        assertTrue(call("GET", "/", null, null, 200).contains("ui/app.js"));
        assertTrue(call("GET", "/ui/app.js", null, null, 200).contains("/api/v1/"));
        var index = json.readTree(call("GET", "", null, null, 200));
        assertEquals("/api/v1/v3/api-docs", index.get("openapi").asString());
        assertTrue(call("GET", "swagger-ui/index.html", null, null, 200).contains("Swagger UI"));
        var paths = json.readTree(call("GET", "v3/api-docs", null, null, 200)).get("paths");
        assertTrue(paths.has("/api/v1/hotels/search"));
        assertTrue(paths.has("/api/v1/bookings"));
        call("GET", "bookings/my-bookings", null, null, 401);
    }

    @Test
    void calendarIsRestrictedAndRejectsStaleBatchesAtomically() throws Exception {
        String host = login("host");
        String guest = login("guest");
        String path = "admin/operations/calendar";
        String range = "?start=" + LocalDate.now().plusDays(49);
        call("GET", path + range, guest, null, 403);
        call("GET", path + range + "&days=32", host, null, 400);
        var slots = json.readTree(call("GET", path + range, host, null, 200));
        var first = slots.get(0);
        var second = slots.get(1);
        var selection = Map.of("id", first.get("id").asLong(), "version", first.get("version").asLong());
        var stale = Map.of("id", second.get("id").asLong(), "version", -1);
        boolean close = !first.get("closed").asBoolean();
        call("PATCH", path, host, Map.of("slots", List.of(selection, stale), "closed", close), 409);
        var batch = Map.of("slots", List.of(selection), "closed", close);
        call("PATCH", path, guest, batch, 403);
        assertEquals(1, json.readTree(call("PATCH", path, host, batch, 200)).get("changed").asInt());
        call("PATCH", path, host, batch, 409);
        var report = json.readTree(call("GET", "admin/operations/performance?start=" + LocalDate.now().minusDays(10),
                host, null, 200));
        assertTrue(report.get("properties").get(0).get("nights").asLong() >= 4);
        assertTrue(report.get("daily").get(0).get("capacity").asLong() > 0);
        call("GET", "admin/operations/performance" + range, guest, null, 403);
    }

    @Autowired
    private dev.rupom.project.airbnb.service.kafka.KafkaEventProducer events;

    @Test
    void localEventsReachOnlyTheRecipientAndSupportReadState() throws Exception {
        var account = post("auth/signup", null, Map.of("name", "Traveller", "email", "alerts@example.com",
                "password", "test-password"), 201);
        String token = account.get("token").asString();
        String profile = "users/profile";
        call("PUT", profile, token, Map.of("name", "Lee", "phone", "abc"), 400);
        call("PUT", profile, token, Map.of("name", "Lee", "city", "Dhaka", "timeZone", "Asia/Dhaka",
                "phone", "+880123456789", "bio", "Travel writer"), 200);
        var member = json.readTree(call("GET", profile, token, null, 200));
        assertEquals("Dhaka", member.get("city").asString());
        assertEquals("Asia/Dhaka", member.get("timeZone").asString());
        String path = "admin/accounts/" + account.get("id").asLong();
        call("GET", path, token, null, 403);
        assertFalse(call("GET", path, login("admin"), null, 200).contains("+880123456789"));
        var event = dev.rupom.project.airbnb.dto.event.BookingEvent.builder()
                .eventId("hold-inbox-test").guestEmail("alerts@example.com").hotelName("Bay")
                .eventType(dev.rupom.project.airbnb.dto.event.BookingEventType.INITIATED).build();
        events.publishBookingEvent(event);
        events.publishBookingEvent(event);
        assertTrue(json.readTree(call("GET", "workspace/sign-ins", token, null, 200)).isEmpty());
        assertFalse(json.readTree(call("GET", "workspace/sign-ins", login("guest"), null, 200)).isEmpty());
        assertEquals("1", call("GET", "notifications/unread", token, null, 200));
        var row = json.readTree(call("GET", "notifications?unread=true", token, null, 200)).get("items").get(0);
        assertEquals("BOOKING_CREATED", row.get("kind").asString());
        String item = "notifications/" + row.get("id").asLong() + "?read=";
        call("PATCH", item + "true", login("guest"), null, 404);
        assertEquals("0", call("PATCH", item + "true", token, null, 200));
        assertEquals("1", call("PATCH", item + "false", token, null, 200));
        assertEquals("0", call("POST", "notifications/read-all", token, null, 200));
    }

    private String login(String role) throws Exception {
        return post("auth/login", null, Map.of("email", role + "@airbnb.com", "password", role + "123"), 200)
                .get("token").asString();
    }

    @Test
    void hostingChangesApplyImmediatelyAndStayScoped() throws Exception {
        var applicant = post("auth/signup", null, Map.of("name", "New Host", "email", "newhost@example.com",
                "password", "test-password"), 201);
        String token = applicant.get("token").asString();
        String admin = login("admin");
        String path = "admin/accounts/" + applicant.get("id").asLong() + "/hosting/";
        post("workspace/hosting-request", token, null, 200);
        var history = json.readTree(call("GET", "admin/operations/audit?category=Access", admin, null, 200));
        String requestId = history.get("items").get(0).get("requestId").asString();
        var trace = json.readTree(call("GET", "admin/operations/audit?requestId=" + requestId, admin, null, 200));
        assertEquals(2, trace.get("total").asInt());
        post("workspace/hosting-request", token, null, 409);
        assertEquals(1, json.readTree(call("GET", "admin/accounts?pending=true&term=newhost", admin, null, 200))
                .get("total").asInt());
        post(path + "DECLINE", admin, null, 200);
        post("workspace/hosting-request", token, null, 200);
        post(path + "GRANT", admin, null, 200);
        assertEquals(0, json.readTree(call("GET", "admin/operations/reservations", token, null, 200))
                .get("total").asInt());
        assertTrue(json.readTree(call("GET", "admin/operations/overview", token, null, 200))
                .get("totals").isEmpty());
        String calendar = "admin/operations/calendar";
        String start = "?start=" + LocalDate.now();
        assertTrue(json.readTree(call("GET", calendar + start, token, null, 200)).isEmpty());
        var foreign = json.readTree(call("GET", calendar + start, admin, null, 200)).get(0);
        call("PATCH", calendar, token, Map.of("slots", List.of(Map.of(
                "id", foreign.get("id").asLong(), "version", foreign.get("version").asLong())), "closed", true), 400);
        var report = json.readTree(call("GET", "admin/operations/performance?start=" + LocalDate.now().minusDays(10),
                token, null, 200));
        assertTrue(report.get("properties").isEmpty());
        assertTrue(report.get("daily").isEmpty());
        post(path + "REVOKE", admin, null, 200);
        assertFalse(call("GET", "workspace/me", token, null, 200).contains("Manager"));
        call("GET", "admin/operations/overview", token, null, 403);
    }

    @Test
    void onlyAdminsManagePeopleAndDatabaseActivity() throws Exception {
        String host = login("host");
        String admin = login("admin");
        assertEquals(2, json.readTree(call("GET", "admin/accounts?size=2", admin, null, 200)).get("items").size());
        assertEquals(1, json.readTree(call("GET", "admin/accounts?role=Admin", admin, null, 200)).get("total").asInt());
        for (String path : List.of("admin/accounts", "admin/operations/activity-mix", "admin/operations/database", "admin/operations/audit")) {
            call("GET", path, host, null, 403);
            call("GET", path, admin, null, 200);
        }
        var rows = json.readTree(call("GET", "admin/operations/database", admin, null, 200)).get("rows");
        assertTrue(rows.get("Properties").asLong() >= 3);
        var directory = json.readTree(call("GET", "admin/accounts?term=host%40airbnb.com", admin, null, 200));
        var user = directory.get("items").get(0);
        assertFalse(user.has("password"));
        post("admin/accounts/" + user.get("id").asLong() + "/hosting/REVOKE", admin, null, 409);
    }

    @Test
    void auditRollsBackWithEntityChanges(
            @Autowired PlatformTransactionManager manager,
            @Autowired UserRepository users,
            @Autowired AuditRepository audit) {
        long before = audit.count();
        new TransactionTemplate(manager).executeWithoutResult(transaction -> {
            var user = users.findByEmail("guest@airbnb.com").orElseThrow();
            user.setName("Temporary name");
            users.flush();
            assertEquals(before + 1, audit.count());
            transaction.setRollbackOnly();
        });
        assertEquals(before, audit.count());
        assertNotEquals("Temporary name", users.findByEmail("guest@airbnb.com").orElseThrow().getName());
    }

    @Test
    void logsMetadataForChangesAndFailedActions() throws Exception {
        String admin = login("admin");
        post("auth/login", null, Map.of("email", "guest@airbnb.com", "password", "wrong-pass"), 401);
        String errors = call("GET", "admin/operations/audit?category=Auth&errors=true", admin, null, 200);
        assertFalse(errors.contains("wrong-pass"));
        assertEquals(401, json.readTree(errors).get("items").get(0).get("status").asInt());
        String changes = call("GET", "admin/operations/audit?category=Database", admin, null, 200);
        assertFalse(changes.contains("guest@airbnb.com"));
        assertTrue(json.readTree(changes).get("total").asInt() >= 10);
    }

    @Test
    void signupCreatesGuestAndNormalizesEmail() throws Exception {
        var signup = Map.of("name", "Guest", "email", "Traveller@example.com", "password", "test-password");
        var account = post("auth/signup", null, signup, 201);
        assertEquals("traveller@example.com", account.get("email").asString());
        assertEquals("User", account.get("roles").get(0).asString());
        post("auth/signup", null, signup, 409);
    }

    @Test
    void hostPublishesAndApprovesStayBeforePayment() throws Exception {
        String host = post("auth/login", null, Map.of("email", "host@airbnb.com", "password", "host123"), 200)
                .get("token").asString();
        String guest = post("auth/login", null, Map.of("email", "guest@airbnb.com", "password", "guest123"), 200)
                .get("token").asString();
        long hotel = post("admin/hotels", host, Map.of("name", "Cedar House", "city", "Basel",
                "instantBookable", false, "active", false, "cleaningFee", 20, "weeklyDiscountPercent", 0,
                "cancellationPolicy", "FLEXIBLE"), 201).get("id").asLong();
        String path = "admin/hotels/" + hotel;
        call("PATCH", path, host, Map.of("name", "Cedar Lodge"), 200);
        long room = post(path + "/rooms", host, Map.of("type", "Suite", "totalCount", 1,
                "basePrice", 100, "capacity", 2), 201).get("id").asLong();
        call("PATCH", "admin/hotels/activate/" + hotel, host, null, 200);
        var start = LocalDate.now().plusDays(3);
        var reservation = post("bookings", guest, Map.of("hotelId", hotel, "roomId", room,
                "checkInDate", start.toString(), "checkOutDate", start.plusDays(2).toString(),
                "roomsCount", 1, "guests", List.of(Map.of("name", "Traveller", "gender", "OTHER"))), 201);
        assertEquals("REQUESTED", reservation.get("status").asString());
        long booking = reservation.get("id").asLong();
        var payment = Map.of("bookingId", booking, "amount", reservation.get("totalPrice"), "paymentMethod", "CREDIT_CARD");
        post("payments/process", guest, payment, 400);
        post(path + "/bookings/" + booking + "/accept", host, null, 200);
        assertEquals("CONFIRMED", post("payments/process", guest, payment, 200).get("status").asString());
    }

    @Test
    void bookPayMessageAndCancel() throws Exception {
        String guest = post("auth/login", null, Map.of("email", "guest@airbnb.com", "password", "guest123"), 200)
                .get("token").asString();
        var start = LocalDate.now().plusDays(5);
        var end = start.plusDays(2);
        var dates = "?roomsCount=1&checkInDate=" + start + "&checkOutDate=" + end;
        var hotel = json.readTree(call("GET", "hotels/search" + dates + "&city=Paris", null, null, 200)).get(0);
        long id = hotel.get("id").asLong();
        long room = hotel.get("availableRooms").get(0).get("roomId").asLong();
        var quote = json.readTree(call("GET", "hotels/" + id + "/rooms/" + room + "/pricing" + dates, null, null, 200));
        var reservation = post("bookings", guest, Map.of("hotelId", id, "roomId", room,
                "checkInDate", start.toString(), "checkOutDate", end.toString(), "roomsCount", 1,
                "guests", List.of(Map.of("name", "Traveller", "gender", "OTHER"))), 201);
        assertEquals("RESERVED", reservation.get("status").asString());
        assertEquals(quote.get("totalPrice"), reservation.get("totalPrice"));
        long booking = reservation.get("id").asLong();
        var payment = Map.of("bookingId", booking, "amount", reservation.get("totalPrice"), "paymentMethod", "CREDIT_CARD");
        assertEquals("CONFIRMED", post("payments/process", guest, payment, 200).get("status").asString());
        post("payments/process", guest, payment, 400);
        post("reviews", guest, Map.of("bookingId", booking, "overallRating", 5, "comment", "Early"), 400);
        post("bookings/" + booking + "/messages", guest, Map.of("content", "Arrival time?"), 201);
        assertEquals("CANCELLED", post("bookings/" + booking + "/cancel", guest, null, 200).get("status").asString());
    }
}
