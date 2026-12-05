import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../models/ambulance_model.dart';
import '../../models/hospital_model.dart';
import '../../models/responder_model.dart';
import '../../providers/ambulance_provider.dart';
import '../../providers/connectivity_provider.dart';
import '../../providers/hospital_provider.dart';
import '../../providers/location_provider.dart';
import '../../providers/responder_provider.dart';
import '../../services/external_launcher_service.dart';
import '../../widgets/saas_ui.dart';

class LiveMapScreen extends ConsumerStatefulWidget {
  const LiveMapScreen({super.key});

  @override
  ConsumerState<LiveMapScreen> createState() => _LiveMapScreenState();
}

class _LiveMapScreenState extends ConsumerState<LiveMapScreen> {
  final MapController _mapController = MapController();
  double _currentZoom = 12.8;
  bool _showHospitals = true;
  bool _showAmbulances = true;
  bool _showResponders = true;

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final health = ref.watch(backendHealthProvider);
    final loc = ref.watch(locationNotifierProvider);
    final hospitalsAsync = ref.watch(hospitalsProvider);
    final ambState = ref.watch(ambulanceNotifierProvider);
    final respState = ref.watch(responderNotifierProvider);

    final center = LatLng(loc.latitude, loc.longitude);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Live Emergency Network Map'),
        actions: [
          IconButton(
            tooltip: 'Center GPS',
            icon: const Icon(AppIcons.locationGps),
            onPressed: () {
              ref.read(locationNotifierProvider.notifier).refreshLocation();
              _mapController.move(
                LatLng(loc.latitude, loc.longitude),
                _currentZoom,
              );
            },
          ),
          IconButton(
            tooltip: 'Refresh Live Fleet & Hospitals',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () {
              ref.invalidate(hospitalsProvider);
              ref.read(ambulanceNotifierProvider.notifier).loadAmbulances();
              ref
                  .read(responderNotifierProvider.notifier)
                  .loadResponderDashboard();
            },
          ),
        ],
      ),
      body: !health.hasInternet
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: SaaSErrorState(
                  title: 'Online Map Tiles Unavailable',
                  message:
                      'OpenStreetMap live routing and hospital markers require an active internet connection.',
                  onRetry: () =>
                      ref.read(backendHealthProvider.notifier).checkHealth(),
                ),
              ),
            )
          : Stack(
              children: [
                FlutterMap(
                  mapController: _mapController,
                  options: MapOptions(
                    initialCenter: center,
                    initialZoom: _currentZoom,
                    onPositionChanged: (pos, _) {
                      _currentZoom = pos.zoom;
                    },
                  ),
                  children: [
                    // Online-only OpenStreetMap raster tiles (no offline cache)
                    TileLayer(
                      urlTemplate:
                          'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                      userAgentPackageName:
                          'net.vvit.csp.emergency_assistance_app',
                    ),
                    MarkerLayer(
                      markers: [
                        // User Live Position Pin
                        Marker(
                          point: center,
                          width: 44,
                          height: 44,
                          child: Container(
                            decoration: BoxDecoration(
                              color: c.danger,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 2.5),
                            ),
                            child: const Icon(
                              Icons.my_location_rounded,
                              color: Colors.white,
                              size: 20,
                            ),
                          ),
                        ),

                        // Verified Hospitals
                        if (_showHospitals)
                          ...?hospitalsAsync.valueOrNull?.map(
                            (h) => Marker(
                              point: LatLng(h.latitude, h.longitude),
                              width: 130,
                              height: 54,
                              child: GestureDetector(
                                onTap: () => _showHospitalSheet(
                                  context,
                                  h,
                                  loc.isGpsLive ? loc.latitude : null,
                                  loc.isGpsLive ? loc.longitude : null,
                                ),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 6,
                                        vertical: 2,
                                      ),
                                      decoration: BoxDecoration(
                                        color: c.navy,
                                        borderRadius: BorderRadius.circular(5),
                                      ),
                                      child: Text(
                                        h.name,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 9,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Icon(
                                      AppIcons.hospital,
                                      color: c.blue,
                                      size: 24,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),

                        // Ambulances
                        if (_showAmbulances)
                          ...ambState.ambulances.map(
                            (amb) => Marker(
                              point: LatLng(amb.latitude, amb.longitude),
                              width: 100,
                              height: 48,
                              child: GestureDetector(
                                onTap: () => _showAmbulanceSheet(context, amb),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 5,
                                        vertical: 2,
                                      ),
                                      decoration: BoxDecoration(
                                        color: c.warning,
                                        borderRadius: BorderRadius.circular(4),
                                      ),
                                      child: Text(
                                        amb.registrationNumber,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          color: c.navy,
                                          fontSize: 8.5,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                    ),
                                    Icon(
                                      AppIcons.ambulance,
                                      color: c.warning,
                                      size: 21,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),

                        // Verified Responders
                        if (_showResponders)
                          ...respState.nearbyResponders.map(
                            (resp) => Marker(
                              point: LatLng(resp.latitude, resp.longitude),
                              width: 110,
                              height: 48,
                              child: GestureDetector(
                                onTap: () => _showResponderSheet(context, resp),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 5,
                                        vertical: 2,
                                      ),
                                      decoration: BoxDecoration(
                                        color: c.success,
                                        borderRadius: BorderRadius.circular(4),
                                      ),
                                      child: Text(
                                        resp.fullName,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 8.5,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                    Icon(
                                      AppIcons.responder,
                                      color: c.success,
                                      size: 20,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),

                // Top Interactive Layer Filter Pills
                Positioned(
                  top: 10,
                  left: 12,
                  right: 12,
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        _filterPill(
                          context,
                          label: 'Hospitals',
                          icon: AppIcons.hospital,
                          color: c.blue,
                          selected: _showHospitals,
                          onTap: () =>
                              setState(() => _showHospitals = !_showHospitals),
                        ),
                        const SizedBox(width: 8),
                        _filterPill(
                          context,
                          label: 'Ambulances',
                          icon: AppIcons.ambulance,
                          color: c.warning,
                          selected: _showAmbulances,
                          onTap: () => setState(
                            () => _showAmbulances = !_showAmbulances,
                          ),
                        ),
                        const SizedBox(width: 8),
                        _filterPill(
                          context,
                          label: 'Responders',
                          icon: AppIcons.responder,
                          color: c.success,
                          selected: _showResponders,
                          onTap: () => setState(
                            () => _showResponders = !_showResponders,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                // Right Zoom Controls
                Positioned(
                  right: 12,
                  bottom: 48,
                  child: Column(
                    children: [
                      FloatingActionButton.small(
                        heroTag: 'map_zoom_in',
                        backgroundColor: c.surface,
                        foregroundColor: c.textPrimary,
                        onPressed: () {
                          _currentZoom = (_currentZoom + 1).clamp(4.0, 18.0);
                          _mapController.move(
                            _mapController.camera.center,
                            _currentZoom,
                          );
                        },
                        child: const Icon(Icons.add_rounded),
                      ),
                      const SizedBox(height: 8),
                      FloatingActionButton.small(
                        heroTag: 'map_zoom_out',
                        backgroundColor: c.surface,
                        foregroundColor: c.textPrimary,
                        onPressed: () {
                          _currentZoom = (_currentZoom - 1).clamp(4.0, 18.0);
                          _mapController.move(
                            _mapController.camera.center,
                            _currentZoom,
                          );
                        },
                        child: const Icon(Icons.remove_rounded),
                      ),
                    ],
                  ),
                ),

                // Bottom OpenStreetMap Attribution Strip
                Positioned(
                  left: 10,
                  right: 10,
                  bottom: 8,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: c.surface.withValues(alpha: 0.92),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: c.border),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'OpenStreetMap · Online Live Tiles',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: c.textPrimary,
                          ),
                        ),
                        Text(
                          '© OpenStreetMap contributors',
                          style: TextStyle(fontSize: 9.5, color: c.textSecondary),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
    );
  }

  Widget _filterPill(
    BuildContext context, {
    required String label,
    required IconData icon,
    required Color color,
    required bool selected,
    required VoidCallback onTap,
  }) {
    final c = context.appColors;
    return Material(
      color: selected ? color : c.surface.withValues(alpha: 0.94),
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: selected ? color : c.border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                icon,
                size: 14,
                color: selected ? Colors.white : color,
              ),
              const SizedBox(width: 5),
              Text(
                label,
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: selected ? Colors.white : c.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showHospitalSheet(
    BuildContext context,
    HospitalModel h,
    double? originLat,
    double? originLng,
  ) {
    final c = context.appColors;
    showModalBottomSheet(
      context: context,
      backgroundColor: c.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              h.name,
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: c.textPrimary,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              h.address,
              style: TextStyle(fontSize: 12.5, color: c.textSecondary),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                StatusBadge(
                  label: 'ICU Beds: ${h.availableIcus}',
                  tone: h.availableIcus > 0
                      ? StatusBadgeTone.success
                      : StatusBadgeTone.danger,
                ),
                StatusBadge(
                  label: 'ER Beds: ${h.emergencyCapacity}',
                  tone: StatusBadgeTone.info,
                ),
                StatusBadge(
                  label: 'Ambulances: ${h.availableAmbulances}',
                  tone: StatusBadgeTone.warning,
                ),
              ],
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: h.phoneNumber.isEmpty
                        ? null
                        : () {
                            Navigator.pop(ctx);
                            ExternalLauncherService.dialPhone(h.phoneNumber);
                          },
                    icon: const Icon(Icons.phone_outlined, size: 17),
                    label: const Text('Call ER Desk'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () {
                      Navigator.pop(ctx);
                      ExternalLauncherService.openOpenStreetMapDirections(
                        targetLat: h.latitude,
                        targetLng: h.longitude,
                        originLat: originLat,
                        originLng: originLng,
                      );
                    },
                    icon: const Icon(Icons.directions_outlined, size: 17),
                    label: const Text('Directions'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  void _showAmbulanceSheet(BuildContext context, AmbulanceModel amb) {
    final c = context.appColors;
    showModalBottomSheet(
      context: context,
      backgroundColor: c.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Ambulance ${amb.registrationNumber} (${amb.type})',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: c.textPrimary,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              'Status: ${amb.status} · Station: ${amb.hospitalName ?? 'Network Base'}',
              style: TextStyle(fontSize: 12.5, color: c.textSecondary),
            ),
            Text(
              'Driver: ${amb.driverName} · ETA: ${amb.etaMinutes} mins',
              style: TextStyle(fontSize: 12.5, color: c.textSecondary),
            ),
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: amb.driverPhone.isEmpty
                    ? null
                    : () {
                        Navigator.pop(ctx);
                        ExternalLauncherService.dialPhone(amb.driverPhone);
                      },
                icon: const Icon(Icons.phone_outlined, size: 17),
                label: Text('Call Driver (${amb.driverPhone})'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showResponderSheet(BuildContext context, ResponderModel resp) {
    final c = context.appColors;
    showModalBottomSheet(
      context: context,
      backgroundColor: c.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              resp.fullName,
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: c.textPrimary,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              '${resp.organization} · ${resp.verificationStatus}',
              style: TextStyle(fontSize: 12.5, color: c.textSecondary),
            ),
            if (resp.skills.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(
                  'Skills: ${resp.skills.join(', ')}',
                  style: TextStyle(fontSize: 12, color: c.textPrimary),
                ),
              ),
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: c.success),
                onPressed: resp.phoneNumber.isEmpty
                    ? null
                    : () {
                        Navigator.pop(ctx);
                        ExternalLauncherService.dialPhone(resp.phoneNumber);
                      },
                icon: const Icon(Icons.phone_outlined, size: 17),
                label: Text('Call Responder (${resp.phoneNumber})'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
