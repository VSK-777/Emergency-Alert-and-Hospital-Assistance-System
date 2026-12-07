import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:emergency_assistance_app/core/theme/app_theme.dart';
import 'package:emergency_assistance_app/models/hospital_model.dart';
import 'package:emergency_assistance_app/models/incident_model.dart';
import 'package:emergency_assistance_app/providers/auth_provider.dart';
import 'package:emergency_assistance_app/providers/connectivity_provider.dart';
import 'package:emergency_assistance_app/providers/emergency_provider.dart';
import 'package:emergency_assistance_app/providers/hospital_provider.dart';
import 'package:emergency_assistance_app/providers/location_provider.dart';
import 'package:emergency_assistance_app/providers/simulation_provider.dart';
import 'package:emergency_assistance_app/services/ble_service.dart';
import 'package:emergency_assistance_app/views/map/live_map_screen.dart';
import 'package:emergency_assistance_app/views/simulation/simulation_screen.dart';
import 'package:emergency_assistance_app/views/sos/sos_screen.dart';
import 'package:emergency_assistance_app/widgets/accident_zone_map.dart';

class _OfflineHealthNotifier extends BackendHealthNotifier {
  _OfflineHealthNotifier(super.apiClient) {
    state = const BackendHealthState(
      isChecking: false,
      hasInternet: false,
      isBackendReachable: false,
    );
  }
}

class _FixedLocationNotifier extends LocationNotifier {
  _FixedLocationNotifier(LocationState fixed) : super() {
    state = fixed;
  }
}

void main() {
  group('CSP Prototype Simulation Engine (Group Documentation.pdf)', () {
    test('enforces 3.20g impact -> 400ms capture -> 3.0s stillness -> 10s countdown -> 0xEE dispatch', () {
      final notifier = SimulationNotifier(autoStartLoop: false);
      addTearDown(notifier.dispose);

      expect(notifier.state.fsmState, SimFsmState.normalMonitoring);

      // Routine bump (1.54g < 3.20g) must NOT trigger impact candidate
      notifier.triggerRoutineRoadBump();
      notifier.stepSimulation(50);
      expect(notifier.state.fsmState, SimFsmState.normalMonitoring);

      // Bench drop impact (3.85g >= 3.20g)
      notifier.triggerImpact(3.85);
      notifier.stepSimulation(50);
      expect(notifier.state.fsmState, SimFsmState.impactCandidate);

      // Advance 400ms -> IMMOBILITY_CHECK
      for (int i = 0; i < 8; i++) {
        notifier.stepSimulation(50);
      }
      expect(notifier.state.fsmState, SimFsmState.immobilityCheck);

      // Advance 3000ms stillness -> COUNTDOWN (10s) + 19B 0xEE packet
      for (int i = 0; i < 60; i++) {
        notifier.stepSimulation(50);
      }
      expect(notifier.state.fsmState, SimFsmState.countdown);
      expect(notifier.state.countdownSec, 10);
      expect(notifier.state.latestEmergencyPacket, isNotNull);
      expect(notifier.state.latestEmergencyPacket!.lengthBytes, 19);
      expect(notifier.state.latestEmergencyPacket!.checksumValid, isTrue);

      // Advance 10000ms countdown -> EMERGENCY_ALERT
      for (int i = 0; i < 200; i++) {
        notifier.stepSimulation(50);
      }
      expect(notifier.state.fsmState, SimFsmState.emergencyAlert);
      expect(notifier.state.dispatchedCount, 1);
      expect(notifier.state.ringBuffer.length, 1);
      expect(notifier.state.ringBuffer.first.synced, isTrue);
      expect(notifier.state.traumaPrepStage, SimTraumaPrepStage.preAlerted);
      expect(notifier.state.totalExpenseInr, 6150);
    });

    test('aborts back to NORMAL_MONITORING if post-impact motion exceeds 0.875g during 3s stillness', () {
      final notifier = SimulationNotifier(autoStartLoop: false);
      addTearDown(notifier.dispose);

      notifier.triggerImpactWithMotionAbort();
      notifier.stepSimulation(50);
      expect(notifier.state.fsmState, SimFsmState.impactCandidate);

      // Advance 400ms to enter IMMOBILITY_CHECK + 450ms for motion injection + motion steps
      for (int i = 0; i < 25; i++) {
        notifier.stepSimulation(50);
      }
      expect(notifier.state.fsmState, SimFsmState.normalMonitoring);
      expect(notifier.state.abortedCount, 1);
      expect(notifier.state.dispatchedCount, 0);
    });

    test('pharmacy expense helper and plain-English status copy work cleanly', () {
      final notifier = SimulationNotifier(autoStartLoop: false);
      addTearDown(notifier.dispose);

      expect(
        notifier.state.plainStatus().headline,
        contains('Monitoring Normally'),
      );
      notifier.addPharmacyExpense();
      expect(notifier.state.totalExpenseInr, 850);
    });

    test('GPIO 33 / BLE CANCEL immediately stops countdown and resets after 3s', () {
      final notifier = SimulationNotifier(autoStartLoop: false);
      addTearDown(notifier.dispose);

      notifier.triggerImpact(4.85);
      for (int i = 0; i < 70; i++) {
        notifier.stepSimulation(50);
      }
      expect(notifier.state.fsmState, SimFsmState.countdown);

      notifier.cancelEmergency('GPIO_33');
      expect(notifier.state.fsmState, SimFsmState.cancelled);
      expect(notifier.state.buzzerActive, isFalse);

      // Advance 3.0s dwell -> NORMAL_MONITORING
      for (int i = 0; i < 61; i++) {
        notifier.stepSimulation(50);
      }
      expect(notifier.state.fsmState, SimFsmState.normalMonitoring);
      expect(notifier.state.dispatchedCount, 0);
    });

    test('rural dead zone queues 19B 0xEE packets in 10-slot offline FIFO buffer and flushes on reconnect', () {
      final notifier = SimulationNotifier(autoStartLoop: false);
      addTearDown(notifier.dispose);

      notifier.setLinkMode(SimNetworkLinkMode.deadZoneOffline);
      notifier.triggerImpact(4.10);

      // 400ms + 3000ms + 10000ms = 13400ms (270 steps of 50ms)
      for (int i = 0; i < 270; i++) {
        notifier.stepSimulation(50);
      }
      expect(notifier.state.fsmState, SimFsmState.emergencyAlert);
      expect(notifier.state.queuedOfflineCount, 1);
      expect(notifier.state.ringBuffer.first.synced, isFalse);

      // Restore link -> flushes buffer automatically
      notifier.setLinkMode(SimNetworkLinkMode.bleAndCellular);
      expect(notifier.state.queuedOfflineCount, 0);
      expect(notifier.state.ringBuffer.first.synced, isTrue);
    });

    test('binary 20B TelemetryPacket and 19B EmergencyPacket round-trip decode cleanly via BleTriageService', () {
      final ble = BleTriageService();
      final tBytes = SimulationNotifier.encodeTelemetryPacket20B(
        fsmState: SimFsmState.countdown,
        fingerDetected: true,
        heartRate: 122,
        spo2: 94,
        signalQuality: 92,
        accelX: 0.1,
        accelY: -0.1,
        accelZ: 0.99,
        accelMag: 1.0,
        countdownSec: 12,
        seqNum: 7,
      );
      final tDecoded = ble.decodeTelemetryPacket(tBytes);
      expect(tDecoded, isNotNull);
      expect(tDecoded!.deviceState, 3);
      expect(tDecoded.isSimulationMode, isTrue);
      expect(tDecoded.heartRate, 122);
      expect(tDecoded.spo2, 94);
      expect(tDecoded.countdownSec, 12);

      final eBytes = SimulationNotifier.encodeEmergencyPacket19B(
        eventId: 1042,
        eventState: SimFsmState.emergencyAlert,
        peakAccelG: 3.85,
        stillnessSec: 10.0,
        hrAtEvent: 124,
        spo2AtEvent: 94,
        uptimeSec: 90,
      );
      final eDecoded = ble.decodeEmergencyPacket(eBytes);
      expect(eDecoded, isNotNull);
      expect(eDecoded!.eventId, 1042);
      expect(eDecoded.peakAccelG, closeTo(3.85, 0.01));
      expect(eDecoded.stillnessSec, closeTo(10.0, 0.1));
    });

    test('Section 4.4 50-trial lab benchmark passes 30/30 drops and 0/20 bump false alarms', () {
      final notifier = SimulationNotifier(autoStartLoop: false);
      addTearDown(notifier.dispose);

      final report = notifier.runBenchSuite();
      expect(report.dropTrialsRun, 30);
      expect(report.dropTrialsDetected, 30);
      expect(report.bumpTrialsRun, 20);
      expect(report.bumpFalseAlarms, 0);
      expect(report.avgCloudSyncMs, lessThan(1200));
    });

    test(
      'collects active accident zones across phone countdown, backend web/phone SOS, and lab live GPS',
      () {
        final notifier = SimulationNotifier(autoStartLoop: false);
        addTearDown(notifier.dispose);

        expect(notifier.state.selectedSiteId, 'LIVE_GPS');

        notifier.triggerImpact(3.85);
        for (int i = 0; i < 69; i++) {
          notifier.stepSimulation(50);
        }
        expect(notifier.state.fsmState, SimFsmState.countdown);

        final zones = collectActiveAccidentZones(
          emergency: EmergencyState(
            isCountingDown: true,
            countdownSeconds: 5,
            pendingSource: 'MOBILE_SOS',
            pendingReason: 'Manual Phone SOS',
            activeIncident: IncidentModel(
              id: 'web-sos-1',
              source: 'MANUAL_WEB',
              status: 'PENDING',
              latitude: 16.3445,
              longitude: 80.5252,
              detectionReason: 'Web Dashboard SOS',
              idempotencyKey: 'idem-web-1',
              createdAt: DateTime.now(),
            ),
            allNetworkIncidents: [
              IncidentModel(
                id: 'resolved-1',
                source: 'MOBILE_SOS',
                status: 'RESOLVED',
                latitude: 16.31,
                longitude: 80.51,
                detectionReason: 'Resolved Past Alert',
                idempotencyKey: 'idem-res-1',
                createdAt: DateTime.now(),
              ),
            ],
          ),
          sim: notifier.state,
          loc: const LocationState(
            latitude: 17.4412,
            longitude: 78.3911,
            isGpsLive: true,
          ),
          primarySimHospitalName: 'NRI General Hospital',
        );

        final labels = zones.map((z) => z.sourceLabel).toSet();
        expect(labels, containsAll(<String>['WEB SOS', 'PHONE SOS', 'LAB SOS']));
        expect(zones.any((z) => z.id == 'resolved-1'), isFalse);

        final labZone = zones.firstWhere((z) => z.sourceLabel == 'LAB SOS');
        expect(labZone.point.latitude, closeTo(17.4412, 0.0001));
        expect(labZone.point.longitude, closeTo(78.3911, 0.0001));

        final circles = buildAccidentZoneCircles(zones, Colors.red);
        expect(circles, isEmpty);
        expect(const LocationState().hasFix, isFalse);
      },
    );

    testWidgets(
      'LiveMapScreen renders active Lab SOS pin cleanly without hardcoded circle zones',
      (tester) async {
        final simNotifier = SimulationNotifier(autoStartLoop: false);
        simNotifier.triggerImpact(3.9);
        for (int i = 0; i < 69; i++) {
          simNotifier.stepSimulation(50);
        }

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              hospitalsProvider.overrideWith((ref) async => <HospitalModel>[]),
              locationNotifierProvider.overrideWith(
                (ref) => _FixedLocationNotifier(
                  const LocationState(
                    latitude: 17.4412,
                    longitude: 78.3911,
                    isGpsLive: true,
                  ),
                ),
              ),
              simulationNotifierProvider.overrideWith((ref) => simNotifier),
            ],
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              home: const LiveMapScreen(),
            ),
          ),
        );
        await tester.pump();

        expect(find.byType(FlutterMap), findsOneWidget);
        expect(find.byType(OfflineVectorGridLayer), findsOneWidget);
        expect(find.byType(CircleLayer), findsNothing);
        expect(find.textContaining('LAB SOS'), findsWidgets);
        expect(
          find.textContaining('ACTIVE SOS (LAB SOS)'),
          findsOneWidget,
        );
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets('SimulationScreen renders cleanly at narrow mobile width without overflow', (
      tester,
    ) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            hospitalsProvider.overrideWith((ref) async => <HospitalModel>[]),
          ],
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: const SizedBox(
              width: 360,
              child: SimulationScreen(),
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('CSP Prototype Simulation'), findsOneWidget);
      expect(find.text('Crash 3.85g + 3s Rest'), findsOneWidget);
      expect(find.text('50-Trial Lab Suite'), findsOneWidget);
      expect(find.text('Hospital & Care'), findsOneWidget);
      expect(find.text('Live SOS Spatial Map'), findsOneWidget);
      expect(find.text('Sensors & FSM'), findsOneWidget);
      expect(find.text('Packets & Logs'), findsOneWidget);

      await tester.ensureVisible(find.text('50-Trial Lab Suite'));
      await tester.tap(find.text('50-Trial Lab Suite'));
      await tester.pump();
      expect(find.text('Section 4.4 Lab Benchmark Passed'), findsOneWidget);

      await tester.ensureVisible(find.text('Sensors & FSM'));
      await tester.tap(find.text('Sensors & FSM'));
      await tester.pump();
      expect(find.text('6-Stage Accident Detection FSM (Fig. 3.7)'), findsOneWidget);

      await tester.ensureVisible(find.text('Packets & Logs'));
      await tester.tap(find.text('Packets & Logs'));
      await tester.pump();
      expect(find.text('115200 Baud Serial Monitor (Fig. 4.2)'), findsOneWidget);

      expect(tester.takeException(), isNull);
    });

    testWidgets(
      'SosScreen keeps SOS button enabled offline and shows present-GPS offline mode notice',
      (tester) async {
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              hospitalsProvider.overrideWith((ref) async => <HospitalModel>[]),
              backendHealthProvider.overrideWith(
                (ref) => _OfflineHealthNotifier(ref.read(apiClientProvider)),
              ),
            ],
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              home: const SosScreen(),
            ),
          ),
        );
        await tester.pump();

        expect(find.textContaining('Offline Mode: SOS will save at your present GPS pin'), findsOneWidget);
        final sosButton = tester.widget<FilledButton>(
          find.widgetWithText(FilledButton, 'INITIATE EMERGENCY SOS (5s)'),
        );
        expect(sosButton.onPressed, isNotNull);
        expect(tester.takeException(), isNull);
      },
    );
  });
}
