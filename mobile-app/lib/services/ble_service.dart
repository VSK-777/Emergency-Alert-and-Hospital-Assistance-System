import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';

enum BleConnectionLifecycle {
  disconnected,
  bluetoothOff,
  permissionDenied,
  scanning,
  connecting,
  discoveringServices,
  connected,
  reconnecting,
}

class DecodedTelemetry {
  final int packetType;
  final int deviceState;
  final int operatingMode;
  final int sensorFlags;
  final int heartRate;
  final int spo2;
  final int signalQuality;
  final double accelX;
  final double accelY;
  final double accelZ;
  final double accelMagnitude;
  final int countdownSec;
  final int seqNum;
  final DateTime receivedAt;

  DecodedTelemetry({
    required this.packetType,
    required this.deviceState,
    required this.operatingMode,
    required this.sensorFlags,
    required this.heartRate,
    required this.spo2,
    required this.signalQuality,
    required this.accelX,
    required this.accelY,
    required this.accelZ,
    required this.accelMagnitude,
    required this.countdownSec,
    required this.seqNum,
    DateTime? receivedAt,
  }) : receivedAt = receivedAt ?? DateTime.now();

  /// Bit flags aligned with `esp32-firmware/Protocol/PROJECT_GUIDE.h`
  bool get isHrValid => (sensorFlags & 0x01) != 0 && heartRate > 0;
  bool get isSpo2Valid => (sensorFlags & 0x02) != 0 && spo2 > 0;
  bool get isMpuAvailable => (sensorFlags & 0x04) != 0;
  bool get isFingerDetected => (sensorFlags & 0x08) != 0;
  bool get isMax30102Available =>
      isFingerDetected || isHrValid || isSpo2Valid;
  bool get isSimulationMode =>
      operatingMode == 1 || (sensorFlags & 0x80) != 0;
  bool get isBuzzerActive => deviceState == 3 || deviceState == 5;

  String get stateName {
    switch (deviceState) {
      case 0:
        return 'NORMAL_MONITORING';
      case 1:
        return 'IMPACT_CANDIDATE';
      case 2:
        return 'IMMOBILITY_CHECK';
      case 3:
        return 'COUNTDOWN';
      case 4:
        return 'PHYSIOLOGICAL_ASSESSMENT';
      case 5:
        return 'EMERGENCY_ALERT';
      case 6:
        return 'CANCELLED';
      default:
        return 'UNKNOWN';
    }
  }

  Map<String, dynamic> toJson(String deviceIdentifier) {
    return {
      'deviceIdentifier': deviceIdentifier,
      'deviceState': stateName,
      'operatingMode': isSimulationMode ? 'SIMULATION' : 'REAL',
      'sensorFlags': sensorFlags,
      'mpu6050Available': isMpuAvailable,
      'max30102Available': isMax30102Available,
      'fingerDetected': isFingerDetected,
      'buzzerActive': isBuzzerActive,
      'bridgeConnected': true,
      'transportSource': 'BLE_BRIDGE',
      'heartRate': isHrValid ? heartRate : null,
      'spo2': isSpo2Valid ? spo2 : null,
      'signalQuality': isMax30102Available ? signalQuality : null,
      'accelX': isMpuAvailable ? accelX : null,
      'accelY': isMpuAvailable ? accelY : null,
      'accelZ': isMpuAvailable ? accelZ : null,
      'accelMagnitude': isMpuAvailable ? accelMagnitude : null,
      'countdownSec': countdownSec,
      'timestampMillis': receivedAt.millisecondsSinceEpoch,
    };
  }
}

class DecodedEmergencyEvent {
  final int eventId;
  final int eventState;
  final int operatingMode;
  final double peakAccelG;
  final double stillnessSec;
  final int hrAtEvent;
  final int spo2AtEvent;
  final int timestampSec;
  final DateTime receivedAt;

  DecodedEmergencyEvent({
    required this.eventId,
    required this.eventState,
    required this.operatingMode,
    required this.peakAccelG,
    required this.stillnessSec,
    required this.hrAtEvent,
    required this.spo2AtEvent,
    required this.timestampSec,
    DateTime? receivedAt,
  }) : receivedAt = receivedAt ?? DateTime.now();

  String get eventStateName {
    switch (eventState) {
      case 3:
        return 'COUNTDOWN';
      case 5:
        return 'EMERGENCY_ALERT';
      case 6:
        return 'CANCELLED';
      default:
        return 'UNKNOWN';
    }
  }
}

class BleTriageService {
  static final BleTriageService _instance = BleTriageService._internal();
  factory BleTriageService() => _instance;
  BleTriageService._internal();

  static const String expectedDeviceName = 'CSP-Triage-V1';

  // UUIDs matching firmware ESP32_Triage_Firmware.ino & PROJECT_GUIDE.h
  static final Guid serviceUuid = Guid('0000FFF0-0000-1000-8000-00805F9B34FB');
  static final Guid charUuidTelemetry =
      Guid('0000FFF1-0000-1000-8000-00805F9B34FB');
  static final Guid charUuidEmergency =
      Guid('0000FFF2-0000-1000-8000-00805F9B34FB');
  static final Guid charUuidControl =
      Guid('0000FFF3-0000-1000-8000-00805F9B34FB');

  BluetoothDevice? connectedDevice;
  BluetoothDevice? _lastTargetDevice;
  BluetoothCharacteristic? _controlChar;
  StreamSubscription? _telemetrySub;
  StreamSubscription? _emergencySub;
  StreamSubscription? _connectionSub;
  Timer? _reconnectTimer;

  bool _manualDisconnect = false;
  int _reconnectAttempts = 0;
  static const int _maxReconnectAttempts = 3;
  static const List<int> _reconnectDelaysSec = [3, 6, 12];

  int invalidPacketCount = 0;
  DateTime? lastPacketAt;

  final _telemetryController = StreamController<DecodedTelemetry>.broadcast();
  Stream<DecodedTelemetry> get telemetryStream => _telemetryController.stream;

  final _emergencyController =
      StreamController<DecodedEmergencyEvent>.broadcast();
  Stream<DecodedEmergencyEvent> get emergencyStream =>
      _emergencyController.stream;

  final _statusController = StreamController<String>.broadcast();
  Stream<String> get statusStream => _statusController.stream;

  final _lifecycleController =
      StreamController<BleConnectionLifecycle>.broadcast();
  Stream<BleConnectionLifecycle> get lifecycleStream =>
      _lifecycleController.stream;

  Stream<List<ScanResult>> get scanResults => FlutterBluePlus.scanResults;
  Stream<BluetoothAdapterState> get adapterStateStream =>
      FlutterBluePlus.adapterState;

  bool get isConnected => connectedDevice != null;

  void _emitLifecycle(BleConnectionLifecycle state) {
    if (!_lifecycleController.isClosed) {
      _lifecycleController.add(state);
    }
  }

  Future<bool> _ensureBluetoothReady() async {
    try {
      if (await FlutterBluePlus.isSupported == false) {
        _emitLifecycle(BleConnectionLifecycle.disconnected);
        _statusController.add('Bluetooth Low Energy is not supported on this device.');
        return false;
      }

      final adapterState = await FlutterBluePlus.adapterState.first
          .timeout(const Duration(seconds: 3));
      if (adapterState != BluetoothAdapterState.on) {
        _emitLifecycle(BleConnectionLifecycle.bluetoothOff);
        _statusController.add(
          'Bluetooth adapter is turned off. Enable Bluetooth to connect to ESP32.',
        );
        return false;
      }
      return true;
    } catch (e) {
      final msg = e.toString().toLowerCase();
      if (msg.contains('permission') || msg.contains('denied')) {
        _emitLifecycle(BleConnectionLifecycle.permissionDenied);
        _statusController.add(
          'Bluetooth permission denied. Allow Nearby Devices / Location access in settings.',
        );
      } else {
        _statusController.add('Unable to access Bluetooth adapter: $e');
      }
      return false;
    }
  }

  Future<bool> startScan({
    Duration timeout = const Duration(seconds: 10),
  }) async {
    if (!await _ensureBluetoothReady()) return false;

    try {
      _emitLifecycle(BleConnectionLifecycle.scanning);
      _statusController.add('Scanning for $expectedDeviceName (Service 0xFFF0)...');
      await FlutterBluePlus.startScan(timeout: timeout);
      if (!isConnected) {
        _emitLifecycle(BleConnectionLifecycle.disconnected);
      }
      return true;
    } catch (e) {
      final msg = e.toString().toLowerCase();
      if (msg.contains('permission') || msg.contains('denied')) {
        _emitLifecycle(BleConnectionLifecycle.permissionDenied);
        _statusController.add(
          'Bluetooth scan permission denied. Enable Nearby Devices / Location permissions.',
        );
      } else {
        _emitLifecycle(BleConnectionLifecycle.disconnected);
        _statusController.add('BLE scan failed: $e');
      }
      return false;
    }
  }

  Future<void> stopScan() async {
    try {
      await FlutterBluePlus.stopScan();
      if (!isConnected) {
        _emitLifecycle(BleConnectionLifecycle.disconnected);
      }
    } catch (_) {}
  }

  Future<bool> connectToDevice(
    BluetoothDevice device, {
    bool isAutoReconnect = false,
  }) async {
    if (!await _ensureBluetoothReady()) return false;

    _manualDisconnect = false;
    _lastTargetDevice = device;
    if (!isAutoReconnect) {
      _reconnectAttempts = 0;
      _reconnectTimer?.cancel();
    }

    final displayName = device.platformName.isNotEmpty
        ? device.platformName
        : device.remoteId.str;

    try {
      await stopScan();
      _emitLifecycle(
        isAutoReconnect
            ? BleConnectionLifecycle.reconnecting
            : BleConnectionLifecycle.connecting,
      );
      _statusController.add(
        isAutoReconnect
            ? 'Reconnecting to $displayName (attempt ${_reconnectAttempts + 1}/$_maxReconnectAttempts)...'
            : 'Connecting to $displayName...',
      );

      await device.connect(
        license: License.nonprofit,
        autoConnect: false,
        timeout: const Duration(seconds: 12),
      );
      connectedDevice = device;

      _connectionSub?.cancel();
      _connectionSub = device.connectionState.listen((connState) {
        if (connState == BluetoothConnectionState.disconnected) {
          _statusController.add('ESP32 hardware disconnected.');
          _cleanupConnection(preserveTarget: true);
          _emitLifecycle(BleConnectionLifecycle.disconnected);
          if (!_manualDisconnect) {
            _scheduleControlledReconnect();
          }
        }
      });

      _emitLifecycle(BleConnectionLifecycle.discoveringServices);
      _statusController.add('Discovering GATT Triage Service (0xFFF0)...');

      final services = await device.discoverServices();
      bool foundTelemetry = false;
      bool foundEmergency = false;

      for (final s in services) {
        if (s.uuid == serviceUuid) {
          for (final c in s.characteristics) {
            if (c.uuid == charUuidTelemetry) {
              await c.setNotifyValue(true);
              _telemetrySub = c.onValueReceived.listen(_handleTelemetryPacket);
              foundTelemetry = true;
            } else if (c.uuid == charUuidEmergency) {
              await c.setNotifyValue(true);
              _emergencySub = c.onValueReceived.listen(_handleEmergencyPacket);
              foundEmergency = true;
            } else if (c.uuid == charUuidControl) {
              _controlChar = c;
            }
          }
        }
      }

      if (!foundTelemetry && !foundEmergency) {
        _statusController.add(
          'Connected device is not a compatible $expectedDeviceName node (missing 0xFFF0 GATT service).',
        );
        await disconnect();
        return false;
      }

      _reconnectAttempts = 0;
      _emitLifecycle(BleConnectionLifecycle.connected);
      _statusController.add('BLE GATT connected and subscribed to live telemetry.');
      return true;
    } catch (e) {
      _statusController.add('BLE connection failed: $e');
      _cleanupConnection(preserveTarget: !isAutoReconnect);
      _emitLifecycle(BleConnectionLifecycle.disconnected);
      return false;
    }
  }

  void _scheduleControlledReconnect() {
    final target = _lastTargetDevice;
    if (target == null || _manualDisconnect) return;
    if (_reconnectAttempts >= _maxReconnectAttempts) {
      _statusController.add(
        'Auto-reconnect stopped after $_maxReconnectAttempts attempts. Tap Scan/Connect to retry.',
      );
      return;
    }

    final delaySec = _reconnectDelaysSec[_reconnectAttempts];
    _reconnectTimer?.cancel();
    _emitLifecycle(BleConnectionLifecycle.reconnecting);
    _statusController.add(
      'Connection dropped. Retrying ESP32 reconnect in ${delaySec}s...',
    );

    _reconnectTimer = Timer(Duration(seconds: delaySec), () async {
      if (_manualDisconnect || isConnected) return;
      final idx = _reconnectAttempts;
      _reconnectAttempts++;
      final ok = await connectToDevice(target, isAutoReconnect: true);
      if (!ok && !_manualDisconnect && idx + 1 < _maxReconnectAttempts) {
        _scheduleControlledReconnect();
      }
    });
  }

  Future<void> disconnect() async {
    _manualDisconnect = true;
    _reconnectTimer?.cancel();
    _reconnectAttempts = 0;
    try {
      await connectedDevice?.disconnect();
    } catch (_) {}
    _cleanupConnection(preserveTarget: false);
    _emitLifecycle(BleConnectionLifecycle.disconnected);
  }

  void _cleanupConnection({required bool preserveTarget}) {
    _telemetrySub?.cancel();
    _emergencySub?.cancel();
    _connectionSub?.cancel();
    _telemetrySub = null;
    _emergencySub = null;
    _connectionSub = null;
    _controlChar = null;
    connectedDevice = null;
    if (!preserveTarget) {
      _lastTargetDevice = null;
    }
  }

  static int computeXorChecksum(List<int> bytes, int length) {
    var xor = 0;
    for (var i = 0; i < length; i++) {
      xor ^= (bytes[i] & 0xFF);
    }
    return xor & 0xFF;
  }

  /// Decodes and XOR-validates the 20-byte TelemetryPacket (`0xAA`, `0x01`).
  /// Returns null on malformed frame or invalid checksum.
  DecodedTelemetry? decodeTelemetryPacket(List<int> bytes) {
    if (bytes.length < 20 || bytes[0] != 0xAA || bytes[1] != 0x01) {
      invalidPacketCount++;
      return null;
    }
    final expectedChecksum = computeXorChecksum(bytes, 19);
    if ((bytes[19] & 0xFF) != expectedChecksum) {
      invalidPacketCount++;
      if (kDebugMode) {
        print('BLE Telemetry XOR mismatch: got ${bytes[19]}, expected $expectedChecksum');
      }
      return null;
    }

    try {
      final bd = ByteData.sublistView(Uint8List.fromList(bytes));
      return DecodedTelemetry(
        packetType: 0x01,
        deviceState: bd.getUint8(2),
        operatingMode: bd.getUint8(3),
        sensorFlags: bd.getUint8(4),
        heartRate: bd.getUint8(5),
        spo2: bd.getUint8(6),
        signalQuality: bd.getUint8(7),
        accelX: bd.getInt16(8, Endian.little) / 981.0,
        accelY: bd.getInt16(10, Endian.little) / 981.0,
        accelZ: bd.getInt16(12, Endian.little) / 981.0,
        accelMagnitude: bd.getUint16(14, Endian.little) / 100.0,
        countdownSec: bd.getUint16(16, Endian.little),
        seqNum: bd.getUint8(18),
      );
    } catch (e) {
      invalidPacketCount++;
      if (kDebugMode) print('Telemetry unpack error: $e');
      return null;
    }
  }

  void _handleTelemetryPacket(List<int> bytes) {
    final decoded = decodeTelemetryPacket(bytes);
    if (decoded == null) return;
    lastPacketAt = decoded.receivedAt;
    _telemetryController.add(decoded);
  }

  /// Decodes and XOR-validates the 19-byte EmergencyEventPacket (`0xEE`, `0x02`).
  /// Returns null on malformed frame or invalid checksum.
  DecodedEmergencyEvent? decodeEmergencyPacket(List<int> bytes) {
    if (bytes.length < 19 || bytes[0] != 0xEE || bytes[1] != 0x02) {
      invalidPacketCount++;
      return null;
    }
    final expectedChecksum = computeXorChecksum(bytes, 18);
    if ((bytes[18] & 0xFF) != expectedChecksum) {
      invalidPacketCount++;
      if (kDebugMode) {
        print('BLE Emergency XOR mismatch: got ${bytes[18]}, expected $expectedChecksum');
      }
      return null;
    }

    try {
      final bd = ByteData.sublistView(Uint8List.fromList(bytes));
      return DecodedEmergencyEvent(
        eventId: bd.getUint32(2, Endian.little),
        eventState: bd.getUint8(6),
        operatingMode: bd.getUint8(7),
        peakAccelG: bd.getUint16(8, Endian.little) / 100.0,
        stillnessSec: bd.getUint16(10, Endian.little) / 10.0,
        hrAtEvent: bd.getUint8(12),
        spo2AtEvent: bd.getUint8(13),
        timestampSec: bd.getUint32(14, Endian.little),
      );
    } catch (e) {
      invalidPacketCount++;
      if (kDebugMode) print('Emergency unpack error: $e');
      return null;
    }
  }

  void _handleEmergencyPacket(List<int> bytes) {
    final event = decodeEmergencyPacket(bytes);
    if (event == null) return;
    lastPacketAt = event.receivedAt;
    _emergencyController.add(event);
  }

  // Write commands to ESP32 Control Characteristic (0000FFF3)
  Future<bool> sendControlCommand(String command) async {
    if (_controlChar == null || !isConnected) {
      _statusController.add('Cannot send command: ESP32 GATT Control not connected.');
      return false;
    }
    try {
      final bytes = utf8.encode(command);
      await _controlChar!.write(bytes, withoutResponse: false);
      _statusController.add('Sent command to ESP32: $command');
      return true;
    } catch (e) {
      _statusController.add('Failed to send command: $e');
      return false;
    }
  }

  Future<bool> provisionDeviceAuthToken(String token) async {
    return sendControlCommand('PROVISION:$token');
  }

  Future<bool> provisionWifi(String ssid, String password) async {
    return sendControlCommand('WIFI:$ssid,$password');
  }

  Future<bool> sendCancelCountdown() async {
    return sendControlCommand('CANCEL');
  }

  Future<bool> sendToggleSimulationMode() async {
    return sendControlCommand('SIM');
  }

  Future<bool> simulateImpactSpike() async {
    return sendControlCommand('SIM IMPACT');
  }
}
