import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart' hide Path;
import '../../core/theme/app_theme.dart';
import '../../providers/hospital_provider.dart';
import '../../providers/location_provider.dart';
import '../../providers/simulation_provider.dart';
import '../../widgets/accident_zone_map.dart';
import '../../widgets/saas_ui.dart';

class SimulationScreen extends ConsumerStatefulWidget {
  const SimulationScreen({super.key});

  @override
  ConsumerState<SimulationScreen> createState() => _SimulationScreenState();
}

class _SimulationScreenState extends ConsumerState<SimulationScreen> {
  int _selectedTab = 0; // 0: Care & Routing, 1: Sensors & FSM, 2: Packets & Logs

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final sim = ref.watch(simulationNotifierProvider);
    final notifier = ref.read(simulationNotifierProvider.notifier);
    final loc = ref.watch(locationNotifierProvider);
    final resolvedSite = sim.resolveSite(loc);
    final hospitalsAsync = ref.watch(hospitalsProvider);
    final rankedHospitals = SimulationNotifier.rankHospitals(
      resolvedSite,
      hospitalsAsync.valueOrNull,
    );
    final primaryHospital =
        rankedHospitals.isNotEmpty ? rankedHospitals.first : null;
    final statusCopy =
        sim.plainStatus(hospitalName: primaryHospital?.hospital.name);

    final isDanger = sim.fsmState == SimFsmState.countdown ||
        sim.fsmState == SimFsmState.emergencyAlert;
    final isWarn = sim.fsmState == SimFsmState.impactCandidate ||
        sim.fsmState == SimFsmState.immobilityCheck;
    final isCancelled = sim.fsmState == SimFsmState.cancelled;

    return Scaffold(
      appBar: AppBar(
        title: const Text('CSP Prototype Simulation'),
        actions: [
          TextButton(
            onPressed: () =>
                notifier.setSpeedMultiplier(sim.speedMultiplier == 1 ? 3 : 1),
            child: Text(
              '${sim.speedMultiplier}x',
              style: TextStyle(fontWeight: FontWeight.w800, color: c.blue),
            ),
          ),
          IconButton(
            tooltip: 'Reset Simulation',
            icon: const Icon(Icons.restart_alt_rounded),
            onPressed: () => notifier.resetRig(),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Plain-English Status Hero + Academic Safety Badge
            SaaSCard(
              borderColor: isDanger
                  ? c.danger
                  : (isWarn
                        ? c.warning
                        : (isCancelled ? c.blue : c.border)),
              backgroundColor: isDanger
                  ? c.danger.withValues(alpha: 0.08)
                  : (isWarn ? c.warning.withValues(alpha: 0.08) : c.surface),
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Expanded(
                        child: StatusBadge(
                          label: 'ACADEMIC SANDBOX · NO LIVE 108/112',
                          tone: StatusBadgeTone.warning,
                          icon: Icons.science_outlined,
                          compact: true,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        'Sent: ${sim.dispatchedCount} · Aborts: ${sim.abortedCount}',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: c.textSecondary,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    statusCopy.headline,
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: isDanger ? c.danger : c.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    statusCopy.detail,
                    style: TextStyle(
                      fontSize: 12,
                      color: c.textSecondary,
                      height: 1.35,
                    ),
                  ),
                  if (sim.fsmState != SimFsmState.normalMonitoring) ...[
                    const SizedBox(height: 10),
                    LinearProgressIndicator(
                      value: sim.stateProgressPct / 100.0,
                      color: isDanger ? c.danger : c.blue,
                      backgroundColor: c.surfaceSecondary,
                    ),
                  ],
                  if (sim.fsmState == SimFsmState.immobilityCheck) ...[
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      onPressed: () => notifier.injectMotionNow(),
                      icon: const Icon(Icons.directions_run_rounded, size: 16),
                      label: const Text('Simulate Rider Movement'),
                    ),
                  ],
                  if (sim.fsmState == SimFsmState.countdown ||
                      sim.fsmState == SimFsmState.emergencyAlert) ...[
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: c.danger,
                          ),
                          onPressed: () => notifier.cancelEmergency('GPIO_33'),
                          icon: const Icon(Icons.cancel_outlined, size: 16),
                          label: const Text("I'm OK — Cancel (GPIO 33)"),
                        ),
                        OutlinedButton.icon(
                          onPressed: () =>
                              notifier.cancelEmergency('BLE_FFF3'),
                          icon: const Icon(Icons.bluetooth_rounded, size: 16),
                          label: const Text('BLE Cancel'),
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 12),
                  // Compact 4-Tier Live Pipeline Strip (Figure 3.1)
                  Row(
                    children: [
                      _pipelineMiniCell(
                        context,
                        '1. Edge',
                        '${sim.accelMagnitudeG.toStringAsFixed(2)}g',
                        isDanger ? c.danger : c.cyan,
                      ),
                      const SizedBox(width: 6),
                      _pipelineMiniCell(
                        context,
                        '2. Gateway',
                        sim.linkMode == SimNetworkLinkMode.deadZoneOffline
                            ? 'Offline (${sim.queuedOfflineCount})'
                            : (resolvedSite?.name ?? 'GPS Pending'),
                        c.blue,
                      ),
                      const SizedBox(width: 6),
                      _pipelineMiniCell(
                        context,
                        '3. Nearest',
                        primaryHospital != null
                            ? '${primaryHospital.distanceKm.toStringAsFixed(1)} km'
                            : '--',
                        c.success,
                      ),
                      const SizedBox(width: 6),
                      _pipelineMiniCell(
                        context,
                        '4. ER Bill',
                        sim.traumaPrepStage == SimTraumaPrepStage.idle
                            ? 'Standby'
                            : '₹${sim.totalExpenseInr}',
                        c.warning,
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Step 1: 1-Tap Scenarios
            const SectionHeader(
              title: 'Try a Simulation Scenario',
              subtitle: 'Sections 3.7 & 4.4 bench tests from Group Documentation.pdf',
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: c.danger),
                  onPressed: () => notifier.triggerImpact(3.85),
                  icon: const Icon(Icons.warning_amber_rounded, size: 16),
                  label: const Text('Crash 3.85g + 3s Rest'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.triggerImpact(4.85),
                  icon: const Icon(Icons.bolt_rounded, size: 16),
                  label: const Text('Severe 4.85g'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.triggerRoutineRoadBump(),
                  icon: const Icon(Icons.waves_rounded, size: 16),
                  label: const Text('Road Bump 1.54g'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.triggerImpactWithMotionAbort(),
                  icon: const Icon(Icons.directions_walk_rounded, size: 16),
                  label: const Text('Drop + Moves'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.triggerImpact(
                    3.95,
                    autoAbortAfterMs: 3500,
                  ),
                  icon: const Icon(Icons.touch_app_outlined, size: 16),
                  label: const Text('User Cancels'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.runBenchSuite(),
                  icon: const Icon(Icons.fact_check_outlined, size: 16),
                  label: const Text('50-Trial Lab Suite'),
                ),
              ],
            ),

            if (sim.benchReport != null) ...[
              const SizedBox(height: 10),
              SaaSCard(
                backgroundColor: c.success.withValues(alpha: 0.10),
                borderColor: c.success,
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Section 4.4 Lab Benchmark Passed',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: c.success,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '• 30 Drop Impacts (≥3.20g + 3s): ${sim.benchReport!.dropTrialsDetected}/${sim.benchReport!.dropTrialsRun} Detected\n'
                      '• 20 Road Bumps (1.1–1.8g): ${sim.benchReport!.bumpFalseAlarms}/${sim.benchReport!.bumpTrialsRun} False Alarms\n'
                      '• Avg Cloud Relay Latency: ${sim.benchReport!.avgCloudSyncMs} ms (< 1.2s)',
                      style: TextStyle(fontSize: 11.5, color: c.textPrimary),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 14),

            // Live Vitals Strip + Figure 3.9 Waveform
            Row(
              children: [
                _metricBox(
                  context,
                  'Impact |A|',
                  '${sim.accelMagnitudeG.toStringAsFixed(2)} g',
                  sim.accelMagnitudeG >= 3.20 ? c.danger : c.warning,
                ),
                const SizedBox(width: 8),
                _metricBox(
                  context,
                  'Heart Rate',
                  sim.fingerDetected ? '${sim.heartRateBpm} BPM' : 'No Finger',
                  c.danger,
                ),
                const SizedBox(width: 8),
                _metricBox(
                  context,
                  'SpO2',
                  sim.fingerDetected ? '${sim.spo2Percent}%' : '--',
                  c.cyan,
                ),
              ],
            ),
            const SizedBox(height: 10),
            SaaSCard(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Expanded(
                        child: Text(
                          'Live G-Force vs 3.20g Trigger (Fig. 3.9)',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      Text(
                        sim.fsmState == SimFsmState.countdown
                            ? 'Buzzer: ${sim.countdownSec}s'
                            : (sim.fsmState == SimFsmState.emergencyAlert
                                  ? 'Siren Active'
                                  : 'Buzzer Silent'),
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: isDanger ? c.danger : c.textSecondary,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  SizedBox(
                    height: 125,
                    width: double.infinity,
                    child: CustomPaint(
                      painter: _AccelWaveformPainter(
                        samples: sim.waveformSamples,
                        lineColor: c.blue,
                        thresholdColor: c.danger,
                        baselineColor: c.success,
                        gridColor: c.border,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Clean 3-Tab Switcher
            SegmentedButton<int>(
              showSelectedIcon: false,
              segments: const [
                ButtonSegment(value: 0, label: Text('Hospital & Care')),
                ButtonSegment(value: 1, label: Text('Sensors & FSM')),
                ButtonSegment(value: 2, label: Text('Packets & Logs')),
              ],
              selected: {_selectedTab},
              onSelectionChanged: (set) =>
                  setState(() => _selectedTab = set.first),
            ),
            const SizedBox(height: 12),

            if (_selectedTab == 0)
              _buildCareTab(
                context,
                sim,
                notifier,
                loc,
                resolvedSite,
                rankedHospitals,
                primaryHospital,
              )
            else if (_selectedTab == 1)
              _buildHardwareTab(context, sim, notifier)
            else
              _buildPacketsTab(context, sim, notifier),
          ],
        ),
      ),
    );
  }

  Widget _buildCareTab(
    BuildContext context,
    SimulationState sim,
    SimulationNotifier notifier,
    LocationState loc,
    SurveyVillageSite? resolvedSite,
    List<RankedHospitalMatch> rankedHospitals,
    RankedHospitalMatch? primaryHospital,
  ) {
    final c = context.appColors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SaaSCard(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Expanded(
                    child: SectionHeader(
                      title: 'GPS Trigger Location & Network',
                      subtitle: 'Defaults to live GPS; works locally offline',
                    ),
                  ),
                  TextButton(
                    onPressed: () {
                      notifier.setSite('LIVE_GPS');
                      ref
                          .read(locationNotifierProvider.notifier)
                          .refreshLocation();
                    },
                    child: const Text(
                      'Refresh GPS',
                      style: TextStyle(fontSize: 11.5),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  ChoiceChip(
                    label: Text(
                      'Present GPS (${loc.isGpsLive ? 'Live' : 'Cached'})',
                    ),
                    selected: sim.selectedSiteId == 'LIVE_GPS',
                    onSelected: (_) {
                      notifier.setSite('LIVE_GPS');
                      ref
                          .read(locationNotifierProvider.notifier)
                          .refreshLocation();
                    },
                  ),
                  ...cspSurveySites.map((site) {
                    return ChoiceChip(
                      label: Text(site.name),
                      selected: sim.selectedSiteId == site.id,
                      onSelected: (_) => notifier.setSite(site.id),
                    );
                  }),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                resolvedSite != null
                    ? '${resolvedSite.lat.toStringAsFixed(4)}° N, ${resolvedSite.lng.toStringAsFixed(4)}° E — ${resolvedSite.contextNote}'
                    : 'GPS not locked yet — tap Refresh GPS or choose a user-picked benchmark site above.',
                style: TextStyle(fontSize: 11.5, color: c.textSecondary),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  ChoiceChip(
                    label: const Text('BLE + Cellular'),
                    selected:
                        sim.linkMode == SimNetworkLinkMode.bleAndCellular,
                    onSelected: (_) =>
                        notifier.setLinkMode(SimNetworkLinkMode.bleAndCellular),
                  ),
                  ChoiceChip(
                    label: const Text('Wi-Fi HTTPS'),
                    selected: sim.linkMode == SimNetworkLinkMode.wifiDirect,
                    onSelected: (_) =>
                        notifier.setLinkMode(SimNetworkLinkMode.wifiDirect),
                  ),
                  ChoiceChip(
                    label: Text(
                      'Dead Zone (${sim.queuedOfflineCount}/10)',
                    ),
                    selected:
                        sim.linkMode == SimNetworkLinkMode.deadZoneOffline,
                    onSelected: (_) => notifier
                        .setLinkMode(SimNetworkLinkMode.deadZoneOffline),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SaaSCard(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SectionHeader(
                title: 'Live SOS Spatial Map',
                subtitle: 'Pulsing red SOS marker at exact simulated GPS coordinate',
              ),
              const SizedBox(height: 8),
              EmbeddedAccidentZoneMap(
                center: resolvedSite != null
                    ? LatLng(resolvedSite.lat, resolvedSite.lng)
                    : null,
                activeZone: buildSimAccidentZoneEntry(
                  sim,
                  loc: loc,
                  primarySimHospitalName: primaryHospital?.hospital.name,
                ),
                hospitals: rankedHospitals.map((m) => m.hospital).toList(),
                height: 205,
                onOpenFullMap: () => context.push('/map'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SaaSCard(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SectionHeader(
                title: resolvedSite != null
                    ? 'Nearest Hospitals (${resolvedSite.name})'
                    : 'Nearest Hospitals (Awaiting GPS)',
                subtitle: 'Ranked by Haversine distance & transit ETA',
              ),
              const SizedBox(height: 8),
              ...rankedHospitals.take(3).toList().asMap().entries.map((e) {
                final idx = e.key;
                final m = e.value;
                return Container(
                  margin: const EdgeInsets.only(bottom: 6),
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: idx == 0
                        ? c.blue.withValues(alpha: 0.08)
                        : c.surfaceSecondary,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: idx == 0 ? c.blue : c.border),
                  ),
                  child: Row(
                    children: [
                      Text(
                        '#${idx + 1}',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          color: c.blue,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              m.hospital.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            Text(
                              'ICUs: ${m.hospital.availableIcus}/${m.hospital.emergencyCapacity} · Amb: ${m.hospital.availableAmbulances}',
                              style: TextStyle(
                                fontSize: 11,
                                color: c.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(
                            '${m.distanceKm.toStringAsFixed(1)} km',
                            style: const TextStyle(
                              fontFamily: 'monospace',
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Text(
                            '~${m.etaMinutes} min',
                            style: TextStyle(
                              fontSize: 11,
                              color: c.cyan,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                );
              }),
              if (sim.traumaPrepStage != SimTraumaPrepStage.idle) ...[
                const SizedBox(height: 8),
                Text(
                  'ER Readiness (${primaryHospital?.hospital.name ?? 'Hospital'}):',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: SimTraumaPrepStage.values
                      .where((s) => s != SimTraumaPrepStage.idle)
                      .map((st) {
                    final selected = sim.traumaPrepStage.index >= st.index;
                    return ChoiceChip(
                      label: Text(st.label),
                      selected: selected,
                      onSelected: (_) => notifier.setTraumaPrepStage(st),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Transparent Expense Log',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      'Total: ₹${sim.totalExpenseInr}',
                      style: TextStyle(
                        fontFamily: 'monospace',
                        fontWeight: FontWeight.w800,
                        color: c.success,
                      ),
                    ),
                  ],
                ),
                ...sim.expenses.map(
                  (e) => Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            e.description,
                            style: TextStyle(
                              fontSize: 11.5,
                              color: c.textSecondary,
                            ),
                          ),
                        ),
                        Text(
                          '₹${e.amountInr}',
                          style: const TextStyle(
                            fontFamily: 'monospace',
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () => notifier.addPharmacyExpense(),
                  icon: const Icon(Icons.add_rounded, size: 16),
                  label: const Text('Log Pharmacy Cost (₹850)'),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildHardwareTab(
    BuildContext context,
    SimulationState sim,
    SimulationNotifier notifier,
  ) {
    final c = context.appColors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SaaSCard(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SectionHeader(
                title: '6-Stage Accident Detection FSM (Fig. 3.7)',
                subtitle: 'ESP32 DevKit v1 · Shared I2C GPIO 21/22',
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: SimFsmState.values
                    .where((s) => s != SimFsmState.physiologicalAssessment)
                    .map((s) {
                  final active = sim.fsmState == s;
                  return StatusBadge(
                    label: '${s.code}: ${s.title}',
                    tone: active
                        ? (s == SimFsmState.emergencyAlert ||
                                  s == SimFsmState.countdown
                              ? StatusBadgeTone.danger
                              : StatusBadgeTone.info)
                        : StatusBadgeTone.neutral,
                    compact: true,
                  );
                }).toList(),
              ),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Custom G-Force: ${sim.customImpactG.toStringAsFixed(2)} g',
                    style: TextStyle(fontSize: 12, color: c.textSecondary),
                  ),
                  TextButton(
                    onPressed: () => notifier.triggerImpact(sim.customImpactG),
                    child: const Text('Inject |A|'),
                  ),
                ],
              ),
              Slider(
                value: sim.customImpactG,
                min: 0.8,
                max: 6.0,
                divisions: 52,
                onChanged: (v) => notifier.setCustomImpactG(v),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                title: const Text(
                  'Finger on MAX30102 Sensor (IR > 50,000)',
                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                ),
                value: sim.fingerDetected,
                onChanged: (v) => notifier.setFingerDetected(v),
              ),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  ChoiceChip(
                    label: const Text('Normal 74/98%'),
                    selected: sim.vitalsPreset == SimVitalsPreset.normal,
                    onSelected: (_) =>
                        notifier.setVitalsPreset(SimVitalsPreset.normal),
                  ),
                  ChoiceChip(
                    label: const Text('Elevated 124/94%'),
                    selected: sim.vitalsPreset == SimVitalsPreset.tachycardia,
                    onSelected: (_) =>
                        notifier.setVitalsPreset(SimVitalsPreset.tachycardia),
                  ),
                  ChoiceChip(
                    label: const Text('Critical 138/86%'),
                    selected:
                        sim.vitalsPreset == SimVitalsPreset.criticalHypoxia,
                    onSelected: (_) => notifier
                        .setVitalsPreset(SimVitalsPreset.criticalHypoxia),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildPacketsTab(
    BuildContext context,
    SimulationState sim,
    SimulationNotifier notifier,
  ) {
    final c = context.appColors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SaaSCard(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Expanded(
                    child: Text(
                      'BLE Binary Frames & 10-Slot Buffer',
                      style: TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  StatusBadge(
                    label: '${sim.queuedOfflineCount}/10 QUEUED',
                    tone: sim.queuedOfflineCount > 0
                        ? StatusBadgeTone.warning
                        : StatusBadgeTone.success,
                    compact: true,
                  ),
                ],
              ),
              const SizedBox(height: 8),
              if (sim.latestTelemetryPacket != null) ...[
                Text(
                  '0000FFF1 (20B 0xAA) · XOR ${sim.latestTelemetryPacket!.xorHex}',
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: c.blue,
                  ),
                ),
                const SizedBox(height: 4),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: const Color(0xFF080F1F),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    sim.latestTelemetryPacket!.hexString,
                    style: const TextStyle(
                      fontFamily: 'monospace',
                      fontSize: 10.5,
                      color: Color(0xFF38BDF8),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 8),
              Text(
                sim.latestEmergencyPacket != null
                    ? '0000FFF2 (19B 0xEE) · ${sim.latestEmergencyPacket!.summary}'
                    : '0000FFF2 (19B 0xEE) · Trigger a crash or cancel to capture frame.',
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: sim.latestEmergencyPacket != null
                      ? c.danger
                      : c.textSecondary,
                ),
              ),
              if (sim.latestEmergencyPacket != null) ...[
                const SizedBox(height: 4),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: const Color(0xFF080F1F),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    sim.latestEmergencyPacket!.hexString,
                    style: const TextStyle(
                      fontFamily: 'monospace',
                      fontSize: 10.5,
                      color: Color(0xFFF87171),
                    ),
                  ),
                ),
              ],
              if (sim.ringBuffer.isNotEmpty) ...[
                const SizedBox(height: 8),
                ...sim.ringBuffer.take(4).map(
                      (evt) => Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                '#${evt.eventId} · ${evt.siteName} · ${evt.peakAccelG.toStringAsFixed(2)}g',
                                style: const TextStyle(
                                  fontFamily: 'monospace',
                                  fontSize: 11,
                                ),
                              ),
                            ),
                            Text(
                              evt.synced
                                  ? 'SYNCED (${evt.syncLatencyMs}ms)'
                                  : 'QUEUED',
                              style: TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w700,
                                color: evt.synced ? c.success : c.warning,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 12),
        SaaSCard(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Expanded(
                    child: Text(
                      '115200 Baud Serial Monitor (Fig. 4.2)',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  TextButton(
                    onPressed: () => notifier.clearLogs(),
                    child: const Text('Clear'),
                  ),
                ],
              ),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFF080F1F),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: sim.serialLogs.reversed.take(10).map((line) {
                    final Color lineColor =
                        line.contains('[ALERT]') || line.contains('[DISPATCH]')
                            ? const Color(0xFFF87171)
                            : line.contains('[COUNTDOWN]') ||
                                  line.contains('[OFFLINE]')
                            ? const Color(0xFFFBBF24)
                            : const Color(0xFF34D399);
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 3),
                      child: Text(
                        line,
                        style: TextStyle(
                          fontFamily: 'monospace',
                          fontSize: 10.5,
                          color: lineColor,
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _pipelineMiniCell(
    BuildContext context,
    String title,
    String value,
    Color accent,
  ) {
    final c = context.appColors;
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
        decoration: BoxDecoration(
          color: c.surfaceSecondary,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: c.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 9.5,
                fontWeight: FontWeight.w700,
                color: accent,
              ),
            ),
            const SizedBox(height: 1),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 10.5,
                fontWeight: FontWeight.w700,
                color: c.textPrimary,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _metricBox(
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
                fontSize: 13,
                fontWeight: FontWeight.w800,
                color: color,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AccelWaveformPainter extends CustomPainter {
  final List<double> samples;
  final Color lineColor;
  final Color thresholdColor;
  final Color baselineColor;
  final Color gridColor;

  _AccelWaveformPainter({
    required this.samples,
    required this.lineColor,
    required this.thresholdColor,
    required this.baselineColor,
    required this.gridColor,
  });

  @override
  void paint(Canvas canvas, Size size) {
    const double maxG = 5.5;
    double yForG(double g) =>
        size.height - (g.clamp(0.0, maxG) / maxG) * size.height;

    final gridPaint = Paint()
      ..color = gridColor
      ..strokeWidth = 1;

    for (final g in [1.0, 2.0, 3.2, 4.0]) {
      final y = yForG(g);
      canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
    }

    final threshY = yForG(3.20);
    final threshPaint = Paint()
      ..color = thresholdColor
      ..strokeWidth = 1.8;
    for (double x = 0; x < size.width; x += 10) {
      canvas.drawLine(
        Offset(x, threshY),
        Offset((x + 5).clamp(0, size.width), threshY),
        threshPaint,
      );
    }

    final baseY = yForG(1.0);
    final basePaint = Paint()
      ..color = baselineColor.withValues(alpha: 0.7)
      ..strokeWidth = 1.2;
    canvas.drawLine(Offset(0, baseY), Offset(size.width, baseY), basePaint);

    final tp = TextPainter(
      text: TextSpan(
        text: '3.20g Trigger',
        style: TextStyle(
          color: thresholdColor,
          fontSize: 10,
          fontWeight: FontWeight.w700,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset(4, threshY - 14));

    if (samples.length < 2) return;

    final path = Path();
    for (int i = 0; i < samples.length; i++) {
      final x = (i / (samples.length - 1)) * size.width;
      final y = yForG(samples[i]);
      if (i == 0) {
        path.moveTo(x, y);
      } else {
        path.lineTo(x, y);
      }
    }

    final linePaint = Paint()
      ..color = lineColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(path, linePaint);
  }

  @override
  bool shouldRepaint(covariant _AccelWaveformPainter oldDelegate) => true;
}
