package com.scoutcoral.dto;

import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ShortlistStatus;
import java.time.LocalDateTime;

public record ShortlistItemDto(
        Long id,
        Long clubNeedId,
        Position position,
        Long playerId,
        String playerName,
        double fitScore,
        ShortlistStatus status,
        String analystNotes,
        String consultedSalaryRange,
        String negotiationStage,
        LocalDateTime updatedAt,
        String videoUrl
) {}
