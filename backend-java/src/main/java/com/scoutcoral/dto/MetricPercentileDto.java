package com.scoutcoral.dto;

public record MetricPercentileDto(
        String key,
        String label,
        int percentile,
        String summaryText
) {}
