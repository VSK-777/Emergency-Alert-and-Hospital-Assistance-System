-- =============================================================================
-- Migration V10: Enhance ESP32 Hardware Telemetry, Sensor Availability & Bridge State
-- Emergency Alert and Hospital Assistance System — VVIT CSP
-- =============================================================================

ALTER TABLE hardware_telemetry_logs
    ADD COLUMN IF NOT EXISTS gyro_x DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS gyro_y DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS gyro_z DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS gyro_magnitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS sensor_flags INTEGER,
    ADD COLUMN IF NOT EXISTS mpu6050_available BOOLEAN,
    ADD COLUMN IF NOT EXISTS max30102_available BOOLEAN,
    ADD COLUMN IF NOT EXISTS finger_detected BOOLEAN,
    ADD COLUMN IF NOT EXISTS buzzer_active BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS bridge_connected BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS transport_source VARCHAR(30) DEFAULT 'BLE_BRIDGE',
    ADD COLUMN IF NOT EXISTS sensor_timestamp_ms BIGINT;

ALTER TABLE user_devices
    ADD COLUMN IF NOT EXISTS bridge_connected BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS last_telemetry_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS last_bridge_status_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS last_transport VARCHAR(30);
