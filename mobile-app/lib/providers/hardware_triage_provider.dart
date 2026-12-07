import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../services/ble_service.dart';
import 'auth_provider.dart';
import 'connectivity_provider.dart';
import 'emergency_provider.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');

class PairedHardwareDevice {
  final String deviceIdentifier;
  final String name;
  final String status;
  final bool bridgeConnected;
  final DateTime? lastSeenAt;
  final DateTime? lastTelemetryAt;

  PairedHardwareDevice({
    required this.deviceIdentifier,
    required this.name,
    required this.status,
    this.bridgeConnected = false,
    this.lastSeenAt,
    this.lastTelemetryAt,
  });

  factory PairedHardwareDevice.fromJson(Map<String, dynamic> json) {
    return PairedHardwareDevice(
      deviceIdentifier:
          (json['deviceIdentifier'] ?? json['identifier'] ?? '').toString(),
      name: (json['hardwareModel'] ??
              json['deviceName'] ??
              json['name'] ??
              'ESP32 Triage Unit')
          .toString(),
      status: (json['pairingStatus'] ?? json['status'] ?? 'PAIRED').toString(),
      bridgeConnected: json['bridgeConnected'] == true,
      lastSeenAt: json['lastSyncedAt'] != null
          ? DateTime.tryParse(json['lastSyncedAt'].toString())
          : (json['lastSeenAt'] != null
                ? DateTime.tryParse(json['lastSeenAt'].toString())
                : null),
      lastTelemetryAt: json['lastTelemetryAt'] != null
          ? DateTime.tryParse(json['lastTelemetryAt'].toString())
          : null,
    );
  }
}

/// In-memory holding record for a hardware emergency packet (`0xEE`) when
/// internet/backend failed so critical hardware alerts are never silently dropped.
class PendingHardwareEmergency {
  final String idempotencyKey;
  final String deviceIdentifier;
  final String reason;
  final double peakAccelG;
  final int stillnessSec;
  final int uptimeSec;
  final DateTime receivedAt;
  final Map<String, dynamic> detectionEvent;

  const PendingHardwareEmergency({
    required this.idempotencyKey,
    required this.deviceIdentifier,
    required this.reason,
    required this.peakAccelG,
    required this.stillnessSec,
    required this.uptimeSec,
    required this.receivedAt,
    required this.detectionEvent,
  });
}

class HardwareTriageState {
  final bool isConnected; // Active local BLE GATT connection
  final BleConnectionLifecycle bleLifecycle;
  final BluetoothAdapterState adapterState;
  final bool hasServerTelemetry; // Confirmed cloud telemetry from Neon
  final bool isTelemetryStale;
  final String deviceName;
  final String deviceIdentifier;
  final String operatingState;
  final bool isSimulationMode;
  final bool isBleScanning;
  final bool isLoadingDevices;
  final String pairingStatus; // NOT_PAIRED, PAIRED, CLAIMING
  final String? pairingChallenge; // Spring Boot challengeCode
  final String? claimSecret; // Spring Boot one-time claimSecret
  final String? provisionedToken;
  final List<ScanResult> discoveredDevices;
  final List<PairedHardwareDevice> registeredDevices;
  final List<PendingHardwareEmergency> pendingUnconfirmedEvents;

  // Sensor metrics remain strictly null until real BLE or server telemetry arrives.
  final int? heartRateBpm;
  final int? spo2Percent;
  final int? signalQuality;
  final double? accelX;
  final double? accelY;
  final double? accelZ;
  final double? accelMagnitudeG;
  final bool mpu6050Ready;
  final bool max30102Ready;
  final bool fingerDetected;
  final bool buzzerActive;
  final int? firmwareCountdownSec;
  final int invalidPacketCount;
  final DateTime? lastTelemetryAt;
  final DateTime? lastCloudSyncAt;
  final String lastTelemetryLog;
  final String? errorMessage;

  const HardwareTriageState({
    this.isConnected = false,
    this.bleLifecycle = BleConnectionLifecycle.disconnected,
    this.adapterState = BluetoothAdapterState.unknown,
    this.hasServerTelemetry = false,
    this.isTelemetryStale = false,
    this.deviceName = 'ESP32 Hardware Triage',
    this.deviceIdentifier = '',
    this.operatingState = 'DISCONNECTED',
    this.isSimulationMode = false,
    this.isBleScanning = false,
    this.isLoadingDevices = false,
    this.pairingStatus = 'NOT_PAIRED',
    this.pairingChallenge,
    this.claimSecret,
    this.provisionedToken,
    this.discoveredDevices = const [],
    this.registeredDevices = const [],
    this.pendingUnconfirmedEvents = const [],
    this.heartRateBpm,
    this.spo2Percent,
    this.signalQuality,
    this.accelX,
    this.accelY,
    this.accelZ,
    this.accelMagnitudeG,
    this.mpu6050Ready = false,
    this.max30102Ready = false,
    this.fingerDetected = false,
    this.buzzerActive = false,
    this.firmwareCountdownSec,
    this.invalidPacketCount = 0,
    this.lastTelemetryAt,
    this.lastCloudSyncAt,
    this.lastTelemetryLog = 'No BLE device connected or paired.',
    this.errorMessage,
  });

  bool get hasLiveVitals =>
      heartRateBpm != null || spo2Percent != null || accelMagnitudeG != null;

  HardwareTriageState copyWith({
    bool? isConnected,
    BleConnectionLifecycle? bleLifecycle,
    BluetoothAdapterState? adapterState,
    bool? hasServerTelemetry,
    bool? isTelemetryStale,
    String? deviceName,
    String? deviceIdentifier,
    String? operatingState,
    bool? isSimulationMode,
    bool? isBleScanning,
    bool? isLoadingDevices,
    String? pairingStatus,
    String? pairingChallenge,
    String? claimSecret,
    String? provisionedToken,
    List<ScanResult>? discoveredDevices,
    List<PairedHardwareDevice>? registeredDevices,
    List<PendingHardwareEmergency>? pendingUnconfirmedEvents,
    int? heartRateBpm,
    int? spo2Percent,
    int? signalQuality,
    double? accelX,
    double? accelY,
    double? accelZ,
    double? accelMagnitudeG,
    bool clearVitalsOnly = false,
    bool clearTelemetry = false,
    bool? mpu6050Ready,
    bool? max30102Ready,
    bool? fingerDetected,
    bool? buzzerActive,
    int? firmwareCountdownSec,
    int? invalidPacketCount,
    DateTime? lastTelemetryAt,
    DateTime? lastCloudSyncAt,
    String? lastTelemetryLog,
    String? errorMessage,
  }) {
    final clearAll = clearTelemetry;
    return HardwareTriageState(
      isConnected: isConnected ?? this.isConnected,
      bleLifecycle: bleLifecycle ?? this.bleLifecycle,
      adapterState: adapterState ?? this.adapterState,
      hasServerTelemetry:
          clearAll ? false : (hasServerTelemetry ?? this.hasServerTelemetry),
      isTelemetryStale:
          clearAll ? false : (isTelemetryStale ?? this.isTelemetryStale),
      deviceName: deviceName ?? this.deviceName,
      deviceIdentifier: deviceIdentifier ?? this.deviceIdentifier,
      operatingState: operatingState ?? this.operatingState,
      isSimulationMode: isSimulationMode ?? this.isSimulationMode,
      isBleScanning: isBleScanning ?? this.isBleScanning,
      isLoadingDevices: isLoadingDevices ?? this.isLoadingDevices,
      pairingStatus: pairingStatus ?? this.pairingStatus,
      pairingChallenge: pairingChallenge ?? this.pairingChallenge,
      claimSecret: claimSecret ?? this.claimSecret,
      provisionedToken: provisionedToken ?? this.provisionedToken,
      discoveredDevices: discoveredDevices ?? this.discoveredDevices,
      registeredDevices: registeredDevices ?? this.registeredDevices,
      pendingUnconfirmedEvents:
          pendingUnconfirmedEvents ?? this.pendingUnconfirmedEvents,
      heartRateBpm: (clearAll || clearVitalsOnly)
          ? null
          : (heartRateBpm ?? this.heartRateBpm),
      spo2Percent: (clearAll || clearVitalsOnly)
          ? null
          : (spo2Percent ?? this.spo2Percent),
      signalQuality: (clearAll || clearVitalsOnly)
          ? null
          : (signalQuality ?? this.signalQuality),
      accelX: clearAll ? null : (accelX ?? this.accelX),
      accelY: clearAll ? null : (accelY ?? this.accelY),
      accelZ: clearAll ? null : (accelZ ?? this.accelZ),
      accelMagnitudeG:
          clearAll ? null : (accelMagnitudeG ?? this.accelMagnitudeG),
      mpu6050Ready: clearAll ? false : (mpu6050Ready ?? this.mpu6050Ready),
      max30102Ready: clearAll ? false : (max30102Ready ?? this.max30102Ready),
      fingerDetected:
          clearAll ? false : (fingerDetected ?? this.fingerDetected),
      buzzerActive: clearAll ? false : (buzzerActive ?? this.buzzerActive),
      firmwareCountdownSec:
          clearAll ? null : (firmwareCountdownSec ?? this.firmwareCountdownSec),
      invalidPacketCount: invalidPacketCount ?? this.invalidPacketCount,
      lastTelemetryAt:
          clearAll ? null : (lastTelemetryAt ?? this.lastTelemetryAt),
      lastCloudSyncAt:
          clearAll ? null : (lastCloudSyncAt ?? this.lastCloudSyncAt),
      lastTelemetryLog: lastTelemetryLog ?? this.lastTelemetryLog,
      errorMessage: errorMessage,
    );
  }
}

class HardwareTriageNotifier extends StateNotifier<HardwareTriageState> {
  final Ref ref;
  final BleTriageService bleService = BleTriageService();
  StreamSubscription? _bleTelemetrySub;
  StreamSubscription? _bleEmergencySub;
  StreamSubscription? _bleScanSub;
  StreamSubscription? _bleStatusSub;
  StreamSubscription? _bleLifecycleSub;
  StreamSubscription? _adapterStateSub;
  Timer? _stalenessTimer;

  DateTime? _lastCloudRelayAt;
  String? _lastRelayedState;
  final Set<String> _handledEventKeys = {};

  HardwareTriageNotifier(this.ref) : super(const HardwareTriageState()) {
    if (!_isFlutterTest) {
      _initBleListeners();
      _startStalenessMonitor();
      loadRegisteredDevices();

      ref.listen<BackendHealthState>(backendHealthProvider, (prev, next) {
        if ((prev == null || !prev.isBackendReachable) &&
            next.isBackendReachable &&
            state.pendingUnconfirmedEvents.isNotEmpty) {
          retryPendingHardwareEmergencies();
        }
      });
    }
  }

  void _startStalenessMonitor() {
    _stalenessTimer?.cancel();
    _stalenessTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      final last = state.lastTelemetryAt;
      if (last == null) return;
      final stale = DateTime.now().difference(last).inSeconds > 15;
      if (stale != state.isTelemetryStale) {
        state = state.copyWith(isTelemetryStale: stale);
      }
    });
  }

  void _initBleListeners() {
    _adapterStateSub = bleService.adapterStateStream.listen((adapter) {
      state = state.copyWith(adapterState: adapter);
    });

    _bleLifecycleSub = bleService.lifecycleStream.listen((lifecycle) {
      final connected = lifecycle == BleConnectionLifecycle.connected;
      final wasConnected = state.isConnected;
      state = state.copyWith(
        bleLifecycle: lifecycle,
        isConnected: connected,
        isBleScanning: lifecycle == BleConnectionLifecycle.scanning,
        operatingState: !connected && state.registeredDevices.isNotEmpty
            ? 'PAIRED_OFFLINE'
            : (!connected ? 'DISCONNECTED' : state.operatingState),
        clearTelemetry: wasConnected && !connected,
      );

      if (wasConnected && !connected && state.deviceIdentifier.isNotEmpty) {
        _reportBridgeStatus(false, operatingState: 'DISCONNECTED');
      }
    });

    _bleTelemetrySub = bleService.telemetryStream.listen((t) {
      final now = t.receivedAt;
      final bool hrValid = t.isHrValid;
      final bool spo2Valid = t.isSpo2Valid;
      final bool mpuValid = t.isMpuAvailable;
      final bool finger = t.isFingerDetected;

      state = state.copyWith(
        isConnected: true,
        bleLifecycle: BleConnectionLifecycle.connected,
        isTelemetryStale: false,
        isSimulationMode: t.isSimulationMode,
        heartRateBpm: hrValid ? t.heartRate : null,
        spo2Percent: spo2Valid ? t.spo2 : null,
        signalQuality: t.isMax30102Available ? t.signalQuality : null,
        clearVitalsOnly: !hrValid && !spo2Valid,
        accelX: mpuValid ? t.accelX : null,
        accelY: mpuValid ? t.accelY : null,
        accelZ: mpuValid ? t.accelZ : null,
        accelMagnitudeG: mpuValid ? t.accelMagnitude : null,
        mpu6050Ready: mpuValid,
        max30102Ready: t.isMax30102Available,
        fingerDetected: finger,
        buzzerActive: t.isBuzzerActive,
        firmwareCountdownSec: t.countdownSec > 0 ? t.countdownSec : null,
        invalidPacketCount: bleService.invalidPacketCount,
        operatingState: t.stateName,
        lastTelemetryAt: now,
        lastTelemetryLog:
            'BLE #${t.seqNum} · ${t.stateName}'
            '${mpuValid ? ' · |A|=${t.accelMagnitude.toStringAsFixed(2)}G' : ' · MPU N/A'}'
            '${hrValid ? ' · HR=${t.heartRate}' : (finger ? ' · Acquiring HR' : ' · No Finger')}'
            '${spo2Valid ? ' · SpO2=${t.spo2}%' : ''}',
        errorMessage: null,
      );

      final targetDevId = state.deviceIdentifier.isNotEmpty
          ? state.deviceIdentifier
          : BleTriageService.expectedDeviceName;

      final stateChanged = _lastRelayedState != t.stateName;
      final elapsedMs = _lastCloudRelayAt == null
          ? 9999
          : now.difference(_lastCloudRelayAt!).inMilliseconds;

      if (stateChanged || elapsedMs >= 2000) {
        _lastCloudRelayAt = now;
        _lastRelayedState = t.stateName;
        _relayTelemetryToBackend(t.toJson(targetDevId));
      }
    });

    _bleEmergencySub = bleService.emergencyStream.listen((event) {
      _handleIncomingHardwareEmergency(event);
    });

    _bleScanSub = bleService.scanResults.listen((results) {
      state = state.copyWith(discoveredDevices: results);
    });

    _bleStatusSub = bleService.statusStream.listen((msg) {
      state = state.copyWith(
        invalidPacketCount: bleService.invalidPacketCount,
        lastTelemetryLog: msg,
      );
    });
  }

  Future<void> _handleIncomingHardwareEmergency(
    DecodedEmergencyEvent event,
  ) async {
    final targetDevId = state.deviceIdentifier.isNotEmpty
        ? state.deviceIdentifier
        : BleTriageService.expectedDeviceName;

    final dedupKey = '$targetDevId-${event.eventId}-${event.eventState}';
    if (_handledEventKeys.contains(dedupKey)) return;
    _handledEventKeys.add(dedupKey);

    final eventTime = event.receivedAt;
    final eventJson = jsonEncode({
      'eventId': event.eventId,
      'eventState': event.eventStateName,
      'operatingMode': event.operatingMode == 0 ? 'REAL' : 'SIMULATION',
      'peakAccelG': event.peakAccelG,
      'stillnessSec': event.stillnessSec,
      'hrAtEvent': event.hrAtEvent,
      'spo2AtEvent': event.spo2AtEvent,
      'uptimeSec': event.timestampSec,
    });

    final detectionEvent = {
      'eventType': 'ESP32_TRAUMA_${event.eventStateName}',
      'accelerationMagnitude': event.peakAccelG,
      'postImpactInactivitySec': event.stillnessSec.round(),
      'rawTelemetryJson': eventJson,
      'deviceUptimeSeconds': event.timestampSec,
      'mobileReceivedAt': eventTime.toIso8601String(),
    };

    if (event.eventState == 6) {
      // Physical Cancel Button (GPIO 33) or Firmware Cancelled State
      state = state.copyWith(
        operatingState: 'CANCELLED',
        buzzerActive: false,
        firmwareCountdownSec: null,
        lastTelemetryAt: eventTime,
        lastTelemetryLog:
            'Hardware Event #${event.eventId} CANCELLED on physical device.',
      );
      await ref.read(emergencyNotifierProvider.notifier).cancelEmergency();
      return;
    }

    if (event.eventState == 3) {
      // COUNTDOWN state synced from ESP32 firmware (GPIO 25 buzzer alarming)
      state = state.copyWith(
        heartRateBpm: event.hrAtEvent > 0 ? event.hrAtEvent : state.heartRateBpm,
        spo2Percent: event.spo2AtEvent > 0 ? event.spo2AtEvent : state.spo2Percent,
        operatingState: 'COUNTDOWN',
        buzzerActive: true,
        lastTelemetryAt: eventTime,
        lastTelemetryLog:
            'ESP32 COUNTDOWN #${event.eventId}: Impact ${event.peakAccelG.toStringAsFixed(2)}G. Cancel on GPIO 33 or phone within 10s.',
      );

      ref.read(emergencyNotifierProvider.notifier).startEmergencyCountdown(
            source: 'ESP32_HARDWARE',
            category: 'ROAD_ACCIDENT',
            reason:
                'ESP32 Trauma Impact (${event.peakAccelG.toStringAsFixed(1)}G) + stillness detected.',
            seconds: 10,
            idempotencyKey: 'esp32-$targetDevId-evt-${event.eventId}',
            deviceIdentifier: targetDevId,
            detectionEvent: detectionEvent,
          );
      return;
    }

    if (event.eventState == 5) {
      // CONFIRMED EMERGENCY_ALERT from ESP32 countdown expiry
      final reason =
          'Confirmed ESP32 Impact (${event.peakAccelG.toStringAsFixed(1)}G, stillness ${event.stillnessSec.toStringAsFixed(1)}s)';
      final idemKey = 'esp32-$targetDevId-alert-${event.eventId}';

      state = state.copyWith(
        heartRateBpm: event.hrAtEvent > 0 ? event.hrAtEvent : state.heartRateBpm,
        spo2Percent: event.spo2AtEvent > 0 ? event.spo2AtEvent : state.spo2Percent,
        operatingState: 'EMERGENCY_ALERT',
        buzzerActive: true,
        lastTelemetryAt: eventTime,
        lastTelemetryLog: 'HARDWARE EMERGENCY CONFIRMED #${event.eventId}',
      );

      final confirmed = await ref
          .read(emergencyNotifierProvider.notifier)
          .confirmAndDispatchEmergency(
            source: 'ESP32_HARDWARE',
            category: 'ROAD_ACCIDENT',
            reason: reason,
            idempotencyKey: idemKey,
            deviceIdentifier: targetDevId,
            detectionEvent: detectionEvent,
          );

      if (!confirmed) {
        final pendingItem = PendingHardwareEmergency(
          idempotencyKey: idemKey,
          deviceIdentifier: targetDevId,
          reason: reason,
          peakAccelG: event.peakAccelG,
          stillnessSec: event.stillnessSec.round(),
          uptimeSec: event.timestampSec,
          receivedAt: eventTime,
          detectionEvent: detectionEvent,
        );
        state = state.copyWith(
          pendingUnconfirmedEvents: [
            pendingItem,
            ...state.pendingUnconfirmedEvents,
          ],
          errorMessage:
              'Hardware trauma alert received via BLE, but Spring Boot registration could not be confirmed yet (check internet/server).',
        );
      }
    }
  }

  Future<void> retryPendingHardwareEmergencies() async {
    if (state.pendingUnconfirmedEvents.isEmpty) return;

    final remaining = <PendingHardwareEmergency>[];
    for (final evt in state.pendingUnconfirmedEvents) {
      final ok = await ref
          .read(emergencyNotifierProvider.notifier)
          .confirmAndDispatchEmergency(
            source: 'ESP32_HARDWARE',
            category: 'ROAD_ACCIDENT',
            reason: evt.reason,
            idempotencyKey: evt.idempotencyKey,
            deviceIdentifier: evt.deviceIdentifier,
            detectionEvent: evt.detectionEvent,
          );
      if (!ok) {
        remaining.add(evt);
      }
    }

    state = state.copyWith(
      pendingUnconfirmedEvents: remaining,
      errorMessage: remaining.isEmpty
          ? null
          : 'Still awaiting server confirmation for ${remaining.length} hardware emergency event(s).',
    );
  }

  Future<void> _reportBridgeStatus(
    bool bridgeConnected, {
    String? operatingState,
  }) async {
    final targetDevId = state.deviceIdentifier;
    if (targetDevId.isEmpty) return;
    try {
      final apiClient = ref.read(apiClientProvider);
      await apiClient.dio.post(
        ApiEndpoints.deviceBridgeStatus(targetDevId),
        data: {
          'bridgeConnected': bridgeConnected,
          'operatingState':
              operatingState ?? (bridgeConnected ? 'BLE_CONNECTED' : 'DISCONNECTED'),
          'transportSource': 'BLE_BRIDGE',
        },
      );
    } catch (_) {
      // Handled transparently via connectivity banners
    }
  }

  Future<void> _relayTelemetryToBackend(Map<String, dynamic> payload) async {
    try {
      final apiClient = ref.read(apiClientProvider);
      final resp = await apiClient.dio.post(
        ApiEndpoints.deviceTelemetry,
        data: payload,
      );
      if (resp.statusCode == 200 || resp.statusCode == 201) {
        state = state.copyWith(lastCloudSyncAt: DateTime.now());
      }
    } catch (_) {
      state = state.copyWith(
        lastTelemetryLog:
            'BLE live, waiting on internet/server to sync telemetry.',
      );
    }
  }

  Future<void> loadRegisteredDevices() async {
    final auth = ref.read(authNotifierProvider);
    if (auth.status != AuthStatus.authenticated) return;

    state = state.copyWith(isLoadingDevices: true, errorMessage: null);
    try {
      final apiClient = ref.read(apiClientProvider);
      final resp = await apiClient.dio.get(ApiEndpoints.devices);
      final devices = resp.data is List
          ? (resp.data as List)
                .map(
                  (d) => PairedHardwareDevice.fromJson(
                    Map<String, dynamic>.from(d),
                  ),
                )
                .toList()
          : const <PairedHardwareDevice>[];

      if (devices.isNotEmpty) {
        final primary = devices.firstWhere(
          (d) => d.deviceIdentifier == BleTriageService.expectedDeviceName,
          orElse: () => devices.first,
        );
        state = state.copyWith(
          isLoadingDevices: false,
          registeredDevices: devices,
          deviceIdentifier: primary.deviceIdentifier,
          deviceName: primary.name,
          pairingStatus: 'PAIRED',
          operatingState:
              state.isConnected ? state.operatingState : 'PAIRED_OFFLINE',
          lastTelemetryLog:
              'Paired node ${primary.deviceIdentifier} synced with Neon PostgreSQL.',
        );
        await fetchLatestHardwareTelemetry(primary.deviceIdentifier);
      } else {
        state = state.copyWith(
          isLoadingDevices: false,
          registeredDevices: const [],
          pairingStatus: 'NOT_PAIRED',
          operatingState:
              state.isConnected ? state.operatingState : 'DISCONNECTED',
          lastTelemetryLog: 'No ESP32 device claimed for this account.',
        );
      }
    } catch (e) {
      state = state.copyWith(
        isLoadingDevices: false,
        errorMessage: ApiClient.formatError(e),
      );
    }
  }

  Future<void> fetchLatestHardwareTelemetry([String? deviceIdOverride]) async {
    final id = deviceIdOverride ?? state.deviceIdentifier;
    if (id.isEmpty || state.isConnected) return;

    try {
      final apiClient = ref.read(apiClientProvider);
      final res = await apiClient.dio.get(
        ApiEndpoints.deviceTelemetryLatest(id),
      );
      if (res.statusCode == 200 && res.data is Map) {
        final d = Map<String, dynamic>.from(res.data);
        final createdAt = d['createdAt'] != null
            ? DateTime.tryParse(d['createdAt'].toString())
            : null;
        final isStale = createdAt == null
            ? true
            : DateTime.now().difference(createdAt).inSeconds > 20;

        final int? hr = (d['heartRate'] as num?)?.toInt();
        final int? spo2 = (d['spo2'] as num?)?.toInt();
        final double? accel = (d['accelMagnitude'] as num?)?.toDouble();

        state = state.copyWith(
          hasServerTelemetry: !isStale && d['bridgeConnected'] != false,
          isTelemetryStale: isStale,
          heartRateBpm: !isStale && hr != null && hr > 0 ? hr : null,
          spo2Percent: !isStale && spo2 != null && spo2 > 0 ? spo2 : null,
          accelMagnitudeG: !isStale ? accel : null,
          mpu6050Ready: !isStale && d['mpu6050Available'] == true,
          max30102Ready: !isStale && d['max30102Available'] == true,
          fingerDetected: !isStale && d['fingerDetected'] == true,
          buzzerActive: !isStale && d['buzzerActive'] == true,
          operatingState:
              (d['deviceState'] ?? 'DISCONNECTED').toString(),
          lastTelemetryAt: createdAt,
          lastCloudSyncAt: createdAt,
          errorMessage: null,
        );
      }
    } catch (_) {}
  }

  Future<void> startScan() async {
    state = state.copyWith(errorMessage: null);
    await bleService.startScan();
  }

  Future<void> stopScan() async {
    await bleService.stopScan();
  }

  Future<bool> connectToBleDevice(BluetoothDevice device) async {
    final label = device.platformName.isNotEmpty
        ? device.platformName
        : device.remoteId.str;
    final success = await bleService.connectToDevice(device);
    if (success) {
      final devId = device.platformName.isNotEmpty
          ? device.platformName
          : (state.deviceIdentifier.isNotEmpty
                ? state.deviceIdentifier
                : BleTriageService.expectedDeviceName);
      state = state.copyWith(
        isConnected: true,
        bleLifecycle: BleConnectionLifecycle.connected,
        deviceName: label,
        deviceIdentifier: state.deviceIdentifier.isEmpty ? devId : null,
        operatingState: 'BLE_CONNECTED',
        lastTelemetryLog: 'Connected via Bluetooth LE to $label',
      );
      await _reportBridgeStatus(true, operatingState: 'BLE_CONNECTED');
    }
    return success;
  }

  Future<void> disconnectBle() async {
    await _reportBridgeStatus(false, operatingState: 'DISCONNECTED');
    await bleService.disconnect();
    state = state.copyWith(
      isConnected: false,
      bleLifecycle: BleConnectionLifecycle.disconnected,
      clearTelemetry: true,
      operatingState:
          state.registeredDevices.isNotEmpty ? 'PAIRED_OFFLINE' : 'DISCONNECTED',
      lastTelemetryLog: 'Bluetooth hardware disconnected.',
    );
  }

  /// Calls Spring Boot `POST /api/v1/devices/pairing-challenge?deviceType=ESP32_TRIAGE`
  /// and stores returned `challengeCode` + `claimSecret`.
  Future<String?> requestPairingChallenge(String deviceIdentifier) async {
    state = state.copyWith(errorMessage: null);
    try {
      final apiClient = ref.read(apiClientProvider);
      final res = await apiClient.dio.post(
        ApiEndpoints.devicePairingChallenge,
        queryParameters: {'deviceType': 'ESP32_TRIAGE'},
      );
      if ((res.statusCode == 200 || res.statusCode == 201) && res.data is Map) {
        final data = Map<String, dynamic>.from(res.data);
        final code = data['challengeCode']?.toString();
        final secret = data['claimSecret']?.toString();
        state = state.copyWith(
          deviceIdentifier: deviceIdentifier.trim(),
          pairingChallenge: code,
          claimSecret: secret,
        );
        return code;
      }
    } catch (e) {
      state = state.copyWith(errorMessage: ApiClient.formatError(e));
    }
    return null;
  }

  /// Calls Spring Boot `POST /api/v1/devices/claim` with canonical field names
  /// `challengeCode`, `claimSecret`, `deviceIdentifier`, `deviceType`.
  Future<String?> claimDevice({
    required String deviceIdentifier,
    required String challengeCode,
    required String claimSecret,
  }) async {
    state = state.copyWith(pairingStatus: 'CLAIMING', errorMessage: null);
    try {
      final apiClient = ref.read(apiClientProvider);
      final res = await apiClient.dio.post(
        ApiEndpoints.deviceClaim,
        data: {
          'deviceIdentifier': deviceIdentifier.trim(),
          'challengeCode': challengeCode.trim(),
          'claimSecret': claimSecret.trim(),
          'deviceType': 'ESP32_TRIAGE',
        },
      );
      if ((res.statusCode == 200 || res.statusCode == 201) && res.data is Map) {
        final data = Map<String, dynamic>.from(res.data);
        final token = (data['rawDeviceToken'] ?? data['token'])?.toString();
        state = state.copyWith(
          deviceIdentifier: deviceIdentifier.trim(),
          pairingStatus: 'PAIRED',
          provisionedToken: token,
          lastTelemetryLog:
              'Device $deviceIdentifier claimed on Neon PostgreSQL.',
        );

        if (token != null && bleService.isConnected) {
          await bleService.provisionDeviceAuthToken(token);
        }
        await loadRegisteredDevices();
        return token;
      }
    } catch (e) {
      state = state.copyWith(
        pairingStatus: 'NOT_PAIRED',
        errorMessage: ApiClient.formatError(e),
      );
    }
    return null;
  }

  Future<bool> unpairDevice(String deviceIdentifier) async {
    try {
      final apiClient = ref.read(apiClientProvider);
      await apiClient.dio.delete(ApiEndpoints.deviceById(deviceIdentifier));
      state = state.copyWith(clearTelemetry: true);
      await loadRegisteredDevices();
      return true;
    } catch (e) {
      state = state.copyWith(errorMessage: ApiClient.formatError(e));
      return false;
    }
  }

  Future<void> sendCancelEmergency() async {
    if (bleService.isConnected) {
      await bleService.sendCancelCountdown();
    }
  }

  Future<bool> sendToggleSimulationMode() async {
    if (!bleService.isConnected) return false;
    return bleService.sendToggleSimulationMode();
  }

  Future<bool> sendSimulateImpact() async {
    if (!bleService.isConnected) {
      state = state.copyWith(
        lastTelemetryLog:
            'Hardware test unavailable: connect physical ESP32 over BLE first.',
        errorMessage: 'Connect ESP32 DevKit v1 via Bluetooth LE to send commands.',
      );
      return false;
    }
    return bleService.simulateImpactSpike();
  }

  Future<bool> sendWifiProvisioning(String ssid, String pass) async {
    if (!bleService.isConnected) return false;
    return bleService.provisionWifi(ssid, pass);
  }

  @override
  void dispose() {
    _bleTelemetrySub?.cancel();
    _bleEmergencySub?.cancel();
    _bleScanSub?.cancel();
    _bleStatusSub?.cancel();
    _bleLifecycleSub?.cancel();
    _adapterStateSub?.cancel();
    _stalenessTimer?.cancel();
    super.dispose();
  }
}

final hardwareTriageNotifierProvider =
    StateNotifierProvider<HardwareTriageNotifier, HardwareTriageState>((ref) {
      return HardwareTriageNotifier(ref);
    });

typedef WatchState = HardwareTriageState;
typedef WatchNotifier = HardwareTriageNotifier;
final watchNotifierProvider = hardwareTriageNotifierProvider;
