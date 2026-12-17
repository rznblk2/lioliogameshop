package com.budiluhur.tokogame.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public class EmployeeRequest {
    private String id;

    @NotBlank(message = "Username wajib diisi")
    private String username;

    private String password;

    @NotBlank(message = "Nama karyawan wajib diisi")
    private String name;

    @NotBlank(message = "Role karyawan wajib dipilih")
    private String role;

    @NotBlank(message = "Jabatan wajib diisi")
    private String positionTitle;

    private String phone;

    @NotNull(message = "Gaji pokok wajib diisi")
    @Min(value = 0, message = "Gaji pokok tidak boleh negatif")
    private Integer baseSalary;

    private String workStatus = "Aktif";

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getPositionTitle() { return positionTitle; }
    public void setPositionTitle(String positionTitle) { this.positionTitle = positionTitle; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public Integer getBaseSalary() { return baseSalary; }
    public void setBaseSalary(Integer baseSalary) { this.baseSalary = baseSalary; }
    public String getWorkStatus() { return workStatus; }
    public void setWorkStatus(String workStatus) { this.workStatus = workStatus; }
}
