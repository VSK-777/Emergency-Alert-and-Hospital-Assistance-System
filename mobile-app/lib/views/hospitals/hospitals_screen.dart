import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/connectivity_provider.dart';
import '../../providers/hospital_provider.dart';
import '../../providers/location_provider.dart';
import '../../services/external_launcher_service.dart';
import '../../widgets/saas_ui.dart';

class HospitalsScreen extends ConsumerStatefulWidget {
  const HospitalsScreen({super.key});

  @override
  ConsumerState<HospitalsScreen> createState() => _HospitalsScreenState();
}

class _HospitalsScreenState extends ConsumerState<HospitalsScreen> {
  String _searchQuery = '';
  bool _onlyTraumaReady = false;

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final hospitalsAsync = ref.watch(hospitalsProvider);
    final health = ref.watch(backendHealthProvider);
    final loc = ref.watch(locationNotifierProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Verified Partner Hospitals'),
        actions: [
          IconButton(
            tooltip: 'Open Live Map',
            icon: const Icon(AppIcons.map),
            onPressed: () => context.push('/map'),
          ),
          IconButton(
            tooltip: 'Refresh Hospitals',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () async {
              await ref.read(locationNotifierProvider.notifier).refreshLocation();
              ref.invalidate(hospitalsProvider);
            },
          ),
        ],
      ),
      body: Column(
        children: [
          // Search + filter bar
          Container(
            color: c.surface,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: Column(
              children: [
                TextField(
                  onChanged: (v) => setState(() => _searchQuery = v.trim()),
                  decoration: const InputDecoration(
                    hintText: 'Search hospital name or location...',
                    prefixIcon: Icon(Icons.search_rounded, size: 20),
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    FilterChip(
                      label: const Text('Trauma / ICU Available'),
                      selected: _onlyTraumaReady,
                      onSelected: (v) => setState(() => _onlyTraumaReady = v),
                    ),
                    const Spacer(),
                    Text(
                      loc.isGpsLive ? 'Sorted by GPS' : 'Default Anchor',
                      style: TextStyle(fontSize: 11.5, color: c.textSecondary),
                    ),
                  ],
                ),
              ],
            ),
          ),
          Divider(color: c.border),

          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(hospitalsProvider);
                await ref.read(hospitalsProvider.future);
              },
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                children: [
                  ConnectionStatusBanner(
                    isChecking: health.isChecking,
                    hasInternet: health.hasInternet,
                    isBackendReachable: health.isBackendReachable,
                    latencyMs: health.latencyMs,
                    detailMessage: health.detailMessage,
                    onRetry: () {
                      ref.read(backendHealthProvider.notifier).checkHealth();
                      ref.invalidate(hospitalsProvider);
                    },
                  ),
                  const SizedBox(height: 12),

                  hospitalsAsync.when(
                    loading: () => const Padding(
                      padding: EdgeInsets.symmetric(vertical: 40),
                      child: Center(child: CircularProgressIndicator()),
                    ),
                    error: (err, _) => SaaSErrorState(
                      message: err.toString(),
                      onRetry: () => ref.invalidate(hospitalsProvider),
                    ),
                    data: (hospitals) {
                      final filtered = hospitals.where((h) {
                        if (_onlyTraumaReady && h.availableIcus <= 0) {
                          return false;
                        }
                        if (_searchQuery.isEmpty) return true;
                        final q = _searchQuery.toLowerCase();
                        return h.name.toLowerCase().contains(q) ||
                            h.address.toLowerCase().contains(q);
                      }).toList();

                      if (filtered.isEmpty) {
                        return SaaSEmptyState(
                          icon: AppIcons.hospital,
                          title: 'No Matching Partner Hospitals',
                          message:
                              'Adjust filters or refresh live ICU capacity data.',
                          actionLabel: 'Reset Filter',
                          onAction: () => setState(() {
                            _searchQuery = '';
                            _onlyTraumaReady = false;
                          }),
                        );
                      }

                      return Column(
                        children: filtered
                            .map(
                              (h) => Padding(
                                padding: const EdgeInsets.only(bottom: 12),
                                child: MobileHospitalCard(
                                  hospital: h,
                                  onCallPressed: () async {
                                    final ok =
                                        await ExternalLauncherService.dialPhone(
                                          h.phoneNumber,
                                        );
                                    if (!ok && context.mounted) {
                                      ScaffoldMessenger.of(
                                        context,
                                      ).showSnackBar(
                                        SnackBar(
                                          content: Text(
                                            'Dial ER: ${h.phoneNumber}',
                                          ),
                                        ),
                                      );
                                    }
                                  },
                                  onDirectionsPressed: () async {
                                    final ok =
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
                                    if (!ok && context.mounted) {
                                      ScaffoldMessenger.of(
                                        context,
                                      ).showSnackBar(
                                        const SnackBar(
                                          content: Text(
                                            'Unable to launch OpenStreetMap directions.',
                                          ),
                                        ),
                                      );
                                    }
                                  },
                                ),
                              ),
                            )
                            .toList(),
                      );
                    },
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
