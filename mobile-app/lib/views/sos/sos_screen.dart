import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/connectivity_provider.dart';
import '../../providers/emergency_provider.dart';
import '../../providers/hospital_provider.dart';
import '../../providers/location_provider.dart';
import '../../widgets/accident_zone_map.dart';
import '../../widgets/saas_ui.dart';

class SosScreen extends ConsumerStatefulWidget {
  const SosScreen({super.key});

  @override
  ConsumerState<SosScreen> createState() => _SosScreenState();
}

class _SosScreenState extends ConsumerState<SosScreen> {
  String _selectedCategory = 'MEDICAL_EMERGENCY';

  static const _emergencyTypes = [
    ('MEDICAL_EMERGENCY', 'Medical Emergency', Icons.medical_services_outlined),
    ('ROAD_ACCIDENT', 'Road Accident', Icons.car_crash_outlined),
    ('CARDIAC_ARREST', 'Cardiac Arrest', Icons.monitor_heart_outlined),
    ('SEVERE_BLEEDING', 'Severe Bleeding', Icons.bloodtype_outlined),
    ('FALL', 'Severe Fall', Icons.personal_injury_outlined),
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final state = ref.watch(emergencyNotifierProvider);
    final health = ref.watch(backendHealthProvider);
    final loc = ref.watch(locationNotifierProvider);
    final hospitals = ref.watch(hospitalsProvider).valueOrNull ?? const [];
    final notifier = ref.read(emergencyNotifierProvider.notifier);

    return Scaffold(
      appBar: AppBar(
        title: const Text('SOS Emergency Dispatch'),
        actions: [
          IconButton(
            tooltip: 'Sync Active Incident',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => notifier.refreshIncidents(),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => notifier.refreshIncidents(),
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ConnectionStatusBanner(
                isChecking: health.isChecking,
                hasInternet: health.hasInternet,
                isBackendReachable: health.isBackendReachable,
                latencyMs: health.latencyMs,
                detailMessage: health.detailMessage,
                onRetry: () =>
                    ref.read(backendHealthProvider.notifier).checkHealth(),
              ),
              const SizedBox(height: 14),

              if (state.lastError != null) ...[
                SaaSErrorState(
                  title: 'Dispatch Communication Issue',
                  message: state.lastError!,
                  onRetry: () => notifier.refreshIncidents(),
                ),
                const SizedBox(height: 14),
              ],

              // CASE 1: Countdown Confirmation Window
              if (state.isCountingDown) ...[
                SaaSCard(
                  backgroundColor: c.danger.withValues(alpha: 0.08),
                  borderColor: c.danger,
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    children: [
                      const StatusBadge(
                        label: 'SAFETY CONFIRMATION WINDOW',
                        tone: StatusBadgeTone.danger,
                        icon: Icons.timer_outlined,
                      ),
                      const SizedBox(height: 14),
                      Text(
                        '${state.countdownSeconds}',
                        style: TextStyle(
                          fontSize: 56,
                          fontWeight: FontWeight.w900,
                          color: c.danger,
                          height: 1.0,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Dispatching SOS to Spring Boot Emergency Grid in ${state.countdownSeconds}s',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w600,
                          color: c.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        state.pendingReason ?? 'Manual SOS trigger',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 12, color: c.textSecondary),
                      ),
                      const SizedBox(height: 18),
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton(
                              onPressed: () => notifier.cancelEmergency(),
                              child: const Text('Cancel Alert'),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: FilledButton(
                              style: FilledButton.styleFrom(
                                backgroundColor: c.danger,
                              ),
                              onPressed: state.isSubmitting
                                  ? null
                                  : () =>
                                        notifier.confirmAndDispatchEmergency(),
                              child: const Text('Dispatch Now'),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      EmbeddedAccidentZoneMap(
                        center: loc.hasFix
                            ? LatLng(loc.latitude!, loc.longitude!)
                            : null,
                        activeZone: loc.hasFix
                            ? AccidentZoneEntry(
                                id: 'pending-sos-countdown',
                                point: LatLng(loc.latitude!, loc.longitude!),
                                sourceCode: state.pendingSource ?? 'MOBILE_SOS',
                                sourceLabel: formatAccidentZoneSourceLabel(
                                  state.pendingSource ?? 'MOBILE_SOS',
                                ),
                                status: 'COUNTDOWN (${state.countdownSeconds}s)',
                                reason: state.pendingReason ??
                                    'Phone SOS Countdown Active',
                                isCountingDown: true,
                                countdownSeconds: state.countdownSeconds,
                              )
                            : null,
                        hospitals: hospitals,
                        height: 190,
                        onOpenFullMap: () => context.push('/map'),
                      ),
                    ],
                  ),
                ),
              ]
              // CASE 2: Submitting to Spring Boot + Neon PostgreSQL
              else if (state.isSubmitting) ...[
                SaaSCard(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    children: [
                      CircularProgressIndicator(color: c.danger),
                      const SizedBox(height: 16),
                      Text(
                        'Sending SOS to Cloud Emergency Grid...',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: c.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Waiting for Spring Boot & Neon PostgreSQL dispatch confirmation.',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 12, color: c.textSecondary),
                      ),
                    ],
                  ),
                ),
              ]
              // CASE 3: Confirmed Active Incident in Neon PostgreSQL
              else if (state.isEmergencyActive &&
                  state.activeIncident != null) ...[
                _buildActiveTracker(context, state.activeIncident!, notifier),
              ]
              // CASE 4: Ready to Dispatch Manual SOS
              else ...[
                SaaSCard(
                  padding: const EdgeInsets.all(18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const SectionHeader(
                        title: 'Select Emergency Type',
                        subtitle:
                            'Tagged to your Neon PostgreSQL incident record for hospital triage',
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: _emergencyTypes.map((t) {
                          final selected = _selectedCategory == t.$1;
                          return ChoiceChip(
                            avatar: Icon(
                              t.$3,
                              size: 16,
                              color: selected ? Colors.white : c.textSecondary,
                            ),
                            label: Text(t.$2),
                            selected: selected,
                            onSelected: (_) =>
                                setState(() => _selectedCategory = t.$1),
                            selectedColor: c.danger,
                            labelStyle: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: selected ? Colors.white : c.textPrimary,
                            ),
                          );
                        }).toList(),
                      ),
                      const SizedBox(height: 14),
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: c.surfaceSecondary,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Row(
                          children: [
                            Icon(
                              AppIcons.locationGps,
                              size: 16,
                              color: loc.isGpsLive ? c.success : c.warning,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                loc.hasFix
                                    ? (loc.isGpsLive
                                          ? 'Live Present GPS: ${loc.latitude!.toStringAsFixed(5)}, ${loc.longitude!.toStringAsFixed(5)}'
                                          : 'Cached Real GPS: ${loc.latitude!.toStringAsFixed(4)}, ${loc.longitude!.toStringAsFixed(4)}')
                                    : 'GPS Pending — Tap Refresh before SOS',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: c.textSecondary,
                                ),
                              ),
                            ),
                            TextButton(
                              onPressed: () => ref
                                  .read(locationNotifierProvider.notifier)
                                  .refreshLocation(),
                              child: const Text(
                                'Refresh',
                                style: TextStyle(fontSize: 11.5),
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (!health.hasInternet) ...[
                        const SizedBox(height: 10),
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: c.warning.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: c.warning),
                          ),
                          child: Row(
                            children: [
                              Icon(Icons.offline_bolt_rounded, color: c.warning, size: 17),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  'Offline Mode: SOS will save at your present GPS pin and auto-sync when online.',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w600,
                                    color: c.textPrimary,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                      const SizedBox(height: 18),
                      SizedBox(
                        height: 54,
                        child: FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: c.danger,
                          ),
                          onPressed: () => notifier.startEmergencyCountdown(
                            source: 'MOBILE_SOS',
                            category: _selectedCategory,
                            reason: 'Mobile SOS Alert ($_selectedCategory)',
                            seconds: 5,
                          ),
                          icon: const Icon(Icons.emergency_share_rounded),
                          label: const Text(
                            'INITIATE EMERGENCY SOS (5s)',
                            style: TextStyle(
                              fontSize: 14.5,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildActiveTracker(
    BuildContext context,
    dynamic incident,
    EmergencyNotifier notifier,
  ) {
    final c = context.appColors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SaaSCard(
          backgroundColor: c.danger.withValues(alpha: 0.08),
          borderColor: c.danger,
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  StatusBadge.forIncidentStatus(incident.status),
                  Text(
                    '#${incident.id.substring(0, incident.id.length > 8 ? 8 : incident.id.length)}',
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w700,
                      color: c.textSecondary,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                incident.detectionReason,
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: c.textPrimary,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Coordinates: ${incident.latitude.toStringAsFixed(5)}, ${incident.longitude.toStringAsFixed(5)}',
                style: TextStyle(fontSize: 12, color: c.textSecondary),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        EmbeddedAccidentZoneMap(
          center: LatLng(incident.latitude, incident.longitude),
          activeZone: buildIncidentAccidentZoneEntry(incident),
          hospitals: ref.watch(hospitalsProvider).valueOrNull ?? const [],
          height: 205,
          onOpenFullMap: () => context.push('/map'),
        ),
        const SizedBox(height: 12),

        // Coordinated Units
        _unitStatusCard(
          context,
          icon: AppIcons.hospital,
          color: c.blue,
          title:
              incident.assignedHospitalName ??
              'Nearest Partner Hospital Lookup',
          statusLabel:
              incident.hospitalAcknowledgement ??
              (incident.assignedHospitalName != null ? 'PRE-ALERTED' : 'PENDING'),
          detail: incident.hospitalPreparationStatus != null
              ? 'ER Prep: ${incident.hospitalPreparationStatus!.replaceAll('_', ' ')}'
              : 'Waiting for hospital desk confirmation.',
          actionText: 'Hospitals',
          onAction: () => context.push('/hospitals'),
        ),
        const SizedBox(height: 10),

        _unitStatusCard(
          context,
          icon: AppIcons.responder,
          color: c.success,
          title:
              incident.assignedResponderName ??
              'Awaiting Nearest Certified Responder',
          statusLabel: incident.responderAcceptanceStatus ?? 'PINGING',
          detail: incident.assignedResponderName != null
              ? 'Responder assigned and synced via Spring Boot.'
              : 'Broadcasting proximity alert to online responders.',
          actionText: 'Live Map',
          onAction: () => context.push('/map'),
        ),
        const SizedBox(height: 10),

        _unitStatusCard(
          context,
          icon: AppIcons.ambulance,
          color: c.warning,
          title: incident.assignedAmbulanceReg != null
              ? 'Ambulance ${incident.assignedAmbulanceReg}'
              : 'Ambulance Fleet Allocation',
          statusLabel: incident.assignedAmbulanceReg != null
              ? 'DISPATCHED'
              : 'SEARCHING',
          detail: incident.assignedAmbulanceReg != null
              ? 'ALS/BLS unit dispatched toward patient GPS.'
              : 'Coordinating fleet availability with partner hospitals.',
          actionText: 'Track Fleet',
          onAction: () => context.push('/ambulance'),
        ),
        const SizedBox(height: 16),

        Row(
          children: [
            Expanded(
              child: FilledButton.icon(
                onPressed: () => context.push('/map'),
                icon: const Icon(AppIcons.map, size: 17),
                label: const Text('Live Map'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: c.purple),
                onPressed: () => context.push('/ai'),
                icon: const Icon(AppIcons.triageAi, size: 17),
                label: const Text('AI First Aid'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),

        OutlinedButton.icon(
          onPressed: () async {
            final cancelled = await notifier.cancelEmergency();
            if (cancelled && context.mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Incident cancelled/resolved on cloud server.'),
                ),
              );
            }
          },
          icon: const Icon(Icons.check_circle_outline_rounded),
          label: const Text('Cancel / Close Emergency'),
        ),
      ],
    );
  }

  Widget _unitStatusCard(
    BuildContext context, {
    required IconData icon,
    required Color color,
    required String title,
    required String statusLabel,
    required String detail,
    required String actionText,
    required VoidCallback onAction,
  }) {
    final c = context.appColors;
    return SaaSCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, color: color, size: 20),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  title,
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: c.textPrimary,
                  ),
                ),
              ),
              StatusBadge(label: statusLabel, tone: StatusBadgeTone.info, compact: true),
            ],
          ),
          const SizedBox(height: 6),
          Text(detail, style: TextStyle(fontSize: 12, color: c.textSecondary)),
          const SizedBox(height: 10),
          Align(
            alignment: Alignment.centerRight,
            child: OutlinedButton(
              onPressed: onAction,
              style: OutlinedButton.styleFrom(
                minimumSize: const Size(0, 34),
                padding: const EdgeInsets.symmetric(horizontal: 12),
              ),
              child: Text(actionText, style: const TextStyle(fontSize: 12)),
            ),
          ),
        ],
      ),
    );
  }
}
