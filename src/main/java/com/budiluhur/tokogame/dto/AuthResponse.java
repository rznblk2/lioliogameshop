package com.budiluhur.tokogame.dto;

public class AuthResponse {
    private String token;
    private String tokenType = "Bearer";
    private String id;
    private String username;
    private String name;
    private String role;
    private String positionTitle;
    private String attendanceMessage;

    public String getAttendanceMessage() { return attendanceMessage; }
    public void setAttendanceMessage(String message) { this.attendanceMessage = message; }

    public AuthResponse() {
    }

    public AuthResponse(String token, String id, String username, String name, String role, String positionTitle) {
        this.token = token;
        this.id = id;
        this.username = username;
        this.name = name;
        this.role = role;
        this.positionTitle = positionTitle;
    }

    public String getToken() { return token; }
    public String getTokenType() { return tokenType; }
    public String getId() { return id; }
    public String getUsername() { return username; }
    public String getName() { return name; }
    public String getRole() { return role; }
    public String getPositionTitle() { return positionTitle; }
}
