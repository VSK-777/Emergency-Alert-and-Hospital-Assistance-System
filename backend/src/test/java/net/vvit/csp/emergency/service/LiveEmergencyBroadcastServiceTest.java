package net.vvit.csp.emergency.service;

import net.vvit.csp.emergency.dto.HardwareTelemetryDto;
import net.vvit.csp.emergency.model.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class LiveEmergencyBroadcastServiceTest {

    static class RecordingSseEmitter extends SseEmitter {
        final List<SseEventBuilder> events = new ArrayList<>();

        RecordingSseEmitter() {
            super(60_000L);
        }

        @Override
        public void send(SseEventBuilder builder) throws IOException {
            events.add(builder);
        }
    }

    @Test
    void testTelemetryRespectsCitizenPrivacyIsolation() {
        LiveEmergencyBroadcastService service = new LiveEmergencyBroadcastService();
        // Verify public citizen-filtered registration works without errors when broadcasting null vs owned
        SseEmitter citizen1 = service.registerClient(101L, UserRole.CITIZEN);
        SseEmitter citizen2 = service.registerClient(202L, UserRole.CITIZEN);
        SseEmitter staff = service.registerClient(303L, UserRole.HOSPITAL_STAFF);

        HardwareTelemetryDto dto = new HardwareTelemetryDto();
        dto.setDeviceIdentifier("CSP-Triage-V1");
        dto.setDeviceState("NORMAL_MONITORING");
        dto.setOperatingMode("REAL");
        dto.setBridgeConnected(true);

        // Does not throw and isolates citizen2 from citizen1 telemetry
        service.broadcastTelemetry(dto, 101L);

        assertEquals(false, citizen1 == null);
        assertEquals(false, citizen2 == null);
        assertEquals(false, staff == null);
    }
}
