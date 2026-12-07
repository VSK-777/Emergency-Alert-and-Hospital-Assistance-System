import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/auth_provider.dart';
import '../../providers/connectivity_provider.dart';
import '../../providers/emergency_provider.dart';
import '../../providers/hardware_triage_provider.dart';
import '../../providers/hospital_provider.dart';
import '../../providers/location_provider.dart';
import '../../providers/notification_provider.dart';
import '../../providers/theme_provider.dart';
import '../../services/external_launcher_service.dart';
import '../../widgets/saas_ui.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  String _selectedCategory = 'MEDICAL_EMERGENCY';

  static const _categories = [
    ('MEDICAL_EMERGENCY', 'Medical'),
    ('ROAD_ACCIDENT', 'Accident'),
    ('CARDIAC_ARREST', 'Cardiac'),
    ('SEVERE_BLEEDING', 'Bleeding'),
  ];

  Future<void> _refreshAll() async {
    await Future.wait([
      ref.read(backendHealthProvider.notifier).checkHealth(),
      ref.read(locationNotifierProvider.notifier).refreshLocation(),
      ref.read(emergencyNotifierProvider.notifier).refreshIncidents(),
      ref.read(hardwareTriageNotifierProvider.notifier).loadRegisteredDevices(),
    ]);
    ref.invalidate(hospitalsProvider);
  }

  void _triggerSos() {
    ref
        .read(emergencyNotifierProvider.notifier)
        .startEmergencyCountdown(
          source: 'MOBILE_SOS',
          category: _selectedCategory,
          reason: 'Mobile SOS triggered by user ($_selectedCategory)',
          seconds: 5,
        );
    context.push('/sos');
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final user = ref.watch(authNotifierProvider).user;
    final health = ref.watch(backendHealthProvider);
    final loc = ref.watch(locationNotifierProvider);
    final emergency = ref.watch(emergencyNotifierProvider);
    final hardware = ref.watch(hardwareTriageNotifierProvider);
    final hospitalsAsync = ref.watch(hospitalsProvider);
    final unread = ref.watch(notificationNotifierProvider).unreadCount;
    final isDark = context.isDarkMode;

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: const VitalGuardBrandLockup(iconSize: 34, compact: true),
        actions: [
          Stack(
            alignment: Alignment.center,
            children: [
              IconButton(
                tooltip: 'Notifications',
                icon: const Icon(AppIcons.notifications, size: 22),
                onPressed: () => context.push('/notifications'),
              ),
              if (unread > 0)
                Positioned(
                  right: 9,
                  top: 9,
                  child: Container(
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      color: c.danger,
                      shape: BoxShape.circle,
                    ),
                    child: Text(
                      unread > 9 ? '9+' : '$unread',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 9,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ),
            ],
          ),
          IconButton(
            tooltip: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
            icon: Icon(
              isDark ? Icons.wb_sunny_outlined : Icons.dark_mode_outlined,
              size: 21,
            ),
            onPressed: () =>
                ref.read(themeModeProvider.notifier).toggleLightDark(context),
          ),
          Padding(
            padding: const EdgeInsets.only(right: 12, left: 2),
            child: InkWell(
              onTap: () => context.push('/profile'),
              borderRadius: BorderRadius.circular(20),
              child: CircleAvatar(
                radius: 16,
                backgroundColor: c.blue.withValues(alpha: 0.14),
                child: Text(
                  (user?.fullName.isNotEmpty == true ? user!.fullName[0] : 'U')
                      .toUpperCase(),
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: c.blue,
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refreshAll,
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Online Spring Boot + Neon PostgreSQL Health Strip
              ConnectionStatusBanner(
                isChecking: health.isChecking,
                hasInternet: health.hasInternet,
                isBackendReachable: health.isBackendReachable,
                latencyMs: health.latencyMs,
                detailMessage: health.detailMessage,
                onRetry: () =>
                    ref.read(backendHealthProvider.notifier).checkHealth(),
              ),
              const SizedBox(height: 12),

              // Compact Welcome + GPS Location Readiness Bar
              SaaSCard(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 12,
                ),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(9),
                      decoration: BoxDecoration(
                        color: (loc.isGpsLive ? c.success : c.warning)
                            .withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Icon(
                        AppIcons.locationGps,
                        size: 20,
                        color: loc.isGpsLive ? c.success : c.warning,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Hello, ${user?.fullName.split(' ').first ?? 'Citizen'}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 14.5,
                              fontWeight: FontWeight.w700,
                              color: c.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            loc.isGpsLive
                                ? 'GPS Locked (${loc.latitude.toStringAsFixed(4)}, ${loc.longitude.toStringAsFixed(4)})'
                                : (loc.statusMessage ??
                                      'Acquiring live GPS fix...'),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 11.5,
                              color: c.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Refresh GPS',
                      onPressed: loc.isLoading
                          ? null
                          : () => ref
                                .read(locationNotifierProvider.notifier)
                                .refreshLocation(),
                      icon: loc.isLoading
                          ? SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: c.blue,
                              ),
                            )
                          : Icon(Icons.my_location_rounded, color: c.blue),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // Active Emergency Alert Banner if an incident is live in Neon PostgreSQL
              if (emergency.isEmergencyActive &&
                  emergency.activeIncident != null) ...[
                SaaSCard(
                  onTap: () => context.push('/sos'),
                  backgroundColor: c.danger.withValues(alpha: 0.10),
                  borderColor: c.danger,
                  padding: const EdgeInsets.all(15),
                  child: Row(
                    children: [
                      Icon(AppIcons.alertCritical, color: c.danger, size: 26),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'ACTIVE SOS: ${emergency.activeIncident!.status.replaceAll('_', ' ')}',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w800,
                                color: c.danger,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              emergency.activeIncident!.assignedHospitalName ??
                                  'Hospital and responder dispatch live — tap to track.',
                              style: TextStyle(
                                fontSize: 12,
                                color: c.textPrimary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Icon(Icons.chevron_right_rounded, color: c.danger),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
              ],

              // Primary Hero SOS Emergency Dispatch Card
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [c.navy, const Color(0xFF1A365D)],
                  ),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: c.blue.withValues(alpha: 0.35),
                    width: 1,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: c.danger,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(
                            AppIcons.emergencySos,
                            color: Colors.white,
                            size: 24,
                          ),
                        ),
                        const SizedBox(width: 12),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Instant Emergency Dispatch',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 16,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              SizedBox(height: 2),
                              Text(
                                'Alerts nearest hospital ER, EMS fleet & verified responders',
                                style: TextStyle(
                                  color: Colors.white70,
                                  fontSize: 11.5,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),

                    // Compact Category Pills
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: _categories.map((cat) {
                        final selected = _selectedCategory == cat.$1;
                        return ChoiceChip(
                          label: Text(cat.$2),
                          selected: selected,
                          onSelected: (_) =>
                              setState(() => _selectedCategory = cat.$1),
                          backgroundColor: Colors.white.withValues(alpha: 0.08),
                          selectedColor: c.cyan,
                          labelStyle: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: selected ? c.navy : Colors.white,
                          ),
                          side: BorderSide(
                            color: selected
                                ? c.cyan
                                : Colors.white.withValues(alpha: 0.2),
                          ),
                          visualDensity: VisualDensity.compact,
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),

                    SizedBox(
                      height: 50,
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(
                          backgroundColor: c.danger,
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        onPressed:
                            (!health.hasInternet || emergency.isSubmitting)
                            ? null
                            : _triggerSos,
                        icon: emergency.isSubmitting
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.emergency_share_rounded),
                        label: Text(
                          emergency.isEmergencyActive
                              ? 'VIEW ACTIVE SOS TRACKER'
                              : 'TRIGGER EMERGENCY SOS',
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.4,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),

              // ESP32 Hardware Monitor Summary (Honest Empty / Live State)
              SectionHeader(
                title: 'ESP32 Hardware Triage Node',
                subtitle: 'BLE GATT + Wi-Fi accident detection sensor link',
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    TextButton(
                      onPressed: () => context.push('/simulation'),
                      child: const Text('Simulate'),
                    ),
                    TextButton(
                      onPressed: () => context.push('/hardware'),
                      child: const Text('Configure'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              SaaSCard(
                onTap: () => context.push('/hardware'),
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          hardware.isConnected
                              ? AppIcons.bluetooth
                              : AppIcons.hardware,
                          size: 20,
                          color: hardware.isConnected
                              ? c.success
                              : c.textSecondary,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            hardware.isConnected
                                ? '${hardware.deviceName} Connected'
                                : (hardware.registeredDevices.isNotEmpty
                                      ? 'Paired: ${hardware.registeredDevices.first.deviceIdentifier}'
                                      : 'No Hardware Paired'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: c.textPrimary,
                            ),
                          ),
                        ),
                        StatusBadge(
                          label: hardware.pendingUnconfirmedEvents.isNotEmpty
                              ? 'UNCONFIRMED SOS'
                              : hardware.isTelemetryStale
                              ? 'STALE'
                              : hardware.isConnected
                              ? 'BLE LIVE'
                              : (hardware.hasServerTelemetry
                                    ? 'CLOUD SYNC'
                                    : 'OFFLINE'),
                          tone: hardware.pendingUnconfirmedEvents.isNotEmpty
                              ? StatusBadgeTone.danger
                              : hardware.isTelemetryStale
                              ? StatusBadgeTone.warning
                              : hardware.isConnected
                              ? StatusBadgeTone.success
                              : (hardware.hasServerTelemetry
                                    ? StatusBadgeTone.info
                                    : StatusBadgeTone.neutral),
                          compact: true,
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        _vitalMiniCell(
                          context,
                          'Heart Rate',
                          (!hardware.isTelemetryStale &&
                                  hardware.fingerDetected &&
                                  hardware.heartRateBpm != null)
                              ? '${hardware.heartRateBpm} BPM'
                              : '-- BPM',
                          c.danger,
                        ),
                        const SizedBox(width: 8),
                        _vitalMiniCell(
                          context,
                          'SpO2',
                          (!hardware.isTelemetryStale &&
                                  hardware.fingerDetected &&
                                  hardware.spo2Percent != null)
                              ? '${hardware.spo2Percent}%'
                              : '--%',
                          c.cyan,
                        ),
                        const SizedBox(width: 8),
                        _vitalMiniCell(
                          context,
                          'IMU G-Force',
                          (!hardware.isTelemetryStale &&
                                  hardware.mpu6050Ready &&
                                  hardware.accelMagnitudeG != null)
                              ? '${hardware.accelMagnitudeG!.toStringAsFixed(2)}G'
                              : '-- G',
                          c.blue,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),

              // Clinical & Network Quick Actions Grid
              const SectionHeader(
                title: 'Emergency Care & Tools',
                subtitle: 'Live map, clinical AI, contacts, and records',
              ),
              const SizedBox(height: 10),
              GridView.count(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisCount: 2,
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                childAspectRatio: 2.15,
                children: [
                  _quickActionTile(
                    context,
                    icon: AppIcons.map,
                    color: c.blue,
                    title: 'Live Network Map',
                    subtitle: 'OpenStreetMap OSM',
                    onTap: () => context.push('/map'),
                  ),
                  _quickActionTile(
                    context,
                    icon: AppIcons.triageAi,
                    color: c.purple,
                    title: 'AI Triage Guide',
                    subtitle: 'Clinical instructions',
                    onTap: () => context.push('/ai'),
                  ),
                  _quickActionTile(
                    context,
                    icon: AppIcons.firstAid,
                    color: c.success,
                    title: 'First Aid Manual',
                    subtitle: 'CPR & trauma care',
                    onTap: () => context.push('/first-aid'),
                  ),
                  _quickActionTile(
                    context,
                    icon: AppIcons.contacts,
                    color: c.warning,
                    title: 'Emergency Contacts',
                    subtitle: 'Trusted ICE list',
                    onTap: () => context.push('/contacts'),
                  ),
                  _quickActionTile(
                    context,
                    icon: AppIcons.expenses,
                    color: c.cyan,
                    title: 'Medical Expenses',
                    subtitle: 'Bills & insurance log',
                    onTap: () => context.push('/expenses'),
                  ),
                  _quickActionTile(
                    context,
                    icon: AppIcons.hardware,
                    color: c.navy,
                    title: 'ESP32 Hardware',
                    subtitle: 'Sensor & Wi-Fi link',
                    onTap: () => context.push('/hardware'),
                  ),
                  _quickActionTile(
                    context,
                    icon: Icons.science_outlined,
                    color: c.blue,
                    title: 'CSP Simulation',
                    subtitle: 'Bench & 4-tier test',
                    onTap: () => context.push('/simulation'),
                  ),
                  _quickActionTile(
                    context,
                    icon: AppIcons.notifications,
                    color: c.danger,
                    title: 'Alert Feed',
                    subtitle: 'Live notifications',
                    onTap: () => context.push('/notifications'),
                  ),
                ],
              ),
              const SizedBox(height: 20),

              // Nearby Verified Partner Hospitals (Live Neon Data)
              SectionHeader(
                title: 'Verified Partner Hospitals',
                subtitle: 'Live ICU beds & ambulance counts from Neon DB',
                trailing: TextButton(
                  onPressed: () => context.push('/hospitals'),
                  child: const Text('See All'),
                ),
              ),
              const SizedBox(height: 10),
              hospitalsAsync.when(
                loading: () => const SaaSCard(
                  padding: EdgeInsets.all(24),
                  child: Center(child: CircularProgressIndicator()),
                ),
                error: (err, _) => SaaSErrorState(
                  message: err.toString(),
                  onRetry: () => ref.invalidate(hospitalsProvider),
                ),
                data: (hospitals) {
                  if (hospitals.isEmpty) {
                    return SaaSEmptyState(
                      icon: AppIcons.hospital,
                      title: 'No Verified Hospitals Returned',
                      message:
                          'Pull to refresh or verify internet connectivity.',
                      actionLabel: 'Retry',
                      onAction: () => ref.invalidate(hospitalsProvider),
                    );
                  }
                  final preview = hospitals.take(3).toList();
                  return Column(
                    children: preview
                        .map(
                          (h) => Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: MobileHospitalCard(
                              hospital: h,
                              onCallPressed: () async {
                                final ok =
                                    await ExternalLauncherService.dialPhone(
                                      h.phoneNumber,
                                    );
                                if (!ok && context.mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        'Dial ER Desk directly: ${h.phoneNumber}',
                                      ),
                                    ),
                                  );
                                }
                              },
                              onDirectionsPressed: () async {
                                await ExternalLauncherService.openOpenStreetMapDirections(
                                  targetLat: h.latitude,
                                  targetLng: h.longitude,
                                  originLat: loc.isGpsLive
                                      ? loc.latitude
                                      : null,
                                  originLng: loc.isGpsLive
                                      ? loc.longitude
                                      : null,
                                );
                              },
                            ),
                          ),
                        )
                        .toList(),
                  );
                },
              ),
              const SizedBox(height: 12),

              // Digital Medical ID Card
              const SectionHeader(
                title: 'Digital Medical ID',
                subtitle: 'Shared automatically with attending ER on dispatch',
              ),
              const SizedBox(height: 8),
              MedicalIdCard(
                user: user,
                onEdit: () => context.push('/profile'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _vitalMiniCell(
    BuildContext context,
    String label,
    String value,
    Color color,
  ) {
    final c = context.appColors;
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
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
            const SizedBox(height: 2),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w800,
                color: value.startsWith('--') ? c.textSecondary : color,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _quickActionTile(
    BuildContext context, {
    required IconData icon,
    required Color color,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
  }) {
    final c = context.appColors;
    return SaaSCard(
      onTap: onTap,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(9),
            ),
            child: Icon(icon, size: 19, color: color),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: c.textPrimary,
                  ),
                ),
                Text(
                  subtitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 10.5, color: c.textSecondary),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
