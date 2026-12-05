import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/admin_provider.dart';
import '../../providers/auth_provider.dart';
import '../../providers/connectivity_provider.dart';
import '../../providers/theme_provider.dart';
import '../../widgets/saas_ui.dart';

class AdminDashboardScreen extends ConsumerWidget {
  final int sectionIndex; // 0 = Command Overview, 1 = Incidents, 2 = Network

  const AdminDashboardScreen({super.key, this.sectionIndex = 0});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.appColors;
    final role = ref.watch(authNotifierProvider).user?.role ?? 'CITIZEN';
    final health = ref.watch(backendHealthProvider);
    final state = ref.watch(adminNotifierProvider);
    final notifier = ref.read(adminNotifierProvider.notifier);
    final isDark = context.isDarkMode;

    if (role != 'ADMIN') {
      return Scaffold(
        appBar: AppBar(title: const Text('System Administration')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: SaaSEmptyState(
              icon: Icons.admin_panel_settings_outlined,
              title: 'Administrator Role Required',
              message: 'Network command tools are restricted to ADMIN users.',
              actionLabel: 'Back to Home',
              onAction: () => context.go('/home'),
            ),
          ),
        ),
      );
    }

    final title = switch (sectionIndex) {
      1 => 'System Incident Monitor',
      2 => 'Network Partners & Fleet',
      _ => 'Admin Command Center',
    };

    return Scaffold(
      appBar: AppBar(
        title: Text(title),
        actions: [
          IconButton(
            tooltip: isDark ? 'Light Mode' : 'Dark Mode',
            icon: Icon(
              isDark ? Icons.wb_sunny_outlined : Icons.dark_mode_outlined,
            ),
            onPressed: () =>
                ref.read(themeModeProvider.notifier).toggleLightDark(context),
          ),
          IconButton(
            tooltip: 'Sync Network Data',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => notifier.loadAdminDashboard(),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => notifier.loadAdminDashboard(),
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
                  notifier.loadAdminDashboard();
                },
              ),
              const SizedBox(height: 12),

              if (state.errorMessage != null) ...[
                SaaSErrorState(
                  message: state.errorMessage!,
                  onRetry: () => notifier.loadAdminDashboard(),
                ),
                const SizedBox(height: 12),
              ],

              if (sectionIndex == 0) ...[
                const SectionHeader(
                  title: 'Live Grid Telemetry',
                  subtitle: 'Aggregated directly from Neon PostgreSQL',
                ),
                const SizedBox(height: 10),
                GridView.count(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisCount: 2,
                  crossAxisSpacing: 10,
                  mainAxisSpacing: 10,
                  childAspectRatio: 1.5,
                  children: [
                    SaaSStatCard(
                      label: 'Active SOS',
                      value: '${state.statInt('activeEmergencies')}',
                      icon: AppIcons.alertCritical,
                      accentColor: c.danger,
                      footnote: '${state.statInt('pendingEmergencies')} pending',
                    ),
                    SaaSStatCard(
                      label: 'Hospitals',
                      value: '${state.statInt('totalHospitals')}',
                      icon: AppIcons.hospital,
                      accentColor: c.blue,
                      footnote:
                          '${state.statInt('pendingHospitalAcknowledgements')} unacked',
                    ),
                    SaaSStatCard(
                      label: 'Responders',
                      value: '${state.statInt('availableResponders')}',
                      icon: AppIcons.responder,
                      accentColor: c.success,
                      footnote: '${state.statInt('totalResponders')} registered',
                    ),
                    SaaSStatCard(
                      label: 'Total Users',
                      value: '${state.statInt('totalUsers')}',
                      icon: AppIcons.profile,
                      accentColor: c.cyan,
                      footnote: '${state.statInt('registeredDevices')} devices',
                    ),
                  ],
                ),
                const SizedBox(height: 18),
                const SectionHeader(
                  title: 'Immutable Audit Trail',
                  subtitle: 'Recent Spring Boot operational log events',
                ),
                const SizedBox(height: 10),
                if (state.auditLogs.isEmpty)
                  const SaaSEmptyState(
                    icon: Icons.history_rounded,
                    title: 'No Audit Events Loaded',
                    message: 'Pull to fetch latest audit trail from server.',
                  )
                else
                  ...state.auditLogs.take(12).map(
                        (log) => Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: SaaSCard(
                            padding: const EdgeInsets.all(12),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    StatusBadge(
                                      label: log.action,
                                      tone: StatusBadgeTone.info,
                                      compact: true,
                                    ),
                                    Text(
                                      log.actorEmail,
                                      style: TextStyle(
                                        fontSize: 11,
                                        color: c.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  log.details,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    color: c.textPrimary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
              ] else if (sectionIndex == 1) ...[
                SectionHeader(
                  title: 'All Network Incidents (${state.allIncidents.length})',
                  subtitle: 'Monitor and override emergency status',
                ),
                const SizedBox(height: 10),
                if (state.allIncidents.isEmpty)
                  const SaaSEmptyState(
                    icon: AppIcons.emergencySos,
                    title: 'No Incidents Recorded',
                    message: 'System emergency history is clear.',
                  )
                else
                  ...state.allIncidents.map(
                    (inc) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: SaaSCard(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                StatusBadge.forIncidentStatus(inc.status),
                                Text(
                                  inc.source.replaceAll('_', ' '),
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                    color: c.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Text(
                              inc.detectionReason,
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: c.textPrimary,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Patient: ${inc.patientName ?? 'Citizen'} · Hospital: ${inc.assignedHospitalName ?? 'Unassigned'}',
                              style: TextStyle(
                                fontSize: 12,
                                color: c.textSecondary,
                              ),
                            ),
                            if (inc.status != 'RESOLVED' &&
                                inc.status != 'CANCELLED') ...[
                              const SizedBox(height: 10),
                              Align(
                                alignment: Alignment.centerRight,
                                child: FilledButton(
                                  style: FilledButton.styleFrom(
                                    backgroundColor: c.success,
                                    minimumSize: const Size(0, 36),
                                  ),
                                  onPressed: () => notifier.updateIncidentStatus(
                                    inc.id,
                                    'RESOLVED',
                                  ),
                                  child: const Text('Mark Resolved'),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                  ),
              ] else ...[
                SectionHeader(
                  title: 'Partner Hospitals (${state.hospitals.length})',
                  subtitle: 'Verified trauma facilities',
                ),
                const SizedBox(height: 10),
                ...state.hospitals.map(
                  (h) => Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: SaaSCard(
                      padding: const EdgeInsets.all(13),
                      child: Row(
                        children: [
                          Icon(AppIcons.hospital, color: c.blue, size: 22),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  h.name,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w700,
                                    color: c.textPrimary,
                                  ),
                                ),
                                Text(
                                  'ICU: ${h.availableIcus} · ER: ${h.emergencyCapacity} · Fleet: ${h.availableAmbulances}',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: c.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                SectionHeader(
                  title: 'Responders Verification (${state.responders.length})',
                  subtitle: 'Verify volunteer emergency responders',
                ),
                const SizedBox(height: 10),
                ...state.responders.map(
                  (r) => Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: SaaSCard(
                      padding: const EdgeInsets.all(13),
                      child: Row(
                        children: [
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
                                  '${r.organization} · ${r.verificationStatus}',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: c.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          if (r.verificationStatus != 'VERIFIED')
                            FilledButton(
                              style: FilledButton.styleFrom(
                                minimumSize: const Size(0, 34),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                ),
                              ),
                              onPressed: () =>
                                  notifier.verifyResponder(r.id, 'VERIFIED'),
                              child: const Text('Verify'),
                            )
                          else
                            const StatusBadge(
                              label: 'VERIFIED',
                              tone: StatusBadgeTone.success,
                              compact: true,
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
