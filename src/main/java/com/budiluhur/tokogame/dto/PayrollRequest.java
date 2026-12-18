package com.budiluhur.tokogame.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public class PayrollRequest {
    private LocalDate paymentDate;
    private String attendanceMonth;

    @NotBlank(message = "Periode gaji wajib diisi")
    private String salaryPeriod;

    @NotBlank(message = "Karyawan penerima gaji wajib dipilih")
    private String employeeId;

    @NotNull(message = "Gaji pokok wajib diisi")
    @Min(value = 0, message = "Gaji pokok tidak boleh negatif")
    private Integer baseSalary;

    @Min(value = 0, message = "Tunjangan tidak boleh negatif")
    private Integer allowance = 0;

    @Min(value = 0, message = "Potongan tidak boleh negatif")
    private Integer deduction = 0;

    @NotBlank(message = "Metode bayar wajib dipilih")
    private String paymentMethod = "Transfer";

    private String paymentStatus = "Lunas";
    private String notes;

    public LocalDate getPaymentDate() { return paymentDate; }
    public void setPaymentDate(LocalDate paymentDate) { this.paymentDate = paymentDate; }
    public String getAttendanceMonth() { return attendanceMonth; }
    public void setAttendanceMonth(String attendanceMonth) { this.attendanceMonth = attendanceMonth; }
    public String getSalaryPeriod() { return salaryPeriod; }
    public void setSalaryPeriod(String salaryPeriod) { this.salaryPeriod = salaryPeriod; }
    public String getEmployeeId() { return employeeId; }
    public void setEmployeeId(String employeeId) { this.employeeId = employeeId; }
    public Integer getBaseSalary() { return baseSalary; }
    public void setBaseSalary(Integer baseSalary) { this.baseSalary = baseSalary; }
    public Integer getAllowance() { return allowance; }
    public void setAllowance(Integer allowance) { this.allowance = allowance; }
    public Integer getDeduction() { return deduction; }
    public void setDeduction(Integer deduction) { this.deduction = deduction; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
