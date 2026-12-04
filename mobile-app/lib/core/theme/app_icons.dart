import 'dart:math' as math;
import 'package:flutter/material.dart';

/// Centralized Iconography & Brand System for Emergency Alert & Hospital Assistance System.
/// Strictly follows: Minimal + Futuristic + Professional + Premium + Clean.
///
/// Features:
/// 1. [BrandLogoWidget] - Canvas-rendered vector mark combining:
///    - Protective Shield (Defense & Patient Safety)
///    - Clinical Medical Cross (Emergency Healthcare)
///    - Vitallink Cardiac ECG Waveform (Real-time life telemetry)
///    - Radiating Location Radar Beacon (GPS dispatch signal)
/// 2. [AppIcons] - Coherent semantic icon mappings with zero misrepresentations.
class AppIcons {
  // Brand & Master Symbols
  static Widget brandLogo({
    double size = 48.0,
    bool withGlow = false,
    bool isGlyphOnly = false,
  }) {
    return BrandLogoWidget(
      size: size,
      withGlow: withGlow,
      isGlyphOnly: isGlyphOnly,
    );
  }

  // --- Emergency & SOS ---
  static const IconData sos = Icons.crisis_alert_rounded;
  static const IconData emergencyBeacon = Icons.fmd_bad_outlined;
  static const IconData accidentDetection = Icons.car_crash_outlined;
  static const IconData fallImpact = Icons.personal_injury_outlined;
  static const IconData warning = Icons.warning_amber_rounded;
  static const IconData alertCritical = Icons.report_problem_rounded;
  static const IconData cancelEmergency = Icons.cancel_outlined;

  // --- Healthcare & Medical Services ---
  static const IconData hospital = Icons.local_hospital_outlined;
  static const IconData ambulance = Icons.airport_shuttle_outlined; // Proper medical transit vehicle
  static const IconData firstAid = Icons.medical_services_outlined;  // Proper first aid kit
  static const IconData medicalInfo = Icons.health_and_safety_outlined;
  static const IconData medicalRecord = Icons.description_outlined;
  static const IconData medication = Icons.medication_outlined;
  static const IconData expenses = Icons.receipt_long_outlined;
  static const IconData bloodType = Icons.bloodtype_outlined;
  static const IconData heartPulse = Icons.monitor_heart_outlined;
  static const IconData bed = Icons.bed_outlined;
  static const IconData triageAi = Icons.psychology_outlined;

  // --- Telemetry, Smartwatch & Sensors ---
  static const IconData watch = Icons.watch_outlined;
  static const IconData sensors = Icons.sensors_outlined;
  static const IconData liveLocation = Icons.my_location_outlined;
  static const IconData map = Icons.map_outlined;
  static const IconData navigation = Icons.navigation_outlined;
  static const IconData battery = Icons.battery_charging_full_outlined;
  static const IconData signal = Icons.signal_cellular_alt_outlined;

  // --- Responders & Field Coordination ---
  static const IconData responder = Icons.shield_outlined;
  static const IconData responderActive = Icons.verified_user_outlined;
  static const IconData emergencyContact = Icons.contact_phone_outlined;
  static const IconData phone = Icons.phone_outlined;
  static const IconData callEmergency = Icons.phone_in_talk_outlined;

  // --- Interface & Controls ---
  static const IconData userProfile = Icons.account_circle_outlined;
  static const IconData settings = Icons.tune_outlined;
  static const IconData notifications = Icons.notifications_active_outlined;
  static const IconData notificationNone = Icons.notifications_none_outlined;
  static const IconData search = Icons.search_rounded;
  static const IconData refresh = Icons.refresh_rounded;
  static const IconData success = Icons.check_circle_outline_rounded;
  static const IconData verified = Icons.verified_outlined;
  static const IconData lock = Icons.lock_outline_rounded;
  static const IconData email = Icons.email_outlined;
  static const IconData edit = Icons.edit_outlined;
  static const IconData arrowForward = Icons.arrow_forward_rounded;
  static const IconData arrowBack = Icons.arrow_back_rounded;
  static const IconData close = Icons.close_rounded;
}

/// Canvas-rendered vector mark for the Unified Brand Symbol.
/// Scales sharply at all device densities without raster artifacts.
class BrandLogoWidget extends StatelessWidget {
  final double size;
  final bool withGlow;
  final bool isGlyphOnly;

  const BrandLogoWidget({
    super.key,
    this.size = 48.0,
    this.withGlow = false,
    this.isGlyphOnly = false,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: withGlow
          ? BoxDecoration(
              shape: isGlyphOnly ? BoxShape.circle : BoxShape.rectangle,
              borderRadius:
                  isGlyphOnly ? null : BorderRadius.circular(size * 0.22),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFF1677FF).withValues(alpha: 0.28),
                  blurRadius: size * 0.30,
                  spreadRadius: 1,
                ),
              ],
            )
          : null,
      child: CustomPaint(
        size: Size(size, size),
        painter: BrandLogoPainter(isGlyphOnly: isGlyphOnly),
      ),
    );
  }
}

class BrandLogoPainter extends CustomPainter {
  final bool isGlyphOnly;

  BrandLogoPainter({this.isGlyphOnly = false});

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;
    final double baseScale = w / 512.0;

    // 1. Rounded-Square App Container (Primary Navy #102A43)
    if (!isGlyphOnly) {
      final RRect squircle = RRect.fromRectAndRadius(
        Rect.fromLTWH(4 * baseScale, 4 * baseScale, 504 * baseScale, 504 * baseScale),
        Radius.circular(112 * baseScale),
      );
      final Paint bgPaint = Paint()
        ..color = const Color(0xFF102A43)
        ..style = PaintingStyle.fill;
      canvas.drawRRect(squircle, bgPaint);

      final Paint bgStroke = Paint()
        ..color = const Color(0xFF1E3A5F)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 8.0 * baseScale;
      canvas.drawRRect(squircle, bgStroke);
    }

    final double fgScale = isGlyphOnly ? 1.0 : 0.8203125;
    final double offsetX = (w - w * fgScale) / 2.0;
    final double offsetY = (h - h * fgScale) / 2.0;

    canvas.save();
    canvas.translate(offsetX, offsetY);
    canvas.scale(fgScale * baseScale, fgScale * baseScale);

    // 2. Connected Telemetry Signal Arc (#20C7D9)
    final Paint arcPaint = Paint()
      ..color = const Color(0xFF20C7D9)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 15.0;
    canvas.drawArc(
      Rect.fromCircle(center: const Offset(256, 118), radius: 68),
      -math.pi * 0.74,
      math.pi * 0.48,
      false,
      arcPaint,
    );

    // 3. Protective Architectural Shield (#102A43 + #1677FF or #20C7D9 rim)
    final Path shieldPath = Path()
      ..moveTo(256, 106)
      ..cubicTo(322, 106, 382, 122, 414, 146)
      ..cubicTo(418, 150, 420, 156, 420, 164)
      ..lineTo(420, 248)
      ..cubicTo(420, 354, 344, 426, 256, 462)
      ..cubicTo(168, 426, 92, 354, 92, 248)
      ..lineTo(92, 164)
      ..cubicTo(92, 156, 94, 150, 98, 146)
      ..cubicTo(130, 122, 190, 106, 256, 106)
      ..close();

    canvas.drawPath(
      shieldPath,
      Paint()
        ..color = const Color(0xFF102A43)
        ..style = PaintingStyle.fill,
    );
    canvas.drawPath(
      shieldPath,
      Paint()
        ..color = isGlyphOnly ? const Color(0xFF1677FF) : const Color(0xFF20C7D9)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 18.0
        ..strokeJoin = StrokeJoin.round,
    );

    // 4. Crown Beacon Housing Notch & Telemetry Node
    canvas.drawCircle(
      const Offset(256, 106),
      24.0,
      Paint()..color = const Color(0xFF102A43),
    );
    canvas.drawCircle(
      const Offset(256, 106),
      14.0,
      Paint()..color = const Color(0xFF20C7D9),
    );

    // 5. White Medical Cross (#FFFFFF) with Carved Negative Pulse Channel
    canvas.saveLayer(const Rect.fromLTWH(130, 140, 252, 256), Paint());
    final Paint crossPaint = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.fill;
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(222, 162, 68, 212),
        const Radius.circular(16),
      ),
      crossPaint,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(150, 234, 212, 68),
        const Radius.circular(16),
      ),
      crossPaint,
    );

    final Path cutPath = Path()
      ..moveTo(146, 268)
      ..lineTo(204, 268)
      ..lineTo(228, 220)
      ..lineTo(254, 318)
      ..lineTo(280, 242)
      ..lineTo(298, 268)
      ..lineTo(366, 268);
    canvas.drawPath(
      cutPath,
      Paint()
        ..blendMode = BlendMode.clear
        ..style = PaintingStyle.stroke
        ..strokeWidth = 34.0
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
    canvas.restore();

    // 6. Urgent Cardiac Pulse (#E53945) & Connected Telemetry Tail (#20C7D9)
    final Path urgentPath = Path()
      ..moveTo(152, 268)
      ..lineTo(204, 268)
      ..lineTo(228, 220)
      ..lineTo(254, 318)
      ..lineTo(280, 242)
      ..lineTo(298, 268);
    canvas.drawPath(
      urgentPath,
      Paint()
        ..color = const Color(0xFFE53945)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 16.0
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );

    final Path connPath = Path()
      ..moveTo(298, 268)
      ..lineTo(360, 268);
    canvas.drawPath(
      connPath,
      Paint()
        ..color = const Color(0xFF20C7D9)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 16.0
        ..strokeCap = StrokeCap.round,
    );
    canvas.drawCircle(
      const Offset(360, 268),
      9.0,
      Paint()..color = const Color(0xFF20C7D9),
    );

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
