package com.scoutcoral.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.URI;
import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class AuthRateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(AuthRateLimitFilter.class);

    private static final Set<String> PROTECTED_PATHS = Set.of(
            "/api/v1/auth/login",
            "/api/v1/auth/register",
            "/api/v1/auth/google"
    );

    private final ObjectMapper objectMapper;
    private final boolean enabled;
    private final int maxRequests;
    private final long windowMillis;
    private final int maxTrackedIps;
    private final ConcurrentHashMap<String, WindowCounter> counters = new ConcurrentHashMap<>();

    public AuthRateLimitFilter(
            ObjectMapper objectMapper,
            @Value("${app.security.rate-limit.enabled:true}") boolean enabled,
            @Value("${app.security.rate-limit.auth-max-requests:10}") int maxRequests,
            @Value("${app.security.rate-limit.window-seconds:60}") long windowSeconds,
            @Value("${app.security.rate-limit.max-tracked-ips:10000}") int maxTrackedIps
    ) {
        this.objectMapper = objectMapper;
        this.enabled = enabled;
        this.maxRequests = Math.max(1, maxRequests);
        this.windowMillis = Math.max(1L, windowSeconds) * 1000L;
        this.maxTrackedIps = Math.max(100, maxTrackedIps);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!enabled) {
            return true;
        }
        if (!HttpMethod.POST.matches(request.getMethod())) {
            return true;
        }
        return !PROTECTED_PATHS.contains(resolvePath(request));
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        long now = System.currentTimeMillis();
        evictIfNeeded(now);

        String clientIp = resolveClientIp(request);
        WindowCounter counter = counters.computeIfAbsent(clientIp, k -> new WindowCounter(now));
        long retryAfterSeconds = counter.tryConsumeAndGetRetryAfterSeconds(now, maxRequests, windowMillis);

        if (retryAfterSeconds > 0) {
            log.warn("event=rate_limit_exceeded path={} ip={}", resolvePath(request), clientIp);

            ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Muitas tentativas de autenticação. Aguarde alguns instantes antes de tentar novamente."
            );
            problem.setTitle("Muitas requisições");
            problem.setType(URI.create("https://scoutcoral.dev/errors/rate-limit-exceeded"));
            problem.setProperty("timestamp", Instant.now());
            problem.setProperty("retryAfterSeconds", retryAfterSeconds);

            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds));
            response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
            objectMapper.writeValue(response.getOutputStream(), problem);
            return;
        }

        filterChain.doFilter(request, response);
    }

    private void evictIfNeeded(long now) {
        if (counters.size() < maxTrackedIps) {
            return;
        }
        counters.entrySet().removeIf(entry -> entry.getValue().isExpired(now, windowMillis));
        if (counters.size() >= maxTrackedIps) {
            counters.clear();
        }
    }

    private String resolveClientIp(HttpServletRequest request) {
        String remoteAddr = request.getRemoteAddr();
        return (remoteAddr == null || remoteAddr.isBlank()) ? "unknown" : remoteAddr;
    }

    private String resolvePath(HttpServletRequest request) {
        String path = request.getServletPath();
        if (path == null || path.isEmpty()) {
            path = request.getRequestURI();
        }
        return path == null ? "" : path;
    }

    void resetCounters() {
        counters.clear();
    }

    private static final class WindowCounter {
        private long windowStartMillis;
        private int count;

        private WindowCounter(long now) {
            this.windowStartMillis = now;
            this.count = 0;
        }

        private synchronized long tryConsumeAndGetRetryAfterSeconds(long now, int maxRequests, long windowMillis) {
            if (now - windowStartMillis >= windowMillis) {
                windowStartMillis = now;
                count = 1;
                return 0L;
            }
            if (count < maxRequests) {
                count++;
                return 0L;
            }
            long remainingMillis = Math.max(1000L, windowMillis - (now - windowStartMillis));
            return (remainingMillis + 999L) / 1000L;
        }

        private synchronized boolean isExpired(long now, long windowMillis) {
            return now - windowStartMillis >= windowMillis;
        }
    }
}
