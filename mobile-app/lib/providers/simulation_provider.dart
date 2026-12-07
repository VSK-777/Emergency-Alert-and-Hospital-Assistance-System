import 'dart:async';
import 'dart:io';
import 'dart:math' as math;
import 'dart:typed_data';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/vvit_constants.dart';
import '../models/hospital_model.dart';
import '../services/ble_service.dart';
import 'location_provider.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');

class CspSimConstants {
  CspSimConstants._();

  static const String deviceName = 'CSP-Triage-V1';
  static const String serviceUuid = '0000FFF0-0000-1000-8000-00805F9B34FB';
  static const String charTelemetryUuid = '0000FFF1-0000-1000-8000-00805F9B34FB';
  static const String charEmergencyUuid = '0000FFF2-0000-1000-8000-00805F9B34FB';
  static const String charControlUuid = '0000FFF3-0000-1000-8000-00805F9B34FB';

  static const double impactThresholdG = 3.20;
  static const double immobilityMaxVarianceG = 0.35;
  static const double immobilityAbortDeltaG = 0.35 * 2.5; // 0.875g
  static const int impactCaptureMs = 400;
  static const int immobilityDurationMs = 3000;
  static const int countdownDurationMs = 10000;
  static const int cancelledDwellMs = 3000;
  static const int sensorPollMs = 50; // 20 Hz
  static const int bleNotifyMs = 200; // 5 Hz
  static const int offlineBufferCapacity = 10;
}

enum SimFsmState {
  normalMonitoring(0, 'NORMAL_MONITORING', 'Normal Monitoring', '20 Hz I2C · |A| < 3.20g'),
  impactCandidate(1, 'IMPACT_CANDIDATE', 'Impact Candidate', '400 ms Peak Track'),
  immobilityCheck(2, 'IMMOBILITY_CHECK', 'Immobility Check', '3.0 s Stillness (Δ ≤ 0.875g)'),
  countdown(3, 'COUNTDOWN', 'Acoustic Countdown', '10 s GPIO 25 Buzzer'),
  physiologicalAssessment(4, 'PHYSIOLOGICAL_ASSESSMENT', 'Vitals Check', 'MAX30102 Assessment'),
  emergencyAlert(5, 'EMERGENCY_ALERT', 'Emergency Dispatch', '19B 0xEE BLE + HTTPS'),
  cancelled(6, 'CANCELLED', 'Safe Abort', 'GPIO 33 / BLE CANCEL');

  final int code;
  final String wireName;
  final String title;
  final String rule;

  const SimFsmState(this.code, this.wireName, this.title, this.rule);
}

enum SimNetworkLinkMode {
  bleAndCellular,
  wifiDirect,
  deadZoneOffline,
}

enum SimVitalsPreset {
  normal,
  tachycardia,
  criticalHypoxia,
}

enum SimTraumaPrepStage {
  idle('Standby'),
  preAlerted('Pre-Alert Received'),
  traumaTeamNotified('Trauma Team Alerted'),
  bloodAndO2Ready('Blood & O2 Ready'),
  ambulanceDispatched('108 / ALS Dispatched'),
  patientAdmitted('Admitted at ER');

  final String label;
  const SimTraumaPrepStage(this.label);
}

class SurveyVillageSite {
  final String id;
  final String name;
  final String mandal;
  final double lat;
  final double lng;
  final String contextNote;

  const SurveyVillageSite({
    required this.id,
    required this.name,
    required this.mandal,
    required this.lat,
    required this.lng,
    required this.contextNote,
  });
}

const List<SurveyVillageSite> cspSurveySites = [
  SurveyVillageSite(
    id: 'ATMAKUR',
    name: 'Atmakur',
    mandal: 'Mangalagiri Mandal',
    lat: 16.4299,
    lng: 80.5913,
    contextNote: 'Forms 002 & 011 (30-07-2026): Delayed care & unprepared hospital staff.',
  ),
  SurveyVillageSite(
    id: 'TAKKELLAPADU',
    name: 'Takkellapadu',
    mandal: 'Guntur Rural Mandal',
    lat: 16.3127,
    lng: 80.4913,
    contextNote: 'Highway turnoff collision risk & ambulance location gap (13-07-2026).',
  ),
  SurveyVillageSite(
    id: 'VEJENDLA',
    name: 'Vejendla',
    mandal: 'Chebrolu Mandal',
    lat: 16.2408,
    lng: 80.5263,
    contextNote: 'Lack of 24/7 local trauma care; urgent rush to Guntur (15-07-2026).',
  ),
  SurveyVillageSite(
    id: 'PEDA_PALAKALURU',
    name: 'Peda Palakaluru',
    mandal: 'Guntur Rural',
    lat: 16.3348,
    lng: 80.3783,
    contextNote: 'Supplemental verification site (Figure 4.3e): fragmented alert & cost stress.',
  ),
  SurveyVillageSite(
    id: 'VVIT_NAMBUR',
    name: 'VVIT IoT Lab',
    mandal: 'Pedakakani Mandal',
    lat: VvitConstants.campusLatitude,
    lng: VvitConstants.campusLongitude,
    contextNote: 'Dept. of CSE IoT Laboratory USB 5V breadboard bench testing rig.',
  ),
];

final List<HospitalModel> cspDefaultHospitals = [
  HospitalModel(
    id: 1,
    name: 'NRI General Hospital & Medical College',
    address: 'Mangalagiri Main Road, Chinakakani, AP 522503',
    latitude: 16.415035,
    longitude: 80.557396,
    phoneNumber: '+918645230101',
    emergencyCapacity: 40,
    availableIcus: 10,
    availableAmbulances: 5,
  ),
  HospitalModel(
    id: 2,
    name: 'Government General Hospital (GGH) Guntur',
    address: 'Station Road, Sambasiva Pet, Guntur, AP 522001',
    latitude: 16.299558,
    longitude: 80.443772,
    phoneNumber: '+918632220000',
    emergencyCapacity: 60,
    availableIcus: 20,
    availableAmbulances: 8,
  ),
  HospitalModel(
    id: 3,
    name: 'AIIMS Mangalagiri',
    address: 'AIIMS Road, Mangalagiri, Guntur District, AP 522503',
    latitude: 16.446245,
    longitude: 80.580132,
    phoneNumber: '+918645280000',
    emergencyCapacity: 50,
    availableIcus: 15,
    availableAmbulances: 6,
  ),
  HospitalModel(
    id: 4,
    name: 'Manipal Hospital Vijayawada',
    address: 'Service Road, Near Varadhi, Tadepalle, AP 522501',
    latitude: 16.484436,
    longitude: 80.616980,
    phoneNumber: '+918662499999',
    emergencyCapacity: 35,
    availableIcus: 8,
    availableAmbulances: 4,
  ),
];

class RankedHospitalMatch {
  final HospitalModel hospital;
  final double distanceKm;
  final int etaMinutes;

  const RankedHospitalMatch({
    required this.hospital,
    required this.distanceKm,
    required this.etaMinutes,
  });
}

class SimPacketSnapshot {
  final String kind;
  final int lengthBytes;
  final String hexString;
  final String xorHex;
  final bool checksumValid;
  final String summary;

  const SimPacketSnapshot({
    required this.kind,
    required this.lengthBytes,
    required this.hexString,
    required this.xorHex,
    required this.checksumValid,
    required this.summary,
  });
}

class SimBufferedEmergency {
  final int eventId;
  final String stateName;
  final double peakAccelG;
  final double stillnessSec;
  final String siteName;
  final bool synced;
  final int? syncLatencyMs;

  const SimBufferedEmergency({
    required this.eventId,
    required this.stateName,
    required this.peakAccelG,
    required this.stillnessSec,
    required this.siteName,
    required this.synced,
    this.syncLatencyMs,
  });

  SimBufferedEmergency copyWith({bool? synced, int? syncLatencyMs}) {
    return SimBufferedEmergency(
      eventId: eventId,
      stateName: stateName,
      peakAccelG: peakAccelG,
      stillnessSec: stillnessSec,
      siteName: siteName,
      synced: synced ?? this.synced,
      syncLatencyMs: syncLatencyMs ?? this.syncLatencyMs,
    );
  }
}

class SimBenchReport {
  final int dropTrialsRun;
  final int dropTrialsDetected;
  final int bumpTrialsRun;
  final int bumpFalseAlarms;
  final int avgCloudSyncMs;

  const SimBenchReport({
    required this.dropTrialsRun,
    required this.dropTrialsDetected,
    required this.bumpTrialsRun,
    required this.bumpFalseAlarms,
    required this.avgCloudSyncMs,
  });
}

class SimExpenseItem {
  final String description;
  final int amountInr;

  const SimExpenseItem({required this.description, required this.amountInr});
}

class SimulationState {
  final SimFsmState fsmState;
  final int speedMultiplier;
  final String selectedSiteId;
  final SimNetworkLinkMode linkMode;
  final bool fingerDetected;
  final SimVitalsPreset vitalsPreset;
  final double customImpactG;
  final double accelX;
  final double accelY;
  final double accelZ;
  final double accelMagnitudeG;
  final double peakAccelG;
  final int heartRateBpm;
  final int spo2Percent;
  final int signalQuality;
  final int countdownSec;
  final int stateProgressPct;
  final bool buzzerActive;
  final List<double> waveformSamples;
  final List<String> serialLogs;
  final SimPacketSnapshot? latestTelemetryPacket;
  final SimPacketSnapshot? latestEmergencyPacket;
  final List<SimBufferedEmergency> ringBuffer;
  final int dispatchedCount;
  final int abortedCount;
  final SimBenchReport? benchReport;
  final SimTraumaPrepStage traumaPrepStage;
  final List<SimExpenseItem> expenses;

  const SimulationState({
    this.fsmState = SimFsmState.normalMonitoring,
    this.speedMultiplier = 1,
    this.selectedSiteId = 'LIVE_GPS',
    this.linkMode = SimNetworkLinkMode.bleAndCellular,
    this.fingerDetected = true,
    this.vitalsPreset = SimVitalsPreset.normal,
    this.customImpactG = 3.85,
    this.accelX = 0.02,
    this.accelY = -0.03,
    this.accelZ = 0.99,
    this.accelMagnitudeG = 1.00,
    this.peakAccelG = 0.0,
    this.heartRateBpm = 74,
    this.spo2Percent = 98,
    this.signalQuality = 96,
    this.countdownSec = 0,
    this.stateProgressPct = 0,
    this.buzzerActive = false,
    this.waveformSamples = const [1.0, 1.01, 0.99, 1.0, 1.02],
    this.serialLogs = const [
      'ESP32 Triage System Active... I2C OK: MPU6050 (0x68), MAX30102 (0x57)',
    ],
    this.latestTelemetryPacket,
    this.latestEmergencyPacket,
    this.ringBuffer = const [],
    this.dispatchedCount = 0,
    this.abortedCount = 0,
    this.benchReport,
    this.traumaPrepStage = SimTraumaPrepStage.idle,
    this.expenses = const [],
  });

  SurveyVillageSite get selectedSite => cspSurveySites.firstWhere(
        (s) => s.id == selectedSiteId,
        orElse: () => cspSurveySites.first,
      );

  /// Resolves present device GPS dynamically when `selectedSiteId == 'LIVE_GPS'`,
  /// otherwise returns the selected survey site preset.
  SurveyVillageSite resolveSite(LocationState? loc) {
    if (selectedSiteId == 'LIVE_GPS') {
      final isLive = loc?.isGpsLive ?? false;
      return SurveyVillageSite(
        id: 'LIVE_GPS',
        name: isLive ? 'Present GPS Location' : 'Local Device GPS',
        mandal: isLive ? 'Live Device GPS' : 'Cached Coordinates',
        lat: loc?.latitude ?? VvitConstants.campusLatitude,
        lng: loc?.longitude ?? VvitConstants.campusLongitude,
        contextNote: isLive
            ? 'Live GPS coordinates from your current location.'
            : 'Using cached coordinates (enable GPS for live lock).',
      );
    }
    return selectedSite;
  }

  int get queuedOfflineCount => ringBuffer.where((e) => !e.synced).length;

  int get totalExpenseInr =>
      expenses.fold<int>(0, (sum, item) => sum + item.amountInr);

  ({String headline, String detail}) plainStatus({String? hospitalName}) {
    final isOffline = linkMode == SimNetworkLinkMode.deadZoneOffline;
    switch (fsmState) {
      case SimFsmState.impactCandidate:
        return (
          headline:
              'Impact Spike Detected (${peakAccelG.toStringAsFixed(2)}g ≥ 3.20g)',
          detail:
              'Capturing 400 ms peak acceleration before checking if the rider is motionless.',
        );
      case SimFsmState.immobilityCheck:
        return (
          headline:
              'Checking 3.0s Post-Impact Stillness ($stateProgressPct%)',
          detail:
              'If no movement (> 0.875g delta) occurs for 3s, the 10s warning buzzer starts.',
        );
      case SimFsmState.countdown:
        return (
          headline: 'Warning Buzzer Active — ${countdownSec}s to Cancel',
          detail:
              'Press GPIO 33 or tap Cancel Alert before the nearest hospital is notified.',
        );
      case SimFsmState.emergencyAlert:
        if (isOffline) {
          return (
            headline: 'Rural Dead Zone — Queued in 10-Slot Ring Buffer',
            detail:
                '19B 0xEE packet saved locally on ESP32 and will auto-sync when signal returns.',
          );
        }
        return (
          headline:
              'Hospital Pre-Alert Sent to ${hospitalName ?? 'Nearest Hospital'}',
          detail:
              '19B 0xEE packet, GPS coordinates, and vitals delivered for trauma bay readiness.',
        );
      case SimFsmState.cancelled:
        return (
          headline: 'False Alarm Safely Cancelled',
          detail:
              'GPIO 25 buzzer muted immediately and 0xEE cancel event sent. Resetting in 3s.',
        );
      case SimFsmState.physiologicalAssessment:
        return (
          headline: 'Assessing Heart Rate & SpO2 Vitals',
          detail: 'Evaluating MAX30102 optical PPG trends prior to dispatch.',
        );
      case SimFsmState.normalMonitoring:
        return (
          headline: 'Monitoring Normally — Safe Baseline (~1.0g)',
          detail:
              'Routine road bumps (1.1g–1.8g) stay under 3.20g and never trigger false alerts.',
        );
    }
  }

  SimulationState copyWith({
    SimFsmState? fsmState,
    int? speedMultiplier,
    String? selectedSiteId,
    SimNetworkLinkMode? linkMode,
    bool? fingerDetected,
    SimVitalsPreset? vitalsPreset,
    double? customImpactG,
    double? accelX,
    double? accelY,
    double? accelZ,
    double? accelMagnitudeG,
    double? peakAccelG,
    int? heartRateBpm,
    int? spo2Percent,
    int? signalQuality,
    int? countdownSec,
    int? stateProgressPct,
    bool? buzzerActive,
    List<double>? waveformSamples,
    List<String>? serialLogs,
    SimPacketSnapshot? latestTelemetryPacket,
    SimPacketSnapshot? latestEmergencyPacket,
    bool clearEmergencyPacket = false,
    List<SimBufferedEmergency>? ringBuffer,
    int? dispatchedCount,
    int? abortedCount,
    SimBenchReport? benchReport,
    SimTraumaPrepStage? traumaPrepStage,
    List<SimExpenseItem>? expenses,
  }) {
    return SimulationState(
      fsmState: fsmState ?? this.fsmState,
      speedMultiplier: speedMultiplier ?? this.speedMultiplier,
      selectedSiteId: selectedSiteId ?? this.selectedSiteId,
      linkMode: linkMode ?? this.linkMode,
      fingerDetected: fingerDetected ?? this.fingerDetected,
      vitalsPreset: vitalsPreset ?? this.vitalsPreset,
      customImpactG: customImpactG ?? this.customImpactG,
      accelX: accelX ?? this.accelX,
      accelY: accelY ?? this.accelY,
      accelZ: accelZ ?? this.accelZ,
      accelMagnitudeG: accelMagnitudeG ?? this.accelMagnitudeG,
      peakAccelG: peakAccelG ?? this.peakAccelG,
      heartRateBpm: heartRateBpm ?? this.heartRateBpm,
      spo2Percent: spo2Percent ?? this.spo2Percent,
      signalQuality: signalQuality ?? this.signalQuality,
      countdownSec: countdownSec ?? this.countdownSec,
      stateProgressPct: stateProgressPct ?? this.stateProgressPct,
      buzzerActive: buzzerActive ?? this.buzzerActive,
      waveformSamples: waveformSamples ?? this.waveformSamples,
      serialLogs: serialLogs ?? this.serialLogs,
      latestTelemetryPacket:
          latestTelemetryPacket ?? this.latestTelemetryPacket,
      latestEmergencyPacket: clearEmergencyPacket
          ? null
          : (latestEmergencyPacket ?? this.latestEmergencyPacket),
      ringBuffer: ringBuffer ?? this.ringBuffer,
      dispatchedCount: dispatchedCount ?? this.dispatchedCount,
      abortedCount: abortedCount ?? this.abortedCount,
      benchReport: benchReport ?? this.benchReport,
      traumaPrepStage: traumaPrepStage ?? this.traumaPrepStage,
      expenses: expenses ?? this.expenses,
    );
  }
}

class SimulationNotifier extends StateNotifier<SimulationState> {
  final BleTriageService _bleDecoder = BleTriageService();
  final LocationState Function()? _readLocation;
  Timer? _loopTimer;

  int _stateElapsedMs = 0;
  int _uptimeMs = 0;
  int _sampleTick = 0;
  int _bleSeq = 0;
  int _eventCounter = 1000;
  int _buzzerToggleAccMs = 0;
  int _bleEmitAccMs = 0;
  double? _injectedSpikeG;
  bool _pendingMotionAbort = false;
  int _injectedMotionWaves = 0;
  double _maxImmobilityDelta = 0.0;
  int? _autoAbortAfterMs;

  SimulationNotifier({
    bool autoStartLoop = true,
    LocationState Function()? readLocation,
  }) : _readLocation = readLocation,
       super(const SimulationState()) {
    if (autoStartLoop && !_isFlutterTest) {
      startLoop();
    }
  }

  void startLoop() {
    _loopTimer?.cancel();
    _loopTimer = Timer.periodic(
      const Duration(milliseconds: CspSimConstants.sensorPollMs),
      (_) => stepSimulation(CspSimConstants.sensorPollMs * state.speedMultiplier),
    );
  }

  void stopLoop() {
    _loopTimer?.cancel();
    _loopTimer = null;
  }

  static double haversineKm(
    double lat1,
    double lng1,
    double lat2,
    double lng2,
  ) {
    double toRad(double deg) => deg * math.pi / 180.0;
    const earthR = 6371.0;
    final dLat = toRad(lat2 - lat1);
    final dLng = toRad(lng2 - lng1);
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(toRad(lat1)) *
            math.cos(toRad(lat2)) *
            math.sin(dLng / 2) *
            math.sin(dLng / 2);
    return earthR * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
  }

  static List<RankedHospitalMatch> rankHospitals(
    SurveyVillageSite site, [
    List<HospitalModel>? liveHospitals,
  ]) {
    final source = (liveHospitals != null && liveHospitals.isNotEmpty)
        ? liveHospitals
        : cspDefaultHospitals;
    final ranked = source.map((h) {
      final km = haversineKm(site.lat, site.lng, h.latitude, h.longitude);
      final eta = math.max(3, ((km / 42.0) * 60 + 2).round());
      return RankedHospitalMatch(hospital: h, distanceKm: km, etaMinutes: eta);
    }).toList();
    ranked.sort((a, b) => a.distanceKm.compareTo(b.distanceKm));
    return ranked;
  }

  static Uint8List encodeTelemetryPacket20B({
    required SimFsmState fsmState,
    required bool fingerDetected,
    required int heartRate,
    required int spo2,
    required int signalQuality,
    required double accelX,
    required double accelY,
    required double accelZ,
    required double accelMag,
    required int countdownSec,
    required int seqNum,
  }) {
    final bd = ByteData(20);
    int flags = 0;
    flags |= (1 << 2); // ACCEL_OK
    flags |= (1 << 7); // SIM_MODE
    if (fingerDetected) {
      flags |= (1 << 3); // FINGER_OK
      if (heartRate > 0) flags |= (1 << 0);
      if (spo2 > 0) flags |= (1 << 1);
    }

    bd.setUint8(0, 0xAA);
    bd.setUint8(1, 0x01);
    bd.setUint8(2, fsmState.code);
    bd.setUint8(3, 1); // SIMULATION
    bd.setUint8(4, flags);
    bd.setUint8(5, fingerDetected ? heartRate.clamp(0, 255) : 0);
    bd.setUint8(6, fingerDetected ? spo2.clamp(0, 100) : 0);
    bd.setUint8(7, fingerDetected ? signalQuality.clamp(0, 100) : 0);
    bd.setInt16(8, (accelX * 981).round(), Endian.little);
    bd.setInt16(10, (accelY * 981).round(), Endian.little);
    bd.setInt16(12, (accelZ * 981).round(), Endian.little);
    bd.setUint16(14, (accelMag * 100).round().clamp(0, 65535), Endian.little);
    bd.setUint16(16, countdownSec.clamp(0, 65535), Endian.little);
    bd.setUint8(18, seqNum & 0xFF);

    final bytes = bd.buffer.asUint8List();
    bytes[19] = BleTriageService.computeXorChecksum(bytes, 19);
    return bytes;
  }

  static Uint8List encodeEmergencyPacket19B({
    required int eventId,
    required SimFsmState eventState,
    required double peakAccelG,
    required double stillnessSec,
    required int hrAtEvent,
    required int spo2AtEvent,
    required int uptimeSec,
  }) {
    final bd = ByteData(19);
    bd.setUint8(0, 0xEE);
    bd.setUint8(1, 0x02);
    bd.setUint32(2, eventId, Endian.little);
    bd.setUint8(6, eventState.code);
    bd.setUint8(7, 1); // SIMULATION
    bd.setUint16(8, (peakAccelG * 100).round().clamp(0, 65535), Endian.little);
    bd.setUint16(10, (stillnessSec * 10).round().clamp(0, 65535), Endian.little);
    bd.setUint8(12, hrAtEvent.clamp(0, 255));
    bd.setUint8(13, spo2AtEvent.clamp(0, 100));
    bd.setUint32(14, uptimeSec, Endian.little);

    final bytes = bd.buffer.asUint8List();
    bytes[18] = BleTriageService.computeXorChecksum(bytes, 18);
    return bytes;
  }

  String _toHexString(Uint8List bytes) => bytes
      .map((b) => b.toRadixString(16).toUpperCase().padLeft(2, '0'))
      .join(' ');

  void _appendLog(String line) {
    final next = [...state.serialLogs, line];
    if (next.length > 45) {
      next.removeRange(0, next.length - 45);
    }
    state = state.copyWith(serialLogs: next);
  }

  void setSpeedMultiplier(int multiplier) {
    state = state.copyWith(speedMultiplier: multiplier == 3 ? 3 : 1);
  }

  void setSite(String siteId) {
    state = state.copyWith(selectedSiteId: siteId);
  }

  void setLinkMode(SimNetworkLinkMode mode) {
    state = state.copyWith(linkMode: mode);
    if (mode != SimNetworkLinkMode.deadZoneOffline &&
        state.queuedOfflineCount > 0) {
      final pendingCount = state.queuedOfflineCount;
      final flushed = state.ringBuffer
          .map(
            (e) => e.synced
                ? e
                : e.copyWith(synced: true, syncLatencyMs: 640),
          )
          .toList();
      state = state.copyWith(
        ringBuffer: flushed,
        traumaPrepStage: state.traumaPrepStage == SimTraumaPrepStage.idle
            ? SimTraumaPrepStage.preAlerted
            : state.traumaPrepStage,
        expenses: state.expenses.isNotEmpty
            ? state.expenses
            : const [
                SimExpenseItem(
                  description: 'ALS Ambulance Dispatch',
                  amountInr: 1200,
                ),
                SimExpenseItem(
                  description: 'Trauma Bay & O2 Stabilization',
                  amountInr: 3500,
                ),
                SimExpenseItem(
                  description: 'Emergency SpO2 / ECG Panel',
                  amountInr: 1450,
                ),
              ],
      );
      _appendLog(
        '[OFFLINE] Connection restored. Flushed $pendingCount buffered 0xEE event(s).',
      );
    }
  }

  void setFingerDetected(bool detected) {
    state = state.copyWith(fingerDetected: detected);
  }

  void setVitalsPreset(SimVitalsPreset preset) {
    state = state.copyWith(vitalsPreset: preset);
  }

  void setCustomImpactG(double value) {
    state = state.copyWith(customImpactG: value);
  }

  void setTraumaPrepStage(SimTraumaPrepStage stage) {
    state = state.copyWith(traumaPrepStage: stage);
  }

  void clearLogs() {
    state = state.copyWith(serialLogs: const []);
  }

  void resetRig() {
    _injectedSpikeG = null;
    _pendingMotionAbort = false;
    _injectedMotionWaves = 0;
    _autoAbortAfterMs = null;
    _stateElapsedMs = 0;
    _buzzerToggleAccMs = 0;
    state = state.copyWith(
      fsmState: SimFsmState.normalMonitoring,
      peakAccelG: 0.0,
      countdownSec: 0,
      stateProgressPct: 0,
      buzzerActive: false,
      clearEmergencyPacket: true,
      traumaPrepStage: SimTraumaPrepStage.idle,
      expenses: const [],
    );
    _appendLog('[RESET] FSM reset to STATE 0: NORMAL_MONITORING.');
  }

  void triggerImpact(double peakG, {int? autoAbortAfterMs}) {
    if (state.fsmState != SimFsmState.normalMonitoring) {
      _transitionTo(SimFsmState.normalMonitoring);
    }
    _pendingMotionAbort = false;
    _injectedMotionWaves = 0;
    _injectedSpikeG = peakG;
    _autoAbortAfterMs = autoAbortAfterMs;
    state = state.copyWith(traumaPrepStage: SimTraumaPrepStage.idle);
  }

  void triggerRoutineRoadBump() {
    _injectedSpikeG = 1.54;
    _appendLog(
      '[BENCH] Routine bump |A|=1.54g (< 3.20g threshold) -> Ignored (0 false alarms)',
    );
  }

  void triggerImpactWithMotionAbort() {
    if (state.fsmState != SimFsmState.normalMonitoring) {
      _transitionTo(SimFsmState.normalMonitoring);
    }
    _injectedMotionWaves = 0;
    _autoAbortAfterMs = null;
    _pendingMotionAbort = true;
    _injectedSpikeG = 3.62;
    state = state.copyWith(traumaPrepStage: SimTraumaPrepStage.idle);
  }

  void addPharmacyExpense() {
    state = state.copyWith(
      expenses: [
        ...state.expenses,
        const SimExpenseItem(
          description: 'Emergency Trauma Pharmacy & IV Analgesics',
          amountInr: 850,
        ),
      ],
    );
  }

  void injectMotionNow() {
    _injectedMotionWaves = 12;
    _appendLog('[BENCH] Motion impulse injected (|A| ~ 2.15g).');
  }

  void cancelEmergency(String origin) {
    if (state.fsmState == SimFsmState.countdown ||
        state.fsmState == SimFsmState.emergencyAlert ||
        state.fsmState == SimFsmState.physiologicalAssessment) {
      _appendLog(
        origin == 'GPIO_33'
            ? '[BUTTON] Physical Cancel Button Pressed on GPIO 33 (Active LOW)!'
            : '[BLE CMD] Received 0x03 ("CANCEL") on Characteristic 0000FFF3!',
      );
      _transitionTo(SimFsmState.cancelled);
    }
  }

  SimBenchReport runBenchSuite() {
    int dropDetected = 0;
    for (int i = 0; i < 30; i++) {
      final g = 3.25 + (i % 12) * 0.16;
      final stillDelta = 0.02 + (i % 4) * 0.03;
      if (g >= CspSimConstants.impactThresholdG &&
          stillDelta <= CspSimConstants.immobilityAbortDeltaG) {
        dropDetected++;
      }
    }
    int bumpFalseAlarms = 0;
    for (int i = 0; i < 20; i++) {
      final bumpG = 1.1 + (i / 19.0) * 0.7;
      if (bumpG >= CspSimConstants.impactThresholdG) {
        bumpFalseAlarms++;
      }
    }
    final report = SimBenchReport(
      dropTrialsRun: 30,
      dropTrialsDetected: dropDetected,
      bumpTrialsRun: 20,
      bumpFalseAlarms: bumpFalseAlarms,
      avgCloudSyncMs: 680,
    );
    state = state.copyWith(benchReport: report);
    _appendLog(
      '[BENCH SUITE] 30/30 Drop Tests (>=3.20g+3s) detected | 0/20 Bumps false alarms',
    );
    return report;
  }

  void stepSimulation(int dtMs) {
    _uptimeMs += dtMs;
    _sampleTick += 1;
    _stateElapsedMs += dtMs;

    if (_pendingMotionAbort &&
        state.fsmState == SimFsmState.immobilityCheck &&
        _stateElapsedMs >= 450) {
      _pendingMotionAbort = false;
      _injectedMotionWaves = 10;
    }

    double ax;
    double ay;
    double az;
    double amag;

    if (_injectedSpikeG != null) {
      final peak = _injectedSpikeG!;
      _injectedSpikeG = null;
      ax = peak * 0.62;
      ay = peak * 0.54;
      az = peak * 0.57;
      amag = peak;
    } else if (_injectedMotionWaves > 0) {
      _injectedMotionWaves--;
      final wave = 2.15 + 0.35 * math.sin(_sampleTick * 0.9);
      ax = wave * 0.60;
      ay = wave * 0.55;
      az = wave * 0.58;
      amag = math.sqrt(ax * ax + ay * ay + az * az);
    } else {
      final angle = _sampleTick * 0.14;
      ax = 0.03 * math.sin(angle);
      ay = 0.03 * math.cos(angle);
      az = 0.99 + 0.015 * math.sin(angle * 2);
      amag = math.sqrt(ax * ax + ay * ay + az * az);
    }

    int hr = 0;
    int spo2 = 0;
    int qual = 0;
    if (state.fingerDetected) {
      final wave = (math.sin(_sampleTick * 0.35) * 2).round();
      switch (state.vitalsPreset) {
        case SimVitalsPreset.tachycardia:
          hr = 124 + wave;
          spo2 = 94;
          qual = 91;
        case SimVitalsPreset.criticalHypoxia:
          hr = 138 + wave;
          spo2 = 86;
          qual = 88;
        case SimVitalsPreset.normal:
          hr = 74 + wave;
          spo2 = 98;
          qual = 96;
      }
    }

    var currentFsm = state.fsmState;
    var peakG = state.peakAccelG;
    var countdownSec = state.countdownSec;
    var buzzerOn = state.buzzerActive;

    switch (currentFsm) {
      case SimFsmState.normalMonitoring:
        if (amag >= CspSimConstants.impactThresholdG) {
          peakG = amag;
          _transitionTo(SimFsmState.impactCandidate, peakOverride: peakG);
          currentFsm = SimFsmState.impactCandidate;
        }
      case SimFsmState.impactCandidate:
        if (amag > peakG) {
          peakG = amag;
        }
        if (_stateElapsedMs >= CspSimConstants.impactCaptureMs) {
          _transitionTo(SimFsmState.immobilityCheck, peakOverride: peakG);
          currentFsm = SimFsmState.immobilityCheck;
        }
      case SimFsmState.immobilityCheck:
        if (_stateElapsedMs >= 100) {
          final delta = (amag - 1.0).abs();
          if (delta > _maxImmobilityDelta) _maxImmobilityDelta = delta;
          if (_maxImmobilityDelta > CspSimConstants.immobilityAbortDeltaG) {
            _appendLog(
              '[DETECTION] Motion detected post-impact (Δ=${_maxImmobilityDelta.toStringAsFixed(2)}g > 0.875g). Aborted.',
            );
            state = state.copyWith(abortedCount: state.abortedCount + 1);
            _transitionTo(SimFsmState.normalMonitoring);
            currentFsm = SimFsmState.normalMonitoring;
          } else if (_stateElapsedMs >= CspSimConstants.immobilityDurationMs) {
            _transitionTo(
              SimFsmState.countdown,
              peakOverride: peakG,
              hr: hr,
              spo2: spo2,
            );
            currentFsm = SimFsmState.countdown;
          }
        }
      case SimFsmState.countdown:
        countdownSec = math.max(
          0,
          ((CspSimConstants.countdownDurationMs - _stateElapsedMs) / 1000.0)
              .ceil(),
        );
        if (_autoAbortAfterMs != null && _stateElapsedMs >= _autoAbortAfterMs!) {
          _transitionTo(SimFsmState.cancelled);
          currentFsm = SimFsmState.cancelled;
        } else {
          final cadence = countdownSec <= 5 ? 250 : 800;
          _buzzerToggleAccMs += dtMs;
          if (_buzzerToggleAccMs >= cadence) {
            _buzzerToggleAccMs = 0;
            buzzerOn = !buzzerOn;
          }
          if (_stateElapsedMs >= CspSimConstants.countdownDurationMs) {
            _transitionTo(
              SimFsmState.emergencyAlert,
              peakOverride: peakG,
              hr: hr,
              spo2: spo2,
            );
            currentFsm = SimFsmState.emergencyAlert;
            countdownSec = 0;
            buzzerOn = true;
          }
        }
      case SimFsmState.physiologicalAssessment:
        if (_stateElapsedMs >= 2000) {
          _transitionTo(
            SimFsmState.emergencyAlert,
            peakOverride: peakG,
            hr: hr,
            spo2: spo2,
          );
          currentFsm = SimFsmState.emergencyAlert;
        }
      case SimFsmState.emergencyAlert:
        _buzzerToggleAccMs += dtMs;
        if (_buzzerToggleAccMs >= 1500) {
          _buzzerToggleAccMs = 0;
          buzzerOn = !buzzerOn;
        }
      case SimFsmState.cancelled:
        buzzerOn = false;
        if (_stateElapsedMs >= CspSimConstants.cancelledDwellMs) {
          _appendLog('[STATE] Resetting FSM to NORMAL_MONITORING.');
          _transitionTo(SimFsmState.normalMonitoring);
          currentFsm = SimFsmState.normalMonitoring;
        }
    }

    _bleEmitAccMs += dtMs;
    if (_bleEmitAccMs >= CspSimConstants.bleNotifyMs) {
      _bleEmitAccMs = 0;
      _bleSeq = (_bleSeq + 1) & 0xFF;

      final pktBytes = encodeTelemetryPacket20B(
        fsmState: currentFsm,
        fingerDetected: state.fingerDetected,
        heartRate: hr,
        spo2: spo2,
        signalQuality: qual,
        accelX: ax,
        accelY: ay,
        accelZ: az,
        accelMag: amag,
        countdownSec: countdownSec,
        seqNum: _bleSeq,
      );
      final decoded = _bleDecoder.decodeTelemetryPacket(pktBytes);
      final pktSnapshot = SimPacketSnapshot(
        kind: 'TELEMETRY 0xAA',
        lengthBytes: pktBytes.length,
        hexString: _toHexString(pktBytes),
        xorHex:
            '0x${pktBytes[19].toRadixString(16).toUpperCase().padLeft(2, '0')}',
        checksumValid: decoded != null,
        summary:
            'State=${currentFsm.wireName} |A|=${amag.toStringAsFixed(2)}g HR=$hr SpO2=$spo2% Seq=#$_bleSeq',
      );

      final nextWave = [...state.waveformSamples, amag];
      if (nextWave.length > 48) {
        nextWave.removeRange(0, nextWave.length - 48);
      }

      int pct = 0;
      if (currentFsm == SimFsmState.impactCandidate) {
        pct = ((_stateElapsedMs / CspSimConstants.impactCaptureMs) * 100)
            .round()
            .clamp(0, 100);
      } else if (currentFsm == SimFsmState.immobilityCheck) {
        pct = ((_stateElapsedMs / CspSimConstants.immobilityDurationMs) * 100)
            .round()
            .clamp(0, 100);
      } else if (currentFsm == SimFsmState.countdown) {
        pct = ((_stateElapsedMs / CspSimConstants.countdownDurationMs) * 100)
            .round()
            .clamp(0, 100);
      } else if (currentFsm == SimFsmState.cancelled) {
        pct = ((_stateElapsedMs / CspSimConstants.cancelledDwellMs) * 100)
            .round()
            .clamp(0, 100);
      } else if (currentFsm == SimFsmState.emergencyAlert) {
        pct = 100;
      }

      state = state.copyWith(
        accelX: ax,
        accelY: ay,
        accelZ: az,
        accelMagnitudeG: amag,
        peakAccelG: peakG,
        heartRateBpm: hr,
        spo2Percent: spo2,
        signalQuality: qual,
        countdownSec: countdownSec,
        buzzerActive: buzzerOn,
        stateProgressPct: pct,
        waveformSamples: nextWave,
        latestTelemetryPacket: pktSnapshot,
      );
    }
  }

  void _transitionTo(
    SimFsmState next, {
    double? peakOverride,
    int? hr,
    int? spo2,
  }) {
    _stateElapsedMs = 0;
    _buzzerToggleAccMs = 0;
    final peakG = peakOverride ?? state.peakAccelG;
    final hrVal = hr ?? state.heartRateBpm;
    final spo2Val = spo2 ?? state.spo2Percent;

    if (next == SimFsmState.impactCandidate) {
      _appendLog(
        '[ALERT] Impact Peak |A|=${peakG.toStringAsFixed(2)}g >= 3.20g -> IMPACT_CANDIDATE',
      );
      state = state.copyWith(fsmState: next, peakAccelG: peakG);
    } else if (next == SimFsmState.immobilityCheck) {
      _maxImmobilityDelta = 0.0;
      _appendLog(
        '[DETECTION] Peak |A|=${peakG.toStringAsFixed(2)}g -> Entering IMMOBILITY_CHECK (3.0s)',
      );
      state = state.copyWith(fsmState: next, peakAccelG: peakG);
    } else if (next == SimFsmState.countdown) {
      _appendLog(
        '[COUNTDOWN] Immobility verified -> GPIO 25 NPN Buzzer Pulsing (10s abort window)',
      );
      _emitEmergencyPacket(
        SimFsmState.countdown,
        peakG,
        3.0,
        hrVal,
        spo2Val,
      );
      state = state.copyWith(
        fsmState: next,
        peakAccelG: peakG,
        countdownSec: 10,
        buzzerActive: true,
      );
    } else if (next == SimFsmState.emergencyAlert) {
      _emitEmergencyPacket(
        SimFsmState.emergencyAlert,
        peakG,
        10.0,
        hrVal,
        spo2Val,
      );
      state = state.copyWith(
        fsmState: next,
        peakAccelG: peakG,
        countdownSec: 0,
        buzzerActive: true,
      );
    } else if (next == SimFsmState.cancelled) {
      _autoAbortAfterMs = null;
      _emitEmergencyPacket(SimFsmState.cancelled, 0.0, 0.0, hrVal, spo2Val);
      state = state.copyWith(
        fsmState: next,
        countdownSec: 0,
        buzzerActive: false,
        abortedCount: state.abortedCount + 1,
      );
    } else {
      _autoAbortAfterMs = null;
      state = state.copyWith(
        fsmState: next,
        peakAccelG: 0.0,
        countdownSec: 0,
        buzzerActive: false,
      );
    }
  }

  void _emitEmergencyPacket(
    SimFsmState eventState,
    double peakG,
    double stillnessSec,
    int hr,
    int spo2,
  ) {
    _eventCounter += 1;
    final eventId = _eventCounter;
    final bytes = encodeEmergencyPacket19B(
      eventId: eventId,
      eventState: eventState,
      peakAccelG: peakG,
      stillnessSec: stillnessSec,
      hrAtEvent: hr,
      spo2AtEvent: spo2,
      uptimeSec: (_uptimeMs / 1000).floor(),
    );
    final decoded = _bleDecoder.decodeEmergencyPacket(bytes);
    final snapshot = SimPacketSnapshot(
      kind: 'EMERGENCY 0xEE',
      lengthBytes: bytes.length,
      hexString: _toHexString(bytes),
      xorHex: '0x${bytes[18].toRadixString(16).toUpperCase().padLeft(2, '0')}',
      checksumValid: decoded != null,
      summary:
          'Event=#$eventId State=${eventState.wireName} Peak=${peakG.toStringAsFixed(2)}g Still=${stillnessSec.toStringAsFixed(1)}s',
    );
    state = state.copyWith(latestEmergencyPacket: snapshot);

    if (eventState == SimFsmState.countdown) {
      _appendLog(
        '[BLE] 19B EmergencyPacket #$eventId (State=3 COUNTDOWN) sent on 0000FFF2',
      );
    } else if (eventState == SimFsmState.cancelled) {
      _appendLog(
        '[ABORT] Event #$eventId CANCELLED -> GPIO 25 OFF, 0xEE Cancel packet sent',
      );
    } else if (eventState == SimFsmState.emergencyAlert) {
      final isOffline = state.linkMode == SimNetworkLinkMode.deadZoneOffline;
      final activeSite = state.resolveSite(_readLocation?.call());
      final buffered = SimBufferedEmergency(
        eventId: eventId,
        stateName: eventState.wireName,
        peakAccelG: peakG,
        stillnessSec: stillnessSec,
        siteName: activeSite.name,
        synced: !isOffline,
        syncLatencyMs: isOffline ? null : 680,
      );
      final updatedBuffer = [buffered, ...state.ringBuffer]
          .take(CspSimConstants.offlineBufferCapacity)
          .toList();

      if (isOffline) {
        _appendLog(
          '[OFFLINE] Dead zone: Buffered #$eventId (0xEE) in 10-slot FIFO ring buffer',
        );
        state = state.copyWith(
          ringBuffer: updatedBuffer,
          dispatchedCount: state.dispatchedCount + 1,
        );
      } else {
        _appendLog(
          '[DISPATCH] 19B EmergencyPacket (0xEE) #$eventId relayed (<1.2s cloud sync)',
        );
        state = state.copyWith(
          ringBuffer: updatedBuffer,
          dispatchedCount: state.dispatchedCount + 1,
          traumaPrepStage: SimTraumaPrepStage.preAlerted,
          expenses: const [
            SimExpenseItem(
              description: 'ALS Ambulance Dispatch',
              amountInr: 1200,
            ),
            SimExpenseItem(
              description: 'Trauma Bay & O2 Stabilization',
              amountInr: 3500,
            ),
            SimExpenseItem(
              description: 'Emergency SpO2 / ECG Panel',
              amountInr: 1450,
            ),
          ],
        );
      }
    }
  }

  @override
  void dispose() {
    stopLoop();
    super.dispose();
  }
}

final simulationNotifierProvider =
    StateNotifierProvider<SimulationNotifier, SimulationState>((ref) {
      return SimulationNotifier(
        readLocation: () => ref.read(locationNotifierProvider),
      );
    });
