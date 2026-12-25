package com.budiluhur.tokogame.security;

import com.budiluhur.tokogame.repository.CustomerRepository;
import com.budiluhur.tokogame.repository.EmployeeRepository;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Locale;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtUtils jwtUtils;
    private final EmployeeRepository employees;
    private final CustomerRepository customers;
    private final StoreAccess store;

    public JwtAuthenticationFilter(JwtUtils jwtUtils, EmployeeRepository employees, CustomerRepository customers, StoreAccess store) {
        this.store = store;
        this.jwtUtils = jwtUtils;
        this.employees = employees;
        this.customers = customers;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            Claims claims = readClaims(header.substring(7));
            if (claims != null) {
                if (!"Karyawan".equalsIgnoreCase(claims.get("role", String.class)) || store.allows(request)) {
                    authenticate(claims);
                }
            }
        }
        filterChain.doFilter(request, response);
    }

    private Claims readClaims(String token) {
        try {
            return jwtUtils.parseClaims(token);
        } catch (JwtException | IllegalArgumentException ex) {
            return null;
        }
    }

    private void authenticate(Claims claims) {
        String role = claims.get("role", String.class);
        String username = claims.getSubject();
        if ("CUSTOMER".equals(role)) {
            if (username != null && customers.existsById(username)) {
                setAuthentication(username, role);
            }
            return;
        }

        String employeeId = claims.get("employeeId", String.class);
        if (employeeId != null) {
            employees.findById(employeeId)
                    .filter(e -> "Aktif".equals(e.getWorkStatus()) && e.getUsername().equals(username)
                            && e.getRole().equals(role))
                    .ifPresent(e -> setAuthentication(new StaffPrincipal(e.getId(), e.getUsername(), e.getRole()), role));
        }
    }

    private void setAuthentication(Object principal, String role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase(Locale.ROOT)))));
    }
}
