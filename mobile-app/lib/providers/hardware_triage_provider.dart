import 'dart:async';
import 'dart:io';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../services/ble_service.dart';
import 'auth_provider.dart';
import 'emergency_provider.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');

class PairedHardwareDevice {
  final String deviceIdentifier;
  final String name;
  final String status;
  final DateTime? lastSeenAt;

  PairedHardwareDevice({
    required this.deviceIdentifier,
    required this.name,
    required this.status,
    this.lastSeenAt,
  });

  factory PairedHardwareDevice.fromJson(Map<String, dynamic> json) {
    return PairedHardwareDevice(
      deviceIdentifier:
          (json['deviceIdentifier'] ?? json['identifier'] ?? '').toString(),
      name: (json['deviceName'] ?? json['name'] ?? 'ESP32 Triage Unit')
          .toString(),
      status: (json['status'] ?? 'PAIRED').toString(),
      lastSeenAt: json['lastSeenAt'] != null
          ? DateTime.tryParse(json['lastSeenAt'].toString())
          : null,
    );
  }
}

class HardwareTriageState {
  final bool isConnected; // Active local BLE GATT connection
  final bool hasServerTelemetry; // Confirmed cloud telemetry from Neon
  final String deviceName;
  final String deviceIdentifier;
  final String operatingState;
  final bool isBleScanning;
  final bool isLoadingDevices;
  final String pairingStatus; // NOT_PAIRED, PAIRED, CLAIMING
  final String? pairingChallenge;
  final String? provisionedToken;
  final List<ScanResult> discoveredDevices;
  final List<PairedHardwareDevice> registeredDevices;

  // Sensor metrics remain null until real BLE or server telemetry is received.
  final int? heartRateBpm;
  final int? spo2Percent;
  final double? accelMagnitudeG;
  final bool mpu6050Ready;
  final bool max30102Ready;
  final DateTime? lastTelemetryAt;
  final String lastTelemetryLog;
  final String? errorMessage;

  const HardwareTriageState({
    this.isConnected = false,
    this.hasServerTelemetry = false,
    this.deviceName = 'ESP32 Hardware Triage',
    this.deviceIdentifier = '',
    this.operatingState = 'DISCONNECTED',
    this.isBleScanning = false,
    this.isLoadingDevices = false,
    this.pairingStatus = 'NOT_PAIRED',
    this.pairingChallenge,
    this.provisionedToken,
    this.discoveredDevices = const [],
    this.registeredDevices = const [],
    this.heartRateBpm,
    this.spo2Percent,
    this.accelMagnitudeG,
    this.mpu6050Ready = false,
    this.max30102Ready = false,
    this.lastTelemetryAt,
    this.lastTelemetryLog = 'No BLE device connected or paired.',
    this.errorMessage,
  });

  bool get hasLiveVitals =>
      heartRateBpm != null || spo2Percent != null || accelMagnitudeG != null;

  HardwareTriageState copyWith({
    bool? isConnected,
    bool? hasServerTelemetry,
    String? deviceName,
    String? deviceIdentifier,
    String? operatingState,
    bool? isBleScanning,
    bool? isLoadingDevices,
    String? pairingStatus,
    String? pairingChallenge,
    String? provisionedToken,
    List<ScanResult>? discoveredDevices,
    List<PairedHardwareDevice>? registeredDevices,
    int? heartRateBpm,
    int? spo2Percent,
    double? accelMagnitudeG,
    bool clearTelemetry = false,
    bool? mpu6050Ready,
    bool? max30102Ready,
    DateTime? lastTelemetryAt,
    String? lastTelemetryLog,
    String? errorMessage,
  }) {
    return HardwareTriageState(
      isConnected: isConnected ?? this.isConnected,
      hasServerTelemetry: clearTelemetry
          ? false
          : (hasServerTelemetry ?? this.hasServerTelemetry),
      deviceName: deviceName ?? this.deviceName,
      deviceIdentifier: deviceIdentifier ?? this.deviceIdentifier,
      operatingState: operatingState ?? this.operatingState,
      isBleScanning: isBleScanning ?? this.isBleScanning,
      isLoadingDevices: isLoadingDevices ?? this.isLoadingDevices,
      pairingStatus: pairingStatus ?? this.pairingStatus,
      pairingChallenge: pairingChallenge ?? this.pairingChallenge,
      provisionedToken: provisionedToken ?? this.provisionedToken,
      discoveredDevices: discoveredDevices ?? this.discoveredDevices,
      registeredDevices: registeredDevices ?? this.registeredDevices,
      heartRateBpm: clearTelemetry ? null : (heartRateBpm ?? this.heartRateBpm),
      spo2Percent: clearTelemetry ? null : (spo2Percent ?? this.spo2Percent),
      accelMagnitudeG: clearTelemetry
          ? null
          : (accelMagnitudeG ?? this.accelMagnitudeG),
      mpu6050Ready: clearTelemetry ? false : (mpu6050Ready ?? this.mpu6050Ready),
      max30102Ready: clearTelemetry
          ? false
          : (max30102Ready ?? this.max30102Ready),
      lastTelemetryAt: clearTelemetry
          ? null
          : (lastTelemetryAt ?? this.lastTelemetryAt),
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

  HardwareTriageNotifier(this.ref) : super(const HardwareTriageState()) {
    if (!_isFlutterTest) {
      _initBleListeners();
      loadRegisteredDevices();
    }
  }

  void _initBleListeners() {
    _bleTelemetrySub = bleService.telemetryStream.listen((t) {
      final hasMpu = (t.sensorFlags & 0x01) != 0 || t.accelMagnitude > 0;
      final hasMax = (t.sensorFlags & 0x02) != 0 || t.heartRate > 0;
      state = state.copyWith(
        isConnected: true,
        heartRateBpm: t.heartRate > 0 ? t.heartRate : null,
        spo2Percent: t.spo2 > 0 ? t.spo2 : null,
        accelMagnitudeG: t.accelMagnitude,
        mpu6050Ready: hasMpu,
        max30102Ready: hasMax,
        operatingState: t.stateName,
        lastTelemetryAt: DateTime.now(),
        lastTelemetryLog:
            'BLE Packet #${t.seqNum} · ${t.stateName} · Accel ${t.accelMagnitude.toStringAsFixed(2)}G'
            '${t.heartRate > 0 ? ' · HR ${t.heartRate} BPM' : ''}'
            '${t.spo2 > 0 ? ' · SpO2 ${t.spo2}%' : ''}',
        errorMessage: null,
      );

      if (t.seqNum % 5 == 0 && state.deviceIdentifier.isNotEmpty) {
        _relayTelemetryToBackend(t.toJson(state.deviceIdentifier));
      }
    });

    _bleEmergencySub = bleService.emergencyStream.listen((event) {
      state = state.copyWith(
        heartRateBpm: event.hrAtEvent > 0 ? event.hrAtEvent : state.heartRateBpm,
        spo2Percent: event.spo2AtEvent > 0 ? event.spo2AtEvent : state.spo2Percent,
        operatingState: 'EMERGENCY_ALERT',
        lastTelemetryAt: DateTime.now(),
        lastTelemetryLog:
            'HARDWARE EMERGENCY #${event.eventId}: Peak ${event.peakAccelG.toStringAsFixed(2)}G · Stillness ${event.stillnessSec.toStringAsFixed(1)}s',
      );

      ref.read(emergencyNotifierProvider.notifier).startEmergencyCountdown(
            source: 'ESP32_HARDWARE',
            category: 'ROAD_ACCIDENT',
            reason:
                'Impact ${event.peakAccelG.toStringAsFixed(1)}G & post-impact stillness detected by ESP32 hardware.',
            seconds: 10,
          );
    });

    _bleScanSub = bleService.scanResults.listen((results) {
      state = state.copyWith(discoveredDevices: results);
    });

    _bleStatusSub = bleService.statusStream.listen((msg) {
      final disconnected = msg.toLowerCase().contains('disconnected');
      state = state.copyWith(
        isConnected: disconnected ? false : state.isConnected,
        operatingState: disconnected ? 'DISCONNECTED' : state.operatingState,
        lastTelemetryLog: msg,
      );
    });
  }

  Future<void> _relayTelemetryToBackend(Map<String, dynamic> payload) async {
    try {
      final apiClient = ref.read(apiClientProvider);
      await apiClient.dio.post(ApiEndpoints.deviceTelemetry, data: payload);
    } catch (_) {
      // Online sync failure logged honestly without faking state
      state = state.copyWith(
        lastTelemetryLog:
            'BLE live, but cloud telemetry upload failed (check internet/server).',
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
        final primary = devices.first;
        state = state.copyWith(
          isLoadingDevices: false,
          registeredDevices: devices,
          deviceIdentifier: primary.deviceIdentifier,
          deviceName: primary.name,
          pairingStatus: 'PAIRED',
          operatingState: state.isConnected ? state.operatingState : 'PAIRED_OFFLINE',
          lastTelemetryLog:
              'Paired device ${primary.deviceIdentifier} found on Neon PostgreSQL.',
        );
        await fetchLatestHardwareTelemetry(primary.deviceIdentifier);
      } else {
        state = state.copyWith(
          isLoadingDevices: false,
          registeredDevices: const [],
          pairingStatus: 'NOT_PAIRED',
          operatingState: state.isConnected ? state.operatingState : 'DISCONNECTED',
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
    if (id.isEmpty) return;

    try {
      final apiClient = ref.read(apiClientProvider);
      final res = await apiClient.dio.get(
        ApiEndpoints.deviceTelemetryLatest(id),
      );
      if (res.statusCode == 200 && res.data is Map) {
        final d = Map<String, dynamic>.from(res.data);
        final int? hr = (d['heartRateBpm'] ?? d['heartRate'] as num?)?.toInt();
        final int? spo2 = (d['spo2Percent'] ?? d['spo2'] as num?)?.toInt();
        final double? accel =
            (d['accelMagnitudeG'] ?? d['accelMagnitude'] as num?)?.toDouble();

        if (hr != null || spo2 != null || accel != null) {
          state = state.copyWith(
            hasServerTelemetry: true,
            heartRateBpm: hr != null && hr > 0 ? hr : null,
            spo2Percent: spo2 != null && spo2 > 0 ? spo2 : null,
            accelMagnitudeG: accel,
            mpu6050Ready: accel != null,
            max30102Ready: (hr != null && hr > 0) || (spo2 != null && spo2 > 0),
            operatingState:
                (d['operatingState'] ?? d['deviceState'] ?? 'ONLINE_CLOUD')
                    .toString(),
            lastTelemetryAt: DateTime.now(),
            lastTelemetryLog: 'Synced cloud telemetry for $id.',
            errorMessage: null,
          );
        }
      }
    } catch (_) {
      // No telemetry snapshot yet or server unreachable
    }
  }

  Future<void> startScan() async {
    state = state.copyWith(isBleScanning: true, errorMessage: null);
    await bleService.startScan();
    state = state.copyWith(isBleScanning: false);
  }

  Future<void> stopScan() async {
    await bleService.stopScan();
    state = state.copyWith(isBleScanning: false);
  }

  Future<bool> connectToBleDevice(BluetoothDevice device) async {
    final success = await bleService.connectToDevice(device);
    final label = device.platformName.isNotEmpty
        ? device.platformName
        : device.remoteId.str;
    state = state.copyWith(
      isConnected: success,
      deviceName: label,
      operatingState: success ? 'BLE_CONNECTED' : 'DISCONNECTED',
      lastTelemetryLog: success
          ? 'Connected via Bluetooth LE to $label'
          : 'Failed to establish BLE GATT connection.',
    );
    return success;
  }

  Future<void> disconnectBle() async {
    await bleService.disconnect();
    state = state.copyWith(
      isConnected: false,
      clearTelemetry: true,
      operatingState:
          state.registeredDevices.isNotEmpty ? 'PAIRED_OFFLINE' : 'DISCONNECTED',
      lastTelemetryLog: 'Bluetooth hardware disconnected.',
    );
  }

  Future<String?> requestPairingChallenge(String deviceIdentifier) async {
    state = state.copyWith(errorMessage: null);
    try {
      final apiClient = ref.read(apiClientProvider);
      final res = await apiClient.dio.post(
        ApiEndpoints.devicePairingChallenge,
        data: {'deviceIdentifier': deviceIdentifier.trim()},
      );
      if (res.statusCode == 200 && res.data is Map) {
        final challenge = res.data['challengeToken']?.toString();
        state = state.copyWith(
          deviceIdentifier: deviceIdentifier.trim(),
          pairingChallenge: challenge,
        );
        return challenge;
      }
    } catch (e) {
      state = state.copyWith(errorMessage: ApiClient.formatError(e));
    }
    return null;
  }

  Future<String?> claimDevice({
    required String deviceIdentifier,
    required String challengeToken,
    required String secretCode,
  }) async {
    state = state.copyWith(pairingStatus: 'CLAIMING', errorMessage: null);
    try {
      final apiClient = ref.read(apiClientProvider);
      final res = await apiClient.dio.post(
        ApiEndpoints.deviceClaim,
        data: {
          'deviceIdentifier': deviceIdentifier.trim(),
          'challengeToken': challengeToken.trim(),
          'secretCode': secretCode.trim(),
        },
      );
      if (res.statusCode == 200 && res.data is Map) {
        final token = res.data['token']?.toString();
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
