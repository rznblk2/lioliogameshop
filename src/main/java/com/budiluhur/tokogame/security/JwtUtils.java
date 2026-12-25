package com.budiluhur.tokogame.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.util.Date;
import java.time.LocalDate;
import com.budiluhur.tokogame.service.AttendanceService;

@Component
public class JwtUtils {

    private final Key signingKey;
    private final long jwtExpirationMs;

    public JwtUtils(
            @Value("${app.jwt.secret}") String secret,
            @Value("${app.jwt.expiration-ms}") long jwtExpirationMs) {
        this.signingKey = secret.isBlank()
                ? Keys.secretKeyFor(SignatureAlgorithm.HS256)
                : Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.jwtExpirationMs = jwtExpirationMs;
    }

    public String generateToken(String username, String role, String employeeId) {
        long expiration = System.currentTimeMillis() + jwtExpirationMs;
        if ("Karyawan".equalsIgnoreCase(role)) {
            long midnight = LocalDate.now(AttendanceService.STORE_ZONE).plusDays(1)
                    .atStartOfDay(AttendanceService.STORE_ZONE).toInstant().toEpochMilli();
            expiration = Math.min(expiration, midnight);
        }
        return Jwts.builder()
                .setSubject(username)
                .claim("role", role)
                .claim("employeeId", employeeId)
                .setIssuedAt(new Date())
                .setExpiration(new Date(expiration))
                .signWith(signingKey, SignatureAlgorithm.HS256)
                .compact();
    }

    public Claims parseClaims(String token) {
        return Jwts.parserBuilder()
                .setSigningKey(signingKey)
                .build()
                .parseClaimsJws(token)
                .getBody();
    }

    public String generateCustomerToken(String customerId) {
        return generateToken(customerId, "CUSTOMER", null);
    }
}
