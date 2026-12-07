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
  Plus,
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
import type { EmergencyIncident, Hospital } from '../types';
import { LiveEmergencyMap } from '../components/map/LiveEmergencyMap';
import { useSimulationStore } from '../store/simulationStore';
import { getInitialPresentGps, resolvePresentGps, type LiveGpsCoords } from '../utils/liveGps';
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
  getPlainEnglishStatus,
  getVitalsForPreset,
  rankHospitalsForSite,
  runDeterministicBenchSuite,
} from '../simulation/cspSimulationEngine';

type SimWorkspaceTab = 'care' | 'hardware' | 'packets';

const FSM_PIPELINE_STEPS: Array<{
  state: AccidentFsmState;
  code: number;
  title: string;
  rule: string;
}> = [
  { state: 'NORMAL_MONITORING', code: 0, title: 'Normal', rule: '|A| < 3.20g (20 Hz)' },
  { state: 'IMPACT_CANDIDATE', code: 1, title: 'Impact', rule: '400 ms Peak Track' },
  { state: 'IMMOBILITY_CHECK', code: 2, title: 'Stillness', rule: '3.0s Δ ≤ 0.875g' },
  { state: 'COUNTDOWN', code: 3, title: 'Countdown', rule: '10s Buzzer Window' },
  { state: 'EMERGENCY_ALERT', code: 5, title: 'Alert Sent', rule: '19B 0xEE Dispatch' },
  { state: 'CANCELLED', code: 6, title: 'Cancelled', rule: 'GPIO 33 / BLE Abort' },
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
  pendingMotionAbort: boolean;
  injectedMotionWaves: number;
  maxImmobilityDelta: number;
  countdownRemainingSec: number;
  buzzerOn: boolean;
  buzzerToggleAccMs: number;
  bleEmitAccMs: number;
  heartRate: number;
  spo2: number;
  signalQuality: number;
  serialId: number;
  autoAbortAfterMs: number | null;
}

function playBuzzerBeep(
  audioCtxRef: React.MutableRefObject<AudioContext | null>,
  freq = 2400,
  durationMs = 95
) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
    // Ignore audio errors on headless or restricted environments
  }
}

export const SimulationPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<SimWorkspaceTab>('care');
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 3>(1);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [liveGps, setLiveGps] = useState<LiveGpsCoords | null>(() => getInitialPresentGps());
  const [selectedSiteId, setSelectedSiteId] = useState<string>('LIVE_GPS');
  const [linkMode, setLinkMode] = useState<NetworkLinkMode>('BLE_AND_CELLULAR');
  const [fingerDetected, setFingerDetected] = useState(true);
  const [vitalsPreset, setVitalsPreset] = useState<VitalsPreset>('NORMAL');
  const [customImpactG, setCustomImpactG] = useState<number>(3.85);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);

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
    liveGpsIsLive: Boolean(liveGps?.isGpsLive),
  });

  useEffect(() => {
    configRef.current = {
      speedMultiplier,
      audioEnabled,
      linkMode,
      fingerDetected,
      vitalsPreset,
      selectedSiteId,
      liveGpsIsLive: Boolean(liveGps?.isGpsLive),
    };
  }, [
    speedMultiplier,
    audioEnabled,
    linkMode,
    fingerDetected,
    vitalsPreset,
    selectedSiteId,
    liveGps?.isGpsLive,
  ]);

  useEffect(() => {
    resolvePresentGps({ timeoutMs: 4500 }).then((resolved) => {
      if (resolved) setLiveGps(resolved);
    });
    hospitalApi
      .getHospitals()
      .then((list) => {
        if (list && list.length > 0) setHospitals(list);
      })
      .catch(() => {});
  }, []);

  const selectedSite = useMemo(() => {
    if (selectedSiteId === 'LIVE_GPS') {
      if (!liveGps) return null;
      return {
        id: 'LIVE_GPS',
        name: liveGps.isGpsLive ? 'Present GPS Location' : 'Cached Device GPS',
        mandal: liveGps.isGpsLive ? 'Live Geolocation' : 'Cached Coordinates',
        lat: liveGps.lat,
        lng: liveGps.lng,
        householdsSurveyed: 0,
        contextNote: liveGps.isGpsLive
          ? 'Live browser GPS coordinates detected from your device.'
          : 'Using last verified browser GPS fix (allow location permission for live refresh).',
      };
    }
    return CSP_SURVEY_SITES.find((s) => s.id === selectedSiteId) || null;
  }, [selectedSiteId, liveGps]);

  const rankedHospitals = useMemo(
    () => (selectedSite ? rankHospitalsForSite(selectedSite, hospitals) : []),
    [selectedSite, hospitals]
  );
  const primaryHospital = rankedHospitals[0];
  const [simIncidentCreatedAt, setSimIncidentCreatedAt] = useState<string | null>(null);
  const wasSimEmergencyActiveRef = useRef(false);
  const setActiveSimIncident = useSimulationStore((s) => s.setActiveSimIncident);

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
    pendingMotionAbort: false,
    injectedMotionWaves: 0,
    maxImmobilityDelta: 0,
    countdownRemainingSec: 0,
    buzzerOn: false,
    buzzerToggleAccMs: 0,
    bleEmitAccMs: 0,
    heartRate: 74,
    spo2: 98,
    signalQuality: 96,
    serialId: 1,
    autoAbortAfterMs: null,
  });

  const appendSerialLog = useCallback((tag: SerialLogEntry['tag'], line: string) => {
    const id = simRef.current.serialId++;
    const ts = new Date().toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setSerialLogs((prev) => [...prev.slice(-49), { id, timestamp: ts, tag, line }]);
  }, []);

  const flushOfflineBufferIfOnline = useCallback(() => {
    if (configRef.current.linkMode === 'DEAD_ZONE_OFFLINE') return;
    setRingBuffer((prev) => {
      const pending = prev.filter((e) => !e.synced);
      if (pending.length === 0) return prev;
      appendSerialLog(
        'OFFLINE',
        `[OFFLINE] Signal restored -> Flushed ${pending.length} queued 0xEE event(s) to cloud.`
      );
      setTraumaStage((cur) => (cur === 'IDLE' ? 'PRE_ALERTED' : cur));
      const nowStr = new Date().toLocaleTimeString();
      setSimExpenses((cur) =>
        cur.length > 0 ? cur : DEFAULT_SIM_EXPENSES.map((e) => ({ ...e, timestamp: nowStr }))
      );
      return prev.map((e) => (e.synced ? e : { ...e, synced: true, syncLatencyMs: 640 }));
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
        configRef.current.selectedSiteId === 'LIVE_GPS'
          ? {
              name: configRef.current.liveGpsIsLive
                ? 'Present GPS Location'
                : 'Local Device GPS',
            }
          : CSP_SURVEY_SITES.find((item) => item.id === configRef.current.selectedSiteId) ||
            CSP_SURVEY_SITES[0];
      const isOffline = configRef.current.linkMode === 'DEAD_ZONE_OFFLINE';

      if (eventState === 'COUNTDOWN') {
        appendSerialLog(
          'BLE',
          `[BLE] Event #${eventId} (State=3 COUNTDOWN, Peak=${peakG.toFixed(2)}g) sent on 0000FFF2`
        );
      } else if (eventState === 'CANCELLED') {
        appendSerialLog(
          'BUTTON',
          `[ABORT] Event #${eventId} CANCELLED -> GPIO 25 NPN Base OFF, 0xEE Cancel packet sent.`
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

        setRingBuffer((prev) =>
          [buffered, ...prev].slice(0, CSP_SIM_CONSTANTS.OFFLINE_BUFFER_CAPACITY)
        );

        if (isOffline) {
          appendSerialLog(
            'OFFLINE',
            `[OFFLINE] Rural dead zone: Buffered 19B EmergencyPacket #${eventId} (0xEE) in 10-slot FIFO ring buffer.`
          );
        } else {
          appendSerialLog(
            'DISPATCH',
            `[DISPATCH] 19-byte EmergencyPacket (0xEE) #${eventId} sent via ${
              configRef.current.linkMode === 'WIFI_DIRECT'
                ? 'Wi-Fi HTTPS'
                : 'BLE 0000FFF2 & Cloud Relay'
            } (< 1.2s sync)`
          );
          setTraumaStage('PRE_ALERTED');
          const nowStr = new Date().toLocaleTimeString();
          setSimExpenses(DEFAULT_SIM_EXPENSES.map((e) => ({ ...e, timestamp: nowStr })));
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
          `[DETECTION] Peak |A|=${s.peakAccelG.toFixed(2)}g captured -> Checking 3.0s stillness`
        );
      } else if (nextState === 'COUNTDOWN') {
        s.countdownRemainingSec = 10;
        s.buzzerOn = true;
        setSimIncidentCreatedAt((prev) => prev ?? new Date().toISOString());
        appendSerialLog(
          'COUNTDOWN',
          '[COUNTDOWN] Immobility verified (3.0s) -> GPIO 25 NPN Buzzer Pulsing (10s abort window)'
        );
        emitEmergencyPacket('COUNTDOWN', s.peakAccelG, 3.0);
      } else if (nextState === 'EMERGENCY_ALERT') {
        s.countdownRemainingSec = 0;
        s.buzzerOn = true;
        setSimIncidentCreatedAt((prev) => prev ?? new Date().toISOString());
        emitEmergencyPacket('EMERGENCY_ALERT', s.peakAccelG, 10.0);
      } else if (nextState === 'CANCELLED') {
        s.buzzerOn = false;
        s.countdownRemainingSec = 0;
        s.autoAbortAfterMs = null;
        s.pendingMotionAbort = false;
        setSimIncidentCreatedAt(null);
        setAbortedCount((c) => c + 1);
        emitEmergencyPacket('CANCELLED', 0, 0);
      } else if (nextState === 'NORMAL_MONITORING') {
        s.buzzerOn = false;
        s.countdownRemainingSec = 0;
        s.peakAccelG = 0;
        s.autoAbortAfterMs = null;
        s.pendingMotionAbort = false;
        setSimIncidentCreatedAt(null);
      }
      setFsmState(nextState);
      setBuzzerOn(s.buzzerOn);
      setCountdownSec(s.countdownRemainingSec);
      setPeakAccelG(s.peakAccelG);
    },
    [appendSerialLog, emitEmergencyPacket]
  );

  useEffect(() => {
    appendSerialLog(
      'INIT',
      'ESP32 Triage System Active... I2C OK: MPU6050 (0x68), MAX30102 (0x57) | BLE 0000FFF0'
    );
  }, [appendSerialLog]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const cfg = configRef.current;
      const dt = CSP_SIM_CONSTANTS.SENSOR_POLL_MS * cfg.speedMultiplier;
      const s = simRef.current;

      s.uptimeMs += dt;
      s.sampleTick += 1;
      s.stateElapsedMs += dt;

      if (s.pendingMotionAbort && s.fsmState === 'IMMOBILITY_CHECK' && s.stateElapsedMs >= 450) {
        s.pendingMotionAbort = false;
        s.injectedMotionWaves = 10;
      }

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

      const vitals = getVitalsForPreset(cfg.vitalsPreset, cfg.fingerDetected, s.sampleTick);
      s.heartRate = vitals.hr;
      s.spo2 = vitals.spo2;
      s.signalQuality = vitals.qual;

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
              `[DETECTION] Post-impact motion detected (Δ=${s.maxImmobilityDelta.toFixed(
                2
              )}g > 0.875g). False alarm auto-aborted.`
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
          appendSerialLog(
            'BUTTON',
            '[BUTTON] Simulated conscious rider pressed GPIO 33 cancel switch!'
          );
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
          appendSerialLog('TELEMETRY', '[STATE] Resetting FSM to NORMAL_MONITORING.');
          transitionFsm('NORMAL_MONITORING');
        }
      }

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
          ...prev.slice(-45),
          {
            idx: s.sampleTick,
            timeLabel: label,
            accelG: s.accelMag,
            hr: s.heartRate,
            spo2: s.spo2,
            state: s.fsmState,
          },
        ]);

        if (s.sampleTick % 25 === 0 && s.fsmState === 'NORMAL_MONITORING') {
          appendSerialLog(
            'TELEMETRY',
            `[TELEMETRY] |A|=${s.accelMag.toFixed(2)}g HR=${s.heartRate} BPM SpO2=${s.spo2}% State=NORMAL_MONITORING`
          );
        }
      }
    }, CSP_SIM_CONSTANTS.SENSOR_POLL_MS);

    return () => window.clearInterval(timer);
  }, [appendSerialLog, transitionFsm]);

  const handleTriggerImpact = (peakG: number, autoAbortAfterMs: number | null = null) => {
    const s = simRef.current;
    if (s.fsmState !== 'NORMAL_MONITORING') {
      transitionFsm('NORMAL_MONITORING');
    }
    s.pendingMotionAbort = false;
    s.injectedMotionWaves = 0;
    s.injectedSpikeG = peakG;
    s.autoAbortAfterMs = autoAbortAfterMs;
    setTraumaStage('IDLE');
  };

  const handleRoutineRoadBump = () => {
    const bumpG = 1.54;
    simRef.current.injectedSpikeG = bumpG;
    appendSerialLog(
      'TELEMETRY',
      `[BENCH] Routine bump |A|=${bumpG.toFixed(2)}g (< 3.20g threshold) -> Ignored (0 false alarms)`
    );
  };

  const handleImpactWithMotionRecovery = () => {
    const s = simRef.current;
    if (s.fsmState !== 'NORMAL_MONITORING') {
      transitionFsm('NORMAL_MONITORING');
    }
    s.injectedMotionWaves = 0;
    s.autoAbortAfterMs = null;
    s.pendingMotionAbort = true;
    s.injectedSpikeG = 3.62;
  };

  const handleManualMotionNow = () => {
    simRef.current.injectedMotionWaves = 10;
    appendSerialLog('DETECTION', '[BENCH] Simulated rider movement injected (|A| ~ 2.15g).');
  };

  const handleCancelOverride = (origin: 'GPIO_33' | 'BLE_FFF3') => {
    const s = simRef.current;
    if (
      s.fsmState === 'COUNTDOWN' ||
      s.fsmState === 'EMERGENCY_ALERT' ||
      s.fsmState === 'PHYSIOLOGICAL_ASSESSMENT'
    ) {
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
      `[BENCH SUITE] 30/30 Drop Tests (>=3.20g+3s) detected | 0/20 Bumps false alarms | Avg Sync ${report.avgCloudSyncMs}ms`
    );
  };

  const handleResetRig = () => {
    const s = simRef.current;
    s.injectedSpikeG = null;
    s.injectedMotionWaves = 0;
    s.pendingMotionAbort = false;
    s.autoAbortAfterMs = null;
    transitionFsm('NORMAL_MONITORING');
    setTraumaStage('IDLE');
    setSimExpenses([]);
    setLatestEmergencyPkt(null);
    setActiveSimIncident(null);
    setSimIncidentCreatedAt(null);
    wasSimEmergencyActiveRef.current = false;
    appendSerialLog('INIT', '[RESET] Bench simulation reset to Normal Monitoring.');
  };

  const handleAddPharmacyExpense = () => {
    const nowStr = new Date().toLocaleTimeString();
    setSimExpenses((prev) => [
      ...prev,
      {
        id: `exp-med-${Date.now()}`,
        category: 'MEDICATION',
        description: 'Emergency Trauma Pharmacy & IV Analgesics',
        amountInr: 850,
        status: 'LOGGED',
        timestamp: nowStr,
      },
    ]);
  };

  const totalExpenseInr = useMemo(
    () => simExpenses.reduce((sum, e) => sum + e.amountInr, 0),
    [simExpenses]
  );

  const plainStatus = useMemo(
    () =>
      getPlainEnglishStatus(fsmState, {
        peakAccelG,
        countdownSec,
        progressPct: stateProgressPct,
        isOffline: linkMode === 'DEAD_ZONE_OFFLINE',
        hospitalName: primaryHospital?.hospital.name,
      }),
    [fsmState, peakAccelG, countdownSec, stateProgressPct, linkMode, primaryHospital]
  );

  const isZoneActive = fsmState === 'COUNTDOWN' || fsmState === 'EMERGENCY_ALERT';

  const simZoneIncident = useMemo<EmergencyIncident | null>(() => {
    if (!isZoneActive || !simIncidentCreatedAt || !selectedSite) return null;
    return {
      id: 'sim-lab-accident-zone',
      patientName: 'Simulation Lab Subject (Live GPS)',
      source: 'SIMULATION_LAB',
      status: fsmState === 'COUNTDOWN' ? 'PENDING' : 'HOSPITAL_NOTIFIED',
      latitude: selectedSite.lat,
      longitude: selectedSite.lng,
      accuracyMeters: 12,
      detectionReason:
        fsmState === 'COUNTDOWN'
          ? `Lab SOS (${peakAccelG.toFixed(2)}g) — ${countdownSec}s Buzzer Countdown at ${selectedSite.name}`
          : `Lab Crash SOS (${peakAccelG.toFixed(2)}g) — ${selectedSite.name}`,
      detectionScore: 0.99,
      assignedHospitalId: primaryHospital?.hospital.id,
      assignedHospitalName: primaryHospital?.hospital.name,
      createdAt: simIncidentCreatedAt,
    };
  }, [
    isZoneActive,
    simIncidentCreatedAt,
    fsmState,
    selectedSite,
    peakAccelG,
    countdownSec,
    primaryHospital?.hospital.id,
    primaryHospital?.hospital.name,
  ]);

  useEffect(() => {
    if (simZoneIncident) {
      wasSimEmergencyActiveRef.current = true;
      setActiveSimIncident(simZoneIncident);
    } else if (wasSimEmergencyActiveRef.current) {
      wasSimEmergencyActiveRef.current = false;
      setActiveSimIncident(null);
    }
  }, [simZoneIncident, setActiveSimIncident]);

  const queuedOfflineCount = ringBuffer.filter((e) => !e.synced).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="CSP Prototype Simulation Lab"
        description="Step-by-step interactive walkthrough of the ESP32 crash detector, BLE mobile bridge, cloud routing, and hospital readiness from Group Documentation.pdf."
        icon={<FlaskConical className="h-5 w-5 text-[#16B8C8]" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton
              size="sm"
              leftIcon={
                audioEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#16B8C8]" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )
              }
              onClick={() => setAudioEnabled((v) => !v)}
            >
              {audioEnabled ? 'Sound ON' : 'Sound OFF'}
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              leftIcon={<Zap className="h-3.5 w-3.5 text-[#F59E0B]" />}
              onClick={() => setSpeedMultiplier((m) => (m === 1 ? 3 : 1))}
            >
              Speed: {speedMultiplier}x
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={handleResetRig}
            >
              Reset
            </SecondaryButton>
          </div>
        }
      />

      {/* Plain-English Live Status & Safety Notice */}
      <section
        className={cn(
          'rounded-xl border p-4 sm:p-5 transition-colors space-y-3',
          fsmState === 'EMERGENCY_ALERT' || fsmState === 'COUNTDOWN'
            ? 'border-[#DC2626] bg-rose-50/70 dark:bg-rose-950/30'
            : fsmState === 'IMPACT_CANDIDATE' || fsmState === 'IMMOBILITY_CHECK'
            ? 'border-[#F59E0B] bg-amber-50/70 dark:bg-amber-950/25'
            : fsmState === 'CANCELLED'
            ? 'border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/25'
            : 'border-[var(--border-color)] bg-[var(--bg-surface)]'
        )}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <ShieldAlert className="h-3 w-3 text-[#F59E0B]" />
                Academic Sandbox (No Live 108/112 Dispatch)
              </span>
              <span className="font-mono text-xs text-[var(--text-secondary)]">
                Dispatches: <strong>{dispatchedCount}</strong> · Aborts: <strong>{abortedCount}</strong>
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
              {plainStatus.headline}
            </h2>
            <p className="text-xs sm:text-[13px] text-[var(--text-secondary)]">
              {plainStatus.detail}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {fsmState === 'IMMOBILITY_CHECK' && (
              <SecondaryButton size="sm" onClick={handleManualMotionNow}>
                Simulate Rider Movement
              </SecondaryButton>
            )}
            {(fsmState === 'COUNTDOWN' || fsmState === 'EMERGENCY_ALERT') && (
              <>
                <PrimaryButton
                  size="sm"
                  variant="danger"
                  leftIcon={<XCircle className="h-4 w-4" />}
                  onClick={() => handleCancelOverride('GPIO_33')}
                >
                  I&apos;m OK — Cancel Alert (GPIO 33)
                </PrimaryButton>
                <SecondaryButton
                  size="sm"
                  leftIcon={<Bluetooth className="h-3.5 w-3.5" />}
                  onClick={() => handleCancelOverride('BLE_FFF3')}
                >
                  BLE Cancel
                </SecondaryButton>
              </>
            )}
          </div>
        </div>

        {/* 4-Tier Visual Pipeline Strip (Figure 3.1 at a glance) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[var(--border-color)] text-xs">
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5 flex items-center gap-2.5">
            <Cpu className="h-4 w-4 text-[#16B8C8] shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-[var(--text-primary)] truncate">1. Edge Hardware (ESP32)</p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {accelMag.toFixed(2)}g · Buzzer{' '}
                {fsmState === 'COUNTDOWN'
                  ? 'Pulsing'
                  : fsmState === 'EMERGENCY_ALERT'
                  ? 'Siren'
                  : 'Silent'}
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5 flex items-center gap-2.5">
            <Bluetooth className="h-4 w-4 text-[#2563EB] shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-[var(--text-primary)] truncate">2. Mobile Gateway</p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {selectedSite?.name || 'Awaiting GPS'} ·{' '}
                {linkMode === 'DEAD_ZONE_OFFLINE'
                  ? `Offline (${queuedOfflineCount}/10 queued)`
                  : linkMode === 'WIFI_DIRECT'
                  ? 'Wi-Fi Direct'
                  : 'BLE 0xFFF0 Live'}
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5 flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-[#10B981] shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-[var(--text-primary)] truncate">3. Cloud Nearest Match</p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {primaryHospital
                  ? `${primaryHospital.hospital.name} (${primaryHospital.distanceKm.toFixed(1)} km)`
                  : 'Ranking hospitals...'}
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5 flex items-center gap-2.5">
            <Heart className="h-4 w-4 text-[#DC2626] shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-[var(--text-primary)] truncate">4. Hospital ER &amp; Costs</p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {traumaStage === 'IDLE'
                  ? 'Standing by for alert'
                  : `${traumaStage.replace(/_/g, ' ')} · ₹${totalExpenseInr.toLocaleString('en-IN')}`}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Step 1: Try a Scenario in 1 Click */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Play className="h-4 w-4 text-[#2563EB]" />
            Try a Laboratory Bench Scenario (Sections 3.7 &amp; 4.4)
          </h2>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Pick a scenario to watch the full 4-tier system respond
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => handleTriggerImpact(3.85)}
            className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-left hover:border-[#DC2626] transition-colors"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#DC2626] dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              1. Crash Drop + Stillness (3.85g)
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              3.85g impact → 3s stillness → 10s buzzer → hospital pre-alert.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleTriggerImpact(4.85)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 text-left hover:border-[#DC2626] transition-colors"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <Zap className="h-4 w-4 text-[#DC2626] shrink-0" />
              2. Severe Collision Test (4.85g)
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Mirrors BLE &quot;SIM IMPACT&quot; high-energy crash detection.
            </p>
          </button>

          <button
            type="button"
            onClick={handleRoutineRoadBump}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 text-left hover:border-[#10B981] transition-colors"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <Activity className="h-4 w-4 text-[#10B981] shrink-0" />
              3. Routine Road Bump (1.54g)
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Below 3.20g threshold — proves potholes cause zero false alarms.
            </p>
          </button>

          <button
            type="button"
            onClick={handleImpactWithMotionRecovery}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 text-left hover:border-[#F59E0B] transition-colors"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <RotateCcw className="h-4 w-4 text-[#F59E0B] shrink-0" />
              4. Drop + Person Moves (Auto-Abort)
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              3.62g spike followed by movement auto-cancels during 3s check.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleTriggerImpact(3.95, 3500)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 text-left hover:border-[#2563EB] transition-colors"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <XCircle className="h-4 w-4 text-[#2563EB] shrink-0" />
              5. Conscious Rider Cancels (3.5s)
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Enters 10s countdown, then simulates pressing GPIO 33 cancel switch.
            </p>
          </button>

          <button
            type="button"
            onClick={handleRunBenchSuite}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 text-left hover:border-[#16B8C8] transition-colors"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <CheckCircle2 className="h-4 w-4 text-[#16B8C8] shrink-0" />
              6. Run 50-Trial Lab Suite (Sec. 4.4)
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Verifies 30 drop impacts + 20 bump trials with 0 false alarms.
            </p>
          </button>
        </div>

        {benchReport && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-[var(--text-secondary)] block">30 Drop Tests (≥3.20g)</span>
              <strong className="text-emerald-700 dark:text-emerald-300 font-mono">
                {benchReport.dropTrialsDetected}/{benchReport.dropTrialsRun} Detected
              </strong>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-secondary)] block">20 Bump Trials (1.1–1.8g)</span>
              <strong className="text-emerald-700 dark:text-emerald-300 font-mono">
                {benchReport.bumpFalseAlarms}/{benchReport.bumpTrialsRun} False Alarms
              </strong>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-secondary)] block">Cloud Sync Latency</span>
              <strong className="font-mono text-[var(--text-primary)]">
                {benchReport.avgCloudSyncMs} ms (&lt; 1.2s)
              </strong>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-secondary)] block">Verified At</span>
              <strong className="font-mono text-[var(--text-primary)]">{benchReport.completedAt}</strong>
            </div>
          </div>
        )}
      </section>

      {/* Core Live Metrics & Figure 3.9 Acceleration Waveform */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-4 grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-3">
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span className="font-semibold">Impact Force (MPU6050)</span>
              <Gauge className="h-4 w-4 text-[#F59E0B]" />
            </div>
            <p
              className={cn(
                'mt-1.5 text-2xl font-bold font-mono tabular-nums',
                accelMag >= 3.2 ? 'text-[#DC2626]' : 'text-[#F59E0B]'
              )}
            >
              {accelMag.toFixed(2)} g{' '}
              <span className="text-xs font-normal text-[var(--text-secondary)]">
                (Trigger: 3.20g)
              </span>
            </p>
            <p className="mt-1 text-[11px] font-mono text-[var(--text-secondary)]">
              X:{accelAxes.x.toFixed(2)} Y:{accelAxes.y.toFixed(2)} Z:{accelAxes.z.toFixed(2)}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span className="font-semibold">Patient Vitals (MAX30102)</span>
              <Heart className="h-4 w-4 text-[#DC2626]" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-4">
              <span className="text-2xl font-bold font-mono text-[#DC2626] tabular-nums">
                {fingerDetected ? `${heartRate} BPM` : '--'}
              </span>
              <span className="text-2xl font-bold font-mono text-[#16B8C8] tabular-nums">
                {fingerDetected ? `${spo2}%` : '--'}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              {fingerDetected
                ? `Finger detected (IR > 50,000 · Quality ${signalQuality}%)`
                : 'No finger on optical sensor (IR ≤ 50,000)'}
            </p>
          </div>

          <div
            className={cn(
              'rounded-xl border p-4 transition-colors',
              fsmState === 'COUNTDOWN' || fsmState === 'EMERGENCY_ALERT'
                ? 'border-[#DC2626] bg-rose-50/70 dark:bg-rose-950/35'
                : 'border-[var(--border-color)] bg-[var(--bg-surface)]'
            )}
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span className="font-semibold">Warning Buzzer (GPIO 25)</span>
              <span className="inline-flex items-center gap-1.5">
                {(fsmState === 'COUNTDOWN' || fsmState === 'EMERGENCY_ALERT') && (
                  <span
                    className={cn(
                      'inline-block h-2 w-2 rounded-full',
                      buzzerOn ? 'bg-[#DC2626]' : 'bg-rose-300/40 dark:bg-rose-900/60'
                    )}
                    title={buzzerOn ? 'GPIO 25 HIGH' : 'GPIO 25 LOW'}
                  />
                )}
                <BellRing
                  className={cn(
                    'h-4 w-4',
                    fsmState === 'COUNTDOWN' || fsmState === 'EMERGENCY_ALERT'
                      ? 'text-[#DC2626]'
                      : ''
                  )}
                />
              </span>
            </div>
            <p
              className={cn(
                'mt-1.5 text-xl font-bold font-mono',
                fsmState === 'COUNTDOWN' || fsmState === 'EMERGENCY_ALERT'
                  ? 'text-[#DC2626]'
                  : 'text-[var(--text-primary)]'
              )}
            >
              {fsmState === 'COUNTDOWN'
                ? `PULSING (${countdownSec}s left)`
                : fsmState === 'EMERGENCY_ALERT'
                ? 'SIREN ACTIVE'
                : 'SILENT (Standby)'}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              {fsmState === 'EMERGENCY_ALERT'
                ? '1500ms intermittent emergency siren cadence'
                : fsmState === 'COUNTDOWN' && countdownSec <= 5
                ? 'Final 5s rapid warning beep (250ms cadence)'
                : '800ms pulse → 250ms rapid beep in final 5s'}
            </p>
          </div>
        </div>

        <section className="xl:col-span-8 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Live G-Force Waveform vs 3.20g Crash Threshold (Figure 3.9)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Watch bumps (~1.5g) stay safely under the red 3.20g line while crashes spike above it.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono">
              <span className="text-[#DC2626] font-bold">--- 3.20g Crash Line</span>
              <span className="text-[#10B981]">--- 1.00g Stillness</span>
            </div>
          </div>

          <div className="h-60 w-full">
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
                    value: '3.20g Trigger',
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

      {/* Organized 3-Tab Workspace Keeping All Features Clean */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap border-b border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-3 pt-2 gap-1">
          {[
            { id: 'care' as SimWorkspaceTab, label: 'Hospital Routing & Care (Tiers 3 & 4)', icon: Building2 },
            { id: 'hardware' as SimWorkspaceTab, label: 'Sensors, FSM & Controls (Tier 1)', icon: Cpu },
            { id: 'packets' as SimWorkspaceTab, label: 'BLE Packets, Ring Buffer & Serial Log', icon: Terminal },
          ].map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-t-lg px-3.5 py-2 text-xs font-bold transition-colors border-b-2',
                  selected
                    ? 'border-[#2563EB] bg-[var(--bg-surface)] text-[#2563EB] dark:text-[#60A5FA]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {activeTab === 'care' && (
            <div className="space-y-6">
              {/* Village Anchor & Connectivity */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pb-5 border-b border-[var(--border-color)]">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#16B8C8]" />
                      Incident Trigger GPS Location
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSiteId('LIVE_GPS');
                        resolvePresentGps({ timeoutMs: 4500 }).then((resolved) => {
                          if (resolved) setLiveGps(resolved);
                        });
                      }}
                      className="text-[11px] font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline"
                    >
                      Refresh Present GPS
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSiteId('LIVE_GPS');
                        resolvePresentGps({ timeoutMs: 4500 }).then((resolved) => {
                          if (resolved) setLiveGps(resolved);
                        });
                      }}
                      className={cn(
                        'rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors',
                        selectedSiteId === 'LIVE_GPS'
                          ? 'border-[#10B981] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                      )}
                    >
                      Present GPS ({liveGps ? (liveGps.isGpsLive ? 'Live' : 'Cached') : 'Tap to Lock'})
                    </button>
                    {CSP_SURVEY_SITES.map((site) => (
                      <button
                        key={site.id}
                        type="button"
                        onClick={() => setSelectedSiteId(site.id)}
                        className={cn(
                          'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                          selectedSiteId === site.id
                            ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                            : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                        )}
                      >
                        {site.name}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11.5px] text-[var(--text-secondary)]">
                    {selectedSite ? (
                      <>
                        <strong>
                          {selectedSite.lat.toFixed(4)}° N, {selectedSite.lng.toFixed(4)}° E
                        </strong>{' '}
                        — {selectedSite.contextNote}
                      </>
                    ) : (
                      'GPS not locked yet. Allow browser location permission or select a benchmark location above.'
                    )}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Radio className="h-3.5 w-3.5 text-[#2563EB]" />
                    Connectivity Mode (Test Rural Dead Zones)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLinkMode('BLE_AND_CELLULAR')}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold',
                        linkMode === 'BLE_AND_CELLULAR'
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                      )}
                    >
                      <Bluetooth className="h-3.5 w-3.5" />
                      BLE + Cellular
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkMode('WIFI_DIRECT')}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold',
                        linkMode === 'WIFI_DIRECT'
                          ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                          : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                      )}
                    >
                      <Wifi className="h-3.5 w-3.5" />
                      Wi-Fi HTTPS Fallback
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkMode('DEAD_ZONE_OFFLINE')}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold',
                        linkMode === 'DEAD_ZONE_OFFLINE'
                          ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                      )}
                    >
                      <WifiOff className="h-3.5 w-3.5" />
                      Rural Dead Zone ({queuedOfflineCount}/10 Queued)
                    </button>
                  </div>
                  <p className="text-[11.5px] text-[var(--text-secondary)]">
                    {linkMode === 'DEAD_ZONE_OFFLINE'
                      ? 'Offline mode ON: Alerts save to the 10-slot FIFO ring buffer and auto-sync when switched back online.'
                      : 'Online mode active: Alerts reach the nearest hospital in under 1.2 seconds.'}
                  </p>
                </div>
              </div>

              {/* Live Simulated SOS Spatial Map */}
              <div className="space-y-2.5 pb-5 border-b border-[var(--border-color)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#DC2626]" />
                      Live SOS &amp; Hospital Spatial Map ({selectedSite?.name || 'Awaiting GPS'})
                    </h3>
                    <p className="text-[11.5px] text-[var(--text-secondary)]">
                      {simZoneIncident
                        ? 'Pulsing red SOS marker pinpoints the exact simulated crash GPS across all app maps.'
                        : 'Trigger a crash scenario above to plot the simulated SOS pin at exact GPS and route to the nearest trauma hospital.'}
                    </p>
                  </div>
                </div>
                <LiveEmergencyMap
                  incidents={simZoneIncident ? [simZoneIncident] : []}
                  hospitals={hospitals}
                  userLocation={selectedSite ? { lat: selectedSite.lat, lng: selectedSite.lng } : null}
                  userLocationAccuracy={25}
                  initialCenter={selectedSite ? [selectedSite.lat, selectedSite.lng] : undefined}
                  initialZoom={13}
                  height="320px"
                />
              </div>

              {/* Ranked Hospitals + Trauma Bay & Expense Tracker */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Nearest Trauma Hospitals{selectedSite ? ` from ${selectedSite.name}` : ''}
                  </h3>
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
                            ICUs: <strong>{match.hospital.availableIcus}</strong>/
                            {match.hospital.emergencyCapacity} · Ambulances:{' '}
                            <strong>{match.hospital.availableAmbulances}</strong>
                          </p>
                        </div>
                        <div className="text-right shrink-0 font-mono">
                          <p className="font-bold text-[var(--text-primary)]">
                            {match.distanceKm.toFixed(1)} km
                          </p>
                          <p className="text-[11px] text-[#16B8C8]">~{match.etaMinutes} min ETA</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Hospital ER Preparation &amp; Real-Time Cost Ledger
                  </h3>
                  {traumaStage === 'IDLE' ? (
                    <div className="rounded-lg border border-dashed border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-6 text-center space-y-2 text-xs text-[var(--text-secondary)]">
                      <AmbulanceIcon className="h-6 w-6 mx-auto text-[#2563EB]" />
                      <p className="font-semibold text-[var(--text-primary)]">
                        Trigger a Crash Scenario to Watch Hospital Pre-Alert
                      </p>
                      <p>
                        {primaryHospital?.hospital.name} receives advance patient vitals, prepares an ICU bay, and starts transparent expense logging.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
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
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                            <ReceiptIndianRupee className="h-4 w-4 text-[#16B8C8]" />
                            Transparent Medical Expenses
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
                              <span className="text-[var(--text-secondary)] truncate pr-2">
                                {exp.description}
                              </span>
                              <span className="font-mono font-semibold text-[var(--text-primary)] shrink-0">
                                ₹{exp.amountInr.toLocaleString('en-IN')}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="pt-2 border-t border-[var(--border-color)]">
                          <SecondaryButton
                            size="sm"
                            leftIcon={<Plus className="h-3.5 w-3.5" />}
                            onClick={handleAddPharmacyExpense}
                          >
                            Log Pharmacy / Medication Cost (₹850)
                          </SecondaryButton>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'hardware' && (
            <div className="space-y-6">
              {/* 6-Stage FSM Diagram */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Multi-Stage Accident Detection FSM (Figure 3.7)
                  </h3>
                  {fsmState !== 'NORMAL_MONITORING' && (
                    <span className="font-mono text-xs font-bold text-[#2563EB]">
                      Stage Progress: {stateProgressPct}%
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {FSM_PIPELINE_STEPS.map((step) => {
                    const active = fsmState === step.state;
                    return (
                      <div
                        key={step.state}
                        className={cn(
                          'rounded-xl border p-3 transition-all',
                          active
                            ? 'border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/35 ring-1 ring-[#2563EB]'
                            : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] opacity-75'
                        )}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-secondary)]">
                          <span>STATE {step.code}</span>
                          {active && <span className="h-2 w-2 rounded-full bg-[#2563EB] animate-pulse" />}
                        </div>
                        <p className="mt-1 text-xs font-bold text-[var(--text-primary)]">{step.title}</p>
                        <p className="mt-0.5 text-[10.5px] text-[var(--text-secondary)]">{step.rule}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Breadboard Hardware Wiring + Manual Stimulus Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-[var(--border-color)]">
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Breadboard Hardware Pinout (Table 3.6)
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
                      <p className="font-bold text-[var(--text-primary)]">MPU6050 IMU (0x68)</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">GPIO 21 SDA / 22 SCL · ±8g</p>
                    </div>
                    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
                      <p className="font-bold text-[var(--text-primary)]">MAX30102 PPG (0x57)</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">Shared I2C · Red/IR LEDs</p>
                    </div>
                    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
                      <p className="font-bold text-[var(--text-primary)]">GPIO 25 NPN Buzzer</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">Same Sky CMI-1295-03TH + Flyback</p>
                    </div>
                    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
                      <p className="font-bold text-[var(--text-primary)]">GPIO 33 Cancel Switch</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">INPUT_PULLUP (Active LOW)</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Custom Sensor Stimulus Controls
                  </h3>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="customGSlider" className="font-semibold text-[var(--text-secondary)]">
                        Custom Acceleration Magnitude (|A|)
                      </label>
                      <span className="font-mono font-bold text-[#F59E0B]">
                        {customImpactG.toFixed(2)} g
                      </span>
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

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={fingerDetected}
                        onChange={(e) => setFingerDetected(e.target.checked)}
                        className="rounded accent-[#16B8C8]"
                      />
                      Finger on MAX30102 Sensor (IR &gt; 50,000)
                    </label>
                    <div className="flex items-center gap-1">
                      {(['NORMAL', 'TACHYCARDIA', 'CRITICAL_HYPOXIA'] as VitalsPreset[]).map(
                        (preset) => (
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
                            {preset === 'NORMAL'
                              ? 'Normal 74/98%'
                              : preset === 'TACHYCARDIA'
                              ? 'Elevated 124/94%'
                              : 'Critical 138/86%'}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'packets' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-3 text-xs">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    BLE GATT Binary Frames &amp; XOR Validation (0000FFF0)
                  </h3>
                  <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[var(--text-primary)]">
                        0000FFF1 · 20-Byte TelemetryPacket (0xAA, 5 Hz)
                      </span>
                      <span className="font-mono text-[#16B8C8]">
                        XOR: {latestTelemetryPkt?.xorChecksumHex || '--'} (
                        {latestTelemetryPkt?.checksumValid ? 'VALID' : '--'})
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
                      <span className="font-mono text-[#DC2626]">
                        XOR: {latestEmergencyPkt?.xorChecksumHex || '--'}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                      {latestEmergencyPkt?.summary ||
                        'Trigger an impact + 3s stillness or abort event to capture a 19B 0xEE packet.'}
                    </p>
                    <div className="font-mono text-[11px] bg-[#080F1F] text-rose-300 rounded p-2 overflow-x-auto whitespace-nowrap">
                      {latestEmergencyPkt
                        ? latestEmergencyPkt.hexBytes.join(' ')
                        : 'No 0xEE emergency frame emitted yet.'}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                      10-Slot Offline Ring Buffer
                    </h3>
                    <span className="font-mono text-xs text-[var(--text-secondary)]">
                      {queuedOfflineCount} queued / 10
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {Array.from({ length: CSP_SIM_CONSTANTS.OFFLINE_BUFFER_CAPACITY }).map(
                      (_, idx) => {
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
                      }
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-[var(--border-color)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    COM Port Serial Monitor — 115200 baud (Figure 4.2)
                  </h3>
                  <SecondaryButton size="sm" onClick={() => setSerialLogs([])}>
                    Clear Log
                  </SecondaryButton>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080F1F] p-4 font-mono text-xs space-y-1 max-h-56 overflow-y-auto">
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
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
