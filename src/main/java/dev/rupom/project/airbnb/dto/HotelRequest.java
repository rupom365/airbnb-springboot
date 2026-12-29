package dev.rupom.project.airbnb.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.PositiveOrZero;
import dev.rupom.project.airbnb.entity.ContactInfo;
import dev.rupom.project.airbnb.entity.enums.CancellationPolicy;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class HotelRequest {
    @NotBlank
    private String name;
    @NotBlank
    private String city;
    private Double latitude;
    private Double longitude;
    private String[] photos;
    private String[] amenities;
    private ContactInfo contactInfo;
    private Boolean active;
    @PositiveOrZero
    private BigDecimal cleaningFee;
    @Min(0)
    @Max(100)
    private BigDecimal weeklyDiscountPercent;
    private CancellationPolicy cancellationPolicy;
    private Boolean instantBookable;
}
