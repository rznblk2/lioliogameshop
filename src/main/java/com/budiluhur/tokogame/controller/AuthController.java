package com.budiluhur.tokogame.controller;

import com.budiluhur.tokogame.dto.AuthResponse;
import com.budiluhur.tokogame.dto.CustomerRequest;
import com.budiluhur.tokogame.dto.LoginRequest;
import com.budiluhur.tokogame.exception.BusinessValidationException;
import com.budiluhur.tokogame.model.Customer;
import com.budiluhur.tokogame.model.Employee;
import com.budiluhur.tokogame.repository.CustomerRepository;
import com.budiluhur.tokogame.repository.EmployeeRepository;
import com.budiluhur.tokogame.security.JwtUtils;
import com.budiluhur.tokogame.service.CatalogService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import jakarta.servlet.http.HttpServletRequest;
import com.budiluhur.tokogame.security.StoreAccess;
import com.budiluhur.tokogame.service.AttendanceService;
import org.springframework.dao.DataAccessException;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final EmployeeRepository employeeRepository;
    private final CustomerRepository customerRepository;
    private final CatalogService catalogService;
    private final JwtUtils jwtUtils;
    private final AttendanceService attendance;
    private final StoreAccess store;
    private final PasswordEncoder passwordEncoder;

    public record CustomerSession(String token, Customer customer) {}

    public AuthController(
            EmployeeRepository employeeRepository,
            CustomerRepository customerRepository,
            CatalogService catalogService,
            JwtUtils jwtUtils,
            AttendanceService attendance, StoreAccess store, PasswordEncoder passwordEncoder) {
        this.attendance = attendance;
        this.store = store;
        this.employeeRepository = employeeRepository;
        this.customerRepository = customerRepository;
        this.catalogService = catalogService;
        this.jwtUtils = jwtUtils;
        this.passwordEncoder = passwordEncoder;
    }

    @PostMapping("/login")
    public ResponseEntity<?> staffLogin(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        Employee emp = employeeRepository.findActiveByIdentifier(request.getUsername().trim())
                .orElse(null);
        if (emp == null || !matches(request.getPassword(), emp.getPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Username/ID staf atau kata sandi salah."));
        }
        boolean employee = "Karyawan".equalsIgnoreCase(emp.getRole());
        if (employee && !store.allows(http)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Gunakan komputer lokal toko untuk masuk sebagai karyawan."));
        }
        if (!isEncoded(emp.getPassword())) {
            emp.setPassword(passwordEncoder.encode(request.getPassword()));
            employeeRepository.save(emp);
        }
        String token = jwtUtils.generateToken(emp.getUsername(), emp.getRole(), emp.getId());
        AuthResponse response = new AuthResponse(token, emp.getId(), emp.getUsername(),
                emp.getName(), emp.getRole(), emp.getPositionTitle());
        if (employee) {
            try {
                var result = attendance.onLogin(emp.getId(), request.isConfirmOvertime());
                if (result.needsConfirmation()) {
                    return ResponseEntity.ok(Map.of("confirmOvertime", true));
                }
                response.setAttendanceMessage(result.message());
            } catch (DataAccessException ex) {
                return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                        .body(Map.of("error", "Absensi gagal disimpan. Silakan masuk ulang atau hubungi admin."));
            }
        }
        return ResponseEntity.ok(response);
    }

    @PostMapping("/customer/login")
    public ResponseEntity<?> customerLogin(@Valid @RequestBody LoginRequest request) {
        Customer c = customerRepository.findByEmailIgnoreCase(request.getUsername().trim()).orElse(null);
        if (c == null || !matches(request.getPassword(), c.getPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Email atau kata sandi salah."));
        }
        if (!isEncoded(c.getPassword())) {
            c.setPassword(passwordEncoder.encode(request.getPassword()));
            customerRepository.save(c);
        }
        return ResponseEntity.ok(customerSession(c));
    }

    @PostMapping("/customer/register")
    public ResponseEntity<CustomerSession> customerRegister(@Valid @RequestBody CustomerRequest request) {
        if (request.getEmail() == null || request.getEmail().isBlank()) {
            throw new BusinessValidationException("Email wajib diisi saat mendaftar.");
        }
        if (request.getPassword() == null || request.getPassword().isBlank()) {
            throw new BusinessValidationException("Kata sandi wajib diisi saat mendaftar.");
        }
        Customer saved = catalogService.saveCustomer(null, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(customerSession(saved));
    }

    private CustomerSession customerSession(Customer customer) {
        return new CustomerSession(jwtUtils.generateCustomerToken(customer.getId()), customer);
    }

    private boolean matches(String raw, String stored) {
        return stored != null && (isEncoded(stored) ? passwordEncoder.matches(raw, stored) : stored.equals(raw));
    }

    private boolean isEncoded(String value) {
        return value.startsWith("$2a$") || value.startsWith("$2b$") || value.startsWith("$2y$");
    }
}
