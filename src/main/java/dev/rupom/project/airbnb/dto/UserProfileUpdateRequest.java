package dev.rupom.project.airbnb.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserProfileUpdateRequest {
    @NotBlank(message = "Name cannot be blank")
    @Size(max = 100)
    private String name;
    @Pattern(regexp = "^(?:[+]?[0-9][0-9 ().-]{5,28}[0-9])?$", message = "Enter a valid phone number")
    @Size(max = 30)
    private String phone;
    @Size(max = 80)
    private String city;
    @Size(max = 80)
    private String country;
    @Size(max = 100)
    private String occupation;
    @Size(max = 120)
    private String languages;
    @Size(max = 600)
    private String bio;
    @Size(max = 60)
    private String timeZone;
}
