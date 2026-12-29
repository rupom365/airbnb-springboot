package dev.rupom.project.airbnb.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class RoomRequest {
    @NotBlank
    private String type;
    @NotNull
    @Positive
    private BigDecimal basePrice;
    private String[] photos;
    private String[] amenities;
    @NotNull
    @Positive
    private Integer totalCount;
    @NotNull
    @Positive
    private Integer capacity;
}
