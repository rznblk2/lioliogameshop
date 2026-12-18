package com.budiluhur.tokogame.service;

import com.budiluhur.tokogame.exception.BusinessValidationException;
import com.budiluhur.tokogame.exception.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;

@Service
public class AttendanceService {
    public static final ZoneId STORE_ZONE = ZoneId.of("Asia/Jakarta");
    private static final int DAILY_ALLOWANCE = 35_000;
    private static final int OVERTIME_ALLOWANCE = 50_000;
    private final JdbcTemplate jdbc;
    private final LocalTime defaultShift;
    private final RowMapper<Day> dayMapper = this::mapDay;

    public AttendanceService(JdbcTemplate jdbc, @Value("${app.attendance.shift-start:09:00}") String shiftStart) {
        this.jdbc = jdbc;
        this.defaultShift = LocalTime.parse(shiftStart);
    }

    public record Day(String employeeId, LocalDate date, LocalTime shiftStart, LocalDateTime timeIn,
            LocalDateTime timeOut, String overtimeStatus, String status, Long workedMinutes,
            int attendanceAmount, int overtimeAmount, boolean needsReview) {}

    public record Correction(LocalTime shiftStart, LocalDateTime timeIn, LocalDateTime timeOut, String overtimeStatus) {}

    public record Summary(int attendanceDays, int overtimeDays, int attendanceAmount, int overtimeAmount, int pendingDays) {}

    public Day today(String employeeId) {
        LocalDate date = LocalDate.now(STORE_ZONE);
        return find(employeeId, date);
    }

    public Day find(String id, LocalDate date) {
        return jdbc.query("SELECT * FROM trx_absensi WHERE id_karyawan = ? AND tanggal = ?", dayMapper, id, date)
                .stream().findFirst().orElseGet(() -> describe(id, date, defaultShiftFor(date), null, null, null));
    }

    public List<Day> history(String id, YearMonth month) {
        return jdbc.query("""
                SELECT * FROM trx_absensi WHERE id_karyawan = ? AND tanggal >= ? AND tanggal < ?
                ORDER BY tanggal DESC
                """, dayMapper, id, month.atDay(1), month.plusMonths(1).atDay(1));
    }

    public Summary summarize(String id, YearMonth month) {
        List<Day> days = history(id, month);
        int attendanceDays = (int) days.stream().filter(d -> d.attendanceAmount() > 0).count();
        int overtimeDays = (int) days.stream().filter(d -> d.overtimeAmount() > 0).count();
        int pendingDays = (int) days.stream().filter(Day::needsReview).count();
        return new Summary(attendanceDays, overtimeDays, attendanceDays * DAILY_ALLOWANCE,
                overtimeDays * OVERTIME_ALLOWANCE, pendingDays);
    }

    @Transactional
    public Day record(String id, boolean checkOut) {
        lockEmployee(id);
        LocalDateTime now = LocalDateTime.now(STORE_ZONE).truncatedTo(ChronoUnit.SECONDS);
        Day day = find(id, now.toLocalDate());
        if (checkOut) {
            if (day.timeIn() == null) {
                throw new BusinessValidationException("Absen masuk hari ini belum tercatat.");
            }
            if (day.timeOut() == null) {
                if (!now.isAfter(day.timeIn())) {
                    throw new BusinessValidationException("Waktu pulang harus setelah waktu masuk.");
                }
                write(day.employeeId(), day.date(), day.shiftStart(), day.timeIn(), now, day.overtimeStatus());
            }
        } else if (day.timeIn() == null) {
            write(day.employeeId(), day.date(), day.shiftStart(), now, null,
                    day.shiftStart() == null ? "Menunggu" : null);
        }
        return find(id, day.date());
    }

    @Transactional
    public Day correct(String id, LocalDate date, Correction correction) {
        lockEmployee(id);
        LocalDateTime now = LocalDateTime.now(STORE_ZONE);
        LocalDateTime timeIn = correction.timeIn();
        LocalDateTime timeOut = correction.timeOut();
        if (timeIn != null && (!timeIn.toLocalDate().equals(date) || timeIn.isAfter(now))) {
            throw new BusinessValidationException("Waktu masuk harus sesuai tanggal absensi dan sudah terjadi.");
        }
        if (timeOut != null && (timeIn == null || !timeOut.isAfter(timeIn)
                || timeOut.isAfter(now) || timeOut.isAfter(timeIn.plusHours(24)))) {
            throw new BusinessValidationException("Waktu pulang harus setelah masuk dan dalam 24 jam.");
        }
        String overtime = null;
        if (correction.shiftStart() == null && timeIn != null) {
            overtime = correction.overtimeStatus() == null ? "Menunggu" : correction.overtimeStatus();
            if (!Set.of("Menunggu", "Disetujui", "Ditolak").contains(overtime)
                    || ("Disetujui".equals(overtime) && timeOut == null)) {
                throw new BusinessValidationException("Lembur hanya bisa disetujui setelah jam pulang diisi.");
            }
        }
        write(id, date, correction.shiftStart(), timeIn, timeOut, overtime);
        return find(id, date);
    }

    public void lockEmployee(String id) {
        boolean found = !jdbc.queryForList(
                "SELECT id_karyawan FROM master_karyawan WHERE id_karyawan = ? FOR UPDATE", String.class, id).isEmpty();
        if (!found) throw new ResourceNotFoundException("Karyawan tidak ditemukan.");
    }

    private void write(String id, LocalDate date, LocalTime shift, LocalDateTime timeIn, LocalDateTime timeOut, String overtime) {
        jdbc.update("""
                INSERT INTO trx_absensi (id_karyawan, tanggal, mulai_shift, jam_masuk, jam_pulang, status_lembur)
                VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
                mulai_shift = VALUES(mulai_shift), jam_masuk = VALUES(jam_masuk),
                jam_pulang = VALUES(jam_pulang), status_lembur = VALUES(status_lembur)
                """, id, date, shift == null ? null : java.sql.Time.valueOf(shift), timeIn, timeOut, overtime);
    }

    private LocalTime defaultShiftFor(LocalDate date) {
        return date.getDayOfWeek().getValue() < DayOfWeek.SATURDAY.getValue() ? defaultShift : null;
    }

    private Day mapDay(ResultSet row, int rowNum) throws SQLException {
        var shift = row.getTime("mulai_shift");
        var timeIn = row.getTimestamp("jam_masuk");
        var timeOut = row.getTimestamp("jam_pulang");
        return describe(row.getString("id_karyawan"), row.getDate("tanggal").toLocalDate(),
                shift == null ? null : shift.toLocalTime(), timeIn == null ? null : timeIn.toLocalDateTime(),
                timeOut == null ? null : timeOut.toLocalDateTime(), row.getString("status_lembur"));
    }

    private Day describe(String id, LocalDate date, LocalTime shift, LocalDateTime timeIn, LocalDateTime timeOut, String overtime) {
        Long minutes = timeIn != null && timeOut != null ? Duration.between(timeIn, timeOut).toMinutes() : null;
        boolean late = shift != null && timeIn != null
                && timeIn.toLocalTime().truncatedTo(ChronoUnit.MINUTES).isAfter(shift);
        boolean pending = timeIn != null && (timeOut == null || ("Menunggu".equals(overtime)));
        String status;
        if (timeIn == null) status = shift == null ? "Libur" : "Belum absen";
        else if (timeOut == null) status = "Belum absen pulang";
        else if (shift == null) status = "Lembur " + overtime.toLowerCase(java.util.Locale.ROOT);
        else status = late ? "Telat" : "Tepat waktu";

        return new Day(id, date, shift, timeIn, timeOut, overtime, status, minutes,
                minutes != null && shift != null && !late ? DAILY_ALLOWANCE : 0,
                minutes != null && shift == null && "Disetujui".equals(overtime) ? OVERTIME_ALLOWANCE : 0, pending);
    }
}
