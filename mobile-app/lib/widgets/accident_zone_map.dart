import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../core/theme/app_icons.dart';
import '../core/theme/app_theme.dart';
import '../models/hospital_model.dart';
import '../models/incident_model.dart';
import '../providers/emergency_provider.dart';
import '../providers/location_provider.dart';
import '../providers/simulation_provider.dart';

bool get _isFlutterTestEnv => Platform.environment.containsKey('FLUTTER_TEST');

/// Unified representation of an active Accident Zone rendered on maps regardless
/// of whether the SOS originated from Phone SOS, Web SOS, ESP32, or Lab Simulation.
class AccidentZoneEntry {
  final String id;
  final LatLng point;
  final String sourceCode;
  final String sourceLabel;
  final String status;
  final String reason;
  final String? assignedHospitalName;
  final bool isSimulated;
  final bool isCountingDown;
  final int? countdownSeconds;

  const AccidentZoneEntry({
    required this.id,
    required this.point,
    required this.sourceCode,
    required this.sourceLabel,
    required this.status,
    required this.reason,
    this.assignedHospitalName,
    this.isSimulated = false,
    this.isCountingDown = false,
    this.countdownSeconds,
  });
}

String formatAccidentZoneSourceLabel(String source) {
  switch (source) {
    case 'SIMULATION_LAB':
      return 'LAB SOS';
    case 'MOBILE_SOS':
    case 'MOBILE_MANUAL_SOS':
      return 'PHONE SOS';
    case 'MANUAL_WEB':
    case 'MANUAL_SOS':
      return 'WEB SOS';
    case 'ESP32_HARDWARE':
    case 'ESP32_TRIAGE':
      return 'ESP32 SOS';
    case 'SMARTWATCH_AUTO':
    case 'SMARTWATCH_SENSOR':
      return 'WATCH SOS';
    default:
      return source.replaceAll('_', ' ');
  }
}

/// Builds an AccidentZoneEntry for a confirmed backend incident.
AccidentZoneEntry buildIncidentAccidentZoneEntry(IncidentModel inc) {
  return AccidentZoneEntry(
    id: inc.id,
    point: LatLng(inc.latitude, inc.longitude),
    sourceCode: inc.source,
    sourceLabel: formatAccidentZoneSourceLabel(inc.source),
    status: inc.status,
    reason: inc.detectionReason,
    assignedHospitalName: inc.assignedHospitalName,
  );
}

/// Builds an AccidentZoneEntry for the currently running Lab simulation, or null if idle.
AccidentZoneEntry? buildSimAccidentZoneEntry(
  SimulationState sim, {
  String? primarySimHospitalName,
}) {
  if (sim.fsmState != SimFsmState.countdown &&
      sim.fsmState != SimFsmState.emergencyAlert) {
    return null;
  }
  final isCount = sim.fsmState == SimFsmState.countdown;
  return AccidentZoneEntry(
    id: 'sim-lab-accident-zone',
    point: LatLng(sim.selectedSite.lat, sim.selectedSite.lng),
    sourceCode: 'SIMULATION_LAB',
    sourceLabel: 'LAB SOS',
    status: isCount ? 'BUZZER (${sim.countdownSec}s)' : 'DISPATCHED',
    reason: isCount
        ? 'Lab Impact ${sim.peakAccelG.toStringAsFixed(2)}g (${sim.countdownSec}s Buzzer) — ${sim.selectedSite.name}'
        : 'Simulated Crash SOS (${sim.peakAccelG.toStringAsFixed(2)}g) — ${sim.selectedSite.name}',
    assignedHospitalName: primarySimHospitalName,
    isSimulated: true,
    isCountingDown: isCount,
    countdownSeconds: isCount ? sim.countdownSec : null,
  );
}

/// Collects every active Accident Zone across live Phone/Web/Hardware SOS triggers,
/// ongoing Phone countdowns, and active Simulation Lab crash/countdown runs.
List<AccidentZoneEntry> collectActiveAccidentZones({
  required EmergencyState emergency,
  required SimulationState sim,
  required LocationState loc,
  String? primarySimHospitalName,
}) {
  final byId = <String, AccidentZoneEntry>{};

  void addIncident(IncidentModel inc) {
    if (inc.status == 'RESOLVED' || inc.status == 'CANCELLED') return;
    if (inc.latitude.isNaN || inc.longitude.isNaN) return;
    if (byId.containsKey(inc.id)) return;
    byId[inc.id] = buildIncidentAccidentZoneEntry(inc);
  }

  if (emergency.activeIncident != null) {
    addIncident(emergency.activeIncident!);
  }
  for (final inc in emergency.activeNetworkIncidents) {
    addIncident(inc);
  }
  for (final inc in emergency.allNetworkIncidents) {
    addIncident(inc);
  }

  // Show an immediate Accident Zone while phone/hardware SOS countdown is running
  if (emergency.isCountingDown) {
    final src = emergency.pendingSource ?? 'MOBILE_SOS';
    byId['pending-sos-countdown'] = AccidentZoneEntry(
      id: 'pending-sos-countdown',
      point: LatLng(loc.latitude, loc.longitude),
      sourceCode: src,
      sourceLabel: formatAccidentZoneSourceLabel(src),
      status: 'COUNTDOWN (${emergency.countdownSeconds}s)',
      reason: emergency.pendingReason ?? 'SOS Countdown Confirmation Active',
      isCountingDown: true,
      countdownSeconds: emergency.countdownSeconds,
    );
  }

  // Publish active Simulation Lab crash / countdown zones
  final simEntry = buildSimAccidentZoneEntry(
    sim,
    primarySimHospitalName: primarySimHospitalName,
  );
  if (simEntry != null) {
    byId[simEntry.id] = simEntry;
  }

  return byId.values.toList();
}

/// Outer 500m emergency perimeter + inner 120m high-impact core circles.
List<CircleMarker> buildAccidentZoneCircles(
  List<AccidentZoneEntry> zones,
  Color dangerColor,
) {
  final circles = <CircleMarker>[];
  for (final z in zones) {
    circles.add(
      CircleMarker(
        point: z.point,
        useRadiusInMeter: true,
        radius: 500,
        color: dangerColor.withValues(alpha: 0.18),
        borderStrokeWidth: 2.5,
        borderColor: dangerColor,
      ),
    );
    circles.add(
      CircleMarker(
        point: z.point,
        useRadiusInMeter: true,
        radius: 120,
        color: dangerColor.withValues(alpha: 0.34),
        borderStrokeWidth: 2.0,
        borderColor: const Color(0xFF991B1B),
      ),
    );
  }
  return circles;
}

/// High-visibility labeled beacon markers centered directly over each accident zone.
List<Marker> buildAccidentZoneMarkers(
  List<AccidentZoneEntry> zones,
  Color dangerColor, {
  void Function(AccidentZoneEntry zone)? onTap,
}) {
  return zones
      .map(
        (z) => Marker(
          point: z.point,
          width: 176,
          height: 74,
          child: GestureDetector(
            onTap: onTap != null ? () => onTap(z) : null,
            child: Stack(
              clipBehavior: Clip.none,
              alignment: Alignment.center,
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: dangerColor,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 2.5),
                    boxShadow: [
                      BoxShadow(
                        color: dangerColor.withValues(alpha: 0.55),
                        blurRadius: 12,
                        spreadRadius: 3,
                      ),
                    ],
                  ),
                  child: const Icon(
                    AppIcons.emergencyBeacon,
                    color: Colors.white,
                    size: 19,
                  ),
                ),
                Positioned(
                  top: 0,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 7,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFF991B1B),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: Colors.white, width: 1.2),
                      boxShadow: const [
                        BoxShadow(
                          color: Colors.black26,
                          blurRadius: 4,
                          offset: Offset(0, 1),
                        ),
                      ],
                    ),
                    child: Text(
                      'ACCIDENT ZONE · ${z.sourceLabel}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 8.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.3,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      )
      .toList();
}

/// Compact embeddable map widget for Simulation Lab & SOS confirmation cards
/// so users immediately see the 500m Accident Zone perimeter in-context.
class EmbeddedAccidentZoneMap extends StatefulWidget {
  final LatLng center;
  final AccidentZoneEntry? activeZone;
  final List<HospitalModel> hospitals;
  final double height;
  final VoidCallback? onOpenFullMap;

  const EmbeddedAccidentZoneMap({
    super.key,
    required this.center,
    this.activeZone,
    this.hospitals = const [],
    this.height = 210,
    this.onOpenFullMap,
  });

  @override
  State<EmbeddedAccidentZoneMap> createState() =>
      _EmbeddedAccidentZoneMapState();
}

class _EmbeddedAccidentZoneMapState extends State<EmbeddedAccidentZoneMap> {
  final MapController _controller = MapController();

  @override
  void didUpdateWidget(covariant EmbeddedAccidentZoneMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    final nextPoint = widget.activeZone?.point ?? widget.center;
    final prevPoint = oldWidget.activeZone?.point ?? oldWidget.center;
    if (nextPoint.latitude != prevPoint.latitude ||
        nextPoint.longitude != prevPoint.longitude ||
        (widget.activeZone != null && oldWidget.activeZone == null)) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _controller.move(nextPoint, widget.activeZone != null ? 13.8 : 13.0);
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final zones = widget.activeZone != null
        ? [widget.activeZone!]
        : const <AccidentZoneEntry>[];
    final targetCenter = widget.activeZone?.point ?? widget.center;

    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Container(
        height: widget.height,
        decoration: BoxDecoration(
          color: c.surfaceSecondary,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: widget.activeZone != null ? c.danger : c.border,
            width: widget.activeZone != null ? 1.5 : 1,
          ),
        ),
        child: Stack(
          children: [
            FlutterMap(
              mapController: _controller,
              options: MapOptions(
                initialCenter: targetCenter,
                initialZoom: widget.activeZone != null ? 13.8 : 13.0,
              ),
              children: [
                if (!_isFlutterTestEnv)
                  TileLayer(
                    urlTemplate:
                        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                    userAgentPackageName:
                        'net.vvit.csp.emergency_assistance_app',
                  ),
                if (zones.isNotEmpty)
                  CircleLayer(
                    circles: buildAccidentZoneCircles(zones, c.danger),
                  ),
                MarkerLayer(
                  markers: [
                    if (zones.isEmpty)
                      Marker(
                        point: widget.center,
                        width: 34,
                        height: 34,
                        child: Container(
                          decoration: BoxDecoration(
                            color: c.blue,
                            shape: BoxShape.circle,
                            border: Border.all(color: Colors.white, width: 2),
                          ),
                          child: const Icon(
                            Icons.my_location_rounded,
                            color: Colors.white,
                            size: 16,
                          ),
                        ),
                      ),
                    ...widget.hospitals.take(4).map(
                      (h) => Marker(
                        point: LatLng(h.latitude, h.longitude),
                        width: 28,
                        height: 28,
                        child: Icon(
                          AppIcons.hospital,
                          color: c.blue,
                          size: 22,
                        ),
                      ),
                    ),
                    ...buildAccidentZoneMarkers(zones, c.danger),
                  ],
                ),
              ],
            ),
            Positioned(
              top: 8,
              left: 8,
              right: 8,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Flexible(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: widget.activeZone != null
                            ? c.danger
                            : c.surface.withValues(alpha: 0.94),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: widget.activeZone != null ? Colors.white : c.border,
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            widget.activeZone != null
                                ? Icons.warning_amber_rounded
                                : Icons.location_on_outlined,
                            size: 13,
                            color: widget.activeZone != null
                                ? Colors.white
                                : c.blue,
                          ),
                          const SizedBox(width: 5),
                          Flexible(
                            child: Text(
                              widget.activeZone != null
                                  ? 'ACCIDENT ZONE · 500m'
                                  : 'GPS ${targetCenter.latitude.toStringAsFixed(4)}, ${targetCenter.longitude.toStringAsFixed(4)}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                                color: widget.activeZone != null
                                    ? Colors.white
                                    : c.textPrimary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  if (widget.onOpenFullMap != null) ...[
                    const SizedBox(width: 6),
                    Material(
                      color: c.navy,
                      borderRadius: BorderRadius.circular(999),
                      child: InkWell(
                        onTap: widget.onOpenFullMap,
                        borderRadius: BorderRadius.circular(999),
                        child: const Padding(
                          padding: EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 5,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.open_in_full_rounded,
                                size: 12,
                                color: Colors.white,
                              ),
                              SizedBox(width: 4),
                              Text(
                                'Full Map',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  color: Colors.white,
                                ),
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
          ],
        ),
      ),
    );
  }
}
