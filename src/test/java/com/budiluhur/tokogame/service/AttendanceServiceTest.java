package com.budiluhur.tokogame.service;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.*;

class AttendanceServiceTest {
    private static final LocalDate DATE = LocalDate.of(2026, 12, 21);

    private AttendanceService.Day weekday(String in, String out, String approval) {
        return AttendanceService.describe("KRY", DATE, LocalTime.of(9, 0), LocalTime.of(18, 0),
                DATE.atTime(LocalTime.parse(in)), out == null ? null : DATE.atTime(LocalTime.parse(out)),
                null, approval, 50_000);
    }

    @Test
    void attendanceRequiresFullDurationAndTimelyArrivalAndDeparture() {
        assertEquals(35_000, weekday("09:15", "18:15", null).attendanceAmount());
        assertEquals(0, weekday("09:16", "18:16", null).attendanceAmount());
        assertEquals(0, weekday("09:15", "18:00", null).attendanceAmount());
        assertEquals(0, weekday("08:00", "17:59", null).attendanceAmount());
        assertEquals(0, weekday("09:00", "09:00:03", null).attendanceAmount());
        assertTrue(weekday("09:00", null, null).needsReview());
    }

    @Test
    void overtimeRequiresAnHourOfActualWorkAndApproval() {
        assertNull(weekday("09:00", "18:59:59", null).overtimeStatus());
        assertEquals(30, weekday("19:00", "19:30", null).overtimeMinutes());
        var pending = weekday("09:00", "19:00", null);
        assertTrue(pending.needsReview());
        assertEquals(0, pending.overtimeAmount());
        assertEquals(0, weekday("09:00", "19:00", "Ditolak").overtimeAmount());
        assertEquals(50_000, weekday("09:00", "19:00", "Disetujui").overtimeAmount());
        assertEquals(50_000, weekday("09:00", "22:00", "Disetujui").overtimeAmount());
    }

    @Test
    void holidayPaysCustomAmountWithoutAttendanceAllowance() {
        var day = AttendanceService.describe("KRY", DATE, null, null,
                DATE.atTime(9, 0), DATE.atTime(18, 0), null, "Disetujui", 67_500);
        assertEquals(67_500, day.overtimeAmount());
        assertEquals(0, day.attendanceAmount());
        assertFalse(day.needsReview());
    }

    @Test
    void nightShiftEndsOnNextDay() {
        var day = AttendanceService.describe("KRY", DATE, LocalTime.of(21, 0), LocalTime.of(6, 0),
                DATE.atTime(21, 0), DATE.plusDays(1).atTime(6, 0), null, null, 0);
        assertEquals(540L, day.workedMinutes());
        assertEquals(35_000, day.attendanceAmount());
        assertEquals(0, day.overtimeMinutes());
    }
}
