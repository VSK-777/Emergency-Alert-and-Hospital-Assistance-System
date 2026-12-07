import 'package:flutter/material.dart';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/hardware_triage_provider.dart';
import '../../services/ble_service.dart';
import '../../widgets/saas_ui.dart';

class HardwareTriageScreen extends ConsumerStatefulWidget {
  const HardwareTriageScreen({super.key});

  @override
  ConsumerState<HardwareTriageScreen> createState() =>
      _HardwareTriageScreenState();
}

class _HardwareTriageScreenState extends ConsumerState<HardwareTriageScreen> {
  final _deviceIdController = TextEditingController(text: 'CSP-Triage-V1');
  final _challengeController = TextEditingController();
  final _secretController = TextEditingController();
  final _ssidController = TextEditingController();
  final _wifiPassController = TextEditingController();

  @override
  void dispose() {
    _deviceIdController.dispose();
    _challengeController.dispose();
    _secretController.dispose();
    _ssidController.dispose();
    _wifiPassController.dispose();
    super.dispose();
  }

  String _formatTs(DateTime? dt) {
    if (dt == null) return 'Never';
    return DateFormat('HH:mm:ss').format(dt.toLocal());
  }

  String _lifecycleLabel(BleConnectionLifecycle lc) {
    switch (lc) {
      case BleConnectionLifecycle.connected:
        return 'BLE CONNECTED';
      case BleConnectionLifecycle.scanning:
        return 'SCANNING BLE';
      case BleConnectionLifecycle.connecting:
        return 'CONNECTING';
      case BleConnectionLifecycle.discoveringServices:
        return 'GATT DISCOVERY';
      case BleConnectionLifecycle.reconnecting:
        return 'RECONNECTING';
      case BleConnectionLifecycle.bluetoothOff:
        return 'BLUETOOTH OFF';
      case BleConnectionLifecycle.permissionDenied:
        return 'PERMISSION DENIED';
      case BleConnectionLifecycle.disconnected:
        return 'BLE DISCONNECTED';
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final hw = ref.watch(hardwareTriageNotifierProvider);
    final notifier = ref.read(hardwareTriageNotifierProvider.notifier);

    final bool hasFreshTelemetry =
        hw.isConnected && hw.lastTelemetryAt != null && !hw.isTelemetryStale;

    return Scaffold(
      appBar: AppBar(
        title: const Text('ESP32 Hardware Triage'),
        actions: [
          IconButton(
            tooltip: 'CSP Simulation Lab',
            icon: const Icon(Icons.science_outlined),
            onPressed: () => context.push('/simulation'),
          ),
          IconButton(
            tooltip: 'Sync Devices',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => notifier.loadRegisteredDevices(),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => notifier.loadRegisteredDevices(),
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Bluetooth Adapter Warning (if disabled/denied)
              if (hw.adapterState == BluetoothAdapterState.off ||
                  hw.bleLifecycle == BleConnectionLifecycle.bluetoothOff ||
                  hw.bleLifecycle == BleConnectionLifecycle.permissionDenied) ...[
                SaaSCard(
                  backgroundColor: c.warning.withValues(alpha: 0.10),
                  borderColor: c.warning,
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      Icon(Icons.bluetooth_disabled_rounded, color: c.warning),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          hw.bleLifecycle ==
                                  BleConnectionLifecycle.permissionDenied
                              ? 'Bluetooth permissions are required to scan and bridge ESP32 hardware.'
                              : 'Phone Bluetooth adapter is OFF. Turn on Bluetooth to connect to CSP-Triage-V1.',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w600,
                            color: c.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // Pending Unconfirmed Hardware Emergencies (Online-Required Alert)
              if (hw.pendingUnconfirmedEvents.isNotEmpty) ...[
                SaaSCard(
                  backgroundColor: c.danger.withValues(alpha: 0.12),
                  borderColor: c.danger,
                  padding: const EdgeInsets.all(15),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          Icon(AppIcons.alertCritical, color: c.danger),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'Hardware Accident Received — Server Registration Unconfirmed (${hw.pendingUnconfirmedEvents.length})',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w800,
                                color: c.danger,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'ESP32 reported trauma impact over BLE, but internet/backend confirmation has not completed. Do not assume emergency services were notified yet.',
                        style: TextStyle(fontSize: 12, color: c.textPrimary),
                      ),
                      const SizedBox(height: 10),
                      FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: c.danger),
                        onPressed: () =>
                            notifier.retryPendingHardwareEmergencies(),
                        icon: const Icon(Icons.cloud_upload_outlined, size: 17),
                        label: const Text('Retry Upload to Spring Boot'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // Primary ESP32 BLE Bridge Status Card
              SaaSCard(
                padding: const EdgeInsets.all(16),
                borderColor: hw.buzzerActive
                    ? c.danger
                    : (hw.isConnected ? c.success : c.border),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: (hw.isConnected ? c.success : c.blue)
                                .withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(11),
                          ),
                          child: Icon(
                            hw.isConnected
                                ? AppIcons.bluetooth
                                : AppIcons.hardware,
                            color: hw.isConnected ? c.success : c.blue,
                            size: 22,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                hw.isConnected
                                    ? hw.deviceName
                                    : (hw.registeredDevices.isNotEmpty
                                          ? 'Node ${hw.registeredDevices.first.deviceIdentifier}'
                                          : 'No Hardware Connected'),
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: c.textPrimary,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                hw.lastTelemetryLog,
                                style: TextStyle(
                                  fontSize: 11.5,
                                  color: c.textSecondary,
                                ),
                              ),
                            ],
                          ),
                        ),
                        StatusBadge(
                          label: _lifecycleLabel(hw.bleLifecycle),
                          tone: hw.isConnected
                              ? StatusBadgeTone.success
                              : (hw.bleLifecycle ==
                                        BleConnectionLifecycle.reconnecting
                                    ? StatusBadgeTone.warning
                                    : StatusBadgeTone.neutral),
                          compact: true,
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),

                    // Diagnostics badges: Firmware state, Buzzer, Operating mode, Staleness
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        StatusBadge(
                          label: 'STATE: ${hw.operatingState.replaceAll('_', ' ')}',
                          tone: hw.operatingState == 'EMERGENCY_ALERT' ||
                                  hw.operatingState == 'COUNTDOWN'
                              ? StatusBadgeTone.danger
                              : (hw.isConnected
                                    ? StatusBadgeTone.info
                                    : StatusBadgeTone.neutral),
                          compact: true,
                        ),
                        if (hw.isConnected)
                          StatusBadge(
                            label: hw.buzzerActive
                                ? 'BUZZER GPIO25: ACTIVE'
                                : 'BUZZER GPIO25: SILENT',
                            tone: hw.buzzerActive
                                ? StatusBadgeTone.danger
                                : StatusBadgeTone.neutral,
                            compact: true,
                          ),
                        if (hw.isConnected && hw.isSimulationMode)
                          const StatusBadge(
                            label: 'SIMULATION MODE ACTIVE',
                            tone: StatusBadgeTone.warning,
                            compact: true,
                          ),
                        if (hw.isTelemetryStale)
                          const StatusBadge(
                            label: 'TELEMETRY STALE',
                            tone: StatusBadgeTone.warning,
                            compact: true,
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),

                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Last Telemetry: ${_formatTs(hw.lastTelemetryAt)}',
                          style: TextStyle(fontSize: 11, color: c.textSecondary),
                        ),
                        Text(
                          'Cloud Sync: ${_formatTs(hw.lastCloudSyncAt)}',
                          style: TextStyle(fontSize: 11, color: c.textSecondary),
                        ),
                      ],
                    ),
                    if (hw.invalidPacketCount > 0) ...[
                      const SizedBox(height: 4),
                      Text(
                        'Dropped invalid/corrupt XOR packets: ${hw.invalidPacketCount}',
                        style: TextStyle(fontSize: 11, color: c.warning),
                      ),
                    ],
                    if (hw.errorMessage != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        hw.errorMessage!,
                        style: TextStyle(fontSize: 12, color: c.danger),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // MPU6050 6-DOF Motion & Fall Detection Card
              SaaSCard(
                padding: const EdgeInsets.all(15),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Expanded(
                          child: Text(
                            'MPU6050 Accelerometer (I²C 0x68)',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        StatusBadge(
                          label: !hw.isConnected && !hw.hasServerTelemetry
                              ? 'OFFLINE'
                              : (hw.mpu6050Ready ? 'AVAILABLE' : 'UNAVAILABLE'),
                          tone: hw.mpu6050Ready && !hw.isTelemetryStale
                              ? StatusBadgeTone.success
                              : StatusBadgeTone.neutral,
                          compact: true,
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        _telemetryMetricBox(
                          context,
                          label: 'Vector |A|',
                          value: (hw.mpu6050Ready &&
                                  !hw.isTelemetryStale &&
                                  hw.accelMagnitudeG != null)
                              ? '${hw.accelMagnitudeG!.toStringAsFixed(2)} g'
                              : 'Unavailable',
                          color: c.blue,
                        ),
                        const SizedBox(width: 8),
                        _telemetryMetricBox(
                          context,
                          label: 'X / Y Axis',
                          value: (hw.mpu6050Ready &&
                                  !hw.isTelemetryStale &&
                                  hw.accelX != null &&
                                  hw.accelY != null)
                              ? '${hw.accelX!.toStringAsFixed(2)}, ${hw.accelY!.toStringAsFixed(2)}'
                              : 'Unavailable',
                          color: c.textPrimary,
                        ),
                        const SizedBox(width: 8),
                        _telemetryMetricBox(
                          context,
                          label: 'Z Axis',
                          value: (hw.mpu6050Ready &&
                                  !hw.isTelemetryStale &&
                                  hw.accelZ != null)
                              ? '${hw.accelZ!.toStringAsFixed(2)} g'
                              : 'Unavailable',
                          color: c.textPrimary,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // MAX30102 Optical Pulse & SpO2 Sensor Card
              SaaSCard(
                padding: const EdgeInsets.all(15),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Expanded(
                          child: Text(
                            'MAX30102 Optical PPG (I²C 0x57)',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        StatusBadge(
                          label: !hw.isConnected && !hw.hasServerTelemetry
                              ? 'OFFLINE'
                              : (hw.fingerDetected
                                    ? 'FINGER DETECTED'
                                    : (hw.max30102Ready
                                          ? 'READY'
                                          : 'NO FINGER / N/A')),
                          tone: hw.fingerDetected && !hw.isTelemetryStale
                              ? StatusBadgeTone.success
                              : StatusBadgeTone.warning,
                          compact: true,
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        _telemetryMetricBox(
                          context,
                          label: 'Heart Rate',
                          value: (hasFreshTelemetry || hw.hasServerTelemetry) &&
                                  hw.heartRateBpm != null
                              ? '${hw.heartRateBpm} BPM'
                              : 'Unavailable',
                          color: c.danger,
                        ),
                        const SizedBox(width: 8),
                        _telemetryMetricBox(
                          context,
                          label: 'Blood SpO2',
                          value: (hasFreshTelemetry || hw.hasServerTelemetry) &&
                                  hw.spo2Percent != null
                              ? '${hw.spo2Percent}%'
                              : 'Unavailable',
                          color: c.cyan,
                        ),
                        const SizedBox(width: 8),
                        _telemetryMetricBox(
                          context,
                          label: 'Signal Quality',
                          value: (hasFreshTelemetry || hw.hasServerTelemetry) &&
                                  hw.signalQuality != null
                              ? '${hw.signalQuality}%'
                              : 'Unavailable',
                          color: c.success,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // BLE GATT Scan & Hardware Commands
              SaaSCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SectionHeader(
                      title: 'Bluetooth LE Gateway (0xFFF0)',
                      subtitle: 'Connect to physical CSP-Triage-V1 hardware',
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton.icon(
                            onPressed: hw.isBleScanning
                                ? () => notifier.stopScan()
                                : () => notifier.startScan(),
                            icon: Icon(
                              hw.isBleScanning
                                  ? Icons.stop_rounded
                                  : Icons.bluetooth_searching_rounded,
                            ),
                            label: Text(
                              hw.isBleScanning ? 'Stop Scan' : 'Scan ESP32',
                            ),
                          ),
                        ),
                        if (hw.isConnected) ...[
                          const SizedBox(width: 10),
                          OutlinedButton(
                            onPressed: () => notifier.disconnectBle(),
                            child: const Text('Disconnect'),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      onPressed: () => context.push('/simulation'),
                      icon: const Icon(Icons.science_outlined, size: 17),
                      label: const Text('Open Prototype Simulation Lab'),
                    ),
                    if (hw.discoveredDevices.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      ...hw.discoveredDevices.take(6).map((r) {
                        final name = r.device.platformName.isNotEmpty
                            ? r.device.platformName
                            : r.device.remoteId.str;
                        final isTarget = name.contains('CSP-Triage');
                        return ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          leading: Icon(
                            Icons.bluetooth,
                            color: isTarget ? c.cyan : c.blue,
                          ),
                          title: Text(
                            name,
                            style: TextStyle(
                              fontWeight: isTarget
                                  ? FontWeight.w800
                                  : FontWeight.w600,
                            ),
                          ),
                          subtitle: Text('RSSI: ${r.rssi} dBm'),
                          trailing: FilledButton(
                            style: FilledButton.styleFrom(
                              minimumSize: const Size(0, 34),
                            ),
                            onPressed: () =>
                                notifier.connectToBleDevice(r.device),
                            child: const Text('Connect'),
                          ),
                        );
                      }),
                    ],
                    if (hw.isConnected) ...[
                      const SizedBox(height: 12),
                      Divider(color: c.border),
                      const SizedBox(height: 10),
                      const Text(
                        'Firmware Hardware Controls (Characteristic 0xFFF3):',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          OutlinedButton.icon(
                            onPressed: () => notifier.sendSimulateImpact(),
                            icon: const Icon(Icons.bolt_rounded, size: 16),
                            label: const Text('Safe Impact Test'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => notifier.sendCancelEmergency(),
                            icon: const Icon(Icons.cancel_outlined, size: 16),
                            label: const Text('Cancel Countdown'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () =>
                                notifier.sendToggleSimulationMode(),
                            icon: const Icon(Icons.tune_rounded, size: 16),
                            label: Text(
                              hw.isSimulationMode
                                  ? 'Switch to REAL Sensors'
                                  : 'Toggle SIM Mode',
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Paired Cloud Devices (from Neon PostgreSQL)
              const SectionHeader(
                title: 'Registered Hardware Nodes',
                subtitle: 'Devices claimed on your Neon PostgreSQL account',
              ),
              const SizedBox(height: 8),
              if (hw.isLoadingDevices)
                const SaaSCard(
                  padding: EdgeInsets.all(20),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (hw.registeredDevices.isEmpty)
                const SaaSEmptyState(
                  icon: AppIcons.hardware,
                  title: 'No Paired ESP32 Devices',
                  message:
                      'Claim CSP-Triage-V1 below to synchronize telemetry and ownership with Neon PostgreSQL.',
                )
              else
                ...hw.registeredDevices.map(
                  (d) => Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: SaaSCard(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 10,
                      ),
                      child: Row(
                        children: [
                          Icon(AppIcons.hardware, color: c.blue),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  d.deviceIdentifier,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w700,
                                    color: c.textPrimary,
                                  ),
                                ),
                                Text(
                                  '${d.status} · Last Telemetry: ${_formatTs(d.lastTelemetryAt)}',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: c.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            tooltip: 'Unpair Device',
                            icon: Icon(
                              Icons.delete_outline_rounded,
                              color: c.danger,
                            ),
                            onPressed: () =>
                                notifier.unpairDevice(d.deviceIdentifier),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

              const SizedBox(height: 16),

              // Cloud Device Pairing Claim (Matching Spring Boot challengeCode + claimSecret)
              SaaSCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SectionHeader(
                      title: 'Pair & Claim ESP32 on Cloud API',
                      subtitle:
                          'Issues cryptographic token & provisions GATT 0xFFF3 if connected',
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _deviceIdController,
                      decoration: const InputDecoration(
                        labelText: 'Hardware Identifier',
                        hintText: 'CSP-Triage-V1',
                      ),
                    ),
                    const SizedBox(height: 10),
                    OutlinedButton(
                      onPressed: () async {
                        final id = _deviceIdController.text.trim();
                        final code = await notifier.requestPairingChallenge(id);
                        final updated = ref.read(hardwareTriageNotifierProvider);
                        if (code != null && mounted) {
                          _challengeController.text = code;
                          _secretController.text = updated.claimSecret ?? '';
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                'Pairing challenge $code issued. Ready to claim.',
                              ),
                            ),
                          );
                        }
                      },
                      child: const Text('1. Request Pairing Challenge'),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _challengeController,
                      decoration: const InputDecoration(
                        labelText: 'Challenge Code (PAIR-XXXXXX)',
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _secretController,
                      decoration: const InputDecoration(
                        labelText: 'Claim Secret',
                      ),
                    ),
                    const SizedBox(height: 12),
                    FilledButton(
                      onPressed: () async {
                        final token = await notifier.claimDevice(
                          deviceIdentifier: _deviceIdController.text.trim(),
                          challengeCode: _challengeController.text.trim(),
                          claimSecret: _secretController.text.trim(),
                        );
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                token != null
                                    ? 'Device claimed & synced to Neon PostgreSQL!'
                                    : 'Claim failed. Verify challenge code & secret.',
                              ),
                            ),
                          );
                        }
                      },
                      child: const Text('2. Claim & Provision Token'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Direct Wi-Fi Provisioning over BLE GATT
              SaaSCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SectionHeader(
                      title: 'Provision Direct Wi-Fi Credentials (BLE)',
                      subtitle:
                          'Optional direct HTTPS backup path on ESP32 hardware',
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _ssidController,
                      decoration: const InputDecoration(labelText: 'Wi-Fi SSID'),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _wifiPassController,
                      obscureText: true,
                      decoration: const InputDecoration(
                        labelText: 'Wi-Fi Password',
                      ),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: !hw.isConnected
                          ? null
                          : () => notifier.sendWifiProvisioning(
                              _ssidController.text.trim(),
                              _wifiPassController.text,
                            ),
                      child: const Text('Write Wi-Fi to ESP32 over BLE'),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _telemetryMetricBox(
    BuildContext context, {
    required String label,
    required String value,
    required Color color,
  }) {
    final c = context.appColors;
    final missing = value == 'Unavailable';
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
        decoration: BoxDecoration(
          color: c.surfaceSecondary,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 10.5, color: c.textSecondary),
            ),
            const SizedBox(height: 3),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: missing ? 11.5 : 14,
                fontWeight: FontWeight.w800,
                color: missing ? c.textSecondary : color,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
