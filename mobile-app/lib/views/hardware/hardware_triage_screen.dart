import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/emergency_provider.dart';
import '../../providers/hardware_triage_provider.dart';
import '../../widgets/saas_ui.dart';

class HardwareTriageScreen extends ConsumerStatefulWidget {
  const HardwareTriageScreen({super.key});

  @override
  ConsumerState<HardwareTriageScreen> createState() =>
      _HardwareTriageScreenState();
}

class _HardwareTriageScreenState extends ConsumerState<HardwareTriageScreen> {
  final _deviceIdController = TextEditingController(text: 'CSP-Triage-V1');
  final _secretController = TextEditingController();
  final _ssidController = TextEditingController();
  final _wifiPassController = TextEditingController();

  @override
  void dispose() {
    _deviceIdController.dispose();
    _secretController.dispose();
    _ssidController.dispose();
    _wifiPassController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final hw = ref.watch(hardwareTriageNotifierProvider);
    final notifier = ref.read(hardwareTriageNotifierProvider.notifier);

    return Scaffold(
      appBar: AppBar(
        title: const Text('ESP32 Hardware Triage'),
        actions: [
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
              // Overall Hardware & BLE Connectivity Card
              SaaSCard(
                padding: const EdgeInsets.all(16),
                borderColor: hw.isConnected ? c.success : c.border,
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
                                          : 'No Hardware Paired'),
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
                          label: hw.isConnected
                              ? 'BLE CONNECTED'
                              : (hw.hasServerTelemetry
                                    ? 'CLOUD LIVE'
                                    : 'OFFLINE'),
                          tone: hw.isConnected
                              ? StatusBadgeTone.success
                              : (hw.hasServerTelemetry
                                    ? StatusBadgeTone.info
                                    : StatusBadgeTone.neutral),
                          compact: true,
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),

                    // Honest Sensor Vitals Row (-- when disconnected or absent)
                    Row(
                      children: [
                        _telemetryMetricBox(
                          context,
                          label: 'Heart Rate',
                          value: hw.heartRateBpm != null
                              ? '${hw.heartRateBpm} BPM'
                              : 'Unavailable',
                          color: c.danger,
                        ),
                        const SizedBox(width: 8),
                        _telemetryMetricBox(
                          context,
                          label: 'Blood SpO2',
                          value: hw.spo2Percent != null
                              ? '${hw.spo2Percent}%'
                              : 'Unavailable',
                          color: c.cyan,
                        ),
                        const SizedBox(width: 8),
                        _telemetryMetricBox(
                          context,
                          label: 'IMU Accel',
                          value: hw.accelMagnitudeG != null
                              ? '${hw.accelMagnitudeG!.toStringAsFixed(2)}G'
                              : 'Unavailable',
                          color: c.blue,
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),

                    // Sensor Hardware Readiness Indicators (Real Only)
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: [
                        StatusBadge(
                          label: hw.mpu6050Ready
                              ? 'MPU6050 ACTIVE'
                              : 'MPU6050 OFFLINE',
                          tone: hw.mpu6050Ready
                              ? StatusBadgeTone.success
                              : StatusBadgeTone.neutral,
                          compact: true,
                        ),
                        StatusBadge(
                          label: hw.max30102Ready
                              ? 'MAX30102 ACTIVE'
                              : 'MAX30102 OFFLINE',
                          tone: hw.max30102Ready
                              ? StatusBadgeTone.success
                              : StatusBadgeTone.neutral,
                          compact: true,
                        ),
                        StatusBadge(
                          label: hw.pairingStatus,
                          tone: hw.pairingStatus == 'PAIRED'
                              ? StatusBadgeTone.info
                              : StatusBadgeTone.warning,
                          compact: true,
                        ),
                      ],
                    ),

                    if (hw.errorMessage != null) ...[
                      const SizedBox(height: 10),
                      Text(
                        hw.errorMessage!,
                        style: TextStyle(fontSize: 12, color: c.danger),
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
                      'Scan via Bluetooth LE below or claim an enrolled device ID.',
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
                                  d.name,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w700,
                                    color: c.textPrimary,
                                  ),
                                ),
                                Text(
                                  'ID: ${d.deviceIdentifier} · ${d.status}',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: c.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            tooltip: 'Remove Paired Device',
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

              // BLE GATT Scan & Connection Card
              SaaSCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SectionHeader(
                      title: 'Bluetooth LE Gateway',
                      subtitle: 'Scan nearby ESP32 DevKit v1 GATT service (0xFFF0)',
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
                              hw.isBleScanning ? 'Stop Scan' : 'Scan BLE Nodes',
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
                    if (hw.discoveredDevices.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      ...hw.discoveredDevices.take(5).map((r) {
                        final name = r.device.platformName.isNotEmpty
                            ? r.device.platformName
                            : r.device.remoteId.str;
                        return ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          leading: Icon(Icons.bluetooth, color: c.blue),
                          title: Text(name),
                          subtitle: Text('RSSI: ${r.rssi} dBm'),
                          trailing: OutlinedButton(
                            onPressed: () =>
                                notifier.connectToBleDevice(r.device),
                            child: const Text('Connect'),
                          ),
                        );
                      }),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Cloud Device Pairing Claim
              SaaSCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SectionHeader(
                      title: 'Claim Device on Cloud API',
                      subtitle:
                          'Cryptographic challenge & token provisioning via /api/v1/devices',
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
                    TextField(
                      controller: _secretController,
                      decoration: const InputDecoration(
                        labelText: 'Device Pairing Code',
                        hintText: 'Enter code from ESP32 serial/OLED',
                      ),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: () async {
                        final id = _deviceIdController.text.trim();
                        final challenge = await notifier.requestPairingChallenge(
                          id,
                        );
                        if (challenge == null || !context.mounted) return;
                        final token = await notifier.claimDevice(
                          deviceIdentifier: id,
                          challengeToken: challenge,
                          secretCode: _secretController.text.trim(),
                        );
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                token != null
                                    ? 'Device claimed & synced with Neon PostgreSQL.'
                                    : 'Device pairing failed. Check code & server.',
                              ),
                            ),
                          );
                        }
                      },
                      child: const Text('Request Challenge & Claim Device'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Wi-Fi Provisioning & Hardware Commands (Enabled when BLE connected)
              SaaSCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SectionHeader(
                      title: 'Wi-Fi Credential Provisioning (BLE)',
                      subtitle:
                          'Writes SSID/password over GATT only when hardware is connected',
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
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: !hw.isConnected
                                ? null
                                : () => notifier.sendWifiProvisioning(
                                    _ssidController.text.trim(),
                                    _wifiPassController.text,
                                  ),
                            child: const Text('Send Wi-Fi'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: OutlinedButton(
                            onPressed: !hw.isConnected
                                ? null
                                : () => notifier.sendSimulateImpact(),
                            child: const Text('Hardware Test'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    TextButton.icon(
                      onPressed: () {
                        ref
                            .read(emergencyNotifierProvider.notifier)
                            .triggerIncomingSmartwatchAlert(
                              incidentId: 'wear-check',
                              reason: 'Wearable Listener Diagnostic Alert',
                              peakAccelG: 3.6,
                            );
                        context.push('/sos');
                      },
                      icon: const Icon(AppIcons.watch, size: 17),
                      label: const Text('Test Wear OS Alert Route'),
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
              style: TextStyle(fontSize: 11, color: c.textSecondary),
            ),
            const SizedBox(height: 3),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: missing ? 12 : 15,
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
