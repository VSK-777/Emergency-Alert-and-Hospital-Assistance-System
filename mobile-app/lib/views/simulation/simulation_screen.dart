import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/hospital_provider.dart';
import '../../providers/simulation_provider.dart';
import '../../widgets/saas_ui.dart';

class SimulationScreen extends ConsumerWidget {
  const SimulationScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.appColors;
    final sim = ref.watch(simulationNotifierProvider);
    final notifier = ref.read(simulationNotifierProvider.notifier);
    final hospitalsAsync = ref.watch(hospitalsProvider);
    final liveHospitals = hospitalsAsync.valueOrNull;
    final rankedHospitals = SimulationNotifier.rankHospitals(
      sim.selectedSite,
      liveHospitals,
    );
    final primaryHospital =
        rankedHospitals.isNotEmpty ? rankedHospitals.first : null;

    final isDanger = sim.fsmState == SimFsmState.countdown ||
        sim.fsmState == SimFsmState.emergencyAlert;
    final isWarn = sim.fsmState == SimFsmState.impactCandidate ||
        sim.fsmState == SimFsmState.immobilityCheck;

    return Scaffold(
      appBar: AppBar(
        title: const Text('CSP Prototype Simulation'),
        actions: [
          TextButton(
            onPressed: () =>
                notifier.setSpeedMultiplier(sim.speedMultiplier == 1 ? 3 : 1),
            child: Text(
              '${sim.speedMultiplier}x',
              style: TextStyle(
                fontWeight: FontWeight.w800,
                color: c.blue,
              ),
            ),
          ),
          IconButton(
            tooltip: 'Reset FSM',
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
            // Section 5.5 Safety Statement
            SaaSCard(
              backgroundColor: c.warning.withValues(alpha: 0.10),
              borderColor: c.warning,
              padding: const EdgeInsets.all(12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.science_outlined, color: c.warning, size: 18),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Academic Proof-of-Concept Simulation (Sec. 5.5): Isolated 4-tier sandbox reproducing ESP32 3.20g + 3.0s stillness + 15s countdown + 20B/19B BLE packets per Group Documentation.pdf.',
                      style: TextStyle(
                        fontSize: 11.5,
                        color: c.textPrimary,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),

            // Live FSM Header Card
            SaaSCard(
              borderColor: isDanger
                  ? c.danger
                  : (isWarn ? c.warning : c.border),
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'STATE ${sim.fsmState.code}: ${sim.fsmState.wireName.replaceAll('_', ' ')}',
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: isDanger ? c.danger : c.textPrimary,
                          ),
                        ),
                      ),
                      StatusBadge(
                        label: sim.buzzerActive ? 'BUZZER ON' : 'SILENT',
                        tone: sim.buzzerActive
                            ? StatusBadgeTone.danger
                            : StatusBadgeTone.neutral,
                        compact: true,
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    sim.fsmState == SimFsmState.countdown
                        ? 'Pre-dispatch warning: ${sim.countdownSec}s remaining (GPIO 25 ${sim.countdownSec <= 5 ? '250ms' : '800ms'} cadence)'
                        : sim.fsmState == SimFsmState.immobilityCheck
                            ? 'Verifying 3.0s stillness (${sim.stateProgressPct}%) · Peak ${sim.peakAccelG.toStringAsFixed(2)}g'
                            : sim.fsmState == SimFsmState.emergencyAlert
                                ? 'DISPATCHED 19B 0xEE EmergencyPacket · Peak ${sim.peakAccelG.toStringAsFixed(2)}g'
                                : 'Dispatches: ${sim.dispatchedCount} · Aborts: ${sim.abortedCount} · Speed: ${sim.speedMultiplier}x',
                    style: TextStyle(fontSize: 11.5, color: c.textSecondary),
                  ),
                  if (sim.fsmState != SimFsmState.normalMonitoring) ...[
                    const SizedBox(height: 8),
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
                      label: const Text('Inject Motion (Abort Stillness)'),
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
                          label: const Text('GPIO 33 Cancel Switch'),
                        ),
                        OutlinedButton.icon(
                          onPressed: () =>
                              notifier.cancelEmergency('BLE_FFF3'),
                          icon: const Icon(Icons.bluetooth_rounded, size: 16),
                          label: const Text('BLE 0xFFF3 CANCEL'),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Laboratory Bench Scenarios (Sec 3.7 & 4.4)
            const SectionHeader(
              title: 'Bench Test Scenarios (Sec. 3.7 & 4.4)',
              subtitle: 'Tap any scenario from Group Documentation.pdf',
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
                  label: const Text('Drop 3.85g + 3s Rest'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.triggerImpact(4.85),
                  icon: const Icon(Icons.bolt_rounded, size: 16),
                  label: const Text('SIM IMPACT (4.85g)'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.triggerRoutineRoadBump(),
                  icon: const Icon(Icons.waves_rounded, size: 16),
                  label: const Text('Road Bump (1.54g)'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.triggerImpactWithMotionAbort(),
                  icon: const Icon(Icons.motion_photos_off_outlined, size: 16),
                  label: const Text('Drop + Motion Abort'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.triggerImpact(
                    3.95,
                    autoAbortAfterMs: 6500,
                  ),
                  icon: const Icon(Icons.touch_app_outlined, size: 16),
                  label: const Text('Conscious Cancel Demo'),
                ),
                OutlinedButton.icon(
                  onPressed: () => notifier.runBenchSuite(),
                  icon: const Icon(Icons.fact_check_outlined, size: 16),
                  label: const Text('Run 30+20 Lab Suite'),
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
                      'Sec. 4.4 Lab Benchmark Verified',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: c.success,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '• Drop Tests (≥3.20g + 3s): ${sim.benchReport!.dropTrialsDetected}/${sim.benchReport!.dropTrialsRun} Detected\n'
                      '• Routine Bumps (1.1–1.8g): ${sim.benchReport!.bumpFalseAlarms}/${sim.benchReport!.bumpTrialsRun} False Alarms\n'
                      '• Avg Cloud Relay Sync: ${sim.benchReport!.avgCloudSyncMs} ms (< 1.2s)',
                      style: TextStyle(fontSize: 11.5, color: c.textPrimary),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 16),

            // Figure 3.9 Acceleration Waveform Chart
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
                          '|A| Acceleration vs 3.20g Trigger (Fig. 3.9)',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      Text(
                        '${sim.accelMagnitudeG.toStringAsFixed(2)} g',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: sim.accelMagnitudeG >= 3.20
                              ? c.danger
                              : c.blue,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  SizedBox(
                    height: 140,
                    width: double.infinity,
                    child: CustomPaint(
                      painter: _AccelWaveformPainter(
                        samples: sim.waveformSamples,
                        lineColor: c.blue,
                        thresholdColor: c.danger,
                        baselineColor: c.success,
                        gridColor: c.border,
                        labelColor: c.textSecondary,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Tier 1 Virtual Hardware Rig Controls
            SaaSCard(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SectionHeader(
                    title: 'Tier 1: ESP32 Breadboard Sensors',
                    subtitle: 'Shared I2C GPIO 21/22 (MPU6050 0x68 + MAX30102 0x57)',
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      _metricBox(
                        context,
                        'MPU6050 |A|',
                        '${sim.accelMagnitudeG.toStringAsFixed(2)} g',
                        c.warning,
                      ),
                      const SizedBox(width: 8),
                      _metricBox(
                        context,
                        'Heart Rate',
                        sim.fingerDetected
                            ? '${sim.heartRateBpm} BPM'
                            : 'No Finger',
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
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Manual G-Force Stimulus: ${sim.customImpactG.toStringAsFixed(2)} g',
                        style: TextStyle(fontSize: 12, color: c.textSecondary),
                      ),
                      TextButton(
                        onPressed: () =>
                            notifier.triggerImpact(sim.customImpactG),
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
                      'MAX30102 Finger Contact (IR > 50,000)',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                    ),
                    value: sim.fingerDetected,
                    onChanged: (v) => notifier.setFingerDetected(v),
                  ),
                  Wrap(
                    spacing: 6,
                    children: [
                      ChoiceChip(
                        label: const Text('Normal 74/98%'),
                        selected: sim.vitalsPreset == SimVitalsPreset.normal,
                        onSelected: (_) =>
                            notifier.setVitalsPreset(SimVitalsPreset.normal),
                      ),
                      ChoiceChip(
                        label: const Text('Tachycardia 124/94%'),
                        selected:
                            sim.vitalsPreset == SimVitalsPreset.tachycardia,
                        onSelected: (_) => notifier
                            .setVitalsPreset(SimVitalsPreset.tachycardia),
                      ),
                      ChoiceChip(
                        label: const Text('Hypoxia 138/86%'),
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
            const SizedBox(height: 14),

            // Survey Location & Relay Connectivity
            SaaSCard(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const SectionHeader(
                    title: 'Chapter 2 Survey Corridor & Link Mode',
                    subtitle: '60-household fieldwork villages & rural dead-zone test',
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: cspSurveySites.map((site) {
                      return ChoiceChip(
                        label: Text(site.name),
                        selected: sim.selectedSiteId == site.id,
                        onSelected: (_) => notifier.setSite(site.id),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '${sim.selectedSite.lat.toStringAsFixed(4)}° N, ${sim.selectedSite.lng.toStringAsFixed(4)}° E — ${sim.selectedSite.contextNote}',
                    style: TextStyle(fontSize: 11.5, color: c.textSecondary),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      ChoiceChip(
                        label: const Text('BLE 0xFFF0 + Cellular'),
                        selected:
                            sim.linkMode == SimNetworkLinkMode.bleAndCellular,
                        onSelected: (_) => notifier
                            .setLinkMode(SimNetworkLinkMode.bleAndCellular),
                      ),
                      ChoiceChip(
                        label: const Text('Direct Wi-Fi HTTPS'),
                        selected: sim.linkMode == SimNetworkLinkMode.wifiDirect,
                        onSelected: (_) =>
                            notifier.setLinkMode(SimNetworkLinkMode.wifiDirect),
                      ),
                      ChoiceChip(
                        label: const Text('Rural Dead Zone (Offline)'),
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
            const SizedBox(height: 14),

            // Tier 2 Binary BLE GATT Packet Inspector & 10-Slot Offline Ring Buffer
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
                          'Tier 2: BLE Binary Decoder & 10-Slot Buffer',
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
                  const SizedBox(height: 10),
                  if (sim.latestTelemetryPacket != null) ...[
                    Text(
                      '0000FFF1 (20B 0xAA) · XOR ${sim.latestTelemetryPacket!.xorHex} ${sim.latestTelemetryPacket!.checksumValid ? 'VALID' : 'ERR'}',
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
                  const SizedBox(height: 10),
                  Text(
                    sim.latestEmergencyPacket != null
                        ? '0000FFF2 (19B 0xEE) · ${sim.latestEmergencyPacket!.summary}'
                        : '0000FFF2 (19B 0xEE) · Trigger an impact + 3s stillness or abort to inspect packet.',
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
                    const SizedBox(height: 10),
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
                                      : 'QUEUED OFFLINE',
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
            const SizedBox(height: 14),

            // Tier 3 Haversine Ranking & Tier 4 Hospital Command + Expense Preview
            SaaSCard(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SectionHeader(
                    title: 'Tier 3 & 4: Hospital Triage (${sim.selectedSite.name})',
                    subtitle: 'Haversine ranking, pre-arrival readiness & cost log',
                  ),
                  const SizedBox(height: 10),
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
                        border: Border.all(
                          color: idx == 0 ? c.blue : c.border,
                        ),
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
                      'Tier 4 ER Preparation (${primaryHospital?.hospital.name ?? 'Hospital'}):',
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
                    if (sim.expenses.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'Emergency Expenditure Log',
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
                    ],
                  ],
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Figure 4.2: 115200 Baud Serial Monitor Log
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
                      children: sim.serialLogs.reversed.take(12).map((line) {
                        final Color lineColor = line.contains('[ALERT]') ||
                                line.contains('[DISPATCH]')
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
  final Color labelColor;

  _AccelWaveformPainter({
    required this.samples,
    required this.lineColor,
    required this.thresholdColor,
    required this.baselineColor,
    required this.gridColor,
    required this.labelColor,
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

    // 3.20g Crash Trigger Threshold dashed line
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

    // 1.00g Stillness baseline
    final baseY = yForG(1.0);
    final basePaint = Paint()
      ..color = baselineColor.withValues(alpha: 0.7)
      ..strokeWidth = 1.2;
    canvas.drawLine(Offset(0, baseY), Offset(size.width, baseY), basePaint);

    // Label 3.20g threshold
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
