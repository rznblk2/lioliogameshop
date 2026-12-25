package com.budiluhur.tokogame.service;

import com.budiluhur.tokogame.exception.BusinessValidationException;
import com.budiluhur.tokogame.exception.ResourceNotFoundException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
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
    private final ObjectMapper json;

    public AttendanceService(JdbcTemplate jdbc, @Value("${app.attendance.shift-start:09:00}") String shiftStart,
                             ObjectMapper json) {
        this.jdbc = jdbc;
        this.defaultShift = LocalTime.parse(shiftStart);
        this.json = json;
    }

    public record Day(String employeeId, LocalDate date, LocalTime shiftStart, LocalTime shiftEnd,
            LocalDateTime timeIn, LocalDateTime timeOut, String absence, String overtimeStatus,
            String status, Long workedMinutes, long overtimeMinutes, int lateMinutes,
            int attendanceAmount, int overtimeAmount, boolean needsReview) {}

    public record Correction(LocalTime shiftStart, LocalTime shiftEnd, LocalDateTime timeIn,
            LocalDateTime timeOut, String absence, String overtimeStatus, Integer overtimeAmount, String reason) {}

    public record Summary(int attendanceDays, int overtimeDays, int attendanceAmount, int overtimeAmount, int pendingDays) {}
    public record Login(boolean needsConfirmation, String message) {}
    public record Change(String adminId, LocalDateTime changedAt, String reason, String beforeData, String afterData) {}

    public Day today(String id) {
        return activeDay(id, LocalDateTime.now(STORE_ZONE));
    }

    private Day activeDay(String id, LocalDateTime now) {
        var current = find(id, now.toLocalDate());
        if (current.timeIn() != null) return current;
        var previous = find(id, now.toLocalDate().minusDays(1));
        if (previous.timeIn() != null && previous.timeOut() == null &&
                !now.isAfter(previous.timeIn().plusHours(24)) &&
                ((previous.shiftStart() != null && previous.shiftEnd().isBefore(previous.shiftStart()))
                    || previous.timeIn().toLocalTime().getHour() >= 18 && now.getHour() < 9)) {
            return previous;
        }
        return current;
    }

    public Day find(String id, LocalDate date) {
        return jdbc.query("SELECT * FROM trx_absensi WHERE id_karyawan = ? AND tanggal = ?", dayMapper, id, date)
                .stream().findFirst().orElseGet(() -> {
                    LocalTime start = defaultShiftFor(date);
                    return describe(id, date, start, endOfShift(start, null), null, null, null, null, 0);
                });
    }

    public List<Day> history(String id, YearMonth month) {
        return jdbc.query("""
                SELECT * FROM trx_absensi WHERE id_karyawan = ? AND tanggal >= ? AND tanggal < ?
                ORDER BY tanggal DESC
                """, dayMapper, id, month.atDay(1), month.plusMonths(1).atDay(1));
    }

    public List<Change> changes(String id, LocalDate date) {
        return jdbc.query("""
                SELECT * FROM riwayat_koreksi_absensi WHERE id_karyawan = ? AND tanggal = ?
                ORDER BY id DESC
                """, (rs, n) -> new Change(rs.getString("id_admin"),
                rs.getTimestamp("waktu").toLocalDateTime(), rs.getString("alasan"),
                rs.getString("sebelum"), rs.getString("sesudah")), id, date);
    }

    public Summary summarize(String id, YearMonth month) {
        List<Day> days = history(id, month);
        int attendanceDays = (int) days.stream().filter(d -> d.attendanceAmount() > 0).count();
        int overtimeDays = (int) days.stream().filter(d -> d.overtimeAmount() > 0).count();
        int pendingDays = (int) days.stream().filter(Day::needsReview).count();
        long amount = days.stream().mapToLong(Day::overtimeAmount).sum();
        if (amount > Integer.MAX_VALUE) throw new BusinessValidationException("Total lembur melebihi batas.");
        return new Summary(attendanceDays, overtimeDays, attendanceDays * DAILY_ALLOWANCE, (int) amount, pendingDays);
    }

    @Transactional
    public Login onLogin(String id, boolean confirmOvertime) {
        lockEmployee(id);
        var now = LocalDateTime.now(STORE_ZONE).truncatedTo(ChronoUnit.SECONDS);
        Day day = activeDay(id, now);
        if (day.timeOut() != null) return new Login(false, "Anda sudah absen pulang. Catatan hari ini tidak berubah.");
        if (day.absence() != null) return new Login(false, "Status hari ini " + day.absence() + ". Hubungi admin jika perlu koreksi.");
        if (day.timeIn() != null) return new Login(false, "Absen masuk sudah tercatat pada " + day.date()
                + " pukul " + day.timeIn().toLocalTime().truncatedTo(ChronoUnit.MINUTES) + " WIB.");
        if (day.shiftStart() == null && !confirmOvertime) return new Login(true, null);
        Day saved = checkIn(day, now);
        String status = saved.shiftStart() == null ? "Lembur menunggu persetujuan admin."
                : saved.lateMinutes() > 15 ? "Terlambat " + saved.lateMinutes() + " menit." : "Tepat waktu.";
        return new Login(false, "Absen masuk pukul " + saved.timeIn().toLocalTime().truncatedTo(ChronoUnit.MINUTES)
                + " WIB. " + status);
    }

    private Day checkIn(Day day, LocalDateTime now) {
        if (day.absence() != null) throw new BusinessValidationException("Status hari ini " + day.absence() + ".");
        Day saved = describe(day.employeeId(), day.date(), day.shiftStart(), day.shiftEnd(), now, null, null, null, 0);
        write(saved);
        return saved;
    }

    @Transactional
    public Day record(String id, boolean checkOut) {
        lockEmployee(id);
        var now = LocalDateTime.now(STORE_ZONE).truncatedTo(ChronoUnit.SECONDS);
        Day day = activeDay(id, now);
        if (!checkOut) return day.timeIn() == null ? checkIn(day, now) : day;
        if (day.timeIn() == null) throw new BusinessValidationException("Absen masuk belum tercatat.");
        if (day.timeOut() != null) return day;
        if (!now.isAfter(day.timeIn())) throw new BusinessValidationException("Waktu pulang harus setelah waktu masuk.");
        Day saved = describe(id, day.date(), day.shiftStart(), day.shiftEnd(), day.timeIn(), now, null, null, 0);
        write(saved);
        return saved;
    }

    @Transactional
    public Day correct(String id, LocalDate date, Correction c, String adminId) {
        lockEmployee(id);
        if (c.reason() == null || c.reason().isBlank() || c.reason().length() > 500) {
            throw new BusinessValidationException("Alasan perubahan wajib diisi, maksimal 500 karakter.");
        }
        var now = LocalDateTime.now(STORE_ZONE);
        var in = c.timeIn();
        var out = c.timeOut();
        String absence = c.absence();
        if (absence != null && (!Set.of("Izin", "Sakit", "Cuti", "Alpa").contains(absence)
                || in != null || out != null || c.shiftStart() == null)) {
            throw new BusinessValidationException("Status tidak hadir memerlukan jadwal kerja tanpa jam masuk atau pulang.");
        }
        if (in != null && (!in.toLocalDate().equals(date) || in.isAfter(now))) {
            throw new BusinessValidationException("Waktu masuk harus sesuai tanggal absensi dan sudah terjadi.");
        }
        if (out != null && (in == null || !out.isAfter(in) || out.isAfter(now) || out.isAfter(in.plusHours(24)))) {
            throw new BusinessValidationException("Waktu pulang harus setelah masuk dan dalam 24 jam.");
        }
        LocalTime end = endOfShift(c.shiftStart(), c.shiftEnd());
        if (end != null && end.equals(c.shiftStart())) throw new BusinessValidationException("Jam mulai dan selesai harus berbeda.");
        if (c.overtimeStatus() != null && !Set.of("Menunggu", "Disetujui", "Ditolak").contains(c.overtimeStatus())) {
            throw new BusinessValidationException("Status lembur tidak valid.");
        }
        var before = find(id, date);
        int amount = c.overtimeAmount() == null ? OVERTIME_ALLOWANCE : c.overtimeAmount();
        var saved = describe(id, date, c.shiftStart(), end, in, out, absence, c.overtimeStatus(), amount);
        if ("Disetujui".equals(c.overtimeStatus()) && (saved.overtimeMinutes() < 60 || amount <= 0)) {
            throw new BusinessValidationException("Persetujuan memerlukan minimal 1 jam lembur dan nominal positif.");
        }
        write(saved);
        jdbc.update("""
                INSERT INTO riwayat_koreksi_absensi (id_karyawan,tanggal,id_admin,waktu,alasan,sebelum,sesudah)
                VALUES (?,?,?,?,?,?,?)
                """, id, date, adminId, now, c.reason().trim(), snapshot(before), snapshot(saved));
        return saved;
    }

    private String snapshot(Day day) {
        try {
            return json.writeValueAsString(day);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Riwayat absensi gagal dibuat.", ex);
        }
    }

    public void lockEmployee(String id) {
        boolean found = !jdbc.queryForList(
                "SELECT id_karyawan FROM master_karyawan WHERE id_karyawan = ? FOR UPDATE", String.class, id).isEmpty();
        if (!found) throw new ResourceNotFoundException("Karyawan tidak ditemukan.");
    }

    private void write(Day day) {
        var paid = jdbc.queryForList("""
                SELECT id_gaji FROM trx_gaji WHERE id_karyawan=? AND bulan_absensi=? AND status_bayar='Lunas'
                FOR UPDATE
                """, String.class, day.employeeId(), YearMonth.from(day.date()).toString());
        if (!paid.isEmpty()) throw new BusinessValidationException("Gaji periode ini sudah lunas. Absensi terkunci.");
        jdbc.update("""
                INSERT INTO trx_absensi (id_karyawan,tanggal,mulai_shift,selesai_shift,jam_masuk,jam_pulang,
                    jenis_absen,status_lembur,nominal_lembur)
                VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE
                mulai_shift=VALUES(mulai_shift), selesai_shift=VALUES(selesai_shift),
                jam_masuk=VALUES(jam_masuk), jam_pulang=VALUES(jam_pulang), jenis_absen=VALUES(jenis_absen),
                status_lembur=VALUES(status_lembur), nominal_lembur=VALUES(nominal_lembur)
                """, day.employeeId(), day.date(), day.shiftStart() == null ? null : java.sql.Time.valueOf(day.shiftStart()),
                day.shiftEnd() == null ? null : java.sql.Time.valueOf(day.shiftEnd()), day.timeIn(), day.timeOut(),
                day.absence(), day.overtimeStatus(), day.overtimeAmount());
    }

    private LocalTime defaultShiftFor(LocalDate date) {
        return date.getDayOfWeek().getValue() < DayOfWeek.SATURDAY.getValue() ? defaultShift : null;
    }

    private static LocalTime endOfShift(LocalTime start, LocalTime end) {
        return start == null ? null : end == null ? start.plusHours(9) : end;
    }

    private Day mapDay(ResultSet row, int rowNum) throws SQLException {
        var shift = row.getTime("mulai_shift");
        var finish = row.getTime("selesai_shift");
        var in = row.getTimestamp("jam_masuk");
        var out = row.getTimestamp("jam_pulang");
        var start = shift == null ? null : shift.toLocalTime();
        Integer amount = row.getObject("nominal_lembur", Integer.class);
        return describe(row.getString("id_karyawan"), row.getDate("tanggal").toLocalDate(),
                start, endOfShift(start, finish == null ? null : finish.toLocalTime()),
                in == null ? null : in.toLocalDateTime(), out == null ? null : out.toLocalDateTime(),
                row.getString("jenis_absen"), row.getString("status_lembur"), amount == null ? OVERTIME_ALLOWANCE : amount);
    }

    static Day describe(String id, LocalDate date, LocalTime start, LocalTime end,
                        LocalDateTime in, LocalDateTime out, String absence, String overtime, int amount) {
        var finish = end == null ? null : date.atTime(end).plusDays(end.isBefore(start) ? 1 : 0);
        Long minutes = in == null || out == null ? null : Duration.between(in, out).toMinutes();
        int late = start == null || in == null ? 0 : (int) Math.max(0, Duration.between(date.atTime(start), in).toMinutes());
        boolean early = finish != null && out != null && out.isBefore(finish);
        long extra = 0;
        if (minutes != null) {
            extra = finish == null ? minutes : Math.max(0, Duration.between(in.isAfter(finish) ? in : finish, out).toMinutes());
        }
        if (extra < 60) overtime = null;
        else if (overtime == null) overtime = "Menunggu";
        boolean pending = in != null && (out == null || "Menunggu".equals(overtime));
        String status;
        if (absence != null) status = absence;
        else if (in == null) status = start == null ? "Libur" : "Belum absen";
        else if (out == null) status = (late > 15 ? "Telat, " : "") + "Belum absen pulang";
        else if (start == null) status = extra < 60 ? "Lembur kurang dari 1 jam" : "Lembur " + overtime.toLowerCase(java.util.Locale.ROOT);
        else if (early) status = late > 15 ? "Telat, Pulang awal" : "Pulang awal";
        else status = late > 15 ? "Telat" : "Tepat waktu";

        // Delapan jam efektif setelah istirahat satu jam, dihitung terpisah dari persetujuan lembur.
        boolean eligible = start != null && minutes != null && minutes >= 9 * 60 && late <= 15 && !early;
        return new Day(id, date, start, end, in, out, absence, overtime, status, minutes, extra, late,
                eligible ? DAILY_ALLOWANCE : 0, "Disetujui".equals(overtime) ? amount : 0, pending);
    }
}
