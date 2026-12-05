import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/auth_provider.dart';
import '../../providers/emergency_provider.dart';
import '../../providers/hardware_triage_provider.dart';
import '../../widgets/saas_ui.dart';

/// Citizen Medical ID & Care Locker Tab: displays emergency vitals profile,
/// paired ESP32 device snapshot, quick links to Contacts/Expenses, and recent incidents.
class MedicalIdScreen extends ConsumerWidget {
  const MedicalIdScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.appColors;
    final user = ref.watch(authNotifierProvider).user;
    final emergency = ref.watch(emergencyNotifierProvider);
    final hardware = ref.watch(hardwareTriageNotifierProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Digital Medical ID'),
        actions: [
          IconButton(
            tooltip: 'Edit Profile',
            icon: const Icon(Icons.edit_outlined),
            onPressed: () => context.push('/profile'),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await Future.wait([
            ref.read(authNotifierProvider.notifier).checkInitialAuth(),
            ref.read(emergencyNotifierProvider.notifier).refreshIncidents(),
            ref
                .read(hardwareTriageNotifierProvider.notifier)
                .loadRegisteredDevices(),
          ]);
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              MedicalIdCard(
                user: user,
                onEdit: () => context.push('/profile'),
              ),
              const SizedBox(height: 16),

              const SectionHeader(
                title: 'Medical Locker & Preparedness',
                subtitle: 'Synced directly with Neon PostgreSQL & Cloud Vault',
              ),
              const SizedBox(height: 10),

              Row(
                children: [
                  Expanded(
                    child: SaaSCard(
                      onTap: () => context.push('/contacts'),
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(AppIcons.contacts, color: c.warning, size: 22),
                          const SizedBox(height: 8),
                          Text(
                            'Emergency Contacts',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: c.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Manage ICE & alerts',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: c.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: SaaSCard(
                      onTap: () => context.push('/expenses'),
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(AppIcons.expenses, color: c.cyan, size: 22),
                          const SizedBox(height: 8),
                          Text(
                            'Medical Expenses',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: c.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Bills & claims ledger',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: c.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),

              Row(
                children: [
                  Expanded(
                    child: SaaSCard(
                      onTap: () => context.push('/hardware'),
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(
                            AppIcons.hardware,
                            color: hardware.isConnected ? c.success : c.blue,
                            size: 22,
                          ),
                          const SizedBox(height: 8),
                          Text(
                            'ESP32 Sensor Node',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: c.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            hardware.isConnected
                                ? 'BLE Telemetry Active'
                                : (hardware.registeredDevices.isNotEmpty
                                      ? '${hardware.registeredDevices.length} paired'
                                      : 'Not paired'),
                            style: TextStyle(
                              fontSize: 11.5,
                              color: c.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: SaaSCard(
                      onTap: () => context.push('/first-aid'),
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(AppIcons.firstAid, color: c.success, size: 22),
                          const SizedBox(height: 8),
                          Text(
                            'First Aid & AI',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: c.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Clinical protocol guide',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: c.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 18),

              SectionHeader(
                title: 'Recent SOS History',
                subtitle: '${emergency.pastIncidents.length} recorded incidents',
              ),
              const SizedBox(height: 8),
              if (emergency.pastIncidents.isEmpty)
                const SaaSEmptyState(
                  icon: Icons.history_rounded,
                  title: 'No Emergency Incidents Yet',
                  message:
                      'Any dispatched SOS alerts and resolution timelines will appear here.',
                )
              else
                ...emergency.pastIncidents.take(8).map(
                      (inc) => Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: SaaSCard(
                          padding: const EdgeInsets.all(13),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  StatusBadge.forIncidentStatus(inc.status),
                                  Text(
                                    inc.source.replaceAll('_', ' '),
                                    style: TextStyle(
                                      fontSize: 11,
                                      color: c.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              Text(
                                inc.detectionReason,
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w700,
                                  color: c.textPrimary,
                                ),
                              ),
                              if (inc.assignedHospitalName != null) ...[
                                const SizedBox(height: 3),
                                Text(
                                  'Hospital: ${inc.assignedHospitalName}',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: c.blue,
                                  ),
                                ),
                              ],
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
}
