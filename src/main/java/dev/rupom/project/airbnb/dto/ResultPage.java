package dev.rupom.project.airbnb.dto;

import org.springframework.data.domain.Page;
import java.util.List;

public record ResultPage<T>(List<T> items, long total, int page, int pages) {
    public static <T> ResultPage<T> from(Page<T> result) {
        return new ResultPage<>(result.getContent(), result.getTotalElements(),
                result.getNumber(), result.getTotalPages());
    }
}
