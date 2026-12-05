import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../models/incident_model.dart';
import '../../providers/auth_provider.dart';
import '../../providers/connectivity_provider.dart';
import '../../providers/hospital_staff_provider.dart';
import '../../providers/theme_provider.dart';
import '../../services/external_launcher_service.dart';
import '../../widgets/saas_ui.dart';

class HospitalStaffDashboardScreen extends ConsumerStatefulWidget {
  final int initialTab; // 0 = Triage Queue, 1 = Bed & ICU Capacity

  const HospitalStaffDashboardScreen({super.key, this.initialTab = 0});

  @override
  ConsumerState<HospitalStaffDashboardScreen> createState() =>
      _HospitalStaffDashboardScreenState();
}

class _HospitalStaffDashboardScreenState
    extends ConsumerState<HospitalStaffDashboardScreen> {
  final _erController = TextEditingController();
  final _icuController = TextEditingController();
  final _ambController = TextEditingController();
  bool _syncedControllers = false;

  @override
  void dispose() {
    _erController.dispose();
    _icuController.dispose();
    _ambController.dispose();
    super.dispose();
  }

  Future<void> _showDeclineDialog(String incidentId) async {
    final reasonCtrl = TextEditingController();
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Decline Patient Transfer'),
        content: TextField(
          controller: reasonCtrl,
          decoration: const InputDecoration(
            labelText: 'Clinical Reason',
            hintText: 'e.g., ICU at full capacity / Diversion active',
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
            child: const Text('Decline Transfer'),
          ),
        ],
      ),
    );
    if (confirm == true && mounted) {
      await ref
          .read(hospitalStaffNotifierProvider.notifier)
          .acknowledgeIncident(
            incidentId: incidentId,
            action: 'DECLINE',
            reason: reasonCtrl.text.trim().isEmpty
                ? 'Hospital resource constraint'
                : reasonCtrl.text.trim(),
          );
    }
    reasonCtrl.dispose();
  }

  Future<void> _saveCapacity() async {
    final er = int.tryParse(_erController.text.trim());
    final icu = int.tryParse(_icuController.text.trim());
    final amb = int.tryParse(_ambController.text.trim());
    if (er == null || icu == null || amb == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter valid whole numbers for capacities.')),
      );
      return;
    }

    final ok = await ref
        .read(hospitalStaffNotifierProvider.notifier)
        .updateHospitalCapacity(
          emergencyCapacity: er,
          availableIcus: icu,
          availableAmbulances: amb,
        );
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            ok
                ? 'Hospital capacity updated live on Neon PostgreSQL.'
                : 'Failed to update hospital capacity.',
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final auth = ref.watch(authNotifierProvider);
    final role = auth.user?.role ?? 'CITIZEN';
    final health = ref.watch(backendHealthProvider);
    final state = ref.watch(hospitalStaffNotifierProvider);
    final notifier = ref.read(hospitalStaffNotifierProvider.notifier);
    final isDark = context.isDarkMode;

    if (role != 'HOSPITAL_STAFF' && role != 'ADMIN') {
      return Scaffold(
        appBar: AppBar(title: const Text('Hospital Triage Portal')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: SaaSEmptyState(
              icon: Icons.local_hospital_outlined,
              title: 'Hospital Staff Role Required',
              message:
                  'Incoming ER acknowledgements and ICU bed capacity controls require HOSPITAL_STAFF credentials.',
              actionLabel: 'Back to Home',
              onAction: () => context.go('/home'),
            ),
          ),
        ),
      );
    }

    if (state.myHospital != null && !_syncedControllers) {
      _erController.text = state.myHospital!.emergencyCapacity.toString();
      _icuController.text = state.myHospital!.availableIcus.toString();
      _ambController.text = state.myHospital!.availableAmbulances.toString();
      _syncedControllers = true;
    }

    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.initialTab == 1 ? 'ER & ICU Bed Capacity' : 'Hospital Triage Desk',
        ),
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
            tooltip: 'Sync Hospital Feed',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () async {
              _syncedControllers = false;
              await notifier.loadHospitalPortal();
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          _syncedControllers = false;
          await notifier.loadHospitalPortal();
        },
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
                  notifier.loadHospitalPortal();
                },
              ),
              const SizedBox(height: 12),

              if (state.errorMessage != null) ...[
                SaaSErrorState(
                  message: state.errorMessage!,
                  onRetry: () => notifier.loadHospitalPortal(),
                ),
                const SizedBox(height: 12),
              ],

              if (state.myHospital != null) ...[
                SaaSCard(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(9),
                            decoration: BoxDecoration(
                              color: c.blue.withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Icon(AppIcons.hospital, color: c.blue),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  state.myHospital!.name,
                                  style: TextStyle(
                                    fontSize: 15.5,
                                    fontWeight: FontWeight.w800,
                                    color: c.textPrimary,
                                  ),
                                ),
                                Text(
                                  state.myHospital!.address,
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
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          Expanded(
                            child: SaaSStatCard(
                              label: 'Available ICU',
                              value: '${state.myHospital!.availableIcus}',
                              icon: Icons.monitor_heart_outlined,
                              accentColor: c.success,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: SaaSStatCard(
                              label: 'ER Capacity',
                              value: '${state.myHospital!.emergencyCapacity}',
                              icon: Icons.bed_outlined,
                              accentColor: c.blue,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
              ],

              if (widget.initialTab == 1) ...[
                _buildCapacityEditorCard(context, state.isUpdating),
                const SizedBox(height: 18),
              ],

              SectionHeader(
                title: 'Incoming Emergency Pre-Alerts',
                subtitle: 'Patients routed to your emergency department',
                trailing: StatusBadge(
                  label: '${state.incomingEmergencies.length} CASES',
                  tone: state.incomingEmergencies.isEmpty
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
              else if (state.incomingEmergencies.isEmpty)
                const SaaSEmptyState(
                  icon: AppIcons.hospital,
                  title: 'No Incoming Trauma Pre-Alerts',
                  message:
                      'Your ER intake queue is clear. Pull to sync with Spring Boot.',
                )
              else
                ...state.incomingEmergencies.map(
                  (inc) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _buildIncomingEmergencyCard(context, inc, notifier),
                  ),
                ),

              if (widget.initialTab == 0) ...[
                const SizedBox(height: 10),
                _buildCapacityEditorCard(context, state.isUpdating),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildCapacityEditorCard(BuildContext context, bool isUpdating) {
    return SaaSCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SectionHeader(
            title: 'Update Live Hospital Capacity',
            subtitle: 'Broadcasts real-time ICU and ambulance counts to citizens',
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _icuController,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Free ICUs'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: _erController,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'ER Beds'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: _ambController,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Ambulances'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: isUpdating ? null : _saveCapacity,
            icon: const Icon(Icons.save_outlined, size: 17),
            label: Text(isUpdating ? 'Updating...' : 'Publish Live Capacity'),
          ),
        ],
      ),
    );
  }

  Widget _buildIncomingEmergencyCard(
    BuildContext context,
    IncidentModel inc,
    HospitalStaffNotifier notifier,
  ) {
    final c = context.appColors;
    final prepStages = [
      ('PREPARATION_STARTED', 'Prep Started'),
      ('PATIENT_EXPECTED', 'Expected'),
      ('PATIENT_ARRIVED', 'Arrived ER'),
      ('PATIENT_ADMITTED', 'Admitted'),
    ];

    return SaaSCard(
      padding: const EdgeInsets.all(15),
      borderColor: inc.hospitalAcknowledgement == 'ACCEPTED'
          ? c.success.withValues(alpha: 0.45)
          : c.danger.withValues(alpha: 0.45),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              StatusBadge.forIncidentStatus(inc.status),
              if (inc.hospitalAcknowledgement != null)
                StatusBadge(
                  label: 'ER: ${inc.hospitalAcknowledgement}',
                  tone: inc.hospitalAcknowledgement == 'ACCEPTED'
                      ? StatusBadgeTone.success
                      : StatusBadgeTone.warning,
                  compact: true,
                ),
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
            'Patient: ${inc.patientName ?? 'Unknown'}'
            '${inc.bloodGroup != null ? ' · Blood ${inc.bloodGroup}' : ''}'
            '${inc.allergies != null && inc.allergies!.isNotEmpty ? ' · Allergies: ${inc.allergies}' : ''}',
            style: TextStyle(fontSize: 12, color: c.textSecondary),
          ),
          if (inc.patientPhone != null && inc.patientPhone!.isNotEmpty) ...[
            const SizedBox(height: 6),
            TextButton.icon(
              style: TextButton.styleFrom(
                padding: EdgeInsets.zero,
                visualDensity: VisualDensity.compact,
              ),
              onPressed: () =>
                  ExternalLauncherService.dialPhone(inc.patientPhone!),
              icon: const Icon(Icons.phone_outlined, size: 15),
              label: Text('Call Patient (${inc.patientPhone})'),
            ),
          ],
          const SizedBox(height: 10),

          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => _showDeclineDialog(inc.id),
                  child: const Text('Decline'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: c.success),
                  onPressed: () => notifier.acknowledgeIncident(
                    incidentId: inc.id,
                    action: 'ACCEPT',
                  ),
                  child: const Text('Accept Intake'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),

          Text(
            'Trauma Preparation Stage:',
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              color: c.textSecondary,
            ),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: prepStages.map((p) {
              final active =
                  (inc.hospitalPreparationStatus ?? '').toUpperCase() == p.$1;
              return ChoiceChip(
                label: Text(p.$2),
                selected: active,
                onSelected: (_) => notifier.updatePreparationStatus(
                  incidentId: inc.id,
                  status: p.$1,
                ),
                visualDensity: VisualDensity.compact,
              );
            }).toList(),
          ),
        ],
      ),
    );
  }
}
