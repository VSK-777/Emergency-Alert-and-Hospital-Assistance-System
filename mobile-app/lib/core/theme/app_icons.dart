import 'package:flutter/material.dart';
import 'app_theme.dart';

/// Unified semantic medical & emergency icon constants for Emergency Alert & Hospital Assistance System.
class AppIcons {
  AppIcons._();

  static const IconData shield = Icons.shield_outlined;
  static const IconData emergencySos = Icons.sos_rounded;
  static const IconData hospital = Icons.local_hospital_rounded;
  static const IconData ambulance = Icons.airport_shuttle_rounded;
  static const IconData responder = Icons.medical_services_rounded;
  static const IconData heartRate = Icons.monitor_heart_rounded;
  static const IconData firstAid = Icons.healing_rounded;
  static const IconData accidentDetection = Icons.sensors_rounded;
  static const IconData locationGps = Icons.my_location_rounded;
  static const IconData map = Icons.map_rounded;
  static const IconData profile = Icons.person_outline_rounded;
  static const IconData triageAi = Icons.psychology_outlined;
  static const IconData notifications = Icons.notifications_outlined;
  static const IconData expenses = Icons.receipt_long_outlined;
  static const IconData contacts = Icons.contact_phone_outlined;
  static const IconData watch = Icons.watch_rounded;
  static const IconData hardware = Icons.memory_rounded;
  static const IconData bluetooth = Icons.bluetooth_connected_rounded;

  static const IconData alertCritical = Icons.warning_amber_rounded;
  static const IconData emergencyBeacon = Icons.emergency_share_rounded;
  static const IconData medication = Icons.medication_rounded;
  static const IconData alertOnline = Icons.cloud_done_rounded;
  static const IconData alertOffline = Icons.cloud_off_rounded;
  static const IconData verified = Icons.verified_rounded;
}

/// Custom brand emblem matching React `BrandIcon.tsx`:
/// Deep Navy shield container, Healthcare Cyan signal arc, crisp cross,
/// and Emergency Red heartbeat waveform.
class BrandLogoWidget extends StatelessWidget {
  final double size;
  final bool showContainer;

  const BrandLogoWidget({
    super.key,
    this.size = 44,
    this.showContainer = true,
  });

  @override
  Widget build(BuildContext context) {
    final borderRadius = size * 0.25;
    if (!showContainer) {
      return SizedBox(
        width: size,
        height: size,
        child: CustomPaint(painter: _BrandLogoPainter(drawBackground: false)),
      );
    }

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: AppTheme.deepNavy,
        borderRadius: BorderRadius.circular(borderRadius),
        border: Border.all(
          color: AppTheme.clinicalCyan.withValues(alpha: 0.35),
          width: 1,
        ),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(borderRadius),
        child: CustomPaint(painter: _BrandLogoPainter(drawBackground: true)),
      ),
    );
  }
}

/// Compact SaaS header lockup matching the web navigation brand.
class EmergencySystemBrandLockup extends StatelessWidget {
  final double iconSize;
  final bool compact;

  const EmergencySystemBrandLockup({
    super.key,
    this.iconSize = 36,
    this.compact = true,
  });

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        BrandLogoWidget(size: iconSize),
        const SizedBox(width: 10),
        Flexible(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Emergency Alert',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: compact ? 15 : 17,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.3,
                  color: c.textPrimary,
                  height: 1.1,
                ),
              ),
              Text(
                '& Hospital Assistance',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: compact ? 11 : 12,
                  fontWeight: FontWeight.w600,
                  color: c.cyan,
                  height: 1.2,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _BrandLogoPainter extends CustomPainter {
  final bool drawBackground;

  _BrandLogoPainter({required this.drawBackground});

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width;
    final center = Offset(s * 0.5, s * 0.5);

    if (drawBackground) {
      final bgPaint = Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF102A43), Color(0xFF0A1929)],
        ).createShader(Rect.fromLTWH(0, 0, s, s));
      canvas.drawRect(Rect.fromLTWH(0, 0, s, s), bgPaint);
    }

    // Subtle concentric telemetry ring
    final arcPaint = Paint()
      ..color = const Color(0xFF16B8C8).withValues(alpha: 0.4)
      ..style = PaintingStyle.stroke
      ..strokeWidth = s * 0.03
      ..strokeCap = StrokeCap.round;

    canvas.drawArc(
      Rect.fromCircle(center: center, radius: s * 0.4),
      -2.3,
      2.0,
      false,
      arcPaint,
    );

    // Protective outer shield path (mirrors BrandIcon.tsx)
    final shieldPath = Path()
      ..moveTo(s * 0.5, s * 0.16)
      ..lineTo(s * 0.77, s * 0.25)
      ..cubicTo(s * 0.77, s * 0.25, s * 0.80, s * 0.54, s * 0.72, s * 0.67)
      ..cubicTo(s * 0.65, s * 0.79, s * 0.5, s * 0.86, s * 0.5, s * 0.86)
      ..cubicTo(s * 0.5, s * 0.86, s * 0.35, s * 0.79, s * 0.28, s * 0.67)
      ..cubicTo(s * 0.20, s * 0.54, s * 0.23, s * 0.25, s * 0.23, s * 0.25)
      ..close();

    final shieldFill = Paint()
      ..color = const Color(0xFF2563EB).withValues(alpha: 0.18)
      ..style = PaintingStyle.fill;
    canvas.drawPath(shieldPath, shieldFill);

    final shieldStroke = Paint()
      ..shader = const LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [Color(0xFF16B8C8), Color(0xFF2563EB)],
      ).createShader(Rect.fromLTWH(0, 0, s, s))
      ..style = PaintingStyle.stroke
      ..strokeWidth = s * 0.045
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(shieldPath, shieldStroke);

    // Crisp medical cross inside shield
    final crossPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.94)
      ..style = PaintingStyle.fill;

    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: Offset(s * 0.5, s * 0.50),
          width: s * 0.11,
          height: s * 0.32,
        ),
        Radius.circular(s * 0.025),
      ),
      crossPaint,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: Offset(s * 0.5, s * 0.50),
          width: s * 0.32,
          height: s * 0.11,
        ),
        Radius.circular(s * 0.025),
      ),
      crossPaint,
    );

    // Emergency Red ECG heartbeat pulse line
    final pulsePath = Path()
      ..moveTo(s * 0.27, s * 0.52)
      ..lineTo(s * 0.40, s * 0.52)
      ..lineTo(s * 0.45, s * 0.40)
      ..lineTo(s * 0.51, s * 0.65)
      ..lineTo(s * 0.57, s * 0.44)
      ..lineTo(s * 0.62, s * 0.52)
      ..lineTo(s * 0.73, s * 0.52);

    final pulsePaint = Paint()
      ..color = const Color(0xFFDC2626)
      ..style = PaintingStyle.stroke
      ..strokeWidth = s * 0.048
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    canvas.drawPath(pulsePath, pulsePaint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
