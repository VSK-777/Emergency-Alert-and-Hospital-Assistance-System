import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../models/incident_model.dart';
import '../../providers/auth_provider.dart';
import '../../providers/connectivity_provider.dart';
import '../../providers/location_provider.dart';
import '../../providers/responder_provider.dart';
import '../../providers/theme_provider.dart';
import '../../services/external_launcher_service.dart';
import '../../widgets/saas_ui.dart';

class ResponderDashboardScreen extends ConsumerStatefulWidget {
  const ResponderDashboardScreen({super.key});

  @override
  ConsumerState<ResponderDashboardScreen> createState() =>
      _ResponderDashboardScreenState();
}

class _ResponderDashboardScreenState
    extends ConsumerState<ResponderDashboardScreen> {
  Future<void> _refresh() async {
    await ref.read(locationNotifierProvider.notifier).refreshLocation();
    await ref
        .read(responderNotifierProvider.notifier)
        .loadResponderDashboard();
  }

  Future<void> _showDeclineDialog(String incidentId) async {
    final controller = TextEditingController();
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Decline Assignment'),
        content: TextField(
          controller: controller,
          decoration: const InputDecoration(
            labelText: 'Reason (Optional)',
            hintText: 'e.g., Attending another patient / Out of range',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: context.appColors.danger),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Decline'),
          ),
        ],
      ),
    );

    if (confirm == true && mounted) {
      await ref
          .read(responderNotifierProvider.notifier)
          .declineAssignment(incidentId, reason: controller.text.trim());
    }
    controller.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final auth = ref.watch(authNotifierProvider);
    final role = auth.user?.role ?? 'CITIZEN';
    final health = ref.watch(backendHealthProvider);
    final loc = ref.watch(locationNotifierProvider);
    final state = ref.watch(responderNotifierProvider);
    final notifier = ref.read(responderNotifierProvider.notifier);
    final isDark = context.isDarkMode;

    if (role != 'RESPONDER' && role != 'ADMIN') {
      return Scaffold(
        appBar: AppBar(title: const Text('Responder Network')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: SaaSEmptyState(
              icon: Icons.lock_outline_rounded,
              title: 'Responder Clearance Required',
              message:
                  'Live incident claim and dispatch status updates are restricted to verified RESPONDER or ADMIN accounts.',
              actionLabel: 'Back to Citizen Portal',
              onAction: () => context.go('/home'),
            ),
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Responder Mission Hub'),
        actions: [
          IconButton(
            tooltip: 'Open Live Map',
            icon: const Icon(AppIcons.map),
            onPressed: () => context.push('/map'),
          ),
          IconButton(
            tooltip: isDark ? 'Light Mode' : 'Dark Mode',
            icon: Icon(
              isDark ? Icons.wb_sunny_outlined : Icons.dark_mode_outlined,
            ),
            onPressed: () =>
                ref.read(themeModeProvider.notifier).toggleLightDark(context),
          ),
          IconButton(
            tooltip: 'Sync Missions',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: state.isLoading ? null : _refresh,
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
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
                onRetry: () {
                  ref.read(backendHealthProvider.notifier).checkHealth();
                  _refresh();
                },
              ),
              const SizedBox(height: 12),

              if (state.errorMessage != null) ...[
                SaaSErrorState(
                  title: 'Responder API Notice',
                  message: state.errorMessage!,
                  onRetry: _refresh,
                ),
                const SizedBox(height: 12),
              ],

              // Responder Duty & Verification Banner
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: state.isAvailable ? c.navy : c.surfaceSecondary,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: state.isAvailable
                        ? c.success.withValues(alpha: 0.45)
                        : c.border,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(9),
                          decoration: BoxDecoration(
                            color: (state.isAvailable ? c.success : c.textSecondary)
                                .withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Icon(
                            AppIcons.responder,
                            color: state.isAvailable
                                ? c.success
                                : c.textSecondary,
                            size: 22,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                state.isAvailable
                                    ? 'ON DUTY · READY FOR DISPATCH'
                                    : 'OFF DUTY · STAND-DOWN',
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w800,
                                  color: state.isAvailable
                                      ? Colors.white
                                      : c.textPrimary,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${state.myResponder?.organization ?? auth.user?.organization ?? 'First Responder Unit'} · ${state.myResponder?.verificationStatus ?? 'VERIFIED'}',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  color: state.isAvailable
                                      ? Colors.white70
                                      : c.textSecondary,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Switch(
                          value: state.isAvailable,
                          activeThumbColor: c.success,
                          onChanged: state.isUpdating
                              ? null
                              : (val) => notifier.toggleAvailability(val),
                        ),
                      ],
                    ),
                    if (state.myResponder != null &&
                        state.myResponder!.skills.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: state.myResponder!.skills
                            .map(
                              (skill) => StatusBadge(
                                label: skill,
                                tone: StatusBadgeTone.success,
                                compact: true,
                              ),
                            )
                            .toList(),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Active Claimed Mission Pipeline
              if (state.activeAssignment != null) ...[
                _buildActiveMissionCard(
                  context,
                  state.activeAssignment!,
                  notifier,
                  loc.isGpsLive ? loc.latitude : null,
                  loc.isGpsLive ? loc.longitude : null,
                ),
                const SizedBox(height: 16),
              ],

              // Eligible Nearby Emergencies (Live DB Queue)
              SectionHeader(
                title: 'Incoming Nearby Emergencies',
                subtitle: 'Live unassigned incidents synced from Neon DB',
                trailing: StatusBadge(
                  label: '${state.nearbyEmergencies.length} PENDING',
                  tone: state.nearbyEmergencies.isEmpty
                      ? StatusBadgeTone.neutral
                      : StatusBadgeTone.danger,
                  compact: true,
                ),
              ),
              const SizedBox(height: 10),

              if (state.isLoading)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 28),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (state.nearbyEmergencies.isEmpty)
                const SaaSEmptyState(
                  icon: Icons.verified_user_outlined,
                  title: 'No Unclaimed Emergencies',
                  message:
                      'Stay available on duty. New alerts near your GPS sector will appear here.',
                )
              else
                ...state.nearbyEmergencies.map(
                  (inc) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _buildEmergencyAlertCard(context, inc, notifier),
                  ),
                ),

              const SizedBox(height: 16),

              // Community Responder Network Roster
              SectionHeader(
                title: 'Verified Responder Grid',
                subtitle: '${state.nearbyResponders.length} responders in sector',
              ),
              const SizedBox(height: 10),
              if (state.nearbyResponders.isEmpty)
                const SaaSEmptyState(
                  icon: AppIcons.responder,
                  title: 'No Responders Listed Nearby',
                  message: 'Pull down to refresh sector roster.',
                )
              else
                ...state.nearbyResponders.map(
                  (r) => Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: SaaSCard(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 12,
                      ),
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 18,
                            backgroundColor: (r.isAvailable ? c.success : c.textSecondary)
                                .withValues(alpha: 0.14),
                            child: Icon(
                              AppIcons.responder,
                              size: 18,
                              color: r.isAvailable ? c.success : c.textSecondary,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  r.fullName,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w700,
                                    color: c.textPrimary,
                                  ),
                                ),
                                Text(
                                  '${r.organization}${r.distanceKm != null ? ' · ${r.distanceKm!.toStringAsFixed(1)} km' : ''}',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: c.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          StatusBadge(
                            label: r.isAvailable ? 'AVAILABLE' : 'OFF DUTY',
                            tone: r.isAvailable
                                ? StatusBadgeTone.success
                                : StatusBadgeTone.neutral,
                            compact: true,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildEmergencyAlertCard(
    BuildContext context,
    IncidentModel inc,
    ResponderNotifier notifier,
  ) {
    final c = context.appColors;
    return SaaSCard(
      borderColor: c.danger.withValues(alpha: 0.5),
      backgroundColor: c.danger.withValues(alpha: 0.05),
      padding: const EdgeInsets.all(15),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              StatusBadge(
                label: inc.source.replaceAll('_', ' '),
                tone: StatusBadgeTone.danger,
                icon: AppIcons.alertCritical,
                compact: true,
              ),
              StatusBadge.forIncidentStatus(inc.status),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            inc.detectionReason,
            style: TextStyle(
              fontSize: 14.5,
              fontWeight: FontWeight.w800,
              color: c.textPrimary,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Patient: ${inc.patientName ?? 'Emergency Citizen'}'
            '${inc.bloodGroup != null ? ' · Blood ${inc.bloodGroup}' : ''}',
            style: TextStyle(fontSize: 12, color: c.textSecondary),
          ),
          if (inc.assignedHospitalName != null) ...[
            const SizedBox(height: 2),
            Text(
              'Hospital Target: ${inc.assignedHospitalName}',
              style: TextStyle(fontSize: 12, color: c.blue),
            ),
          ],
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => _showDeclineDialog(inc.id),
                  child: const Text('Decline'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: c.success),
                  onPressed: () => notifier.claimAssignment(inc.id),
                  icon: const Icon(Icons.check_rounded, size: 17),
                  label: const Text('Claim Mission'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildActiveMissionCard(
    BuildContext context,
    IncidentModel mission,
    ResponderNotifier notifier,
    double? originLat,
    double? originLng,
  ) {
    final c = context.appColors;
    final stages = [
      ('EN_ROUTE', 'En Route'),
      ('ARRIVED', 'Arrived Scene'),
      ('ASSISTANCE_STARTED', 'Care Started'),
      ('COMPLETED', 'Complete & Resolve'),
    ];

    return SaaSCard(
      borderColor: c.success,
      backgroundColor: c.success.withValues(alpha: 0.06),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'ACTIVE MISSION',
                style: TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w800,
                  color: c.success,
                ),
              ),
              StatusBadge.forIncidentStatus(mission.status),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            mission.detectionReason,
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: c.textPrimary,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Patient: ${mission.patientName ?? 'Verified Citizen'}'
            '${mission.bloodGroup != null ? ' · Blood ${mission.bloodGroup}' : ''}'
            '${mission.allergies != null && mission.allergies!.isNotEmpty ? ' · Allergies: ${mission.allergies}' : ''}',
            style: TextStyle(fontSize: 12, color: c.textSecondary),
          ),
          const SizedBox(height: 12),

          Row(
            children: [
              if (mission.patientPhone != null &&
                  mission.patientPhone!.isNotEmpty) ...[
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () =>
                        ExternalLauncherService.dialPhone(mission.patientPhone!),
                    icon: const Icon(Icons.phone_outlined, size: 16),
                    label: const Text('Call Patient'),
                  ),
                ),
                const SizedBox(width: 8),
              ],
              Expanded(
                child: FilledButton.icon(
                  onPressed: () =>
                      ExternalLauncherService.openOpenStreetMapDirections(
                        targetLat: mission.latitude,
                        targetLng: mission.longitude,
                        originLat: originLat,
                        originLng: originLng,
                      ),
                  icon: const Icon(Icons.directions_outlined, size: 16),
                  label: const Text('OSM Directions'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),

          Text(
            'Update Live Mission Pipeline',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: c.textPrimary,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: stages.map((st) {
              final current =
                  (mission.responderAcceptanceStatus ?? mission.status)
                      .toUpperCase() ==
                  st.$1;
              return FilledButton(
                style: FilledButton.styleFrom(
                  backgroundColor: current
                      ? c.success
                      : c.surfaceSecondary,
                  foregroundColor: current ? Colors.white : c.textPrimary,
                  minimumSize: const Size(0, 38),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 6,
                  ),
                ),
                onPressed: () => notifier.updateMissionStage(mission.id, st.$1),
                child: Text(st.$2, style: const TextStyle(fontSize: 12)),
              );
            }).toList(),
          ),
          const SizedBox(height: 10),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton(
              onPressed: () =>
                  notifier.updateMissionStage(mission.id, 'UNABLE_TO_ASSIST'),
              child: Text(
                'Release / Unable to Assist',
                style: TextStyle(fontSize: 12, color: c.danger),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
