import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:emergency_assistance_app/core/theme/app_theme.dart';
import 'package:emergency_assistance_app/models/hospital_model.dart';
import 'package:emergency_assistance_app/models/incident_model.dart';
import 'package:emergency_assistance_app/models/user_model.dart';
import 'package:emergency_assistance_app/providers/auth_provider.dart';
import 'package:emergency_assistance_app/providers/hardware_triage_provider.dart';
import 'package:emergency_assistance_app/services/ble_service.dart';
import 'package:emergency_assistance_app/views/auth/login_screen.dart';
import 'package:emergency_assistance_app/views/shell/mobile_shell_screen.dart';
import 'package:emergency_assistance_app/widgets/saas_ui.dart';

class _TestAuthNotifier extends AuthNotifier {
  _TestAuthNotifier(UserModel user, super.apiClient, super.localStore) {
    state = AuthState(status: AuthStatus.authenticated, user: user);
  }

  @override
  Future<void> checkInitialAuth() async {}
}

void main() {
  group('React Web SaaS Design Token Parity', () {
    test('light and dark palettes match healthcare SaaS specification', () {
      expect(AppColorsExtension.light.navy, const Color(0xFF102A43));
      expect(AppColorsExtension.light.blue, const Color(0xFF2563EB));
      expect(AppColorsExtension.light.cyan, const Color(0xFF16B8C8));
      expect(AppColorsExtension.light.success, const Color(0xFF10B981));
      expect(AppColorsExtension.light.danger, const Color(0xFFDC2626));
      expect(AppColorsExtension.light.warning, const Color(0xFFF59E0B));
      expect(AppColorsExtension.light.canvas, const Color(0xFFF7F9FC));
      expect(AppColorsExtension.light.surface, const Color(0xFFFFFFFF));

      expect(AppColorsExtension.dark.canvas, const Color(0xFF080F1F));
      expect(AppColorsExtension.dark.surface, const Color(0xFF111B2D));
      expect(AppColorsExtension.dark.surfaceSecondary, const Color(0xFF17243A));
      expect(AppColorsExtension.dark.textPrimary, const Color(0xFFF8FAFC));
    });
  });

  group('Hardware Telemetry Strict Real-Data Invariant', () {
    test('default disconnected state contains zero fabricated vitals', () {
      const state = HardwareTriageState();
      expect(state.isConnected, isFalse);
      expect(state.hasServerTelemetry, isFalse);
      expect(state.hasLiveVitals, isFalse);
      expect(state.heartRateBpm, isNull);
      expect(state.spo2Percent, isNull);
      expect(state.accelMagnitudeG, isNull);
      expect(state.mpu6050Ready, isFalse);
      expect(state.max30102Ready, isFalse);
    });
  });

  group('Spring Boot DTO Model Mapping', () {
    test('IncidentModel maps assignedAmbulancePlate and clinical metadata', () {
      final inc = IncidentModel.fromJson({
        'id': 'inc-9001',
        'userId': 42,
        'patientName': 'Ravi Kumar',
        'patientPhone': '+919876543210',
        'bloodGroup': 'O+',
        'allergies': 'Penicillin',
        'source': 'MOBILE_SOS',
        'status': 'HOSPITAL_ACCEPTED',
        'latitude': 16.3435,
        'longitude': 80.5243,
        'detectionReason': 'Manual Mobile SOS Emergency',
        'assignedHospitalId': 3,
        'assignedHospitalName': 'Guntur General Hospital',
        'assignedAmbulancePlate': 'AP-07-EM-108',
        'hospitalAcknowledgement': 'ACCEPT',
        'hospitalPreparationStatus': 'PREPARATION_STARTED',
        'responderAcceptanceStatus': 'ACCEPTED',
      });

      expect(inc.id, 'inc-9001');
      expect(inc.patientName, 'Ravi Kumar');
      expect(inc.bloodGroup, 'O+');
      expect(inc.assignedAmbulanceReg, 'AP-07-EM-108');
      expect(inc.hospitalAcknowledgement, 'ACCEPT');
      expect(inc.hospitalPreparationStatus, 'PREPARATION_STARTED');
    });
  });

  group('Mobile SaaS Widget Responsiveness & Connection States', () {
    testWidgets(
      'MobileHospitalCard fits cleanly at 320px width with long strings without overflowing',
      (tester) async {
        final hospital = HospitalModel(
          id: 1,
          name:
              'Sri Venkateswara Super Specialty Emergency & Trauma Medical Center',
          address:
              '14/2B Guntur Medical Highway Corridor, Nambur Bypass, Andhra Pradesh 522508',
          latitude: 16.3435,
          longitude: 80.5243,
          phoneNumber: '+91-863-2225558899',
          emergencyCapacity: 24,
          availableIcus: 6,
          availableAmbulances: 4,
          distanceKm: 3.4,
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: SizedBox(
                width: 320,
                child: SingleChildScrollView(
                  child: MobileHospitalCard(
                    hospital: hospital,
                    onCallPressed: () {},
                    onDirectionsPressed: () {},
                  ),
                ),
              ),
            ),
          ),
        );

        expect(find.textContaining('Call ER'), findsOneWidget);
        expect(find.textContaining('Directions'), findsOneWidget);
        expect(find.textContaining('TRAUMA READY'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'ConnectionStatusBanner distinguishes offline vs unreachable server and triggers Retry',
      (tester) async {
        var retried = false;

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.darkTheme,
            home: Scaffold(
              body: ConnectionStatusBanner(
                isChecking: false,
                hasInternet: true,
                isBackendReachable: false,
                onRetry: () => retried = true,
              ),
            ),
          ),
        );

        expect(find.text('Cloud Server Unavailable'), findsOneWidget);
        await tester.tap(find.text('Retry'));
        expect(retried, isTrue);
      },
    );

    testWidgets('MobileShellScreen renders role-specific navigation tabs', (
      tester,
    ) async {
      final hospitalUser = UserModel(
        id: 10,
        email: 'er@hospital.org',
        fullName: 'Dr. Anitha',
        phoneNumber: '+919999988888',
        role: 'HOSPITAL_STAFF',
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authNotifierProvider.overrideWith((ref) {
              return _TestAuthNotifier(
                hospitalUser,
                ref.watch(apiClientProvider),
                ref.watch(localStoreProvider),
              );
            }),
          ],
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: const MobileShellScreen(),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Triage'), findsOneWidget);
      expect(find.text('Capacity'), findsOneWidget);
      expect(find.text('Fleet'), findsOneWidget);
    });

    testWidgets('LoginScreen renders SaaS branding and validates inputs cleanly', (
      tester,
    ) async {
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: const LoginScreen(),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Emergency Alert'), findsOneWidget);
      expect(find.text('& Hospital Assistance System'), findsOneWidget);
      expect(find.textContaining('Sign In to Emergency Grid'), findsOneWidget);

      await tester.tap(find.textContaining('Sign In to Emergency Grid'));
      await tester.pump();
      expect(find.text('Email address is required.'), findsOneWidget);
      expect(find.text('Password is required.'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  group('ESP32 BLE Binary Protocol & XOR Checksum Validation', () {
    test('decodes valid 20-byte TelemetryPacket and rejects corrupt XOR checksum', () {
      final ble = BleTriageService();
      final bytes = Uint8List(20);
      final bd = ByteData.view(bytes.buffer);
      bd.setUint8(0, 0xAA);
      bd.setUint8(1, 0x01);
      bd.setUint8(2, 0); // NORMAL_MONITORING
      bd.setUint8(3, 0); // REAL
      bd.setUint8(4, 0x0F); // HR | SpO2 | Accel | Finger
      bd.setUint8(5, 78); // 78 BPM
      bd.setUint8(6, 97); // 97%
      bd.setUint8(7, 90); // quality
      bd.setInt16(8, 10, Endian.little);
      bd.setInt16(10, -20, Endian.little);
      bd.setInt16(12, 981, Endian.little);
      bd.setUint16(14, 100, Endian.little); // 1.00g
      bd.setUint16(16, 0, Endian.little);
      bd.setUint8(18, 42);
      bd.setUint8(19, BleTriageService.computeXorChecksum(bytes, 19));

      final decoded = ble.decodeTelemetryPacket(bytes);
      expect(decoded, isNotNull);
      expect(decoded!.isHrValid, isTrue);
      expect(decoded.isSpo2Valid, isTrue);
      expect(decoded.isMpuAvailable, isTrue);
      expect(decoded.isFingerDetected, isTrue);
      expect(decoded.heartRate, 78);
      expect(decoded.spo2, 97);
      expect(decoded.accelMagnitude, closeTo(1.00, 0.01));

      // Corrupt XOR byte -> must drop cleanly
      bytes[19] ^= 0xFF;
      expect(ble.decodeTelemetryPacket(bytes), isNull);
    });

    test('decodes valid 19-byte EmergencyPacket and rejects corrupt XOR checksum', () {
      final ble = BleTriageService();
      final bytes = Uint8List(19);
      final bd = ByteData.view(bytes.buffer);
      bd.setUint8(0, 0xEE);
      bd.setUint8(1, 0x02);
      bd.setUint32(2, 1007, Endian.little);
      bd.setUint8(6, 5); // EMERGENCY_ALERT
      bd.setUint8(7, 0); // REAL
      bd.setUint16(8, 420, Endian.little); // 4.20g
      bd.setUint16(10, 150, Endian.little); // 15.0s
      bd.setUint8(12, 82);
      bd.setUint8(13, 96);
      bd.setUint32(14, 345, Endian.little);
      bd.setUint8(18, BleTriageService.computeXorChecksum(bytes, 18));

      final event = ble.decodeEmergencyPacket(bytes);
      expect(event, isNotNull);
      expect(event!.eventId, 1007);
      expect(event.eventState, 5);
      expect(event.eventStateName, 'EMERGENCY_ALERT');
      expect(event.peakAccelG, closeTo(4.20, 0.01));
      expect(event.stillnessSec, closeTo(15.0, 0.1));

      // Corrupt byte -> must drop cleanly
      bytes[5] ^= 0x01;
      expect(ble.decodeEmergencyPacket(bytes), isNull);
    });
  });
}
