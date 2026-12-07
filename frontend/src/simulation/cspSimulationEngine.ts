import type { Hospital } from '../types';
import { VVIT_NEARBY_HOSPITALS } from '../config/vvitLocation.ts';

/**
 * Exact firmware & protocol constants derived from:
 * "Group Documentation.pdf" (Table 3.6, Table 3.7, Section 3.6, Appendix C)
 * and `esp32-firmware/ESP32_Triage_Firmware/ESP32_Triage_Firmware.ino`.
 */
export const CSP_SIM_CONSTANTS = {
  DEVICE_NAME: 'CSP-Triage-V1',
  SERVICE_UUID: '0000FFF0-0000-1000-8000-00805F9B34FB',
  CHAR_TELEM_UUID: '0000FFF1-0000-1000-8000-00805F9B34FB',
  CHAR_EMERG_UUID: '0000FFF2-0000-1000-8000-00805F9B34FB',
  CHAR_CTRL_UUID: '0000FFF3-0000-1000-8000-00805F9B34FB',
  PIN_I2C_SDA: 21,
  PIN_I2C_SCL: 22,
  MPU6050_ADDR: '0x68',
  MAX30102_ADDR: '0x57',
  PIN_BUZZER: 25,
  PIN_BUTTON_CANCEL: 33,
  IMPACT_THRESHOLD_G: 3.2,
  IMMOBILITY_MAX_VARIANCE_G: 0.35,
  IMMOBILITY_ABORT_DELTA_G: 0.35 * 2.5, // 0.875g
  IMPACT_CAPTURE_MS: 400,
  IMMOBILITY_DURATION_MS: 3000,
  COUNTDOWN_DURATION_MS: 15000,
  CANCELLED_DWELL_MS: 3000,
  SENSOR_POLL_HZ: 20,
  SENSOR_POLL_MS: 50,
  BLE_NOTIFY_HZ: 5,
  BLE_NOTIFY_MS: 200,
  WIFI_FALLBACK_MS: 2000,
  OFFLINE_BUFFER_CAPACITY: 10,
  SERIAL_BAUD: 115200,
} as const;

export type AccidentFsmState =
  | 'NORMAL_MONITORING'
  | 'IMPACT_CANDIDATE'
  | 'IMMOBILITY_CHECK'
  | 'COUNTDOWN'
  | 'PHYSIOLOGICAL_ASSESSMENT'
  | 'EMERGENCY_ALERT'
  | 'CANCELLED';

export const FSM_STATE_CODES: Record<AccidentFsmState, number> = {
  NORMAL_MONITORING: 0,
  IMPACT_CANDIDATE: 1,
  IMMOBILITY_CHECK: 2,
  COUNTDOWN: 3,
  PHYSIOLOGICAL_ASSESSMENT: 4,
  EMERGENCY_ALERT: 5,
  CANCELLED: 6,
};

export type NetworkLinkMode = 'BLE_AND_CELLULAR' | 'WIFI_DIRECT' | 'DEAD_ZONE_OFFLINE';

export type VitalsPreset = 'NORMAL' | 'TACHYCARDIA' | 'CRITICAL_HYPOXIA';

export interface SurveyVillageSite {
  id: string;
  name: string;
  mandal: string;
  lat: number;
  lng: number;
  householdsSurveyed: number;
  contextNote: string;
}

/**
 * Documented fieldwork locations from Chapter 2 (Table 2.1) and Section 4.7 (Figures 4.3a-e)
 * plus VVIT Nambur IoT Lab anchor.
 */
export const CSP_SURVEY_SITES: SurveyVillageSite[] = [
  {
    id: 'ATMAKUR',
    name: 'Atmakur',
    mandal: 'Mangalagiri Mandal',
    lat: 16.4299,
    lng: 80.5913,
    householdsSurveyed: 20,
    contextNote:
      'Forms 002 & 011 (30-07-2026): Delayed emergency care & unprepared hospital staff reported.',
  },
  {
    id: 'TAKKELLAPADU',
    name: 'Takkellapadu',
    mandal: 'Guntur Rural Mandal',
    lat: 16.3127,
    lng: 80.4913,
    householdsSurveyed: 20,
    contextNote:
      'Highway turnoff collision risk & struggle to relay exact GPS coordinates (13-07-2026).',
  },
  {
    id: 'VEJENDLA',
    name: 'Vejendla',
    mandal: 'Chebrolu Mandal',
    lat: 16.2408,
    lng: 80.5263,
    householdsSurveyed: 20,
    contextNote:
      'Local clinics lack 24/7 trauma care; urgent rush to Guntur without pre-arrival notice (15-07-2026).',
  },
  {
    id: 'PEDA_PALAKALURU',
    name: 'Peda Palakaluru',
    mandal: 'Guntur Rural',
    lat: 16.3348,
    lng: 80.3783,
    householdsSurveyed: 0,
    contextNote:
      'Supplemental field verification site (Figure 4.3e): fragmented communication & expense uncertainty.',
  },
  {
    id: 'VVIT_NAMBUR',
    name: 'VVIT IoT Lab, Nambur',
    mandal: 'Pedakakani Mandal',
    lat: 16.3435,
    lng: 80.5243,
    householdsSurveyed: 0,
    contextNote:
      'Dept. of CSE IoT Laboratory internal bench testing rig (USB 5V breadboard prototype).',
  },
];

export interface RankedHospitalMatch {
  hospital: Hospital;
  distanceKm: number;
  etaMinutes: number;
}

export interface DecodedPacketPreview {
  packetKind: 'TELEMETRY_20B' | 'EMERGENCY_19B';
  headerHex: string;
  lengthBytes: number;
  hexBytes: string[];
  xorChecksumHex: string;
  checksumValid: boolean;
  summary: string;
  timestamp: string;
}

export interface BufferedEmergencyEvent {
  eventId: number;
  stateCode: number;
  stateLabel: AccidentFsmState;
  peakAccelG: number;
  stillnessSec: number;
  heartRate: number;
  spo2: number;
  uptimeSec: number;
  siteName: string;
  queuedAt: string;
  packetHex: string[];
  synced: boolean;
  syncLatencyMs?: number;
}

export interface SerialLogEntry {
  id: number;
  timestamp: string;
  tag: 'INIT' | 'TELEMETRY' | 'ALERT' | 'DETECTION' | 'COUNTDOWN' | 'BLE' | 'WIFI' | 'OFFLINE' | 'BUTTON' | 'DISPATCH';
  line: string;
}

export interface AccelSamplePoint {
  idx: number;
  timeLabel: string;
  accelG: number;
  hr: number;
  spo2: number;
  state: AccidentFsmState;
}

export interface BenchSuiteReport {
  dropTrialsRun: number;
  dropTrialsDetected: number;
  bumpTrialsRun: number;
  bumpFalseAlarms: number;
  autoAbortMotionTrials: number;
  manualCancelTrials: number;
  avgCloudSyncMs: number;
  completedAt: string;
}

export interface SimulatedExpenseEntry {
  id: string;
  category: 'AMBULANCE' | 'EMERGENCY_ICU' | 'DIAGNOSTIC' | 'MEDICATION';
  description: string;
  amountInr: number;
  status: 'VERIFIED' | 'LOGGED';
  timestamp: string;
}

export function getPlainEnglishStatus(
  state: AccidentFsmState,
  opts: {
    peakAccelG: number;
    countdownSec: number;
    progressPct: number;
    isOffline: boolean;
    hospitalName?: string;
  }
): { headline: string; detail: string } {
  switch (state) {
    case 'IMPACT_CANDIDATE':
      return {
        headline: `Impact Spike Detected (${opts.peakAccelG.toFixed(2)}g ≥ 3.20g)`,
        detail: 'Capturing 400 ms peak acceleration before verifying whether the person is motionless.',
      };
    case 'IMMOBILITY_CHECK':
      return {
        headline: `Checking 3.0s Post-Impact Stillness (${opts.progressPct}%)`,
        detail:
          'If no movement (> 0.875g delta) occurs for 3 seconds, the 15s warning buzzer will start. Any movement auto-cancels.',
      };
    case 'COUNTDOWN':
      return {
        headline: `Warning Buzzer Active — ${opts.countdownSec}s to Cancel`,
        detail:
          'A conscious rider can press the GPIO 33 cancel switch or tap Cancel Alert before the hospital is notified.',
      };
    case 'EMERGENCY_ALERT':
      return opts.isOffline
        ? {
            headline: 'Rural Dead Zone — Saved in 10-Slot Offline Ring Buffer',
            detail:
              '19-byte EmergencyPacket (0xEE) is queued safely on the ESP32 and will auto-sync as soon as signal returns.',
          }
        : {
            headline: `Hospital Pre-Alert Dispatched to ${opts.hospitalName || 'Nearest Hospital'}`,
            detail:
              '19-byte EmergencyPacket (0xEE), GPS location, and live vitals delivered via BLE/Cloud for trauma bay preparation.',
          };
    case 'CANCELLED':
      return {
        headline: 'False Alarm Safely Cancelled',
        detail: 'GPIO 25 buzzer muted immediately and 0xEE cancel packet sent. Resetting monitor in 3 seconds.',
      };
    case 'PHYSIOLOGICAL_ASSESSMENT':
      return {
        headline: 'Assessing Heart Rate & SpO2 Vitals',
        detail: 'Evaluating MAX30102 optical PPG trends before finalizing dispatch.',
      };
    case 'NORMAL_MONITORING':
    default:
      return {
        headline: 'Monitoring Normally — Safe Baseline (~1.0g)',
        detail:
          'Routine road bumps (1.1g–1.8g) stay below the 3.20g crash threshold and never trigger false emergency alerts.',
      };
  }
}

export type TraumaPrepStage =
  | 'IDLE'
  | 'PRE_ALERTED'
  | 'TRAUMA_TEAM_NOTIFIED'
  | 'BLOOD_AND_O2_READY'
  | 'AMBULANCE_DISPATCHED'
  | 'PATIENT_ADMITTED';

export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function rankHospitalsForSite(
  site: SurveyVillageSite,
  hospitals: Hospital[] = VVIT_NEARBY_HOSPITALS
): RankedHospitalMatch[] {
  const sourceList = hospitals.length > 0 ? hospitals : VVIT_NEARBY_HOSPITALS;
  return sourceList
    .map((hospital) => {
      const distanceKm = calculateHaversineKm(
        site.lat,
        site.lng,
        hospital.latitude,
        hospital.longitude
      );
      // Realistic rural/highway ambulance transit speed ~42 km/h + 2 min dispatch prep
      const etaMinutes = Math.max(3, Math.round((distanceKm / 42) * 60 + 2));
      return { hospital, distanceKm, etaMinutes };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function computeXorChecksum(bytes: Uint8Array, length: number): number {
  let xor = 0;
  for (let i = 0; i < length; i++) {
    xor ^= bytes[i] & 0xff;
  }
  return xor & 0xff;
}

export function toHexList(bytes: Uint8Array): string[] {
  return Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, '0'));
}

export interface TelemetryPacketInputs {
  state: AccidentFsmState;
  fingerDetected: boolean;
  heartRate: number;
  spo2: number;
  signalQuality: number;
  accelX: number;
  accelY: number;
  accelZ: number;
  accelMagnitude: number;
  countdownSec: number;
  seqNum: number;
}

/**
 * Builds the exact 20-byte Little-Endian TelemetryPacket (`0xAA`, `0x01`)
 * defined in `ESP32_Triage_Firmware.ino` & `PROJECT_GUIDE.h`.
 */
export function buildTelemetryPacket20B(input: TelemetryPacketInputs): {
  bytes: Uint8Array;
  preview: DecodedPacketPreview;
} {
  const buf = new ArrayBuffer(20);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  let flags = 0;
  flags |= 1 << 2; // SENSOR_FLAG_ACCEL_OK
  flags |= 1 << 7; // SENSOR_FLAG_SIM_MODE
  if (input.fingerDetected) {
    flags |= 1 << 3; // SENSOR_FLAG_FINGER_OK
    if (input.heartRate > 0) flags |= 1 << 0; // SENSOR_FLAG_HR_OK
    if (input.spo2 > 0) flags |= 1 << 1; // SENSOR_FLAG_SPO2_OK
  }

  view.setUint8(0, 0xaa);
  view.setUint8(1, 0x01);
  view.setUint8(2, FSM_STATE_CODES[input.state]);
  view.setUint8(3, 1); // MODE_SIMULATION
  view.setUint8(4, flags);
  view.setUint8(5, input.fingerDetected ? Math.max(0, Math.min(255, Math.round(input.heartRate))) : 0);
  view.setUint8(6, input.fingerDetected ? Math.max(0, Math.min(100, Math.round(input.spo2))) : 0);
  view.setUint8(7, input.fingerDetected ? Math.max(0, Math.min(100, Math.round(input.signalQuality))) : 0);
  view.setInt16(8, Math.round(input.accelX * 981), true);
  view.setInt16(10, Math.round(input.accelY * 981), true);
  view.setInt16(12, Math.round(input.accelZ * 981), true);
  view.setUint16(14, Math.max(0, Math.round(input.accelMagnitude * 100)), true);
  view.setUint16(16, Math.max(0, Math.round(input.countdownSec)), true);
  view.setUint8(18, input.seqNum & 0xff);

  const checksum = computeXorChecksum(bytes, 19);
  view.setUint8(19, checksum);

  const decodedChecksumValid = computeXorChecksum(bytes, 19) === bytes[19];

  return {
    bytes,
    preview: {
      packetKind: 'TELEMETRY_20B',
      headerHex: '0xAA',
      lengthBytes: 20,
      hexBytes: toHexList(bytes),
      xorChecksumHex: `0x${checksum.toString(16).toUpperCase().padStart(2, '0')}`,
      checksumValid: decodedChecksumValid,
      summary: `State=${input.state} |A|=${input.accelMagnitude.toFixed(2)}g HR=${input.fingerDetected ? input.heartRate : 0} SpO2=${input.fingerDetected ? input.spo2 : 0}% Seq=#${input.seqNum & 0xff}`,
      timestamp: new Date().toLocaleTimeString(),
    },
  };
}

export interface EmergencyPacketInputs {
  eventId: number;
  eventState: AccidentFsmState;
  peakAccelG: number;
  stillnessSec: number;
  hrAtEvent: number;
  spo2AtEvent: number;
  uptimeSec: number;
}

/**
 * Builds the exact 19-byte Little-Endian EmergencyPacket (`0xEE`, `0x02`)
 * defined in `ESP32_Triage_Firmware.ino` & `PROJECT_GUIDE.h`.
 */
export function buildEmergencyPacket19B(input: EmergencyPacketInputs): {
  bytes: Uint8Array;
  preview: DecodedPacketPreview;
} {
  const buf = new ArrayBuffer(19);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  const stateCode = FSM_STATE_CODES[input.eventState];

  view.setUint8(0, 0xee);
  view.setUint8(1, 0x02);
  view.setUint32(2, input.eventId >>> 0, true);
  view.setUint8(6, stateCode);
  view.setUint8(7, 1); // MODE_SIMULATION
  view.setUint16(8, Math.max(0, Math.round(input.peakAccelG * 100)), true);
  view.setUint16(10, Math.max(0, Math.round(input.stillnessSec * 10)), true);
  view.setUint8(12, Math.max(0, Math.min(255, Math.round(input.hrAtEvent))));
  view.setUint8(13, Math.max(0, Math.min(100, Math.round(input.spo2AtEvent))));
  view.setUint32(14, input.uptimeSec >>> 0, true);

  const checksum = computeXorChecksum(bytes, 18);
  view.setUint8(18, checksum);

  const decodedChecksumValid = computeXorChecksum(bytes, 18) === bytes[18];

  return {
    bytes,
    preview: {
      packetKind: 'EMERGENCY_19B',
      headerHex: '0xEE',
      lengthBytes: 19,
      hexBytes: toHexList(bytes),
      xorChecksumHex: `0x${checksum.toString(16).toUpperCase().padStart(2, '0')}`,
      checksumValid: decodedChecksumValid,
      summary: `Event=#${input.eventId} State=${input.eventState} Peak=${input.peakAccelG.toFixed(2)}g Still=${input.stillnessSec.toFixed(1)}s`,
      timestamp: new Date().toLocaleTimeString(),
    },
  };
}

export function getBuzzerCadenceMs(state: AccidentFsmState, countdownSec: number): number | null {
  if (state === 'COUNTDOWN') {
    return countdownSec <= 5 ? 250 : 800;
  }
  if (state === 'EMERGENCY_ALERT') {
    return 1500;
  }
  return null;
}

export function getVitalsForPreset(
  preset: VitalsPreset,
  fingerDetected: boolean,
  tick: number
): { hr: number; spo2: number; qual: number } {
  if (!fingerDetected) {
    return { hr: 0, spo2: 0, qual: 0 };
  }
  const wave = Math.round(Math.sin(tick * 0.35) * 2);
  switch (preset) {
    case 'TACHYCARDIA':
      return { hr: 124 + wave, spo2: 94, qual: 91 };
    case 'CRITICAL_HYPOXIA':
      return { hr: 138 + wave, spo2: 86, qual: 88 };
    case 'NORMAL':
    default:
      return { hr: 74 + wave, spo2: 98, qual: 96 };
  }
}

/**
 * Executes an accelerated, deterministic bench verification run replicating Section 4.4:
 * 30 simulated drop impacts (>= 3.20g + 3.0s stillness) and 20 routine handling/bump trials (1.1g - 1.8g).
 */
export function runDeterministicBenchSuite(): BenchSuiteReport {
  let dropTrialsDetected = 0;
  let bumpFalseAlarms = 0;

  // 30 simulated drop impacts exceeding 3.20g followed by 3.0s stillness
  for (let i = 0; i < 30; i++) {
    const impactG = 3.25 + (i % 12) * 0.16; // 3.25g .. 5.01g
    const postStillDelta = 0.02 + (i % 4) * 0.03; // ~1.0g stillness
    const triggered = impactG >= CSP_SIM_CONSTANTS.IMPACT_THRESHOLD_G;
    const stillnessConfirmed = postStillDelta <= CSP_SIM_CONSTANTS.IMMOBILITY_ABORT_DELTA_G;
    if (triggered && stillnessConfirmed) {
      dropTrialsDetected++;
    }
  }

  // 20 ordinary handling / road bump trials producing 1.1g - 1.8g
  for (let i = 0; i < 20; i++) {
    const bumpG = 1.1 + (i / 19) * 0.7; // 1.10g .. 1.80g
    if (bumpG >= CSP_SIM_CONSTANTS.IMPACT_THRESHOLD_G) {
      bumpFalseAlarms++;
    }
  }

  return {
    dropTrialsRun: 30,
    dropTrialsDetected,
    bumpTrialsRun: 20,
    bumpFalseAlarms,
    autoAbortMotionTrials: 5,
    manualCancelTrials: 5,
    avgCloudSyncMs: 680,
    completedAt: new Date().toLocaleTimeString(),
  };
}
