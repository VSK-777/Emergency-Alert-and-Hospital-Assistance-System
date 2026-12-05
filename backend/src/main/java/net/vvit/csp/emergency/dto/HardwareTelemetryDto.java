package net.vvit.csp.emergency.dto;

import jakarta.validation.constraints.NotBlank;
import net.vvit.csp.emergency.model.HardwareTelemetry;

import java.time.LocalDateTime;

public class HardwareTelemetryDto {

    @NotBlank(message = "Device identifier is required")
    private String deviceIdentifier;

    @NotBlank(message = "Device state is required")
    private String deviceState;

    @NotBlank(message = "Operating mode is required")
    private String operatingMode;

    private Integer heartRate;
    private Integer spo2;
    private Integer signalQuality;

    private Double accelX;
    private Double accelY;
    private Double accelZ;
    private Double accelMagnitude;

    private Double gyroX;
    private Double gyroY;
    private Double gyroZ;
    private Double gyroMagnitude;

    private Integer sensorFlags;
    private Boolean mpu6050Available;
    private Boolean max30102Available;
    private Boolean fingerDetected;
    private Boolean buzzerActive;
    private Boolean bridgeConnected;
    private String transportSource;

    private Integer countdownSec;
    private Long timestampMillis;
    private Long sensorTimestampMs;
    private LocalDateTime createdAt;

    public HardwareTelemetryDto() {}

    public static HardwareTelemetryDto fromEntity(HardwareTelemetry entity) {
        HardwareTelemetryDto dto = new HardwareTelemetryDto();
        dto.setDeviceIdentifier(entity.getDeviceIdentifier());
        dto.setDeviceState(entity.getDeviceState());
        dto.setOperatingMode(entity.getOperatingMode());
        dto.setHeartRate(entity.getHeartRate());
        dto.setSpo2(entity.getSpo2());
        dto.setSignalQuality(entity.getSignalQuality());
        dto.setAccelX(entity.getAccelX());
        dto.setAccelY(entity.getAccelY());
        dto.setAccelZ(entity.getAccelZ());
        dto.setAccelMagnitude(entity.getAccelMagnitude());
        dto.setGyroX(entity.getGyroX());
        dto.setGyroY(entity.getGyroY());
        dto.setGyroZ(entity.getGyroZ());
        dto.setGyroMagnitude(entity.getGyroMagnitude());
        dto.setSensorFlags(entity.getSensorFlags());
        dto.setMpu6050Available(entity.getMpu6050Available());
        dto.setMax30102Available(entity.getMax30102Available());
        dto.setFingerDetected(entity.getFingerDetected());
        dto.setBuzzerActive(entity.getBuzzerActive());
        dto.setBridgeConnected(entity.getBridgeConnected());
        dto.setTransportSource(entity.getTransportSource());
        dto.setCountdownSec(entity.getCountdownSec());
        dto.setSensorTimestampMs(entity.getSensorTimestampMs());
        dto.setCreatedAt(entity.getCreatedAt());
        return dto;
    }

    public String getDeviceIdentifier() { return deviceIdentifier; }
    public void setDeviceIdentifier(String deviceIdentifier) { this.deviceIdentifier = deviceIdentifier; }

    public String getDeviceState() { return deviceState; }
    public void setDeviceState(String deviceState) { this.deviceState = deviceState; }

    public String getOperatingMode() { return operatingMode; }
    public void setOperatingMode(String operatingMode) { this.operatingMode = operatingMode; }

    public Integer getHeartRate() { return heartRate; }
    public void setHeartRate(Integer heartRate) { this.heartRate = heartRate; }

    public Integer getSpo2() { return spo2; }
    public void setSpo2(Integer spo2) { this.spo2 = spo2; }

    public Integer getSignalQuality() { return signalQuality; }
    public void setSignalQuality(Integer signalQuality) { this.signalQuality = signalQuality; }

    public Double getAccelX() { return accelX; }
    public void setAccelX(Double accelX) { this.accelX = accelX; }

    public Double getAccelY() { return accelY; }
    public void setAccelY(Double accelY) { this.accelY = accelY; }

    public Double getAccelZ() { return accelZ; }
    public void setAccelZ(Double accelZ) { this.accelZ = accelZ; }

    public Double getAccelMagnitude() { return accelMagnitude; }
    public void setAccelMagnitude(Double accelMagnitude) { this.accelMagnitude = accelMagnitude; }

    public Double getGyroX() { return gyroX; }
    public void setGyroX(Double gyroX) { this.gyroX = gyroX; }

    public Double getGyroY() { return gyroY; }
    public void setGyroY(Double gyroY) { this.gyroY = gyroY; }

    public Double getGyroZ() { return gyroZ; }
    public void setGyroZ(Double gyroZ) { this.gyroZ = gyroZ; }

    public Double getGyroMagnitude() { return gyroMagnitude; }
    public void setGyroMagnitude(Double gyroMagnitude) { this.gyroMagnitude = gyroMagnitude; }

    public Integer getSensorFlags() { return sensorFlags; }
    public void setSensorFlags(Integer sensorFlags) { this.sensorFlags = sensorFlags; }

    public Boolean getMpu6050Available() { return mpu6050Available; }
    public void setMpu6050Available(Boolean mpu6050Available) { this.mpu6050Available = mpu6050Available; }

    public Boolean getMax30102Available() { return max30102Available; }
    public void setMax30102Available(Boolean max30102Available) { this.max30102Available = max30102Available; }

    public Boolean getFingerDetected() { return fingerDetected; }
    public void setFingerDetected(Boolean fingerDetected) { this.fingerDetected = fingerDetected; }

    public Boolean getBuzzerActive() { return buzzerActive; }
    public void setBuzzerActive(Boolean buzzerActive) { this.buzzerActive = buzzerActive; }

    public Boolean getBridgeConnected() { return bridgeConnected; }
    public void setBridgeConnected(Boolean bridgeConnected) { this.bridgeConnected = bridgeConnected; }

    public String getTransportSource() { return transportSource; }
    public void setTransportSource(String transportSource) { this.transportSource = transportSource; }

    public Integer getCountdownSec() { return countdownSec; }
    public void setCountdownSec(Integer countdownSec) { this.countdownSec = countdownSec; }

    public Long getTimestampMillis() { return timestampMillis; }
    public void setTimestampMillis(Long timestampMillis) { this.timestampMillis = timestampMillis; }

    public Long getSensorTimestampMs() { return sensorTimestampMs; }
    public void setSensorTimestampMs(Long sensorTimestampMs) { this.sensorTimestampMs = sensorTimestampMs; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
