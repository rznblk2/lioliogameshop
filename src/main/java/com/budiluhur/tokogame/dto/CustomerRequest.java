package com.budiluhur.tokogame.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;

public class CustomerRequest {
    private String id;

    @NotBlank(message = "Nama pelanggan wajib diisi")
    @Size(max = 100)
    private String name;

    @NotBlank(message = "Nomor HP wajib diisi")
    @Size(max = 20)
    private String phone;

    @Email(message = "Format email tidak valid")
    @Size(max = 100)
    private String email;
    private String password;

    @NotBlank(message = "Alamat pelanggan wajib diisi")
    private String address;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
}
