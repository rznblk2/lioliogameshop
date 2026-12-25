package com.budiluhur.tokogame.controller;

import com.budiluhur.tokogame.model.PayrollRecord;
import com.budiluhur.tokogame.repository.PayrollRepository;
import com.budiluhur.tokogame.security.StaffPrincipal;
import com.budiluhur.tokogame.service.AttendanceService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

@RestController
@RequestMapping("/api/staff")
public class AttendanceController {
    private final AttendanceService attendance;
    private final PayrollRepository payrolls;

    public AttendanceController(AttendanceService attendance, PayrollRepository payrolls) {
        this.attendance = attendance;
        this.payrolls = payrolls;
    }

    @GetMapping("/attendance/today")
    public AttendanceService.Day today(@AuthenticationPrincipal StaffPrincipal principal) {
        return attendance.today(principal.getEmployeeId());
    }

    @PostMapping("/attendance/check-in")
    public AttendanceService.Day checkIn(@AuthenticationPrincipal StaffPrincipal principal) {
        return attendance.record(principal.getEmployeeId(), false);
    }

    @PostMapping("/attendance/check-out")
    public AttendanceService.Day checkOut(@AuthenticationPrincipal StaffPrincipal principal) {
        return attendance.record(principal.getEmployeeId(), true);
    }

    @GetMapping("/attendance/mine")
    public List<AttendanceService.Day> mine(@AuthenticationPrincipal StaffPrincipal principal, @RequestParam YearMonth month) {
        return attendance.history(principal.getEmployeeId(), month);
    }

    @PreAuthorize("hasRole('KARYAWAN')")
    @GetMapping("/payrolls/mine")
    public List<PayrollRecord> myPayrolls(@AuthenticationPrincipal StaffPrincipal principal) {
        return payrolls.findByEmployeeIdOrderByPaymentDateDescIdDesc(principal.getEmployeeId());
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/attendance")
    public List<AttendanceService.Day> history(@RequestParam String employeeId, @RequestParam YearMonth month) {
        return attendance.history(employeeId, month);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/attendance/day")
    public AttendanceService.Day day(@RequestParam String employeeId, @RequestParam LocalDate date) {
        return attendance.find(employeeId, date);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/attendance/day")
    public AttendanceService.Day correct(@RequestParam String employeeId, @RequestParam LocalDate date,
            @RequestBody AttendanceService.Correction correction,
            @AuthenticationPrincipal StaffPrincipal principal) {
        return attendance.correct(employeeId, date, correction, principal.getEmployeeId());
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/attendance/changes")
    public List<AttendanceService.Change> changes(@RequestParam String employeeId, @RequestParam LocalDate date) {
        return attendance.changes(employeeId, date);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/attendance/summary")
    public AttendanceService.Summary summary(@RequestParam String employeeId, @RequestParam YearMonth month) {
        return attendance.summarize(employeeId, month);
    }
}
