import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../models/ambulance_model.dart';
import '../../models/hospital_model.dart';
import '../../models/responder_model.dart';
import '../../providers/ambulance_provider.dart';
import '../../providers/connectivity_provider.dart';
import '../../providers/emergency_provider.dart';
import '../../providers/hospital_provider.dart';
import '../../providers/location_provider.dart';
import '../../providers/responder_provider.dart';
import '../../providers/simulation_provider.dart';
import '../../services/external_launcher_service.dart';
import '../../widgets/accident_zone_map.dart';
import '../../widgets/saas_ui.dart';

bool get _isFlutterTestMap => Platform.environment.containsKey('FLUTTER_TEST');

class LiveMapScreen extends ConsumerStatefulWidget {
  const LiveMapScreen({super.key});

  @override
  ConsumerState<LiveMapScreen> createState() => _LiveMapScreenState();
}

class _LiveMapScreenState extends ConsumerState<LiveMapScreen> {
  final MapController _mapController = MapController();
  double _currentZoom = 13.4;
  bool _showAccidentZones = true;
  bool _showHospitals = true;
  bool _showAmbulances = true;
  bool _showResponders = true;
  String? _lastAutoFocusedZoneId;

  @override
  void initState() {
    super.initState();
    Future.microtask(() {
      if (!mounted || _isFlutterTestMap) return;
      ref.read(emergencyNotifierProvider.notifier).checkActiveEmergencies();
    });
  }

  void _focusZone(AccidentZoneEntry zone) {
    setState(() => _showAccidentZones = true);
    _currentZoom = 15.0;
    _mapController.move(zone.point, _currentZoom);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final health = ref.watch(backendHealthProvider);
    final loc = ref.watch(locationNotifierProvider);
    final hospitalsAsync = ref.watch(hospitalsProvider);
    final ambState = ref.watch(ambulanceNotifierProvider);
    final respState = ref.watch(responderNotifierProvider);
    final emergState = ref.watch(emergencyNotifierProvider);
    final simState = ref.watch(simulationNotifierProvider);
    final resolvedSimSite = simState.resolveSite(loc);
    final simRanked = SimulationNotifier.rankHospitals(
      resolvedSimSite,
      hospitalsAsync.valueOrNull,
    );
    final accidentZones = collectActiveAccidentZones(
      emergency: emergState,
      sim: simState,
      loc: loc,
      primarySimHospitalName:
          simRanked.isNotEmpty ? simRanked.first.hospital.name : null,
    );

    if (accidentZones.isEmpty) {
      _lastAutoFocusedZoneId = null;
    } else if (_lastAutoFocusedZoneId != accidentZones.first.id) {
      final zone = accidentZones.first;
      _lastAutoFocusedZoneId = zone.id;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _mapController.move(zone.point, 15.0);
        }
      });
    }

    final userPoint = loc.hasFix ? LatLng(loc.latitude!, loc.longitude!) : null;
    final initialMapCenter = accidentZones.isNotEmpty
        ? accidentZones.first.point
        : (userPoint ?? const LatLng(20.5937, 78.9629));
    final initialZoom = accidentZones.isNotEmpty
        ? 15.0
        : (userPoint != null ? _currentZoom : 4.8);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Emergency Alert & Hospital Map'),
        actions: [
          if (accidentZones.isNotEmpty)
            IconButton(
              tooltip: 'Focus Active SOS',
              icon: Icon(Icons.warning_amber_rounded, color: c.danger),
              onPressed: () => _focusZone(accidentZones.first),
            ),
          IconButton(
            tooltip: 'Center GPS',
            icon: const Icon(AppIcons.locationGps),
            onPressed: () async {
              await ref.read(locationNotifierProvider.notifier).refreshLocation();
              final updated = ref.read(locationNotifierProvider);
              if (updated.hasFix) {
                _mapController.move(
                  LatLng(updated.latitude!, updated.longitude!),
                  _currentZoom.clamp(13.0, 18.0),
                );
              }
            },
          ),
          IconButton(
            tooltip: 'Refresh Live Fleet & Incidents',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () {
              ref.invalidate(hospitalsProvider);
              ref.read(emergencyNotifierProvider.notifier).checkActiveEmergencies();
              ref.read(ambulanceNotifierProvider.notifier).loadAmbulances();
              ref
                  .read(responderNotifierProvider.notifier)
                  .loadResponderDashboard();
            },
          ),
        ],
      ),
      body: Stack(
        children: [
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: initialMapCenter,
              initialZoom: initialZoom,
              backgroundColor: c.surfaceSecondary,
              onPositionChanged: (pos, _) {
                _currentZoom = pos.zoom;
              },
            ),
            children: [
              const OfflineVectorGridLayer(),
              // Online-only OpenStreetMap raster tiles (skipped cleanly under FLUTTER_TEST)
              if (!_isFlutterTestMap)
                TileLayer(
                  urlTemplate:
                      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName:
                      'net.vvit.csp.emergency_assistance_app',
                ),
              MarkerLayer(
                markers: [
                  // User Live Position Pin (shown only when real GPS fix is locked)
                  if (userPoint != null)
                    Marker(
                      point: userPoint,
                      width: 42,
                      height: 42,
                      child: Container(
                        decoration: BoxDecoration(
                          color: c.blue,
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
                            loc.hasFix ? loc.latitude : null,
                            loc.hasFix ? loc.longitude : null,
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

                  // Ambulances (only with valid coordinates)
                  if (_showAmbulances)
                    ...ambState.ambulances
                        .where((amb) => !amb.latitude.isNaN && !amb.longitude.isNaN)
                        .map(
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

                  // Verified Responders (only with valid coordinates)
                  if (_showResponders)
                    ...respState.nearbyResponders
                        .where((resp) => !resp.latitude.isNaN && !resp.longitude.isNaN)
                        .map(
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

                  // Active SOS Markers (rendered topmost without hardcoded circle zones)
                  if (_showAccidentZones && accidentZones.isNotEmpty)
                    ...buildAccidentZoneMarkers(
                      accidentZones,
                      c.danger,
                      onTap: (zone) => _showAccidentZoneSheet(
                        context,
                        zone,
                        loc.hasFix ? loc.latitude : null,
                        loc.hasFix ? loc.longitude : null,
                      ),
                    ),
                ],
              ),
            ],
          ),

          // Top Interactive Layer Filter Pills + Offline / Active Accident Zone Banner
          Positioned(
            top: 10,
            left: 12,
            right: 12,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      if (accidentZones.isNotEmpty) ...[
                        _filterPill(
                          context,
                          label: 'SOS Pins (${accidentZones.length})',
                          icon: AppIcons.emergencyBeacon,
                          color: c.danger,
                          selected: _showAccidentZones,
                          onTap: () => setState(
                            () => _showAccidentZones = !_showAccidentZones,
                          ),
                        ),
                        const SizedBox(width: 8),
                      ],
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
                if (accidentZones.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Material(
                    color: c.danger.withValues(alpha: 0.94),
                    borderRadius: BorderRadius.circular(10),
                    child: InkWell(
                      onTap: () => _focusZone(accidentZones.first),
                      borderRadius: BorderRadius.circular(10),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.warning_amber_rounded,
                              color: Colors.white,
                              size: 16,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                'ACTIVE SOS (${accidentZones.first.sourceLabel}) · Tap to center',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                            const Icon(
                              Icons.my_location_rounded,
                              color: Colors.white,
                              size: 15,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
                if (!health.hasInternet) ...[
                  const SizedBox(height: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: c.warning.withValues(alpha: 0.94),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      'Offline Mode — Map tiles paused; live GPS & active SOS markers remain active.',
                      style: TextStyle(
                        color: c.navy,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ],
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
                    health.hasInternet
                        ? 'OpenStreetMap · Live Accident Zones'
                        : 'Offline GPS Coordinates Grid',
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

  void _showAccidentZoneSheet(
    BuildContext context,
    AccidentZoneEntry zone,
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
            Row(
              children: [
                StatusBadge(
                  label: 'ACCIDENT ZONE · ${zone.sourceLabel}',
                  tone: StatusBadgeTone.danger,
                ),
                const SizedBox(width: 8),
                StatusBadge(
                  label: zone.status,
                  tone: zone.isCountingDown
                      ? StatusBadgeTone.warning
                      : StatusBadgeTone.info,
                  compact: true,
                ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              zone.reason,
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                color: c.textPrimary,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              'Live SOS coordinates: ${zone.point.latitude.toStringAsFixed(5)}, ${zone.point.longitude.toStringAsFixed(5)}',
              style: TextStyle(fontSize: 12, color: c.textSecondary),
            ),
            if (zone.assignedHospitalName != null) ...[
              const SizedBox(height: 6),
              Text(
                'Assigned Trauma Desk: ${zone.assignedHospitalName}',
                style: TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: c.blue,
                ),
              ),
            ],
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () {
                      Navigator.pop(ctx);
                      context.push(zone.isSimulated ? '/simulation' : '/sos');
                    },
                    icon: Icon(
                      zone.isSimulated
                          ? Icons.science_outlined
                          : Icons.sos_rounded,
                      size: 17,
                    ),
                    label: Text(zone.isSimulated ? 'Open Lab' : 'SOS Tracker'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: c.danger),
                    onPressed: () {
                      Navigator.pop(ctx);
                      ExternalLauncherService.openOpenStreetMapDirections(
                        targetLat: zone.point.latitude,
                        targetLng: zone.point.longitude,
                        originLat: originLat,
                        originLng: originLng,
                      );
                    },
                    icon: const Icon(Icons.directions_outlined, size: 17),
                    label: const Text('Navigate'),
                  ),
                ),
              ],
            ),
          ],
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
