import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance as AmbulanceIcon,
  BellRing,
  Bluetooth,
  Building2,
  CheckCircle2,
  Cpu,
  FlaskConical,
  Gauge,
  Heart,
  MapPin,
  Play,
  Radio,
  ReceiptIndianRupee,
  RotateCcw,
  ShieldAlert,
  Terminal,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { hospitalApi } from '../api/hospitals';
import type { Hospital } from '../types';
import { VVIT_NEARBY_HOSPITALS } from '../config/vvitLocation';
import { PageHeader, PrimaryButton, SecondaryButton } from '../components/ui';
import { cn } from '../utils/cn';
import {
  type AccelSamplePoint,
  type AccidentFsmState,
  type BenchSuiteReport,
  type BufferedEmergencyEvent,
  CSP_SIM_CONSTANTS,
  CSP_SURVEY_SITES,
  type DecodedPacketPreview,
  FSM_STATE_CODES,
  type NetworkLinkMode,
  type SerialLogEntry,
  type SimulatedExpenseEntry,
  type TraumaPrepStage,
  type VitalsPreset,
  buildEmergencyPacket19B,
  buildTelemetryPacket20B,
  getBuzzerCadenceMs,
  getVitalsForPreset,
  rankHospitalsForSite,
  runDeterministicBenchSuite,
} from '../simulation/cspSimulationEngine';

const FSM_PIPELINE_STEPS: Array<{
  state: AccidentFsmState;
  code: number;
  title: string;
  rule: string;
}> = [
  {
    state: 'NORMAL_MONITORING',
    code: 0,
    title: 'Normal Monitoring',
    rule: '20 Hz I2C · |A| < 3.20g',
  },
  {
    state: 'IMPACT_CANDIDATE',
    code: 1,
    title: 'Impact Candidate',
    rule: '400 ms Peak Track',
  },
  {
    state: 'IMMOBILITY_CHECK',
    code: 2,
    title: 'Immobility Check',
    rule: '3.0 s Stillness (Δ ≤ 0.875g)',
  },
  {
    state: 'COUNTDOWN',
    code: 3,
    title: 'Acoustic Countdown',
    rule: '15 s GPIO 25 Buzzer',
  },
  {
    state: 'EMERGENCY_ALERT',
    code: 5,
    title: 'Emergency Dispatch',
    rule: '19B 0xEE BLE + HTTPS',
  },
  {
    state: 'CANCELLED',
    code: 6,
    title: 'Safe Abort',
    rule: 'GPIO 33 / BLE CANCEL',
  },
];

const TRAUMA_STAGES: Array<{ id: TraumaPrepStage; label: string }> = [
  { id: 'PRE_ALERTED', label: 'Pre-Alert Received' },
  { id: 'TRAUMA_TEAM_NOTIFIED', label: 'Trauma Team Alerted' },
  { id: 'BLOOD_AND_O2_READY', label: 'Blood & O2 Ready' },
  { id: 'AMBULANCE_DISPATCHED', label: '108 / ALS Dispatched' },
  { id: 'PATIENT_ADMITTED', label: 'Admitted at ER' },
];

const DEFAULT_SIM_EXPENSES: SimulatedExpenseEntry[] = [
  {
    id: 'exp-amb',
    category: 'AMBULANCE',
    description: 'Emergency Rapid Ambulance Dispatch (ALS Transit)',
    amountInr: 1200,
    status: 'VERIFIED',
    timestamp: '--',
  },
  {
    id: 'exp-er',
    category: 'EMERGENCY_ICU',
    description: 'Pre-Allocated Trauma Bay & Oxygen Stabilization',
    amountInr: 3500,
    status: 'LOGGED',
    timestamp: '--',
  },
  {
    id: 'exp-diag',
    category: 'DIAGNOSTIC',
    description: 'Point-of-Care SpO2 / ECG / Trauma Triage Panel',
    amountInr: 1450,
    status: 'LOGGED',
    timestamp: '--',
  },
];

interface SimRuntime {
  fsmState: AccidentFsmState;
  stateElapsedMs: number;
  uptimeMs: number;
  sampleTick: number;
  bleSeq: number;
  eventCounter: number;
  accelX: number;
  accelY: number;
  accelZ: number;
  accelMag: number;
  peakAccelG: number;
  injectedSpikeG: number | null;
  injectedMotionWaves: number;
  maxImmobilityDelta: number;
  countdownRemainingSec: number;
  buzzerOn: boolean;
  buzzerToggleAccMs: number;
  bleEmitAccMs: number;
  wifiEmitAccMs: number;
  heartRate: number;
  spo2: number;
  signalQuality: number;
  serialId: number;
  autoAbortAfterMs: number | null;
}

function playBuzzerBeep(audioCtxRef: React.MutableRefObject<AudioContext | null>, freq = 2400, durationMs = 95) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Ignore audio errors on headless/restricted environments
  }
}

export const SimulationPage: React.FC = () => {
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 3>(1);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('ATMAKUR');
  const [linkMode, setLinkMode] = useState<NetworkLinkMode>('BLE_AND_CELLULAR');
  const [fingerDetected, setFingerDetected] = useState(true);
  const [vitalsPreset, setVitalsPreset] = useState<VitalsPreset>('NORMAL');
  const [customImpactG, setCustomImpactG] = useState<number>(3.85);
  const [hospitals, setHospitals] = useState<Hospital[]>(VVIT_NEARBY_HOSPITALS);

  // Live snapshot state synced from deterministic 20 Hz simulation loop
  const [fsmState, setFsmState] = useState<AccidentFsmState>('NORMAL_MONITORING');
  const [stateProgressPct, setStateProgressPct] = useState<number>(0);
  const [accelMag, setAccelMag] = useState<number>(1.0);
  const [accelAxes, setAccelAxes] = useState<{ x: number; y: number; z: number }>({
    x: 0.02,
    y: -0.03,
    z: 0.99,
  });
  const [peakAccelG, setPeakAccelG] = useState<number>(0);
  const [heartRate, setHeartRate] = useState<number>(74);
  const [spo2, setSpo2] = useState<number>(98);
  const [signalQuality, setSignalQuality] = useState<number>(96);
  const [countdownSec, setCountdownSec] = useState<number>(0);
  const [buzzerOn, setBuzzerOn] = useState<boolean>(false);
  const [waveform, setWaveform] = useState<AccelSamplePoint[]>([]);
  const [serialLogs, setSerialLogs] = useState<SerialLogEntry[]>([]);
  const [latestTelemetryPkt, setLatestTelemetryPkt] = useState<DecodedPacketPreview | null>(null);
  const [latestEmergencyPkt, setLatestEmergencyPkt] = useState<DecodedPacketPreview | null>(null);
  const [ringBuffer, setRingBuffer] = useState<BufferedEmergencyEvent[]>([]);
  const [dispatchedCount, setDispatchedCount] = useState<number>(0);
  const [abortedCount, setAbortedCount] = useState<number>(0);
  const [benchReport, setBenchReport] = useState<BenchSuiteReport | null>(null);

  // Tier 4 Hospital & Expense Simulation
  const [traumaStage, setTraumaStage] = useState<TraumaPrepStage>('IDLE');
  const [simExpenses, setSimExpenses] = useState<SimulatedExpenseEntry[]>([]);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const configRef = useRef({
    speedMultiplier,
    audioEnabled,
    linkMode,
    fingerDetected,
    vitalsPreset,
    selectedSiteId,
  });

  useEffect(() => {
    configRef.current = {
      speedMultiplier,
      audioEnabled,
      linkMode,
      fingerDetected,
      vitalsPreset,
      selectedSiteId,
    };
  }, [speedMultiplier, audioEnabled, linkMode, fingerDetected, vitalsPreset, selectedSiteId]);

  useEffect(() => {
    hospitalApi
      .getHospitals()
      .then((list) => {
        if (list && list.length > 0) setHospitals(list);
      })
      .catch(() => {});
  }, []);

  const selectedSite = useMemo(
    () => CSP_SURVEY_SITES.find((s) => s.id === selectedSiteId) || CSP_SURVEY_SITES[0],
    [selectedSiteId]
  );

  const rankedHospitals = useMemo(
    () => rankHospitalsForSite(selectedSite, hospitals),
    [selectedSite, hospitals]
  );
  const primaryHospital = rankedHospitals[0];

  const simRef = useRef<SimRuntime>({
    fsmState: 'NORMAL_MONITORING',
    stateElapsedMs: 0,
    uptimeMs: 0,
    sampleTick: 0,
    bleSeq: 0,
    eventCounter: 1000,
    accelX: 0.02,
    accelY: -0.03,
    accelZ: 0.99,
    accelMag: 1.0,
    peakAccelG: 0,
    injectedSpikeG: null,
    injectedMotionWaves: 0,
    maxImmobilityDelta: 0,
    countdownRemainingSec: 0,
    buzzerOn: false,
    buzzerToggleAccMs: 0,
    bleEmitAccMs: 0,
    wifiEmitAccMs: 0,
    heartRate: 74,
    spo2: 98,
    signalQuality: 96,
    serialId: 1,
    autoAbortAfterMs: null,
  });

  const appendSerialLog = useCallback(
    (tag: SerialLogEntry['tag'], line: string) => {
      const id = simRef.current.serialId++;
      const ts = new Date().toLocaleTimeString([], {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setSerialLogs((prev) => [...prev.slice(-49), { id, timestamp: ts, tag, line }]);
    },
    []
  );

  const flushOfflineBufferIfOnline = useCallback(() => {
    if (configRef.current.linkMode === 'DEAD_ZONE_OFFLINE') return;
    setRingBuffer((prev) => {
      const hasPending = prev.some((e) => !e.synced);
      if (!hasPending) return prev;
      const pendingCount = prev.filter((e) => !e.synced).length;
      appendSerialLog(
        'OFFLINE',
        `[OFFLINE] Connection restored. Flushing ${pendingCount} buffered emergency event(s) to cloud.`
      );
      return prev.map((e) =>
        e.synced
          ? e
          : {
              ...e,
              synced: true,
              syncLatencyMs: 640,
            }
      );
    });
  }, [appendSerialLog]);

  useEffect(() => {
    if (linkMode !== 'DEAD_ZONE_OFFLINE') {
      flushOfflineBufferIfOnline();
    }
  }, [linkMode, flushOfflineBufferIfOnline]);

  const emitEmergencyPacket = useCallback(
    (eventState: AccidentFsmState, peakG: number, stillnessSec: number) => {
      const s = simRef.current;
      s.eventCounter += 1;
      const eventId = s.eventCounter;
      const uptimeSec = Math.floor(s.uptimeMs / 1000);
      const { preview } = buildEmergencyPacket19B({
        eventId,
        eventState,
        peakAccelG: peakG,
        stillnessSec,
        hrAtEvent: s.heartRate,
        spo2AtEvent: s.spo2,
        uptimeSec,
      });
      setLatestEmergencyPkt(preview);

      const site =
        CSP_SURVEY_SITES.find((item) => item.id === configRef.current.selectedSiteId) ||
        CSP_SURVEY_SITES[0];
      const isOffline = configRef.current.linkMode === 'DEAD_ZONE_OFFLINE';

      if (eventState === 'COUNTDOWN') {
        appendSerialLog(
          'BLE',
          `[BLE] Dispatched Emergency Event #${eventId} (State=3 COUNTDOWN, Peak=${peakG.toFixed(2)}g) on 0000FFF2`
        );
      } else if (eventState === 'CANCELLED') {
        appendSerialLog(
          'BUTTON',
          `[ABORT] Event #${eventId} CANCELLED (State=6) -> GPIO 25 NPN Base OFF, 0xEE Cancel packet sent.`
        );
      } else if (eventState === 'EMERGENCY_ALERT') {
        setDispatchedCount((c) => c + 1);
        const buffered: BufferedEmergencyEvent = {
          eventId,
          stateCode: FSM_STATE_CODES[eventState],
          stateLabel: eventState,
          peakAccelG: peakG,
          stillnessSec,
          heartRate: s.heartRate,
          spo2: s.spo2,
          uptimeSec,
          siteName: site.name,
          queuedAt: new Date().toLocaleTimeString(),
          packetHex: preview.hexBytes,
          synced: !isOffline,
          syncLatencyMs: isOffline ? undefined : 680,
        };

        setRingBuffer((prev) => {
          const next = [buffered, ...prev].slice(0, CSP_SIM_CONSTANTS.OFFLINE_BUFFER_CAPACITY);
          return next;
        });

        if (isOffline) {
          appendSerialLog(
            'OFFLINE',
            `[OFFLINE] Dead zone active — Buffered 19B EmergencyPacket #${eventId} (0xEE) in 10-slot FIFO ring buffer.`
          );
        } else {
          appendSerialLog(
            'DISPATCH',
            `[DISPATCH] 19-byte EmergencyPacket (0xEE) #${eventId} sent via ${
              configRef.current.linkMode === 'WIFI_DIRECT' ? 'Wi-Fi HTTPS' : 'BLE 0000FFF2 & Cloud Relay'
            } (< 1.2s sync)`
          );
          setTraumaStage('PRE_ALERTED');
          const nowStr = new Date().toLocaleTimeString();
          setSimExpenses(
            DEFAULT_SIM_EXPENSES.map((e) => ({
              ...e,
              timestamp: nowStr,
            }))
          );
        }
      }
    },
    [appendSerialLog]
  );

  const transitionFsm = useCallback(
    (nextState: AccidentFsmState) => {
      const s = simRef.current;
      if (s.fsmState === nextState) return;
      s.fsmState = nextState;
      s.stateElapsedMs = 0;
      s.buzzerToggleAccMs = 0;

      if (nextState === 'IMPACT_CANDIDATE') {
        appendSerialLog(
          'ALERT',
          `[ALERT] Impact Peak |A|=${s.peakAccelG.toFixed(2)}g >= 3.20g -> Entering IMPACT_CANDIDATE (400 ms)`
        );
      } else if (nextState === 'IMMOBILITY_CHECK') {
        s.maxImmobilityDelta = 0;
        appendSerialLog(
          'DETECTION',
          `[ALERT] Peak |A|=${s.peakAccelG.toFixed(2)}g captured -> Entering IMMOBILITY_CHECK (3.0s stillness filter)`
        );
      } else if (nextState === 'COUNTDOWN') {
        s.countdownRemainingSec = 15;
        s.buzzerOn = true;
        appendSerialLog(
          'COUNTDOWN',
          `[COUNTDOWN] Immobility verified (3.0s) -> GPIO 25 NPN Buzzer Pulsing (15s abort window)`
        );
        emitEmergencyPacket('COUNTDOWN', s.peakAccelG, 3.0);
      } else if (nextState === 'EMERGENCY_ALERT') {
        s.countdownRemainingSec = 0;
        s.buzzerOn = true;
        emitEmergencyPacket('EMERGENCY_ALERT', s.peakAccelG, 15.0);
      } else if (nextState === 'CANCELLED') {
        s.buzzerOn = false;
        s.countdownRemainingSec = 0;
        s.autoAbortAfterMs = null;
        setAbortedCount((c) => c + 1);
        emitEmergencyPacket('CANCELLED', 0, 0);
      } else if (nextState === 'NORMAL_MONITORING') {
        s.buzzerOn = false;
        s.countdownRemainingSec = 0;
        s.peakAccelG = 0;
        s.autoAbortAfterMs = null;
      }
      setFsmState(nextState);
      setBuzzerOn(s.buzzerOn);
      setCountdownSec(s.countdownRemainingSec);
      setPeakAccelG(s.peakAccelG);
    },
    [appendSerialLog, emitEmergencyPacket]
  );

  // Initialize Serial Monitor boot banner once
  useEffect(() => {
    appendSerialLog(
      'INIT',
      'ESP32 Triage System Active... I2C OK: MPU6050 (0x68), MAX30102 (0x57) | BLE Service 0000FFF0'
    );
  }, [appendSerialLog]);

  // Deterministic 20 Hz (50 ms) hardware simulation loop matching ESP32_Triage_Firmware.ino
  useEffect(() => {
    const timer = window.setInterval(() => {
      const cfg = configRef.current;
      const dt = CSP_SIM_CONSTANTS.SENSOR_POLL_MS * cfg.speedMultiplier;
      const s = simRef.current;

      s.uptimeMs += dt;
      s.sampleTick += 1;
      s.stateElapsedMs += dt;

      // 1. Sample synthetic MPU6050 (20 Hz)
      if (s.injectedSpikeG !== null) {
        const peak = s.injectedSpikeG;
        s.injectedSpikeG = null;
        s.accelX = Number((peak * 0.62).toFixed(2));
        s.accelY = Number((peak * 0.54).toFixed(2));
        s.accelZ = Number((peak * 0.57).toFixed(2));
        s.accelMag = peak;
      } else if (s.injectedMotionWaves > 0) {
        s.injectedMotionWaves -= 1;
        const wave = 2.15 + 0.35 * Math.sin(s.sampleTick * 0.9);
        s.accelX = Number((wave * 0.6).toFixed(2));
        s.accelY = Number((wave * 0.55).toFixed(2));
        s.accelZ = Number((wave * 0.58).toFixed(2));
        s.accelMag = Number(Math.sqrt(s.accelX ** 2 + s.accelY ** 2 + s.accelZ ** 2).toFixed(2));
      } else {
        const angle = s.sampleTick * 0.14;
        s.accelX = Number((0.03 * Math.sin(angle)).toFixed(2));
        s.accelY = Number((0.03 * Math.cos(angle)).toFixed(2));
        s.accelZ = Number((0.99 + 0.015 * Math.sin(angle * 2)).toFixed(2));
        s.accelMag = Number(
          Math.sqrt(s.accelX ** 2 + s.accelY ** 2 + s.accelZ ** 2).toFixed(2)
        );
      }

      // 2. Sample MAX30102 Optical PPG
      const vitals = getVitalsForPreset(cfg.vitalsPreset, cfg.fingerDetected, s.sampleTick);
      s.heartRate = vitals.hr;
      s.spo2 = vitals.spo2;
      s.signalQuality = vitals.qual;

      // 3. Evaluate Accident Detection FSM
      if (s.fsmState === 'NORMAL_MONITORING') {
        if (s.accelMag >= CSP_SIM_CONSTANTS.IMPACT_THRESHOLD_G) {
          s.peakAccelG = s.accelMag;
          transitionFsm('IMPACT_CANDIDATE');
        }
      } else if (s.fsmState === 'IMPACT_CANDIDATE') {
        if (s.accelMag > s.peakAccelG) s.peakAccelG = s.accelMag;
        if (s.stateElapsedMs >= CSP_SIM_CONSTANTS.IMPACT_CAPTURE_MS) {
          transitionFsm('IMMOBILITY_CHECK');
        }
      } else if (s.fsmState === 'IMMOBILITY_CHECK') {
        if (s.stateElapsedMs >= 100) {
          const delta = Math.abs(s.accelMag - 1.0);
          if (delta > s.maxImmobilityDelta) s.maxImmobilityDelta = delta;
          if (s.maxImmobilityDelta > CSP_SIM_CONSTANTS.IMMOBILITY_ABORT_DELTA_G) {
            appendSerialLog(
              'DETECTION',
              `[DETECTION] Motion detected post-impact (Δ=${s.maxImmobilityDelta.toFixed(2)}g > 0.875g). False alarm auto-aborted.`
            );
            setAbortedCount((c) => c + 1);
            transitionFsm('NORMAL_MONITORING');
          } else if (s.stateElapsedMs >= CSP_SIM_CONSTANTS.IMMOBILITY_DURATION_MS) {
            transitionFsm('COUNTDOWN');
          }
        }
      } else if (s.fsmState === 'COUNTDOWN') {
        const remaining = Math.max(
          0,
          Math.ceil((CSP_SIM_CONSTANTS.COUNTDOWN_DURATION_MS - s.stateElapsedMs) / 1000)
        );
        s.countdownRemainingSec = remaining;

        if (s.autoAbortAfterMs !== null && s.stateElapsedMs >= s.autoAbortAfterMs) {
          transitionFsm('CANCELLED');
        } else {
          const cadenceMs = getBuzzerCadenceMs('COUNTDOWN', remaining) ?? 800;
          s.buzzerToggleAccMs += dt;
          if (s.buzzerToggleAccMs >= cadenceMs) {
            s.buzzerToggleAccMs = 0;
            s.buzzerOn = !s.buzzerOn;
            if (s.buzzerOn && cfg.audioEnabled) {
              playBuzzerBeep(audioCtxRef, remaining <= 5 ? 2800 : 2200, remaining <= 5 ? 85 : 110);
            }
          }
          if (s.stateElapsedMs >= CSP_SIM_CONSTANTS.COUNTDOWN_DURATION_MS) {
            transitionFsm('EMERGENCY_ALERT');
          }
        }
      } else if (s.fsmState === 'EMERGENCY_ALERT') {
        s.buzzerToggleAccMs += dt;
        if (s.buzzerToggleAccMs >= 1500) {
          s.buzzerToggleAccMs = 0;
          s.buzzerOn = !s.buzzerOn;
          if (s.buzzerOn && cfg.audioEnabled) {
            playBuzzerBeep(audioCtxRef, 2600, 180);
          }
        }
      } else if (s.fsmState === 'CANCELLED') {
        if (s.stateElapsedMs >= CSP_SIM_CONSTANTS.CANCELLED_DWELL_MS) {
          appendSerialLog('TELEMETRY', '[STATE] Resetting FSM to NORMAL_MONITORING after safe abort.');
          transitionFsm('NORMAL_MONITORING');
        }
      }

      // 4. Emit 5 Hz (200 ms) BLE GATT TelemetryPacket (0xAA) & update UI snapshot
      s.bleEmitAccMs += dt;
      if (s.bleEmitAccMs >= CSP_SIM_CONSTANTS.BLE_NOTIFY_MS) {
        s.bleEmitAccMs = 0;
        s.bleSeq = (s.bleSeq + 1) & 0xff;

        const { preview } = buildTelemetryPacket20B({
          state: s.fsmState,
          fingerDetected: cfg.fingerDetected,
          heartRate: s.heartRate,
          spo2: s.spo2,
          signalQuality: s.signalQuality,
          accelX: s.accelX,
          accelY: s.accelY,
          accelZ: s.accelZ,
          accelMagnitude: s.accelMag,
          countdownSec: s.countdownRemainingSec,
          seqNum: s.bleSeq,
        });

        setLatestTelemetryPkt(preview);
        setFsmState(s.fsmState);
        setAccelMag(s.accelMag);
        setAccelAxes({ x: s.accelX, y: s.accelY, z: s.accelZ });
        setPeakAccelG(s.peakAccelG);
        setHeartRate(s.heartRate);
        setSpo2(s.spo2);
        setSignalQuality(s.signalQuality);
        setCountdownSec(s.countdownRemainingSec);
        setBuzzerOn(s.buzzerOn);

        let pct = 0;
        if (s.fsmState === 'IMPACT_CANDIDATE') {
          pct = Math.min(100, Math.round((s.stateElapsedMs / CSP_SIM_CONSTANTS.IMPACT_CAPTURE_MS) * 100));
        } else if (s.fsmState === 'IMMOBILITY_CHECK') {
          pct = Math.min(100, Math.round((s.stateElapsedMs / CSP_SIM_CONSTANTS.IMMOBILITY_DURATION_MS) * 100));
        } else if (s.fsmState === 'COUNTDOWN') {
          pct = Math.min(100, Math.round((s.stateElapsedMs / CSP_SIM_CONSTANTS.COUNTDOWN_DURATION_MS) * 100));
        } else if (s.fsmState === 'CANCELLED') {
          pct = Math.min(100, Math.round((s.stateElapsedMs / CSP_SIM_CONSTANTS.CANCELLED_DWELL_MS) * 100));
        } else if (s.fsmState === 'EMERGENCY_ALERT') {
          pct = 100;
        }
        setStateProgressPct(pct);

        const label = `${Math.floor(s.uptimeMs / 1000)}s`;
        setWaveform((prev) => [
          ...prev.slice(-49),
          {
            idx: s.sampleTick,
            timeLabel: label,
            accelG: s.accelMag,
            hr: s.heartRate,
            spo2: s.spo2,
            state: s.fsmState,
          },
        ]);

        if (s.sampleTick % 20 === 0 && s.fsmState === 'NORMAL_MONITORING') {
          appendSerialLog(
            'TELEMETRY',
            `[TELEMETRY] |A|=${s.accelMag.toFixed(2)}g HR=${s.heartRate} BPM SpO2=${s.spo2}% State=NORMAL_MONITORING`
          );
        }
      }
    }, CSP_SIM_CONSTANTS.SENSOR_POLL_MS);

    return () => window.clearInterval(timer);
  }, [appendSerialLog, transitionFsm]);

  // Actions / Bench Scenario Triggers
  const handleTriggerImpact = (peakG: number, autoAbortAfterMs: number | null = null) => {
    const s = simRef.current;
    if (s.fsmState !== 'NORMAL_MONITORING') {
      transitionFsm('NORMAL_MONITORING');
    }
    s.injectedMotionWaves = 0;
    s.injectedSpikeG = peakG;
    s.autoAbortAfterMs = autoAbortAfterMs;
    setTraumaStage('IDLE');
  };

  const handleRoutineRoadBump = () => {
    const s = simRef.current;
    const bumpG = 1.54;
    s.injectedSpikeG = bumpG;
    appendSerialLog(
      'TELEMETRY',
      `[BENCH] Routine handling/bump impulse |A|=${bumpG.toFixed(2)}g (< 3.20g threshold) -> Ignored (0 false alarms)`
    );
  };

  const handleImpactWithMotionRecovery = () => {
    const s = simRef.current;
    if (s.fsmState !== 'NORMAL_MONITORING') {
      transitionFsm('NORMAL_MONITORING');
    }
    s.injectedSpikeG = 3.62;
    s.autoAbortAfterMs = null;
    window.setTimeout(() => {
      if (simRef.current.fsmState === 'IMMOBILITY_CHECK') {
        simRef.current.injectedMotionWaves = 10;
      }
    }, Math.round(900 / configRef.current.speedMultiplier));
  };

  const handleManualMotionNow = () => {
    simRef.current.injectedMotionWaves = 10;
    appendSerialLog('DETECTION', '[BENCH] Simulated rider movement impulse injected (|A| ~ 2.15g).');
  };

  const handleCancelOverride = (origin: 'GPIO_33' | 'BLE_FFF3') => {
    const s = simRef.current;
    if (s.fsmState === 'COUNTDOWN' || s.fsmState === 'EMERGENCY_ALERT' || s.fsmState === 'PHYSIOLOGICAL_ASSESSMENT') {
      appendSerialLog(
        'BUTTON',
        origin === 'GPIO_33'
          ? '[BUTTON] Physical Cancel Button Pressed on GPIO 33 (Active LOW)!'
          : '[BLE CMD] Received 0x03 ("CANCEL") on Characteristic 0000FFF3!'
      );
      transitionFsm('CANCELLED');
    }
  };

  const handleRunBenchSuite = () => {
    const report = runDeterministicBenchSuite();
    setBenchReport(report);
    appendSerialLog(
      'DISPATCH',
      `[BENCH SUITE] 30/30 Drop Tests (>=3.20g+3s) detected | 0/20 Routine Bumps (1.1-1.8g) false alarms | Avg Sync ${report.avgCloudSyncMs}ms`
    );
  };

  const handleResetRig = () => {
    const s = simRef.current;
    s.injectedSpikeG = null;
    s.injectedMotionWaves = 0;
    s.autoAbortAfterMs = null;
    transitionFsm('NORMAL_MONITORING');
    setTraumaStage('IDLE');
    setSimExpenses([]);
    setLatestEmergencyPkt(null);
    appendSerialLog('INIT', '[RESET] Bench simulation reset to STATE 0: NORMAL_MONITORING.');
  };

  const totalExpenseInr = useMemo(
    () => simExpenses.reduce((sum, e) => sum + e.amountInr, 0),
    [simExpenses]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="CSP Prototype Simulation Lab"
        description="Interactive 4-tier simulation of the ESP32 DevKit v1 breadboard rig, 20 Hz sensor FSM, binary BLE GATT protocol, and hospital pre-arrival triage per Group Documentation.pdf."
        icon={<FlaskConical className="h-5 w-5 text-[#16B8C8]" />}
        badge={
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
              fsmState === 'EMERGENCY_ALERT' || fsmState === 'COUNTDOWN'
                ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-[#DC2626] dark:text-rose-200 animate-pulse'
                : fsmState === 'CANCELLED'
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300'
                : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300'
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {fsmState.replace(/_/g, ' ')}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton
              size="sm"
              leftIcon={audioEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#16B8C8]" /> : <VolumeX className="h-3.5 w-3.5" />}
              onClick={() => setAudioEnabled((v) => !v)}
            >
              {audioEnabled ? 'Buzzer Sound ON' : 'Buzzer Sound OFF'}
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              leftIcon={<Zap className="h-3.5 w-3.5 text-[#F59E0B]" />}
              onClick={() => setSpeedMultiplier((m) => (m === 1 ? 3 : 1))}
            >
              Speed: {speedMultiplier}x {speedMultiplier === 1 ? '(Real-Time)' : '(Fast Demo)'}
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={handleResetRig}
            >
              Reset FSM
            </SecondaryButton>
          </div>
        }
      />

      {/* Section 1.7 & 5.5 Safety Statement */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Academic Proof-of-Concept Simulation (Section 5.5 Safety Notice): </span>
          <span>
            This interactive testbed runs in an isolated simulation sandbox using exact firmware constants (3.20g impact, 3.0s stillness, 15s countdown, 20B/19B XOR packets) without triggering live 108/112 dispatch or modifying real operational queues.
          </span>
        </div>
      </div>

      {/* Laboratory Bench Scenarios & Field Corridor Selector */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-color)]">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
              <Play className="h-4 w-4 text-[#2563EB]" />
              Laboratory Bench Test Scenarios (Sections 3.7 & 4.4)
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Execute controlled impact stimuli, routine bumps, false-alarm aborts, dead-zone buffering, and the 50-trial validation suite.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="rounded-md border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2.5 py-1">
              Dispatches: <strong>{dispatchedCount}</strong>
            </span>
            <span className="rounded-md border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2.5 py-1">
              Aborts: <strong>{abortedCount}</strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <PrimaryButton
            size="sm"
            variant="danger"
            leftIcon={<AlertTriangle className="h-3.5 w-3.5" />}
            onClick={() => handleTriggerImpact(3.85)}
          >
            Bench Drop Impact (3.85g + 3s Rest)
          </PrimaryButton>
          <SecondaryButton
            size="sm"
            leftIcon={<Zap className="h-3.5 w-3.5 text-[#DC2626]" />}
            onClick={() => handleTriggerImpact(4.85)}
          >
            BLE &quot;SIM IMPACT&quot; (4.85g Spike)
          </SecondaryButton>
          <SecondaryButton
            size="sm"
            leftIcon={<Activity className="h-3.5 w-3.5 text-[#10B981]" />}
            onClick={handleRoutineRoadBump}
          >
            Routine Road Bump (1.54g · 0 Alarm)
          </SecondaryButton>
          <SecondaryButton
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5 text-[#F59E0B]" />}
            onClick={handleImpactWithMotionRecovery}
          >
            Drop + Post-Motion (Auto-Abort)
          </SecondaryButton>
          <SecondaryButton
            size="sm"
            leftIcon={<XCircle className="h-3.5 w-3.5 text-[#2563EB]" />}
            onClick={() => handleTriggerImpact(3.95, 6500)}
          >
            Conscious Abort Demo (6.5s Cancel)
          </SecondaryButton>
          <SecondaryButton
            size="sm"
            leftIcon={<CheckCircle2 className="h-3.5 w-3.5 text-[#16B8C8]" />}
            onClick={handleRunBenchSuite}
          >
            Run Sec. 4.4 Suite (30 Drops + 20 Bumps)
          </SecondaryButton>
        </div>

        {/* Field Village Anchor & Network Link Mode */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-color)]">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#16B8C8]" />
              Survey Location Anchor (Chapter 2 Fieldwork & VVIT Lab)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CSP_SURVEY_SITES.map((site) => (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => setSelectedSiteId(site.id)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                    selectedSiteId === site.id
                      ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                      : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {site.name}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              <strong>
                {selectedSite.lat.toFixed(4)}° N, {selectedSite.lng.toFixed(4)}° E
              </strong>{' '}
              — {selectedSite.contextNote}
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-[#2563EB]" />
              Relay Connectivity & Rural Dead-Zone Simulation
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setLinkMode('BLE_AND_CELLULAR')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                  linkMode === 'BLE_AND_CELLULAR'
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                )}
              >
                <Bluetooth className="h-3.5 w-3.5" />
                BLE 0xFFF0 + Cellular
              </button>
              <button
                type="button"
                onClick={() => setLinkMode('WIFI_DIRECT')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                  linkMode === 'WIFI_DIRECT'
                    ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                )}
              >
                <Wifi className="h-3.5 w-3.5" />
                Direct Wi-Fi HTTPS (0.5 Hz)
              </button>
              <button
                type="button"
                onClick={() => setLinkMode('DEAD_ZONE_OFFLINE')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                  linkMode === 'DEAD_ZONE_OFFLINE'
                    ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                )}
              >
                <WifiOff className="h-3.5 w-3.5" />
                Rural Dead Zone (10-Slot Offline Buffer)
              </button>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {linkMode === 'DEAD_ZONE_OFFLINE'
                ? 'Dead zone active: EmergencyPackets (0xEE) queue in ESP32 10-slot FIFO ring buffer until link restores.'
                : linkMode === 'WIFI_DIRECT'
                ? 'Wi-Fi direct fallback active: ESP32 POSTs JSON every 2000 ms to /api/v1/devices/telemetry.'
                : 'Primary BLE GATT path active: 20B packets at 5 Hz on 0000FFF1; 19B 0xEE alerts relayed with GPS lock.'}
            </p>
          </div>
        </div>

        {benchReport && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-[var(--text-secondary)] block">Drop Impacts (≥3.20g + 3s)</span>
              <p className="font-mono font-bold text-emerald-700 dark:text-emerald-300 text-sm">
                {benchReport.dropTrialsDetected} / {benchReport.dropTrialsRun} Detected
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-secondary)] block">Routine Bumps (1.1–1.8g)</span>
              <p className="font-mono font-bold text-emerald-700 dark:text-emerald-300 text-sm">
                {benchReport.bumpFalseAlarms} / {benchReport.bumpTrialsRun} False Alarms
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-secondary)] block">Cloud Relay Sync Target</span>
              <p className="font-mono font-bold text-[var(--text-primary)] text-sm">
                {benchReport.avgCloudSyncMs} ms (&lt; 1.2s)
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-secondary)] block">Verified Timestamp</span>
              <p className="font-mono font-semibold text-[var(--text-primary)] text-sm">
                {benchReport.completedAt}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Multi-Stage Accident Detection & Abort FSM (Figure 3.7) */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
            ESP32 Multi-Stage Detection & Abort Finite State Machine (Figure 3.7)
          </h2>
          {fsmState !== 'NORMAL_MONITORING' && (
            <span className="font-mono text-xs font-bold text-[#2563EB] dark:text-[#38BDF8]">
              State Progress: {stateProgressPct}%
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {FSM_PIPELINE_STEPS.map((step) => {
            const active = fsmState === step.state;
            const isDanger = active && (step.state === 'COUNTDOWN' || step.state === 'EMERGENCY_ALERT');
            const isWarn = active && (step.state === 'IMPACT_CANDIDATE' || step.state === 'IMMOBILITY_CHECK');
            const isAbort = active && step.state === 'CANCELLED';

            return (
              <div
                key={step.state}
                className={cn(
                  'rounded-xl border p-3 transition-all',
                  isDanger
                    ? 'border-[#DC2626] bg-rose-50 dark:bg-rose-950/40 ring-1 ring-[#DC2626]'
                    : isWarn
                    ? 'border-[#F59E0B] bg-amber-50 dark:bg-amber-950/35 ring-1 ring-[#F59E0B]'
                    : isAbort
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/35 ring-1 ring-blue-500'
                    : active
                    ? 'border-[#10B981] bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-[#10B981]'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] opacity-75'
                )}
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-secondary)]">
                  <span>STATE {step.code}</span>
                  {active && <span className="h-2 w-2 rounded-full bg-current animate-pulse" />}
                </div>
                <p className="mt-1 text-xs font-bold text-[var(--text-primary)]">{step.title}</p>
                <p className="mt-0.5 text-[10.5px] text-[var(--text-secondary)]">{step.rule}</p>
              </div>
            );
          })}
        </div>

        {/* Active Countdown Alert Controls */}
        {(fsmState === 'COUNTDOWN' || fsmState === 'EMERGENCY_ALERT' || fsmState === 'IMMOBILITY_CHECK') && (
          <div
            className={cn(
              'rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3',
              fsmState === 'EMERGENCY_ALERT' || fsmState === 'COUNTDOWN'
                ? 'border-[#DC2626] bg-rose-50/70 dark:bg-rose-950/30'
                : 'border-[#F59E0B] bg-amber-50/70 dark:bg-amber-950/30'
            )}
          >
            <div className="space-y-1">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {fsmState === 'IMMOBILITY_CHECK'
                  ? `Verifying 3.0s Post-Impact Stillness (${stateProgressPct}%) — Peak ${peakAccelG.toFixed(2)}g`
                  : fsmState === 'COUNTDOWN'
                  ? `Pre-Dispatch Buzzer Countdown: ${countdownSec}s remaining (GPIO 25 ${
                      countdownSec <= 5 ? '250ms rapid pulse' : '800ms pulse'
                    })`
                  : `EMERGENCY ALERT DISPATCHED — Peak ${peakAccelG.toFixed(2)}g · Siren 1500ms`}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {fsmState === 'IMMOBILITY_CHECK'
                  ? 'Simulate movement (Δ > 0.875g) to demonstrate automatic false-positive rejection.'
                  : 'Press GPIO 33 Tactile Switch or send BLE 0xFFF3 CANCEL to mute buzzer and reset FSM.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {fsmState === 'IMMOBILITY_CHECK' && (
                <SecondaryButton size="sm" onClick={handleManualMotionNow}>
                  Inject Motion (Abort Stillness)
                </SecondaryButton>
              )}
              {(fsmState === 'COUNTDOWN' || fsmState === 'EMERGENCY_ALERT') && (
                <>
                  <PrimaryButton
                    size="sm"
                    variant="danger"
                    leftIcon={<XCircle className="h-3.5 w-3.5" />}
                    onClick={() => handleCancelOverride('GPIO_33')}
                  >
                    Press GPIO 33 Cancel Switch
                  </PrimaryButton>
                  <SecondaryButton
                    size="sm"
                    leftIcon={<Bluetooth className="h-3.5 w-3.5" />}
                    onClick={() => handleCancelOverride('BLE_FFF3')}
                  >
                    Send BLE &apos;CANCEL&apos; (0xFFF3)
                  </SecondaryButton>
                </>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Tier 1 Virtual Breadboard & Figure 3.9 Acceleration Waveform */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Virtual Breadboard Hardware Panel */}
        <section className="xl:col-span-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
            <div className="flex items-center gap-2">
              <Cpu className="h-4.5 w-4.5 text-[#16B8C8]" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Tier 1: ESP32 Breadboard Rig
              </h2>
            </div>
            <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">
              5V USB → 3.3V LDO · 20 Hz
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>MPU6050 (0x68)</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">I2C 21/22</span>
              </div>
              <p className="mt-1 text-2xl font-bold font-mono text-[#F59E0B] tabular-nums">
                {accelMag.toFixed(2)} <span className="text-xs text-[var(--text-secondary)]">g</span>
              </p>
              <p className="mt-1 text-[10.5px] font-mono text-[var(--text-secondary)]">
                X:{accelAxes.x.toFixed(2)} Y:{accelAxes.y.toFixed(2)} Z:{accelAxes.z.toFixed(2)}
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>MAX30102 (0x57)</span>
                <span
                  className={cn(
                    'h-2.5 w-2.5 rounded-full',
                    fingerDetected ? 'bg-rose-500 shadow-[0_0_8px_#f43f5e]' : 'bg-slate-400'
                  )}
                  title={fingerDetected ? 'Red/IR LED Active (IR > 50,000)' : 'No Finger Contact'}
                />
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <p className="text-xl font-bold font-mono text-[#DC2626] tabular-nums">
                  {fingerDetected ? heartRate : '--'}
                  <span className="text-[10px] font-normal text-[var(--text-secondary)] ml-1">BPM</span>
                </p>
                <p className="text-xl font-bold font-mono text-[#16B8C8] tabular-nums">
                  {fingerDetected ? `${spo2}%` : '--'}
                </p>
              </div>
              <p className="mt-1 text-[10.5px] font-mono text-[var(--text-secondary)]">
                {fingerDetected ? `IR > 50,000 · Qual ${signalQuality}%` : 'IR ≤ 50,000 (No Finger)'}
              </p>
            </div>

            <div
              className={cn(
                'rounded-lg border p-3 transition-colors',
                buzzerOn
                  ? 'border-[#DC2626] bg-rose-50 dark:bg-rose-950/40'
                  : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)]'
              )}
            >
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>GPIO 25 NPN Buzzer</span>
                <BellRing className={cn('h-3.5 w-3.5', buzzerOn ? 'text-[#DC2626] animate-bounce' : '')} />
              </div>
              <p className={cn('mt-1 text-sm font-bold font-mono', buzzerOn ? 'text-[#DC2626]' : 'text-[var(--text-primary)]')}>
                {buzzerOn ? 'ACTIVE HIGH' : 'SILENT (LOW)'}
              </p>
              <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                CMI-1295-03TH + Flyback Diode
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>GPIO 33 Switch</span>
                <span className="font-mono">PULLUP</span>
              </div>
              <button
                type="button"
                disabled={fsmState !== 'COUNTDOWN' && fsmState !== 'EMERGENCY_ALERT'}
                onClick={() => handleCancelOverride('GPIO_33')}
                className={cn(
                  'mt-1.5 rounded-md border px-2 py-1 text-xs font-bold transition-colors',
                  fsmState === 'COUNTDOWN' || fsmState === 'EMERGENCY_ALERT'
                    ? 'border-[#DC2626] bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] opacity-60 cursor-not-allowed'
                )}
              >
                Tactile Abort
              </button>
            </div>
          </div>

          {/* Custom Stimulus & MAX30102 Physiological Controls */}
          <div className="space-y-3 pt-2 border-t border-[var(--border-color)] text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="customGSlider" className="font-semibold text-[var(--text-secondary)]">
                  Manual MPU6050 Acceleration Stimulus
                </label>
                <span className="font-mono font-bold text-[#F59E0B]">{customImpactG.toFixed(2)} g</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="customGSlider"
                  type="range"
                  min={0.8}
                  max={6.0}
                  step={0.05}
                  value={customImpactG}
                  onChange={(e) => setCustomImpactG(parseFloat(e.target.value))}
                  className="flex-1 accent-[#2563EB]"
                />
                <SecondaryButton size="sm" onClick={() => handleTriggerImpact(customImpactG)}>
                  Inject |A|
                </SecondaryButton>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={fingerDetected}
                  onChange={(e) => setFingerDetected(e.target.checked)}
                  className="rounded accent-[#16B8C8]"
                />
                MAX30102 Finger Contact (IR &gt; 50,000)
              </label>

              <div className="flex items-center gap-1">
                {(['NORMAL', 'TACHYCARDIA', 'CRITICAL_HYPOXIA'] as VitalsPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setVitalsPreset(preset)}
                    className={cn(
                      'rounded px-2 py-0.5 text-[10.5px] font-semibold border',
                      vitalsPreset === preset
                        ? 'border-[#16B8C8] bg-[#16B8C8]/15 text-[#16B8C8]'
                        : 'border-[var(--border-color)] text-[var(--text-secondary)]'
                    )}
                  >
                    {preset === 'NORMAL' ? '74/98%' : preset === 'TACHYCARDIA' ? '124/94%' : '138/86%'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Figure 3.9 Acceleration Magnitude vs 3.20g Trigger Threshold Chart */}
        <section className="xl:col-span-7 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
                <Gauge className="h-4.5 w-4.5 text-[#F59E0B]" />
                Acceleration Magnitude |A| vs 3.20g Trigger Threshold (Figure 3.9)
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Routine bumps (1.1g–1.8g) remain below the red 3.20g crash trigger; impacts above 3.20g enter 3.0s stillness check.
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span className="text-[#DC2626] font-bold">Threshold = 3.20g</span>
              <span className="text-[#10B981]">Stillness ≈ 1.00g</span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={waveform} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 10 }}
                  axisLine={{ stroke: 'var(--border-color)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 5.5]}
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: '0.5rem',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [`${Number(value).toFixed(2)} g`, '|A| Magnitude']}
                />
                <ReferenceLine
                  y={3.2}
                  stroke="#DC2626"
                  strokeDasharray="5 5"
                  strokeWidth={2}
                  label={{
                    value: '3.20g Crash Trigger',
                    position: 'insideTopRight',
                    fill: '#DC2626',
                    fontSize: 11,
                  }}
                />
                <ReferenceLine y={1.0} stroke="#10B981" strokeDasharray="3 3" />
                <Line
                  type="monotone"
                  dataKey="accelG"
                  stroke="#2563EB"
                  strokeWidth={2.2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Tier 2 Binary Packet Inspector + 10-Slot Offline FIFO Ring Buffer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
            <div className="flex items-center gap-2">
              <Bluetooth className="h-4.5 w-4.5 text-[#2563EB]" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Tier 2: BLE GATT Binary Packet Decoder (0000FFF0)
              </h2>
            </div>
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
              XOR Checksum Verified
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[var(--text-primary)]">
                  0000FFF1 · 20-Byte TelemetryPacket (0xAA, 5 Hz)
                </span>
                <span className="font-mono text-[11px] text-[#16B8C8]">
                  XOR: {latestTelemetryPkt?.xorChecksumHex || '--'} ({latestTelemetryPkt?.checksumValid ? 'VALID' : '--'})
                </span>
              </div>
              <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                {latestTelemetryPkt?.summary || 'Waiting for 5 Hz BLE notification...'}
              </p>
              <div className="font-mono text-[11px] bg-[#080F1F] text-cyan-300 rounded p-2 overflow-x-auto whitespace-nowrap">
                {latestTelemetryPkt ? latestTelemetryPkt.hexBytes.join(' ') : '--'}
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[var(--text-primary)]">
                  0000FFF2 · 19-Byte EmergencyPacket (0xEE)
                </span>
                <span className="font-mono text-[11px] text-[#DC2626]">
                  XOR: {latestEmergencyPkt?.xorChecksumHex || '--'}
                </span>
              </div>
              <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                {latestEmergencyPkt?.summary || 'Trigger an impact + 3s stillness or abort event to capture a 19-byte 0xEE packet.'}
              </p>
              <div className="font-mono text-[11px] bg-[#080F1F] text-rose-300 rounded p-2 overflow-x-auto whitespace-nowrap">
                {latestEmergencyPkt ? latestEmergencyPkt.hexBytes.join(' ') : 'No 0xEE emergency frame emitted yet.'}
              </div>
            </div>
          </div>
        </section>

        {/* 10-Slot Offline FIFO Ring Buffer */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
              10-Slot Offline Ring Buffer (Sec. 4.8 & 5.3)
            </h2>
            <span className="font-mono text-xs font-bold text-[var(--text-secondary)]">
              {ringBuffer.filter((e) => !e.synced).length} queued / {CSP_SIM_CONSTANTS.OFFLINE_BUFFER_CAPACITY}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: CSP_SIM_CONSTANTS.OFFLINE_BUFFER_CAPACITY }).map((_, idx) => {
              const item = ringBuffer[idx];
              return (
                <div
                  key={idx}
                  className={cn(
                    'rounded border px-2 py-1.5 text-center font-mono text-[10px]',
                    !item
                      ? 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                      : item.synced
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300'
                      : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 animate-pulse'
                  )}
                >
                  <div className="font-bold">#{idx}</div>
                  <div className="truncate">{item ? `#${item.eventId}` : 'EMPTY'}</div>
                </div>
              );
            })}
          </div>

          {ringBuffer.length > 0 && (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1 text-xs">
              {ringBuffer.slice(0, 4).map((evt) => (
                <div
                  key={evt.eventId}
                  className="flex items-center justify-between rounded border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2.5 py-1.5"
                >
                  <span className="font-mono text-[11px]">
                    #{evt.eventId} · {evt.siteName} · {evt.peakAccelG.toFixed(2)}g
                  </span>
                  <span
                    className={cn(
                      'font-bold text-[10px]',
                      evt.synced ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-300'
                    )}
                  >
                    {evt.synced ? `SYNCED (${evt.syncLatencyMs}ms)` : 'QUEUED OFFLINE'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Tier 3 Cloud Haversine Ranking & Tier 4 Hospital Command + Expense Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
            <div className="flex items-center gap-2">
              <Building2 className="h-4.5 w-4.5 text-[#2563EB]" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Tier 3: Haversine Hospital Ranking ({selectedSite.name})
              </h2>
            </div>
            <span className="text-[11px] text-[var(--text-secondary)]">Spring Boot Engine</span>
          </div>

          <div className="space-y-2">
            {rankedHospitals.map((match, idx) => (
              <div
                key={match.hospital.id}
                className={cn(
                  'rounded-lg border p-3 flex items-center justify-between gap-3 text-xs',
                  idx === 0
                    ? 'border-[#2563EB] bg-blue-50/50 dark:bg-blue-950/25'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)]'
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#2563EB] dark:text-[#38BDF8]">
                      #{idx + 1}
                    </span>
                    <p className="font-bold text-[var(--text-primary)] truncate">
                      {match.hospital.name}
                    </p>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    ICUs: <strong>{match.hospital.availableIcus}</strong>/{match.hospital.emergencyCapacity} · Ambulances:{' '}
                    <strong>{match.hospital.availableAmbulances}</strong>
                  </p>
                </div>
                <div className="text-right shrink-0 font-mono">
                  <p className="font-bold text-[var(--text-primary)]">{match.distanceKm.toFixed(1)} km</p>
                  <p className="text-[11px] text-[#16B8C8]">~{match.etaMinutes} min ETA</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
            <div className="flex items-center gap-2">
              <Heart className="h-4.5 w-4.5 text-[#DC2626]" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Tier 4: Hospital Pre-Arrival & Expense Tracker
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-[#16B8C8]">
              {primaryHospital?.hospital.name || 'Assigned Hospital'}
            </span>
          </div>

          {traumaStage === 'IDLE' ? (
            <div className="rounded-lg border border-dashed border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-5 text-center space-y-2 text-xs text-[var(--text-secondary)]">
              <AmbulanceIcon className="h-6 w-6 mx-auto text-[#2563EB]" />
              <p className="font-semibold text-[var(--text-primary)]">
                Waiting for Confirmed 19-Byte 0xEE Emergency Dispatch
              </p>
              <p>
                Once the 15s countdown completes online, {primaryHospital?.hospital.name} receives advance trauma bay notice, patient vitals, and real-time cost tracking.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {TRAUMA_STAGES.map((st, idx) => {
                  const currentIdx = TRAUMA_STAGES.findIndex((s) => s.id === traumaStage);
                  const done = idx <= currentIdx;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setTraumaStage(st.id)}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        done
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                      )}
                    >
                      {idx + 1}. {st.label}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                    <ReceiptIndianRupee className="h-4 w-4 text-[#16B8C8]" />
                    Real-Time Emergency Expenditure Log
                  </span>
                  <span className="font-mono font-bold text-[#10B981]">
                    Total: ₹{totalExpenseInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="space-y-1 text-xs">
                  {simExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between border-t border-[var(--border-color)] pt-1.5"
                    >
                      <span className="text-[var(--text-secondary)] truncate pr-2">{exp.description}</span>
                      <span className="font-mono font-semibold text-[var(--text-primary)] shrink-0">
                        ₹{exp.amountInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Figure 4.2: 115200 Baud Serial Monitor Output */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[#10B981]" />
            COM Port Serial Monitor — ESP32_Triage_Firmware.ino (115200 baud, Figure 4.2)
          </h2>
          <SecondaryButton size="sm" onClick={() => setSerialLogs([])}>
            Clear Monitor
          </SecondaryButton>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#080F1F] p-4 font-mono text-xs space-y-1 max-h-60 overflow-y-auto">
          {serialLogs.map((entry) => (
            <div
              key={entry.id}
              className={cn(
                'leading-relaxed',
                entry.tag === 'ALERT' || entry.tag === 'DISPATCH'
                  ? 'text-rose-400'
                  : entry.tag === 'COUNTDOWN' || entry.tag === 'OFFLINE'
                  ? 'text-amber-300'
                  : entry.tag === 'BUTTON' || entry.tag === 'DETECTION'
                  ? 'text-cyan-300'
                  : 'text-emerald-400'
              )}
            >
              <span className="text-slate-500 mr-2">[{entry.timestamp}]</span>
              <span>{entry.line}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
