package net.vvit.csp.emergency.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import net.vvit.csp.emergency.dto.*;
import net.vvit.csp.emergency.exception.ResourceNotFoundException;
import net.vvit.csp.emergency.model.AuditLog;
import net.vvit.csp.emergency.model.DetectionEvent;
import net.vvit.csp.emergency.model.HardwareTelemetry;
import net.vvit.csp.emergency.model.User;
import net.vvit.csp.emergency.model.UserDevice;
import net.vvit.csp.emergency.model.UserRole;
import net.vvit.csp.emergency.repository.AuditLogRepository;
import net.vvit.csp.emergency.repository.DetectionEventRepository;
import net.vvit.csp.emergency.repository.DeviceRepository;
import net.vvit.csp.emergency.repository.HardwareTelemetryRepository;
import net.vvit.csp.emergency.service.AuthService;
import net.vvit.csp.emergency.service.DeviceAuthService;
import net.vvit.csp.emergency.service.LiveEmergencyBroadcastService;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/devices")
@Tag(name = "Hardware & Companion Devices", description = "ESP32 accident-detection hardware and mobile companion device fleet management")
public class DeviceController {

    private final DeviceRepository deviceRepository;
    private final DetectionEventRepository detectionEventRepository;
    private final HardwareTelemetryRepository telemetryRepository;
    private final AuditLogRepository auditLogRepository;
    private final AuthService authService;
    private final DeviceAuthService deviceAuthService;
    private final LiveEmergencyBroadcastService broadcastService;

    public DeviceController(DeviceRepository deviceRepository,
                            DetectionEventRepository detectionEventRepository,
                            HardwareTelemetryRepository telemetryRepository,
                            AuditLogRepository auditLogRepository,
                            AuthService authService,
                            DeviceAuthService deviceAuthService,
                            LiveEmergencyBroadcastService broadcastService) {
        this.deviceRepository = deviceRepository;
        this.detectionEventRepository = detectionEventRepository;
        this.telemetryRepository = telemetryRepository;
        this.auditLogRepository = auditLogRepository;
        this.authService = authService;
        this.deviceAuthService = deviceAuthService;
        this.broadcastService = broadcastService;
    }

    @PostMapping("/pairing-challenge")
    @Operation(summary = "Generate a short-lived single-use pairing challenge for linking ESP32 hardware to the authenticated citizen")
    public ResponseEntity<DevicePairingChallengeDto> requestPairingChallenge(
            @RequestParam(required = false) String deviceType,
            @RequestBody(required = false) Map<String, String> body
    ) {
        User user = authService.getCurrentAuthenticatedUser();
        var type = net.vvit.csp.emergency.model.DeviceType.ESP32_TRIAGE;
        String effectiveType = (deviceType != null && !deviceType.isBlank())
                ? deviceType
                : (body != null ? body.get("deviceType") : null);
        if (effectiveType != null && !effectiveType.isBlank()) {
            try {
                type = net.vvit.csp.emergency.model.DeviceType.valueOf(effectiveType.toUpperCase());
            } catch (Exception ignored) {}
        }
        DevicePairingChallengeDto challenge = deviceAuthService.createPairingChallenge(user, type);
        return ResponseEntity.status(HttpStatus.CREATED).body(challenge);
    }

    @PostMapping("/claim")
    @Operation(summary = "Claim physical possession of an ESP32 hardware device with pairing challenge and secret")
    public ResponseEntity<DeviceClaimResponse> claimDevice(
            @Valid @RequestBody DeviceClaimRequest request
    ) {
        User user = authService.getCurrentAuthenticatedUser();
        DeviceClaimResponse response = deviceAuthService.claimDevice(request, user);
        auditLogRepository.save(new AuditLog(
                "DEVICE_CLAIMED",
                "DEVICE",
                response.getId().toString(),
                user.getEmail(),
                "Claimed and paired device " + response.getDeviceIdentifier() + " with status " + response.getPairingStatus()
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @DeleteMapping("/{deviceIdentifier}")
    @Operation(summary = "Unpair and revoke a hardware device (Owner or Admin only)")
    public ResponseEntity<Map<String, Object>> unpairDevice(@PathVariable String deviceIdentifier) {
        User user = authService.getCurrentAuthenticatedUser();
        deviceAuthService.unpairDevice(deviceIdentifier, user);
        auditLogRepository.save(new AuditLog(
                "DEVICE_UNPAIRED",
                "DEVICE",
                deviceIdentifier,
                user.getEmail(),
                "Unpaired and revoked device " + deviceIdentifier
        ));
        Map<String, Object> resp = new HashMap<>();
        resp.put("status", "SUCCESS");
        resp.put("message", "Device " + deviceIdentifier + " has been revoked and unpaired.");
        resp.put("timestamp", LocalDateTime.now());
        return ResponseEntity.ok(resp);
    }

    @PostMapping("/enroll")
    @Operation(summary = "Enroll a new ESP32 triage hardware or companion mobile device and issue unique authentication token")
    public ResponseEntity<DeviceEnrollmentResponse> enrollDevice(
            @Valid @RequestBody DeviceEnrollmentRequest request
    ) {
        User user = authService.getCurrentAuthenticatedUser();
        DeviceEnrollmentResponse response = deviceAuthService.enrollDevice(request, user);
        auditLogRepository.save(new AuditLog(
                "DEVICE_ENROLLED",
                "DEVICE",
                response.getId().toString(),
                user.getEmail(),
                "Enrolled device " + request.getDeviceIdentifier() + " (" + request.getDeviceType() + ")"
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    @Operation(summary = "List registered ESP32 hardware & companion devices (Citizen receives own devices only; Admin/Staff receive fleet)")
    public ResponseEntity<List<Map<String, Object>>> getDevices() {
        User currentUser = authService.getCurrentAuthenticatedUser();
        List<UserDevice> devices;

        if (currentUser.getRole() == UserRole.CITIZEN) {
            devices = deviceRepository.findByUserIdAndIsActiveTrue(currentUser.getId());
        } else {
            devices = deviceRepository.findByIsActiveTrue();
        }

        List<Map<String, Object>> response = devices.stream().map(d -> {
            Map<String, Object> map = new HashMap<>();
            map.put("id", d.getId());
            map.put("deviceType", d.getDeviceType().name());
            map.put("deviceIdentifier", d.getDeviceIdentifier());
            map.put("isActive", d.getIsActive());
            map.put("pairingStatus", d.getPairingStatus() != null ? d.getPairingStatus() : "PAIRED");
            map.put("firmwareVersion", d.getFirmwareVersion() != null ? d.getFirmwareVersion() : "CSP-Triage-V1");
            map.put("bridgeConnected", Boolean.TRUE.equals(d.getBridgeConnected()));
            map.put("lastBridgeStatusAt", d.getLastBridgeStatusAt());
            map.put("lastTransport", d.getLastTransport());
            map.put("lastSyncedAt", d.getLastSyncedAt());
            map.put("lastTelemetryAt", d.getLastTelemetryAt());
            map.put("createdAt", d.getCreatedAt());
            if (d.getUser() != null) {
                map.put("userId", d.getUser().getId());
                map.put("userName", d.getUser().getFullName());
                map.put("userEmail", d.getUser().getEmail());
            }

            Optional<HardwareTelemetry> latestTelem = telemetryRepository
                    .findFirstByDeviceIdentifierOrderByCreatedAtDesc(d.getDeviceIdentifier());
            if (latestTelem.isPresent()) {
                HardwareTelemetry t = latestTelem.get();
                map.put("latestHeartRate", t.getHeartRate());
                map.put("latestSpo2", t.getSpo2());
                map.put("latestSignalQuality", t.getSignalQuality());
                map.put("latestAccelMagnitude", t.getAccelMagnitude());
                map.put("latestGyroMagnitude", t.getGyroMagnitude());
                map.put("latestDeviceState", t.getDeviceState());
                map.put("operatingMode", t.getOperatingMode());
                map.put("latestSensorFlags", t.getSensorFlags());
                map.put("latestMpu6050Available", t.getMpu6050Available());
                map.put("latestMax30102Available", t.getMax30102Available());
                map.put("latestFingerDetected", t.getFingerDetected());
                map.put("latestBuzzerActive", t.getBuzzerActive());
                map.put("latestBridgeConnected", t.getBridgeConnected());
                map.put("latestTransportSource", t.getTransportSource());
                if (map.get("lastTelemetryAt") == null) {
                    map.put("lastTelemetryAt", t.getCreatedAt());
                }
            }

            boolean isEsp32 = "ESP32_TRIAGE".equalsIgnoreCase(d.getDeviceType().name()) ||
                    d.getDeviceIdentifier().toLowerCase().contains("esp32") ||
                    d.getDeviceIdentifier().toLowerCase().contains("triage");

            if (isEsp32) {
                map.put("hardwareModel", "ESP32 DevKit v1 (Dual-Core 240MHz)");
                map.put("sensors", "MPU6050 (6-DOF IMU) + MAX30102 (PPG Heart Rate & SpO2)");
                map.put("imuSamplingRate", "20 Hz motion / 5 Hz BLE notify");
                map.put("bleGattService", "0000FFF0-0000-1000-8000-00805F9B34FB");
            } else {
                map.put("hardwareModel", "Android Companion Device Gateway");
                map.put("imuSamplingRate", "Event-driven BLE Relay");
                map.put("firmwareVersion", "Android CSP Companion");
            }

            return map;
        }).toList();
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{deviceIdentifier}/bridge-status")
    @Operation(summary = "Report mobile BLE bridge connect or disconnect status to Spring Boot & SSE stream")
    public ResponseEntity<Map<String, Object>> updateBridgeStatus(
            @PathVariable String deviceIdentifier,
            @RequestBody Map<String, Object> payload
    ) {
        User currentUser = authService.getCurrentAuthenticatedUser();
        UserDevice device = verifyDeviceOwnership(deviceIdentifier.trim(), currentUser);

        boolean connected = Boolean.TRUE.equals(payload.get("bridgeConnected"));
        String transport = payload.get("transportSource") != null
                ? payload.get("transportSource").toString()
                : "BLE_BRIDGE";
        String stateLabel = payload.get("operatingState") != null
                ? payload.get("operatingState").toString()
                : (connected ? "BLE_CONNECTED" : "DISCONNECTED");

        LocalDateTime now = LocalDateTime.now();
        device.setBridgeConnected(connected);
        device.setLastBridgeStatusAt(now);
        device.setLastTransport(transport);
        deviceRepository.save(device);

        // Broadcast bridge state immediately over SSE so open web dashboards do not wait for timeout
        HardwareTelemetryDto bridgeDto = new HardwareTelemetryDto();
        bridgeDto.setDeviceIdentifier(device.getDeviceIdentifier());
        bridgeDto.setDeviceState(stateLabel);
        bridgeDto.setOperatingMode("REAL");
        bridgeDto.setBridgeConnected(connected);
        bridgeDto.setTransportSource(transport);
        bridgeDto.setMpu6050Available(connected);
        bridgeDto.setMax30102Available(connected);
        bridgeDto.setFingerDetected(false);
        bridgeDto.setBuzzerActive(false);
        bridgeDto.setCreatedAt(now);

        broadcastService.broadcastTelemetry(bridgeDto, device.getUser() != null ? device.getUser().getId() : null);

        Map<String, Object> resp = new HashMap<>();
        resp.put("status", "SUCCESS");
        resp.put("deviceIdentifier", device.getDeviceIdentifier());
        resp.put("bridgeConnected", connected);
        resp.put("timestamp", now);
        return ResponseEntity.ok(resp);
    }

    @PostMapping("/telemetry")
    @Operation(summary = "Ingest live ESP32 telemetry packet (Authenticated via device token or citizen JWT session) and broadcast via SSE")
    public ResponseEntity<Map<String, Object>> ingestTelemetry(
            @Valid @RequestBody HardwareTelemetryDto dto,
            @RequestHeader(value = "X-Device-Id", required = false) String headerDeviceId,
            @RequestHeader(value = "X-Device-Token", required = false) String headerDeviceToken
    ) {
        String effectiveDeviceId = (headerDeviceId != null && !headerDeviceId.isBlank())
                ? headerDeviceId.trim() : dto.getDeviceIdentifier().trim();

        Long ownerUserId = null;

        // 1. Authenticate via Direct Device Token (Wi-Fi direct mode)
        if (headerDeviceToken != null && !headerDeviceToken.isBlank()) {
            Optional<UserDevice> authenticatedDevice = deviceAuthService.authenticateDevice(effectiveDeviceId, headerDeviceToken.trim());
            if (authenticatedDevice.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid device credentials for device: " + effectiveDeviceId);
            }
            if (authenticatedDevice.get().getUser() != null) {
                ownerUserId = authenticatedDevice.get().getUser().getId();
            }
        } else {
            // 2. Authenticate via Mobile App JWT session (BLE Gateway mode)
            User user = authService.getCurrentAuthenticatedUser();
            UserDevice dev = verifyDeviceOwnership(effectiveDeviceId, user);
            ownerUserId = dev.getUser() != null ? dev.getUser().getId() : user.getId();
        }

        // Enforce sensor reliability flags: never persist/display stale numbers when hardware flags say unavailable
        Boolean mpuOk = dto.getMpu6050Available();
        Boolean maxOk = dto.getMax30102Available();
        Boolean fingerOk = dto.getFingerDetected();
        boolean validVitalChannel = !Boolean.FALSE.equals(maxOk) && !Boolean.FALSE.equals(fingerOk);

        Integer hr = validVitalChannel && dto.getHeartRate() != null && dto.getHeartRate() > 0 ? dto.getHeartRate() : null;
        Integer spo2 = validVitalChannel && dto.getSpo2() != null && dto.getSpo2() > 0 ? dto.getSpo2() : null;
        Integer sigQual = validVitalChannel ? dto.getSignalQuality() : null;

        boolean validImu = !Boolean.FALSE.equals(mpuOk);
        Double ax = validImu ? dto.getAccelX() : null;
        Double ay = validImu ? dto.getAccelY() : null;
        Double az = validImu ? dto.getAccelZ() : null;
        Double amag = validImu ? dto.getAccelMagnitude() : null;

        HardwareTelemetry entity = new HardwareTelemetry(
                effectiveDeviceId,
                hr,
                spo2,
                sigQual,
                ax,
                ay,
                az,
                amag,
                dto.getDeviceState(),
                dto.getOperatingMode(),
                dto.getCountdownSec()
        );
        entity.setGyroX(validImu ? dto.getGyroX() : null);
        entity.setGyroY(validImu ? dto.getGyroY() : null);
        entity.setGyroZ(validImu ? dto.getGyroZ() : null);
        entity.setGyroMagnitude(validImu ? dto.getGyroMagnitude() : null);
        entity.setSensorFlags(dto.getSensorFlags());
        entity.setMpu6050Available(mpuOk);
        entity.setMax30102Available(maxOk);
        entity.setFingerDetected(fingerOk);
        entity.setBuzzerActive(Boolean.TRUE.equals(dto.getBuzzerActive()));
        entity.setBridgeConnected(dto.getBridgeConnected() == null || Boolean.TRUE.equals(dto.getBridgeConnected()));
        entity.setTransportSource(dto.getTransportSource() != null ? dto.getTransportSource() : "BLE_BRIDGE");
        entity.setSensorTimestampMs(dto.getSensorTimestampMs() != null ? dto.getSensorTimestampMs() : dto.getTimestampMillis());

        HardwareTelemetry saved = telemetryRepository.save(entity);

        LocalDateTime now = LocalDateTime.now();
        deviceRepository.findByDeviceIdentifier(effectiveDeviceId).ifPresent(dev -> {
            dev.setLastSyncedAt(now);
            dev.setLastTelemetryAt(saved.getCreatedAt() != null ? saved.getCreatedAt() : now);
            dev.setBridgeConnected(entity.getBridgeConnected());
            dev.setLastBridgeStatusAt(now);
            dev.setLastTransport(entity.getTransportSource());
            deviceRepository.save(dev);
        });

        HardwareTelemetryDto broadcastDto = HardwareTelemetryDto.fromEntity(saved);
        broadcastDto.setTimestampMillis(dto.getTimestampMillis());
        broadcastService.broadcastTelemetry(broadcastDto, ownerUserId);

        Map<String, Object> resp = new HashMap<>();
        resp.put("status", "SUCCESS");
        resp.put("telemetryId", saved.getId());
        resp.put("deviceIdentifier", saved.getDeviceIdentifier());
        resp.put("receivedAt", saved.getCreatedAt());
        return ResponseEntity.status(HttpStatus.CREATED).body(resp);
    }

    @GetMapping("/{deviceIdentifier}/telemetry/latest")
    @Operation(summary = "Get the latest telemetry reading for an ESP32 device")
    public ResponseEntity<HardwareTelemetryDto> getLatestTelemetry(@PathVariable String deviceIdentifier) {
        verifyDeviceReadPermission(deviceIdentifier.trim());
        return telemetryRepository.findFirstByDeviceIdentifierOrderByCreatedAtDesc(deviceIdentifier.trim())
                .map(t -> ResponseEntity.ok(HardwareTelemetryDto.fromEntity(t)))
                .orElse(ResponseEntity.noContent().build());
    }

    @GetMapping("/{deviceIdentifier}/telemetry/history")
    @Operation(summary = "Get recent telemetry samples for live dashboard sensor charts (limit 50)")
    public ResponseEntity<List<HardwareTelemetryDto>> getTelemetryHistory(
            @PathVariable String deviceIdentifier,
            @RequestParam(defaultValue = "50") int limit
    ) {
        verifyDeviceReadPermission(deviceIdentifier.trim());
        int safeLimit = Math.min(Math.max(limit, 5), 200);
        List<HardwareTelemetry> logs = telemetryRepository.findByDeviceIdentifierOrderByCreatedAtDesc(
                deviceIdentifier.trim(),
                PageRequest.of(0, safeLimit)
        );
        List<HardwareTelemetryDto> dtos = logs.stream()
                .map(HardwareTelemetryDto::fromEntity)
                .toList();
        return ResponseEntity.ok(dtos);
    }

    @GetMapping("/events")
    @Operation(summary = "List accident detection telemetry events (role/ownership isolated)")
    public ResponseEntity<List<DetectionEvent>> getDetectionEvents(@RequestParam(required = false) String incidentId) {
        User currentUser = authService.getCurrentAuthenticatedUser();
        List<DetectionEvent> events;
        if (incidentId != null && !incidentId.isBlank()) {
            events = detectionEventRepository.findByIncidentId(incidentId);
        } else {
            events = detectionEventRepository.findAll();
        }

        if (currentUser.getRole() == UserRole.CITIZEN) {
            events = events.stream()
                    .filter(e -> e.getIncident() != null &&
                            e.getIncident().getUser() != null &&
                            e.getIncident().getUser().getId().equals(currentUser.getId()))
                    .toList();
        }
        return ResponseEntity.ok(events);
    }

    @PostMapping("/{id}/ping")
    @Operation(summary = "Verify backend registry and bridge sync state for a hardware device")
    public ResponseEntity<Map<String, Object>> pingDevice(@PathVariable Long id) {
        User currentUser = authService.getCurrentAuthenticatedUser();
        UserDevice dev = deviceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Hardware device not found: " + id));
        if (currentUser.getRole() == UserRole.CITIZEN &&
                (dev.getUser() == null || !dev.getUser().getId().equals(currentUser.getId()))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied to hardware device.");
        }

        boolean bridgeUp = Boolean.TRUE.equals(dev.getBridgeConnected());
        auditLogRepository.save(new AuditLog(
                "DEVICE_STATUS_CHECK",
                "SYSTEM",
                currentUser.getRole().name(),
                null,
                "Checked device: " + dev.getDeviceIdentifier() + " (bridgeConnected=" + bridgeUp + ")"
        ));

        Map<String, Object> result = new HashMap<>();
        result.put("status", bridgeUp ? "SUCCESS" : "BRIDGE_OFFLINE");
        result.put("bridgeConnected", bridgeUp);
        result.put("deviceIdentifier", dev.getDeviceIdentifier());
        result.put("lastTelemetryAt", dev.getLastTelemetryAt());
        result.put("message", bridgeUp
                ? "BLE companion bridge is currently reported online."
                : "Device is enrolled in Neon, but mobile BLE bridge is disconnected.");
        result.put("timestamp", LocalDateTime.now());
        return ResponseEntity.ok(result);
    }

    private UserDevice verifyDeviceOwnership(String deviceIdentifier, User user) {
        UserDevice dev = deviceRepository.findByDeviceIdentifierAndIsActiveTrue(deviceIdentifier)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Active hardware device is not paired: " + deviceIdentifier
                ));
        if (user.getRole() == UserRole.CITIZEN &&
                (dev.getUser() == null || !dev.getUser().getId().equals(user.getId()))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied to hardware device owned by another citizen.");
        }
        return dev;
    }

    private void verifyDeviceReadPermission(String deviceIdentifier) {
        User user = authService.getCurrentAuthenticatedUser();
        if (user.getRole() == UserRole.CITIZEN) {
            Optional<UserDevice> dev = deviceRepository.findByDeviceIdentifier(deviceIdentifier);
            if (dev.isEmpty() || dev.get().getUser() == null || !dev.get().getUser().getId().equals(user.getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied to hardware device telemetry.");
            }
        }
    }
}
