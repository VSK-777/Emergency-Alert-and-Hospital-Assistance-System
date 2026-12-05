/**
 * ============================================================================
 * CSP PROTOTYPE V1 — EMBEDDED FIRMWARE (ARDUINO / ESP32)
 * Project: Accident Detection & Emergency Response System
 * Target Board: ESP32 DevKit v1 (Powered via USB)
 * Device BLE Name: CSP-Triage-V1
 * Communication: Dual BLE GATT (Primary) + Direct Wi-Fi HTTPS (Alternative)
 * 
 * Hardware Pinout (Final Cirkit Breadboard Layout):
 *   - I2C SDA:         GPIO 21 (Shared: DFRobot MPU6050 [0x68] & MAX30102 [0x57])
 *   - I2C SCL:         GPIO 22 (Shared: DFRobot MPU6050 [0x68] & MAX30102 [0x57])
 *   - Active Buzzer:   GPIO 25 -> Series Base Resistor -> NPN BJT Low-Side Switch
 *                      (with Base Pull-Down Resistor to GND) driving Same Sky
 *                      CMI-1295-03TH Active Buzzer (POS to 3V3, NEG to Collector,
 *                      Flyback Protection Diode in reverse-parallel); Active HIGH
 *   - Cancel/SOS Btn:  GPIO 33 (4-Pin Tactile Button with Internal Pull-Up, Active Low to GND)
 *   - Power Supply:    ESP32 DevKit v1 Powered via 5V USB (Onboard 3.3V LDO to 3V3/GND Rails)
 * ============================================================================
 */

#include <Arduino.h>
#include <Wire.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <Preferences.h>
#include <math.h>

Preferences nvsPrefs;

// ============================================================================
// 1. PIN DEFINITIONS & CONSTANTS
// ============================================================================
#define PIN_I2C_SDA             21
#define PIN_I2C_SCL             22
#define PIN_BUZZER              25
#define PIN_BUTTON_CANCEL       33

#define MPU6050_I2C_ADDR        0x68
#define MAX30102_I2C_ADDR       0x57

// BLE Protocol UUIDs (Matching PROJECT_GUIDE.h & Android Companion App)
#define BLE_DEVICE_NAME         "CSP-Triage-V1"
#define SERVICE_UUID            "0000FFF0-0000-1000-8000-00805F9B34FB"
#define CHAR_UUID_TELEMETRY     "0000FFF1-0000-1000-8000-00805F9B34FB"
#define CHAR_UUID_EMERGENCY     "0000FFF2-0000-1000-8000-00805F9B34FB"
#define CHAR_UUID_CONTROL       "0000FFF3-0000-1000-8000-00805F9B34FB"

// State Machine Enums
enum AccidentState {
    STATE_NORMAL_MONITORING        = 0,
    STATE_IMPACT_CANDIDATE         = 1,
    STATE_IMMOBILITY_CHECK         = 2,
    STATE_COUNTDOWN                = 3,
    STATE_PHYSIOLOGICAL_ASSESSMENT = 4,
    STATE_EMERGENCY_ALERT          = 5,
    STATE_CANCELLED                = 6
};

enum OperatingMode {
    MODE_REAL       = 0,
    MODE_SIMULATION = 1
};

// Sensor Flags Bitmask
#define SENSOR_FLAG_HR_OK        (1 << 0)
#define SENSOR_FLAG_SPO2_OK      (1 << 1)
#define SENSOR_FLAG_ACCEL_OK     (1 << 2)
#define SENSOR_FLAG_FINGER_OK    (1 << 3)
#define SENSOR_FLAG_SIM_MODE     (1 << 7)

// ============================================================================
// 2. BINARY PACKET STRUCTURES (Little-Endian, Packed)
// ============================================================================
#pragma pack(push, 1)
typedef struct {
    uint8_t  header;          // 0xAA
    uint8_t  packet_type;     // 0x01
    uint8_t  device_state;    // 0..6
    uint8_t  operating_mode;  // 0=REAL, 1=SIMULATION
    uint8_t  sensor_flags;    // Bitmask
    uint8_t  heart_rate;      // BPM (0 if invalid/unavailable)
    uint8_t  spo2;            // % (0 if invalid/unavailable)
    uint8_t  signal_quality;  // 0..100%
    int16_t  accel_x;         // 0.01 m/s^2 (int16 LE)
    int16_t  accel_y;         // 0.01 m/s^2 (int16 LE)
    int16_t  accel_z;         // 0.01 m/s^2 (int16 LE)
    uint16_t accel_magnitude; // 0.01 g or 0.01 m/s^2 (uint16 LE)
    uint16_t countdown_sec;   // Seconds remaining in countdown (15..0)
    uint8_t  seq_num;         // Rolling sequence 0..255
    uint8_t  checksum;        // XOR checksum of bytes 0..18
} TelemetryPacket;

typedef struct {
    uint8_t  header;          // 0xEE
    uint8_t  packet_type;     // 0x02
    uint32_t event_id;        // Monotonic incident ID (uint32 LE)
    uint8_t  event_state;     // State (3=COUNTDOWN, 5=ALERT, 6=CANCEL)
    uint8_t  operating_mode;  // 0=REAL, 1=SIMULATION
    uint16_t peak_accel_mg;   // Peak acceleration (0.01g units)
    uint16_t stillness_sec_x10;// Stillness duration (0.1s units)
    uint8_t  hr_at_event;     // BPM
    uint8_t  spo2_at_event;   // %
    uint32_t timestamp_sec;   // Seconds since boot
    uint8_t  checksum;        // XOR checksum of bytes 0..16
} EmergencyPacket;
#pragma pack(pop)

// Offline Buffer for Resilient Emergency Event Forwarding
#define OFFLINE_BUFFER_CAPACITY 10
EmergencyPacket offlineBuffer[OFFLINE_BUFFER_CAPACITY];
int offlineBufferCount = 0;

// ============================================================================
// 3. SYSTEM STATE VARIABLES
// ============================================================================
AccidentState current_state = STATE_NORMAL_MONITORING;
OperatingMode operating_mode = MODE_REAL;
uint8_t rolling_seq = 0;
uint32_t incident_counter = 1000;

// Sensor Health
bool mpu_detected = false;
bool max30102_detected = false;
bool finger_detected = false;

// Measured & Real Sensor Values
float accel_x_g = 0.0f, accel_y_g = 0.0f, accel_z_g = 0.0f;
float accel_mag_g = 0.0f;
float gyro_x_dps = 0.0f, gyro_y_dps = 0.0f, gyro_z_dps = 0.0f;
float gyro_mag_dps = 0.0f;
float peak_accel_g = 0.0f;
uint8_t current_hr = 0;
uint8_t current_spo2 = 0;
uint8_t signal_quality = 0;

unsigned long last_sensor_probe_time = 0;

// State Machine Timers & Thresholds
const float IMPACT_THRESHOLD_G = 3.2f;       // Trigger candidate if |A| > 3.2g
const float IMMOBILITY_MAX_VARIANCE_G = 0.35f;// Motion delta below this indicates stillness
const unsigned long IMMOBILITY_DURATION_MS = 3000; // 3 seconds stillness required
const unsigned long COUNTDOWN_DURATION_MS = 15000; // 15-second emergency countdown

unsigned long state_enter_time = 0;
unsigned long last_telemetry_time = 0;
unsigned long last_sensor_read_time = 0;
unsigned long last_wifi_telemetry_time = 0;
unsigned long countdown_remaining_sec = 0;

// BLE Server & Characteristics
BLEServer* pServer = nullptr;
BLECharacteristic* pTelemetryChar = nullptr;
BLECharacteristic* pEmergencyChar = nullptr;
BLECharacteristic* pControlChar = nullptr;
bool device_connected = false;
bool old_device_connected = false;

// Active Buzzer Timing
unsigned long last_beep_toggle = 0;
bool buzzer_state = false;

// Wi-Fi & Backend Direct Connectivity
String wifi_ssid = "";
String wifi_pass = "";
String device_auth_token = "";
String backend_host = "https://emergency-alert-and-hospital-assistance.onrender.com";
bool wifi_connected = false;

// Forward declarations
void setAccidentState(AccidentState new_state);
void sendEmergencyNotification(AccidentState state_at_event, float peak_g, uint16_t stillness_sec);
void sendWiFiDirectTelemetry();
void sendWiFiDirectEmergency(uint32_t eventId, int stateCode, float peakG, int hr, int spo2);
void flushOfflineBuffer();

// ============================================================================
// 4. LOW-LEVEL SENSOR DRIVERS (DIRECT I2C)
// ============================================================================

bool initMPU6050() {
    Wire.beginTransmission(MPU6050_I2C_ADDR);
    Wire.write(0x6B); // PWR_MGMT_1 register
    Wire.write(0x00); // Wake up MPU6050
    if (Wire.endTransmission() != 0) return false;

    Wire.beginTransmission(MPU6050_I2C_ADDR);
    Wire.write(0x1B); // GYRO_CONFIG register
    Wire.write(0x08); // +/- 500 deg/s range (65.5 LSB/(deg/s))
    if (Wire.endTransmission() != 0) return false;

    Wire.beginTransmission(MPU6050_I2C_ADDR);
    Wire.write(0x1C); // ACCEL_CONFIG register
    Wire.write(0x10); // +/- 8g range (4096 LSB/g)
    if (Wire.endTransmission() != 0) return false;
    return true;
}

bool readMPU6050(float &ax, float &ay, float &az, float &amag,
                 float &gx, float &gy, float &gz, float &gmag) {
    Wire.beginTransmission(MPU6050_I2C_ADDR);
    Wire.write(0x3B);
    if (Wire.endTransmission(false) != 0) return false;

    if (Wire.requestFrom((uint8_t)MPU6050_I2C_ADDR, (size_t)14) != 14) {
        return false;
    }

    int16_t raw_ax = (Wire.read() << 8) | Wire.read();
    int16_t raw_ay = (Wire.read() << 8) | Wire.read();
    int16_t raw_az = (Wire.read() << 8) | Wire.read();
    (void)Wire.read(); // TEMP_OUT_H
    (void)Wire.read(); // TEMP_OUT_L
    int16_t raw_gx = (Wire.read() << 8) | Wire.read();
    int16_t raw_gy = (Wire.read() << 8) | Wire.read();
    int16_t raw_gz = (Wire.read() << 8) | Wire.read();

    ax = (float)raw_ax / 4096.0f;
    ay = (float)raw_ay / 4096.0f;
    az = (float)raw_az / 4096.0f;
    amag = sqrtf(ax * ax + ay * ay + az * az);

    gx = (float)raw_gx / 65.5f;
    gy = (float)raw_gy / 65.5f;
    gz = (float)raw_gz / 65.5f;
    gmag = sqrtf(gx * gx + gy * gy + gz * gz);
    return true;
}

bool initMAX30102() {
    Wire.beginTransmission(MAX30102_I2C_ADDR);
    Wire.write(0x09);
    Wire.write(0x40); // Reset
    if (Wire.endTransmission() != 0) return false;
    delay(10);

    Wire.beginTransmission(MAX30102_I2C_ADDR);
    Wire.write(0x09);
    Wire.write(0x03); // SpO2 mode
    if (Wire.endTransmission() != 0) return false;

    Wire.beginTransmission(MAX30102_I2C_ADDR);
    Wire.write(0x0A);
    Wire.write(0x27); // 411us pulse, 100 samples/sec
    Wire.endTransmission();

    Wire.beginTransmission(MAX30102_I2C_ADDR);
    Wire.write(0x0C);
    Wire.write(0x24); // Red LED ~7.2mA
    Wire.endTransmission();

    Wire.beginTransmission(MAX30102_I2C_ADDR);
    Wire.write(0x0D);
    Wire.write(0x24); // IR LED ~7.2mA
    Wire.endTransmission();
    return true;
}

bool readMAX30102(bool &finger, uint8_t &hr, uint8_t &spo2, uint8_t &quality) {
    static float dc_ir = 0.0f;
    static float dc_red = 0.0f;
    static float prev_ac_ir = 0.0f;
    static float ac_ir_min = 1e9f, ac_ir_max = -1e9f;
    static float ac_red_min = 1e9f, ac_red_max = -1e9f;
    static unsigned long window_start_ms = 0;
    static unsigned long last_beat_ms = 0;
    static bool rising = false;
    static uint32_t rr_intervals[4] = {0, 0, 0, 0};
    static uint8_t rr_count = 0;
    static uint8_t rr_index = 0;

    Wire.beginTransmission(MAX30102_I2C_ADDR);
    Wire.write(0x07); // FIFO_DATA
    if (Wire.endTransmission(false) != 0) {
        finger = false; hr = 0; spo2 = 0; quality = 0;
        dc_ir = 0.0f; dc_red = 0.0f; rr_count = 0;
        return false;
    }

    if (Wire.requestFrom((uint8_t)MAX30102_I2C_ADDR, (size_t)6) != 6) {
        finger = false; hr = 0; spo2 = 0; quality = 0;
        return false;
    }

    uint32_t red = ((uint32_t)Wire.read() << 16) | ((uint32_t)Wire.read() << 8) | Wire.read();
    uint32_t ir  = ((uint32_t)Wire.read() << 16) | ((uint32_t)Wire.read() << 8) | Wire.read();
    red &= 0x03FFFF;
    ir  &= 0x03FFFF;

    if (ir <= 50000) {
        finger = false;
        hr = 0;
        spo2 = 0;
        quality = 0;
        dc_ir = 0.0f;
        dc_red = 0.0f;
        prev_ac_ir = 0.0f;
        rising = false;
        last_beat_ms = 0;
        rr_count = 0;
        rr_index = 0;
        ac_ir_min = 1e9f; ac_ir_max = -1e9f;
        ac_red_min = 1e9f; ac_red_max = -1e9f;
        return true;
    }

    finger = true;
    unsigned long now_ms = millis();

    if (dc_ir == 0.0f) {
        dc_ir = (float)ir;
        dc_red = (float)red;
        window_start_ms = now_ms;
    } else {
        dc_ir = 0.92f * dc_ir + 0.08f * (float)ir;
        dc_red = 0.92f * dc_red + 0.08f * (float)red;
    }

    float ac_ir = (float)ir - dc_ir;
    float ac_red = (float)red - dc_red;

    if (ac_ir < ac_ir_min) ac_ir_min = ac_ir;
    if (ac_ir > ac_ir_max) ac_ir_max = ac_ir;
    if (ac_red < ac_red_min) ac_red_min = ac_red;
    if (ac_red > ac_red_max) ac_red_max = ac_red;

    float ir_span = ac_ir_max - ac_ir_min;
    float red_span = ac_red_max - ac_red_min;

    // Systolic PPG peak crossing with physiological refractory bounds (40..200 BPM)
    if (ac_ir > prev_ac_ir) {
        rising = true;
    } else if (rising && prev_ac_ir > (ir_span * 0.18f) && prev_ac_ir > 15.0f) {
        rising = false;
        if (last_beat_ms > 0) {
            uint32_t delta = (uint32_t)(now_ms - last_beat_ms);
            if (delta >= 300 && delta <= 1500) {
                rr_intervals[rr_index] = delta;
                rr_index = (rr_index + 1) % 4;
                if (rr_count < 4) rr_count++;
            }
        }
        last_beat_ms = now_ms;
    }
    prev_ac_ir = ac_ir;

    if (rr_count >= 2 && (now_ms - last_beat_ms) <= 3000) {
        uint32_t sum_rr = 0;
        for (uint8_t i = 0; i < rr_count; i++) sum_rr += rr_intervals[i];
        float avg_rr = (float)sum_rr / (float)rr_count;
        uint32_t computed_hr = (uint32_t)lroundf(60000.0f / avg_rr);
        hr = (uint8_t)((computed_hr >= 40 && computed_hr <= 200) ? computed_hr : 0);
    } else {
        hr = 0;
    }

    // Dual Red/IR ratio-of-ratios calculation over stabilized AC modulation window
    if (dc_ir > 50000.0f && dc_red > 50000.0f && ir_span > 25.0f && red_span > 15.0f) {
        float perfusion = ir_span / dc_ir;
        float ratio = (red_span / dc_red) / (ir_span / dc_ir);
        int computed_spo2 = (int)lroundf(110.0f - 25.0f * ratio);
        if (computed_spo2 < 70) computed_spo2 = 70;
        if (computed_spo2 > 100) computed_spo2 = 100;
        spo2 = (uint8_t)computed_spo2;
        int q = (int)lroundf(perfusion * 4000.0f);
        if (q < 30) q = 30;
        if (q > 99) q = 99;
        quality = (uint8_t)q;
    } else {
        spo2 = 0;
        quality = (ir > 50000) ? 20 : 0;
    }

    // Decay rolling AC envelope periodically every 2.5 seconds
    if (now_ms - window_start_ms >= 2500) {
        window_start_ms = now_ms;
        ac_ir_min *= 0.5f;
        ac_ir_max *= 0.5f;
        ac_red_min *= 0.5f;
        ac_red_max *= 0.5f;
    }
    return true;
}

// ============================================================================
// 5. PACKET GENERATION & BLE/WI-FI NOTIFICATIONS
// ============================================================================

uint8_t calculateChecksum(const uint8_t* buffer, size_t length) {
    uint8_t c = 0;
    for (size_t i = 0; i < length; i++) {
        c ^= buffer[i];
    }
    return c;
}

void sendTelemetryNotification() {
    if (!device_connected || pTelemetryChar == nullptr) return;

    TelemetryPacket pkt;
    memset(&pkt, 0, sizeof(pkt));

    pkt.header = 0xAA;
    pkt.packet_type = 0x01;
    pkt.device_state = (uint8_t)current_state;
    pkt.operating_mode = (uint8_t)operating_mode;

    uint8_t flags = 0;
    if (mpu_detected) flags |= SENSOR_FLAG_ACCEL_OK;
    if (max30102_detected && finger_detected) {
        flags |= SENSOR_FLAG_FINGER_OK;
        if (current_hr > 0) flags |= SENSOR_FLAG_HR_OK;
        if (current_spo2 > 0) flags |= SENSOR_FLAG_SPO2_OK;
    }
    if (operating_mode == MODE_SIMULATION) {
        flags |= SENSOR_FLAG_SIM_MODE | SENSOR_FLAG_ACCEL_OK | SENSOR_FLAG_HR_OK | SENSOR_FLAG_SPO2_OK | SENSOR_FLAG_FINGER_OK;
    }
    pkt.sensor_flags = flags;

    pkt.heart_rate = current_hr;
    pkt.spo2 = current_spo2;
    pkt.signal_quality = signal_quality;

    pkt.accel_x = (int16_t)(accel_x_g * 981.0f);
    pkt.accel_y = (int16_t)(accel_y_g * 981.0f);
    pkt.accel_z = (int16_t)(accel_z_g * 981.0f);
    pkt.accel_magnitude = (uint16_t)(accel_mag_g * 100.0f);

    pkt.countdown_sec = (uint16_t)countdown_remaining_sec;
    pkt.seq_num = rolling_seq++;
    pkt.checksum = calculateChecksum((const uint8_t*)&pkt, sizeof(pkt) - 1);

    pTelemetryChar->setValue((uint8_t*)&pkt, sizeof(pkt));
    pTelemetryChar->notify();
}

void sendEmergencyNotification(AccidentState state_at_event, float peak_g, uint16_t stillness_sec) {
    EmergencyPacket pkt;
    memset(&pkt, 0, sizeof(pkt));

    pkt.header = 0xEE;
    pkt.packet_type = 0x02;
    pkt.event_id = ++incident_counter;
    nvsPrefs.putUInt("inc_id", incident_counter);
    pkt.event_state = (uint8_t)state_at_event;
    pkt.operating_mode = (uint8_t)operating_mode;
    pkt.peak_accel_mg = (uint16_t)(peak_g * 100.0f);
    pkt.stillness_sec_x10 = (uint16_t)(stillness_sec * 10);
    pkt.hr_at_event = current_hr;
    pkt.spo2_at_event = current_spo2;
    pkt.timestamp_sec = millis() / 1000;
    pkt.checksum = calculateChecksum((const uint8_t*)&pkt, sizeof(pkt) - 1);

    // 1. Dispatch over BLE GATT if mobile companion connected
    if (device_connected && pEmergencyChar != nullptr) {
        pEmergencyChar->setValue((uint8_t*)&pkt, sizeof(pkt));
        pEmergencyChar->notify();
        Serial.printf("[BLE] Dispatched Emergency Event #%u (State=%d, Peak=%.2fg)\n", pkt.event_id, state_at_event, peak_g);
    }

    // 2. Dispatch directly over Wi-Fi HTTPS if connected and authenticated
    if (WiFi.status() == WL_CONNECTED && device_auth_token.length() > 0) {
        sendWiFiDirectEmergency(pkt.event_id, (int)state_at_event, peak_g, current_hr, current_spo2);
    } else if (!device_connected) {
        // 3. Offline Safety Buffer: Save to ring buffer if neither path is connected right now
        if (offlineBufferCount < OFFLINE_BUFFER_CAPACITY) {
            offlineBuffer[offlineBufferCount++] = pkt;
            Serial.printf("[OFFLINE] Buffered emergency event #%u in offline storage (queued: %d)\n", pkt.event_id, offlineBufferCount);
        }
    }
}

// ============================================================================
// 6. DIRECT WI-FI HTTPS DISPATCHER
// ============================================================================

void sendWiFiDirectTelemetry() {
    if (WiFi.status() != WL_CONNECTED || device_auth_token.length() == 0) return;

    WiFiClientSecure client;
    client.setInsecure(); // In production, provide root CA cert
    HTTPClient http;

    String url = backend_host + "/api/v1/devices/telemetry";
    if (http.begin(client, url)) {
        http.addHeader("Content-Type", "application/json");
        http.addHeader("X-Device-Id", BLE_DEVICE_NAME);
        http.addHeader("X-Device-Token", device_auth_token);

        String stateStr = "NORMAL_MONITORING";
        if (current_state == STATE_IMPACT_CANDIDATE) stateStr = "IMPACT_CANDIDATE";
        else if (current_state == STATE_IMMOBILITY_CHECK) stateStr = "IMMOBILITY_CHECK";
        else if (current_state == STATE_COUNTDOWN) stateStr = "COUNTDOWN";
        else if (current_state == STATE_PHYSIOLOGICAL_ASSESSMENT) stateStr = "PHYSIOLOGICAL_ASSESSMENT";
        else if (current_state == STATE_EMERGENCY_ALERT) stateStr = "EMERGENCY_ALERT";
        else if (current_state == STATE_CANCELLED) stateStr = "CANCELLED";

        uint8_t flags = 0;
        if (mpu_detected) flags |= SENSOR_FLAG_ACCEL_OK;
        if (max30102_detected && finger_detected) {
            flags |= SENSOR_FLAG_FINGER_OK;
            if (current_hr > 0) flags |= SENSOR_FLAG_HR_OK;
            if (current_spo2 > 0) flags |= SENSOR_FLAG_SPO2_OK;
        }
        if (operating_mode == MODE_SIMULATION) flags |= SENSOR_FLAG_SIM_MODE;

        String json = String("{") +
            "\"deviceIdentifier\":\"" + BLE_DEVICE_NAME + "\"," +
            "\"heartRate\":" + String(current_hr) + "," +
            "\"spo2\":" + String(current_spo2) + "," +
            "\"signalQuality\":" + String(signal_quality) + "," +
            "\"accelX\":" + String(accel_x_g, 2) + "," +
            "\"accelY\":" + String(accel_y_g, 2) + "," +
            "\"accelZ\":" + String(accel_z_g, 2) + "," +
            "\"accelMagnitude\":" + String(accel_mag_g, 2) + "," +
            "\"gyroX\":" + String(gyro_x_dps, 2) + "," +
            "\"gyroY\":" + String(gyro_y_dps, 2) + "," +
            "\"gyroZ\":" + String(gyro_z_dps, 2) + "," +
            "\"gyroMagnitude\":" + String(gyro_mag_dps, 2) + "," +
            "\"sensorFlags\":" + String(flags) + "," +
            "\"mpu6050Available\":" + String(mpu_detected ? "true" : "false") + "," +
            "\"max30102Available\":" + String(max30102_detected ? "true" : "false") + "," +
            "\"fingerDetected\":" + String(finger_detected ? "true" : "false") + "," +
            "\"buzzerActive\":" + String(buzzer_state ? "true" : "false") + "," +
            "\"bridgeConnected\":true," +
            "\"transportSource\":\"WIFI_DIRECT\"," +
            "\"sensorTimestampMs\":" + String(millis()) + "," +
            "\"deviceState\":\"" + stateStr + "\"," +
            "\"operatingMode\":\"" + ((operating_mode == MODE_REAL) ? "REAL" : "SIMULATION") + "\"," +
            "\"countdownSec\":" + String(countdown_remaining_sec) +
            "}";

        int httpCode = http.POST(json);
        if (httpCode == 201 || httpCode == 200) {
            // Success
        } else {
            Serial.printf("[WIFI] Telemetry POST response code: %d\n", httpCode);
        }
        http.end();
    }
}

void sendWiFiDirectEmergency(uint32_t eventId, int stateCode, float peakG, int hr, int spo2) {
    if (WiFi.status() != WL_CONNECTED || device_auth_token.length() == 0) return;

    WiFiClientSecure client;
    client.setInsecure();
    HTTPClient http;

    String url = backend_host + "/api/v1/devices/telemetry";
    if (http.begin(client, url)) {
        http.addHeader("Content-Type", "application/json");
        http.addHeader("X-Device-Id", BLE_DEVICE_NAME);
        http.addHeader("X-Device-Token", device_auth_token);

        String stateStr = (stateCode == STATE_EMERGENCY_ALERT) ? "EMERGENCY_ALERT" :
                          (stateCode == STATE_COUNTDOWN) ? "COUNTDOWN" : "CANCELLED";

        String json = String("{") +
            "\"deviceIdentifier\":\"" + BLE_DEVICE_NAME + "\"," +
            "\"heartRate\":" + String(hr) + "," +
            "\"spo2\":" + String(spo2) + "," +
            "\"signalQuality\":" + String(signal_quality) + "," +
            "\"accelX\":" + String(accel_x_g, 2) + "," +
            "\"accelY\":" + String(accel_y_g, 2) + "," +
            "\"accelZ\":" + String(accel_z_g, 2) + "," +
            "\"accelMagnitude\":" + String(peakG, 2) + "," +
            "\"gyroX\":" + String(gyro_x_dps, 2) + "," +
            "\"gyroY\":" + String(gyro_y_dps, 2) + "," +
            "\"gyroZ\":" + String(gyro_z_dps, 2) + "," +
            "\"gyroMagnitude\":" + String(gyro_mag_dps, 2) + "," +
            "\"mpu6050Available\":" + String(mpu_detected ? "true" : "false") + "," +
            "\"max30102Available\":" + String(max30102_detected ? "true" : "false") + "," +
            "\"fingerDetected\":" + String(finger_detected ? "true" : "false") + "," +
            "\"buzzerActive\":" + String(buzzer_state ? "true" : "false") + "," +
            "\"bridgeConnected\":true," +
            "\"transportSource\":\"WIFI_DIRECT\"," +
            "\"sensorTimestampMs\":" + String(millis()) + "," +
            "\"deviceState\":\"" + stateStr + "\"," +
            "\"operatingMode\":\"" + ((operating_mode == MODE_REAL) ? "REAL" : "SIMULATION") + "\"," +
            "\"countdownSec\":" + String(countdown_remaining_sec) +
            "}";

        int code = http.POST(json);
        Serial.printf("[WIFI] Emergency Event #%u uploaded directly. Response: %d\n", eventId, code);
        http.end();
    }
}

void flushOfflineBuffer() {
    if (offlineBufferCount == 0) return;
    if (device_connected || (WiFi.status() == WL_CONNECTED && device_auth_token.length() > 0)) {
        Serial.printf("[OFFLINE] Connection restored. Flushing %d buffered emergency events.\n", offlineBufferCount);
        for (int i = 0; i < offlineBufferCount; i++) {
            EmergencyPacket pkt = offlineBuffer[i];
            if (device_connected && pEmergencyChar != nullptr) {
                pEmergencyChar->setValue((uint8_t*)&pkt, sizeof(pkt));
                pEmergencyChar->notify();
            }
            if (WiFi.status() == WL_CONNECTED && device_auth_token.length() > 0) {
                sendWiFiDirectEmergency(pkt.event_id, (int)pkt.event_state, (float)pkt.peak_accel_mg / 100.0f, pkt.hr_at_event, pkt.spo2_at_event);
            }
            delay(50);
        }
        offlineBufferCount = 0;
    }
}

// ============================================================================
// 7. ACCIDENT DETECTION STATE MACHINE & ACTUATORS
// ============================================================================

void setAccidentState(AccidentState new_state) {
    if (current_state == new_state) return;

    current_state = new_state;
    state_enter_time = millis();
    Serial.printf("[STATE] Transitioned to State %d\n", new_state);

    if (new_state == STATE_COUNTDOWN) {
        countdown_remaining_sec = 15;
        sendEmergencyNotification(STATE_COUNTDOWN, peak_accel_g, 3);
    } else if (new_state == STATE_EMERGENCY_ALERT) {
        sendEmergencyNotification(STATE_EMERGENCY_ALERT, peak_accel_g, 15);
    } else if (new_state == STATE_CANCELLED) {
        digitalWrite(PIN_BUZZER, LOW);
        buzzer_state = false;
        countdown_remaining_sec = 0;
        sendEmergencyNotification(STATE_CANCELLED, 0, 0);
    } else if (new_state == STATE_NORMAL_MONITORING) {
        digitalWrite(PIN_BUZZER, LOW);
        buzzer_state = false;
        countdown_remaining_sec = 0;
    }
}

void updateAccidentStateMachine() {
    unsigned long time_in_state = millis() - state_enter_time;

    switch (current_state) {
        case STATE_NORMAL_MONITORING:
            if (accel_mag_g >= IMPACT_THRESHOLD_G) {
                peak_accel_g = accel_mag_g;
                Serial.printf("[DETECTION] Impact candidate spike detected: %.2fg\n", peak_accel_g);
                setAccidentState(STATE_IMPACT_CANDIDATE);
            }
            break;

        case STATE_IMPACT_CANDIDATE:
            if (accel_mag_g > peak_accel_g) peak_accel_g = accel_mag_g;
            if (time_in_state > 400) {
                setAccidentState(STATE_IMMOBILITY_CHECK);
            }
            break;

        case STATE_IMMOBILITY_CHECK: {
            static float max_delta = 0.0f;
            if (time_in_state < 100) max_delta = 0.0f;

            float delta = fabsf(accel_mag_g - 1.0f);
            if (delta > max_delta) max_delta = delta;

            if (max_delta > IMMOBILITY_MAX_VARIANCE_G * 2.5f) {
                Serial.println("[DETECTION] Motion detected post-impact. False alarm aborted.");
                setAccidentState(STATE_NORMAL_MONITORING);
                break;
            }

            if (time_in_state >= IMMOBILITY_DURATION_MS) {
                Serial.println("[DETECTION] Prolonged immobility confirmed! Starting 15s countdown.");
                setAccidentState(STATE_COUNTDOWN);
            }
            break;
        }

        case STATE_COUNTDOWN: {
            long remaining = (long)(COUNTDOWN_DURATION_MS - time_in_state) / 1000;
            countdown_remaining_sec = (remaining > 0) ? (uint16_t)remaining : 0;

            unsigned long beep_interval = (countdown_remaining_sec <= 5) ? 250 : 800;
            if (millis() - last_beep_toggle >= beep_interval) {
                last_beep_toggle = millis();
                buzzer_state = !buzzer_state;
                digitalWrite(PIN_BUZZER, buzzer_state ? HIGH : LOW);
            }

            if (time_in_state >= COUNTDOWN_DURATION_MS) {
                digitalWrite(PIN_BUZZER, HIGH);
                buzzer_state = true;
                countdown_remaining_sec = 0;
                setAccidentState(STATE_EMERGENCY_ALERT);
            }
            break;
        }

        case STATE_PHYSIOLOGICAL_ASSESSMENT:
            if (time_in_state > 2000) {
                setAccidentState(STATE_EMERGENCY_ALERT);
            }
            break;

        case STATE_EMERGENCY_ALERT:
            if (millis() - last_beep_toggle >= 1500) {
                last_beep_toggle = millis();
                buzzer_state = !buzzer_state;
                digitalWrite(PIN_BUZZER, buzzer_state ? HIGH : LOW);
            }
            break;

        case STATE_CANCELLED:
            if (time_in_state > 3000) {
                setAccidentState(STATE_NORMAL_MONITORING);
            }
            break;
    }
}

// ============================================================================
// 8. BLE SERVER CALLBACKS & CONTROL RECEIVER
// ============================================================================

class ServerCallbacks: public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) {
        device_connected = true;
        Serial.println("[BLE] Mobile companion gateway connected.");
        flushOfflineBuffer();
    };

    void onDisconnect(BLEServer* pServer) {
        device_connected = false;
        Serial.println("[BLE] Client disconnected. Restarting advertising...");
    }
};

class ControlCommandCallback: public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic *pCharacteristic) {
        String rx = pCharacteristic->getValue();
        std::string rxValue(rx.c_str(), rx.length());
        if (rxValue.length() == 0) return;

        Serial.printf("[BLE CMD] Received %d bytes: ", rxValue.length());

        if (rxValue.find("CANCEL") != std::string::npos || rxValue[0] == 0x03) {
            Serial.println("Action -> CANCEL Countdown");
            if (current_state == STATE_COUNTDOWN || current_state == STATE_PHYSIOLOGICAL_ASSESSMENT) {
                setAccidentState(STATE_CANCELLED);
            }
        } else if (rxValue.find("SIM IMPACT") != std::string::npos || rxValue[0] == 0x02) {
            Serial.println("Action -> SIMULATE IMPACT");
            accel_mag_g = 4.85f;
            peak_accel_g = 4.85f;
            setAccidentState(STATE_IMPACT_CANDIDATE);
        } else if (rxValue.find("SIM") != std::string::npos || rxValue[0] == 0x01) {
            operating_mode = (operating_mode == MODE_REAL) ? MODE_SIMULATION : MODE_REAL;
            Serial.printf("Action -> Toggled mode to: %s\n", (operating_mode == MODE_SIMULATION) ? "SIMULATION" : "REAL");
        } else if (rxValue.rfind("PROVISION:", 0) == 0) {
            String token = rx.substring(10);
            token.trim();
            device_auth_token = token;
            nvsPrefs.putString("dev_token", token);
            Serial.printf("Action -> Provisioned device authentication credential to NVS (%d chars)\n", token.length());
        } else if (rxValue.rfind("WIFI:", 0) == 0) {
            String payload = rx.substring(5);
            payload.trim();
            int commaIdx = payload.indexOf(',');
            if (commaIdx > 0) {
                wifi_ssid = payload.substring(0, commaIdx);
                wifi_pass = payload.substring(commaIdx + 1);
                nvsPrefs.putString("wifi_ssid", wifi_ssid);
                nvsPrefs.putString("wifi_pass", wifi_pass);
                Serial.printf("Action -> Provisioned Wi-Fi credentials for SSID: %s\n", wifi_ssid.c_str());
                WiFi.disconnect();
                WiFi.begin(wifi_ssid.c_str(), wifi_pass.c_str());
            }
        }
    }
};

// ============================================================================
// 9. ARDUINO SETUP & MAIN LOOP
// ============================================================================

void setup() {
    Serial.begin(115200);
    delay(500);
    Serial.println("\n==================================================");
    Serial.println("   CSP PROTOTYPE V1 — DUAL BLE & WI-FI TRIAGE    ");
    Serial.println("==================================================");

    nvsPrefs.begin("triage", false);
    incident_counter = nvsPrefs.getUInt("inc_id", 1000);
    device_auth_token = nvsPrefs.getString("dev_token", "");
    wifi_ssid = nvsPrefs.getString("wifi_ssid", "");
    wifi_pass = nvsPrefs.getString("wifi_pass", "");
    Serial.printf("[INIT] Persistent Incident Counter: %u, Auth Token Configured: %s\n",
                  incident_counter, (device_auth_token.length() > 0 ? "YES" : "NO"));

    pinMode(PIN_BUZZER, OUTPUT);
    digitalWrite(PIN_BUZZER, LOW);
    pinMode(PIN_BUTTON_CANCEL, INPUT_PULLUP);

    digitalWrite(PIN_BUZZER, HIGH);
    delay(80);
    digitalWrite(PIN_BUZZER, LOW);

    Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL, 100000);
    delay(100);

    Serial.print("[INIT] Probing MPU6050 Accelerometer at 0x68... ");
    mpu_detected = initMPU6050();
    Serial.println(mpu_detected ? "FOUND & INITIALIZED" : "NOT DETECTED (Simulation fallback)");

    Serial.print("[INIT] Probing MAX30102 Heart Sensor at 0x57... ");
    max30102_detected = initMAX30102();
    Serial.println(max30102_detected ? "FOUND & INITIALIZED" : "NOT DETECTED (Simulation fallback)");

    // Initialize BLE Stack
    BLEDevice::init(BLE_DEVICE_NAME);
    pServer = BLEDevice::createServer();
    pServer->setCallbacks(new ServerCallbacks());

    BLEService *pService = pServer->createService(SERVICE_UUID);

    pTelemetryChar = pService->createCharacteristic(
        CHAR_UUID_TELEMETRY,
        BLECharacteristic::PROPERTY_NOTIFY | BLECharacteristic::PROPERTY_READ
    );
    pTelemetryChar->addDescriptor(new BLE2902());

    pEmergencyChar = pService->createCharacteristic(
        CHAR_UUID_EMERGENCY,
        BLECharacteristic::PROPERTY_NOTIFY | BLECharacteristic::PROPERTY_READ
    );
    pEmergencyChar->addDescriptor(new BLE2902());

    pControlChar = pService->createCharacteristic(
        CHAR_UUID_CONTROL,
        BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
    );
    pControlChar->setCallbacks(new ControlCommandCallback());

    pService->start();

    BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
    pAdvertising->addServiceUUID(SERVICE_UUID);
    pAdvertising->setScanResponse(true);
    pAdvertising->setMinPreferred(0x06);
    pAdvertising->setMinPreferred(0x12);
    BLEDevice::startAdvertising();

    // Start Wi-Fi if credentials exist in NVS
    if (wifi_ssid.length() > 0) {
        Serial.printf("[WIFI] Connecting to provisioned AP: %s...\n", wifi_ssid.c_str());
        WiFi.mode(WIFI_STA);
        WiFi.begin(wifi_ssid.c_str(), wifi_pass.c_str());
    }

    Serial.println("[SYSTEM] Dual BLE/Wi-Fi triage system armed and monitoring.");
}

void loop() {
    if (!device_connected && old_device_connected) {
        delay(500);
        pServer->startAdvertising();
        Serial.println("[BLE] Restarted advertising after disconnect.");
        old_device_connected = device_connected;
    }
    if (device_connected && !old_device_connected) {
        old_device_connected = device_connected;
    }

    // Physical Button (GPIO 33 - Active LOW)
    static int last_button_state = HIGH;
    int current_button_state = digitalRead(PIN_BUTTON_CANCEL);
    if (last_button_state == HIGH && current_button_state == LOW) {
        delay(30);
        if (digitalRead(PIN_BUTTON_CANCEL) == LOW) {
            Serial.println("[BUTTON] Physical Cancel Button Pressed on GPIO 33!");
            if (current_state == STATE_COUNTDOWN || current_state == STATE_PHYSIOLOGICAL_ASSESSMENT || current_state == STATE_EMERGENCY_ALERT) {
                setAccidentState(STATE_CANCELLED);
            }
        }
    }
    last_button_state = current_button_state;

    // Serial Command Interface
    if (Serial.available()) {
        String line = Serial.readStringUntil('\n');
        line.trim();
        if (line.equalsIgnoreCase("CANCEL")) {
            setAccidentState(STATE_CANCELLED);
        } else if (line.equalsIgnoreCase("SIM IMPACT")) {
            accel_mag_g = 4.85f;
            peak_accel_g = 4.85f;
            setAccidentState(STATE_IMPACT_CANDIDATE);
        } else if (line.equalsIgnoreCase("SIM")) {
            operating_mode = (operating_mode == MODE_REAL) ? MODE_SIMULATION : MODE_REAL;
            Serial.printf("Mode toggled to: %s\n", (operating_mode == MODE_SIMULATION) ? "SIMULATION" : "REAL");
        }
    }

    // Sensor Sampling (20 Hz = 50ms)
    if (millis() - last_sensor_read_time >= 50) {
        last_sensor_read_time = millis();

        // Periodically re-probe disconnected I2C sensors in MODE_REAL (hot-plug recovery)
        if (operating_mode == MODE_REAL && (!mpu_detected || !max30102_detected)) {
            if (millis() - last_sensor_probe_time >= 2000) {
                last_sensor_probe_time = millis();
                if (!mpu_detected) mpu_detected = initMPU6050();
                if (!max30102_detected) max30102_detected = initMAX30102();
            }
        }

        if (operating_mode == MODE_REAL) {
            if (mpu_detected) {
                if (!readMPU6050(accel_x_g, accel_y_g, accel_z_g, accel_mag_g,
                                 gyro_x_dps, gyro_y_dps, gyro_z_dps, gyro_mag_dps)) {
                    mpu_detected = false;
                    accel_x_g = 0.0f; accel_y_g = 0.0f; accel_z_g = 0.0f; accel_mag_g = 0.0f;
                    gyro_x_dps = 0.0f; gyro_y_dps = 0.0f; gyro_z_dps = 0.0f; gyro_mag_dps = 0.0f;
                    Serial.println("[I2C] MPU6050 communication lost! Marking sensor unavailable.");
                }
            } else {
                accel_x_g = 0.0f; accel_y_g = 0.0f; accel_z_g = 0.0f; accel_mag_g = 0.0f;
                gyro_x_dps = 0.0f; gyro_y_dps = 0.0f; gyro_z_dps = 0.0f; gyro_mag_dps = 0.0f;
            }

            if (max30102_detected) {
                if (!readMAX30102(finger_detected, current_hr, current_spo2, signal_quality)) {
                    max30102_detected = false;
                    finger_detected = false;
                    current_hr = 0;
                    current_spo2 = 0;
                    signal_quality = 0;
                    Serial.println("[I2C] MAX30102 communication lost! Marking sensor unavailable.");
                }
            } else {
                finger_detected = false;
                current_hr = 0;
                current_spo2 = 0;
                signal_quality = 0;
            }
        } else {
            // Explicit SIMULATION Mode (only active when commanded via BLE/Serial "SIM")
            if (current_state == STATE_NORMAL_MONITORING) {
                static float angle = 0;
                angle += 0.05f;
                accel_x_g = 0.05f * sinf(angle);
                accel_y_g = 0.04f * cosf(angle);
                accel_z_g = 0.98f + 0.02f * sinf(angle * 2.0f);
                accel_mag_g = sqrtf(accel_x_g * accel_x_g + accel_y_g * accel_y_g + accel_z_g * accel_z_g);
            }
            finger_detected = true;
            current_hr = 76;
            current_spo2 = 98;
            signal_quality = 95;
        }
    }

    // Update State Machine & Buzzer
    updateAccidentStateMachine();

    // Broadcast BLE Telemetry (5 Hz = 200ms)
    if (millis() - last_telemetry_time >= 200) {
        last_telemetry_time = millis();
        sendTelemetryNotification();
    }

    // Direct Wi-Fi Telemetry (0.5 Hz = 2000ms)
    if (millis() - last_wifi_telemetry_time >= 2000) {
        last_wifi_telemetry_time = millis();
        if (WiFi.status() == WL_CONNECTED) {
            sendWiFiDirectTelemetry();
            flushOfflineBuffer();
        }
    }
}
