package dev.rupom.project.airbnb;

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
