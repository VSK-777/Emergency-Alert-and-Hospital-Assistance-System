package net.vvit.csp.emergency.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "user_devices")
public class UserDevice {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(name = "device_type", nullable = false, length = 30)
    private DeviceType deviceType;

    @Column(name = "device_identifier", nullable = false, length = 100)
    private String deviceIdentifier;

    @Column(name = "fcm_token", length = 255)
    private String fcmToken;

    @Column(name = "auth_token_hash", length = 255)
    private String authTokenHash;

    @Column(name = "pairing_status", length = 30)
    private String pairingStatus = "PAIRED";

    @Column(name = "firmware_version", length = 50)
    private String firmwareVersion = "CSP-Triage-V1";

    @Column(name = "is_active")
    private Boolean isActive = true;

    @Column(name = "last_synced_at")
    private LocalDateTime lastSyncedAt;

    @Column(name = "bridge_connected")
    private Boolean bridgeConnected = false;

    @Column(name = "last_telemetry_at")
    private LocalDateTime lastTelemetryAt;

    @Column(name = "last_bridge_status_at")
    private LocalDateTime lastBridgeStatusAt;

    @Column(name = "last_transport", length = 30)
    private String lastTransport;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public UserDevice() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public DeviceType getDeviceType() { return deviceType; }
    public void setDeviceType(DeviceType deviceType) { this.deviceType = deviceType; }

    public String getDeviceIdentifier() { return deviceIdentifier; }
    public void setDeviceIdentifier(String deviceIdentifier) { this.deviceIdentifier = deviceIdentifier; }

    public String getFcmToken() { return fcmToken; }
    public void setFcmToken(String fcmToken) { this.fcmToken = fcmToken; }

    public String getAuthTokenHash() { return authTokenHash; }
    public void setAuthTokenHash(String authTokenHash) { this.authTokenHash = authTokenHash; }

    public String getPairingStatus() { return pairingStatus; }
    public void setPairingStatus(String pairingStatus) { this.pairingStatus = pairingStatus; }

    public String getFirmwareVersion() { return firmwareVersion; }
    public void setFirmwareVersion(String firmwareVersion) { this.firmwareVersion = firmwareVersion; }

    public Boolean getIsActive() { return isActive; }
    public void setIsActive(Boolean active) { isActive = active; }

    public LocalDateTime getLastSyncedAt() { return lastSyncedAt; }
    public void setLastSyncedAt(LocalDateTime lastSyncedAt) { this.lastSyncedAt = lastSyncedAt; }

    public Boolean getBridgeConnected() { return bridgeConnected; }
    public void setBridgeConnected(Boolean bridgeConnected) { this.bridgeConnected = bridgeConnected; }

    public LocalDateTime getLastTelemetryAt() { return lastTelemetryAt; }
    public void setLastTelemetryAt(LocalDateTime lastTelemetryAt) { this.lastTelemetryAt = lastTelemetryAt; }

    public LocalDateTime getLastBridgeStatusAt() { return lastBridgeStatusAt; }
    public void setLastBridgeStatusAt(LocalDateTime lastBridgeStatusAt) { this.lastBridgeStatusAt = lastBridgeStatusAt; }

    public String getLastTransport() { return lastTransport; }
    public void setLastTransport(String lastTransport) { this.lastTransport = lastTransport; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
