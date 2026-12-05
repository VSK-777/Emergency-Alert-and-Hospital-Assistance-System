import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';
import '../core/theme/app_icons.dart';
import '../../models/hospital_model.dart';
import '../../models/user_model.dart';

enum StatusBadgeTone { success, danger, warning, info, purple, neutral }

/// Pill status badge matching React `StatusBadge`.
class StatusBadge extends StatelessWidget {
  final String label;
  final StatusBadgeTone tone;
  final IconData? icon;
  final bool compact;

  const StatusBadge({
    super.key,
    required this.label,
    this.tone = StatusBadgeTone.neutral,
    this.icon,
    this.compact = false,
  });

  factory StatusBadge.forIncidentStatus(String status) {
    final s = status.toUpperCase();
    if (s == 'RESOLVED' ||
        s == 'PATIENT_ADMITTED' ||
        s == 'COMPLETED' ||
        s == 'ONLINE' ||
        s == 'VERIFIED') {
      return StatusBadge(label: s.replaceAll('_', ' '), tone: StatusBadgeTone.success);
    }
    if (s == 'CANCELLED' ||
        s == 'DECLINED' ||
        s == 'HOSPITAL_DECLINED' ||
        s == 'FAILED' ||
        s == 'CRITICAL') {
      return StatusBadge(label: s.replaceAll('_', ' '), tone: StatusBadgeTone.danger);
    }
    if (s == 'PENDING' || s == 'SEARCHING' || s == 'UNABLE_TO_ASSIST') {
      return StatusBadge(label: s.replaceAll('_', ' '), tone: StatusBadgeTone.warning);
    }
    if (s == 'IN_PROGRESS' ||
        s == 'DISPATCHED' ||
        s == 'EN_ROUTE' ||
        s == 'RESPONDER_ACCEPTED' ||
        s == 'HOSPITAL_ACCEPTED' ||
        s == 'HOSPITAL_ACKNOWLEDGED' ||
        s == 'ARRIVED' ||
        s == 'ASSISTANCE_STARTED') {
      return StatusBadge(label: s.replaceAll('_', ' '), tone: StatusBadgeTone.info);
    }
    return StatusBadge(label: s.replaceAll('_', ' '), tone: StatusBadgeTone.neutral);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final isDark = context.isDarkMode;

    Color fg;
    switch (tone) {
      case StatusBadgeTone.success:
        fg = isDark ? const Color(0xFF34D399) : const Color(0xFF047857);
      case StatusBadgeTone.danger:
        fg = isDark ? const Color(0xFFF87171) : const Color(0xFFB91C1C);
      case StatusBadgeTone.warning:
        fg = isDark ? const Color(0xFFFBBF24) : const Color(0xFFB45309);
      case StatusBadgeTone.info:
        fg = isDark ? const Color(0xFF60A5FA) : const Color(0xFF1D4ED8);
      case StatusBadgeTone.purple:
        fg = isDark ? const Color(0xFFA78BFA) : const Color(0xFF6D28D9);
      case StatusBadgeTone.neutral:
        fg = c.textSecondary;
    }

    final Color bg = switch (tone) {
      StatusBadgeTone.success => c.success.withValues(alpha: isDark ? 0.18 : 0.11),
      StatusBadgeTone.danger => c.danger.withValues(alpha: isDark ? 0.20 : 0.10),
      StatusBadgeTone.warning => c.warning.withValues(alpha: isDark ? 0.20 : 0.12),
      StatusBadgeTone.info => c.blue.withValues(alpha: isDark ? 0.20 : 0.10),
      StatusBadgeTone.purple => c.purple.withValues(alpha: isDark ? 0.20 : 0.10),
      StatusBadgeTone.neutral => c.surfaceSecondary,
    };

    final Color border = fg.withValues(alpha: 0.28);

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 7 : 9,
        vertical: compact ? 3 : 4,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border, width: 1),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: compact ? 11 : 12, color: fg),
            const SizedBox(width: 4),
          ],
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: compact ? 10 : 11,
                fontWeight: FontWeight.w700,
                color: fg,
                letterSpacing: 0.2,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Clean SaaS card container matching React `Card` surface + 1px hairline border.
class SaaSCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? borderColor;
  final Color? backgroundColor;
  final VoidCallback? onTap;

  const SaaSCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.borderColor,
    this.backgroundColor,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: BorderSide(color: borderColor ?? c.border, width: 1),
    );

    return Material(
      color: backgroundColor ?? c.surface,
      shape: shape,
      clipBehavior: Clip.antiAlias,
      child: onTap == null
          ? SizedBox(
              width: double.infinity,
              child: Padding(padding: padding, child: child),
            )
          : InkWell(
              onTap: onTap,
              customBorder: shape,
              child: SizedBox(
                width: double.infinity,
                child: Padding(padding: padding, child: child),
              ),
            ),
    );
  }
}

/// Clean SaaS section header with optional subtitle and right action button.
class SectionHeader extends StatelessWidget {
  final String title;
  final String? subtitle;
  final Widget? trailing;

  const SectionHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.2,
                  color: c.textPrimary,
                ),
              ),
              if (subtitle != null && subtitle!.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(
                  subtitle!,
                  style: TextStyle(fontSize: 12, color: c.textSecondary),
                ),
              ],
            ],
          ),
        ),
        if (trailing != null) ...[
          const SizedBox(width: 8),
          trailing!,
        ],
      ],
    );
  }
}

/// Compact KPI tile for dashboards (responsive across 360dp+ phone screens).
class SaaSStatCard extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;
  final Color accentColor;
  final String? footnote;

  const SaaSStatCard({
    super.key,
    required this.label,
    required this.value,
    required this.icon,
    required this.accentColor,
    this.footnote,
  });

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    return SaaSCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(7),
                decoration: BoxDecoration(
                  color: accentColor.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(icon, size: 17, color: accentColor),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: c.textSecondary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.4,
              color: c.textPrimary,
            ),
          ),
          if (footnote != null) ...[
            const SizedBox(height: 3),
            Text(
              footnote!,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 11, color: c.textSecondary),
            ),
          ],
        ],
      ),
    );
  }
}

/// Reusable banner clearly separating Network/Internet state vs Cloud Spring Boot
/// & Neon PostgreSQL server reachability.
class ConnectionStatusBanner extends StatelessWidget {
  final bool isChecking;
  final bool hasInternet;
  final bool isBackendReachable;
  final int? latencyMs;
  final String? detailMessage;
  final VoidCallback onRetry;

  const ConnectionStatusBanner({
    super.key,
    required this.isChecking,
    required this.hasInternet,
    required this.isBackendReachable,
    this.latencyMs,
    this.detailMessage,
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;

    if (isChecking) {
      return SaaSCard(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        backgroundColor: c.blue.withValues(alpha: 0.08),
        borderColor: c.blue.withValues(alpha: 0.28),
        child: Row(
          children: [
            SizedBox(
              width: 15,
              height: 15,
              child: CircularProgressIndicator(strokeWidth: 2, color: c.blue),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Verifying Spring Boot & Neon PostgreSQL connection...',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: c.textPrimary,
                ),
              ),
            ),
          ],
        ),
      );
    }

    if (!hasInternet) {
      return SaaSCard(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        backgroundColor: c.danger.withValues(alpha: 0.08),
        borderColor: c.danger.withValues(alpha: 0.35),
        child: Row(
          children: [
            Icon(AppIcons.alertOffline, color: c.danger, size: 20),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'No Internet Connection (Online Mode Required)',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: c.danger,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    detailMessage ??
                        'Reconnect Wi-Fi or mobile data to sync live alerts and hospital data.',
                    style: TextStyle(fontSize: 11.5, color: c.textSecondary),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            TextButton(
              onPressed: onRetry,
              child: const Text('Retry'),
            ),
          ],
        ),
      );
    }

    if (!isBackendReachable) {
      return SaaSCard(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        backgroundColor: c.warning.withValues(alpha: 0.10),
        borderColor: c.warning.withValues(alpha: 0.40),
        child: Row(
          children: [
            Icon(Icons.cloud_sync_outlined, color: c.warning, size: 20),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Cloud Server Unavailable',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: context.isDarkMode
                          ? const Color(0xFFFBBF24)
                          : const Color(0xFF92400E),
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    detailMessage ??
                        'Internet is online, but the Render backend / Neon database is waking up or unreachable.',
                    style: TextStyle(fontSize: 11.5, color: c.textSecondary),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            TextButton(
              onPressed: onRetry,
              child: const Text('Retry'),
            ),
          ],
        ),
      );
    }

    return SaaSCard(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      backgroundColor: c.success.withValues(alpha: context.isDarkMode ? 0.12 : 0.08),
      borderColor: c.success.withValues(alpha: 0.30),
      child: Row(
        children: [
          Icon(AppIcons.alertOnline, color: c.success, size: 17),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              latencyMs != null
                  ? 'Connected · Neon PostgreSQL Live (${latencyMs}ms)'
                  : 'Connected · Neon PostgreSQL Live',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: context.isDarkMode
                    ? const Color(0xFF34D399)
                    : const Color(0xFF065F46),
              ),
            ),
          ),
          InkWell(
            onTap: onRetry,
            borderRadius: BorderRadius.circular(8),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              child: Icon(Icons.refresh_rounded, size: 16, color: c.success),
            ),
          ),
        ],
      ),
    );
  }
}

/// Mobile-friendly vertical partner hospital card with non-overflowing
/// balanced Call ER and OpenStreetMap Directions buttons.
class MobileHospitalCard extends StatelessWidget {
  final HospitalModel hospital;
  final VoidCallback onCallPressed;
  final VoidCallback onDirectionsPressed;
  final VoidCallback? onTap;

  const MobileHospitalCard({
    super.key,
    required this.hospital,
    required this.onCallPressed,
    required this.onDirectionsPressed,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final hasIcus = hospital.availableIcus > 0;

    return SaaSCard(
      onTap: onTap,
      padding: const EdgeInsets.all(15),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header row: Hospital icon + name + readiness/distance badges
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.all(9),
                decoration: BoxDecoration(
                  color: c.blue.withValues(alpha: 0.10),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(AppIcons.hospital, color: c.blue, size: 20),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      hospital.name,
                      style: TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w700,
                        color: c.textPrimary,
                        height: 1.25,
                      ),
                    ),
                    const SizedBox(height: 5),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: [
                        StatusBadge(
                          label: hasIcus ? 'TRAUMA READY' : 'LIMITED ICU',
                          tone: hasIcus
                              ? StatusBadgeTone.success
                              : StatusBadgeTone.warning,
                          compact: true,
                        ),
                        if (hospital.distanceKm != null)
                          StatusBadge(
                            label: '${hospital.distanceKm!.toStringAsFixed(1)} km away',
                            tone: StatusBadgeTone.info,
                            icon: Icons.near_me_outlined,
                            compact: true,
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),

          // Full wrapped address
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(Icons.location_on_outlined, size: 15, color: c.textSecondary),
              const SizedBox(width: 5),
              Expanded(
                child: Text(
                  hospital.address.isNotEmpty
                      ? hospital.address
                      : 'Verified Partner Emergency Facility',
                  style: TextStyle(
                    fontSize: 12,
                    color: c.textSecondary,
                    height: 1.35,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Compact metrics strip (fits cleanly within mobile width)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
            decoration: BoxDecoration(
              color: c.surfaceSecondary,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              children: [
                _metricCell(
                  context,
                  label: 'Available ICU',
                  value: '${hospital.availableIcus}',
                  color: hasIcus ? c.success : c.danger,
                ),
                _verticalDivider(c),
                _metricCell(
                  context,
                  label: 'ER Capacity',
                  value: '${hospital.emergencyCapacity}',
                  color: c.textPrimary,
                ),
                _verticalDivider(c),
                _metricCell(
                  context,
                  label: 'Ambulances',
                  value: '${hospital.availableAmbulances}',
                  color: c.blue,
                ),
              ],
            ),
          ),

          if (hospital.phoneNumber.isNotEmpty) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                Icon(Icons.support_agent_outlined, size: 14, color: c.textSecondary),
                const SizedBox(width: 5),
                Expanded(
                  child: Text(
                    'Trauma Desk: ${hospital.phoneNumber}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: c.textSecondary,
                    ),
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 12),

          // Evenly balanced 50/50 button bar that never overflows horizontally
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: hospital.phoneNumber.isEmpty ? null : onCallPressed,
                  icon: const Icon(Icons.phone_outlined, size: 16),
                  label: const Text(
                    'Call ER',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton.icon(
                  onPressed: onDirectionsPressed,
                  icon: const Icon(Icons.directions_outlined, size: 16),
                  label: const Text(
                    'Directions',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _verticalDivider(AppColorsExtension c) {
    return Container(width: 1, height: 24, color: c.border);
  }

  Widget _metricCell(
    BuildContext context, {
    required String label,
    required String value,
    required Color color,
  }) {
    final c = context.appColors;
    return Expanded(
      child: Column(
        children: [
          Text(
            value,
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: color,
            ),
          ),
          const SizedBox(height: 1),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 10.5, color: c.textSecondary),
          ),
        ],
      ),
    );
  }
}

/// Digital Medical ID card styled consistently across Dashboard and Profile.
class MedicalIdCard extends StatelessWidget {
  final UserModel? user;
  final VoidCallback? onEdit;

  const MedicalIdCard({super.key, required this.user, this.onEdit});

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final bloodGroup =
        (user?.bloodGroup != null && user!.bloodGroup!.trim().isNotEmpty)
        ? user!.bloodGroup!.trim()
        : 'Not set';
    final allergies =
        (user?.allergies != null && user!.allergies!.trim().isNotEmpty)
        ? user!.allergies!.trim()
        : 'None recorded';
    final conditions =
        (user?.medicalConditions != null &&
            user!.medicalConditions!.trim().isNotEmpty)
        ? user!.medicalConditions!.trim()
        : 'None recorded';

    return SaaSCard(
      padding: const EdgeInsets.all(16),
      borderColor: c.danger.withValues(alpha: 0.28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(9),
                decoration: BoxDecoration(
                  color: c.danger.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(Icons.badge_outlined, color: c.danger, size: 20),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      user?.fullName ?? 'Authenticated User',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: c.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      user?.email ?? 'Synced with Neon PostgreSQL',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 11.5, color: c.textSecondary),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: c.danger,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  bloodGroup,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Divider(color: c.border),
          const SizedBox(height: 10),
          _infoRow(context, Icons.warning_amber_rounded, 'Allergies', allergies, c.warning),
          const SizedBox(height: 6),
          _infoRow(context, Icons.medical_information_outlined, 'Conditions', conditions, c.cyan),
          if (user?.emergencyContactName != null &&
              user!.emergencyContactName!.isNotEmpty) ...[
            const SizedBox(height: 6),
            _infoRow(
              context,
              Icons.contact_phone_outlined,
              'Primary Contact',
              '${user!.emergencyContactName}${user!.emergencyContactPhone != null ? ' (${user!.emergencyContactPhone})' : ''}',
              c.blue,
            ),
          ],
          if (onEdit != null) ...[
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: onEdit,
                icon: const Icon(Icons.edit_outlined, size: 16),
                label: const Text('Update Medical Profile'),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _infoRow(
    BuildContext context,
    IconData icon,
    String label,
    String value,
    Color color,
  ) {
    final c = context.appColors;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 15, color: color),
        const SizedBox(width: 7),
        Expanded(
          child: RichText(
            text: TextSpan(
              style: TextStyle(fontSize: 12.5, color: c.textPrimary, height: 1.3),
              children: [
                TextSpan(
                  text: '$label: ',
                  style: TextStyle(
                    fontWeight: FontWeight.w600,
                    color: c.textSecondary,
                  ),
                ),
                TextSpan(
                  text: value,
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class SaaSEmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  const SaaSEmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    return SaaSCard(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: c.surfaceSecondary,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 26, color: c.textSecondary),
          ),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 14.5,
              fontWeight: FontWeight.w700,
              color: c.textPrimary,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            message,
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 12.5, color: c.textSecondary),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 14),
            OutlinedButton.icon(
              onPressed: onAction,
              icon: const Icon(Icons.refresh_rounded, size: 16),
              label: Text(actionLabel!),
            ),
          ],
        ],
      ),
    );
  }
}

class SaaSErrorState extends StatelessWidget {
  final String title;
  final String message;
  final VoidCallback onRetry;

  const SaaSErrorState({
    super.key,
    this.title = 'Unable to Load Live Data',
    required this.message,
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    return SaaSCard(
      padding: const EdgeInsets.all(18),
      backgroundColor: c.danger.withValues(alpha: 0.06),
      borderColor: c.danger.withValues(alpha: 0.30),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.error_outline_rounded, size: 28, color: c.danger),
          const SizedBox(height: 10),
          Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 14.5,
              fontWeight: FontWeight.w700,
              color: c.danger,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            message,
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 12, color: c.textSecondary),
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: onRetry,
            style: FilledButton.styleFrom(backgroundColor: c.danger),
            icon: const Icon(Icons.refresh_rounded, size: 16),
            label: const Text('Retry Connection'),
          ),
        ],
      ),
    );
  }
}
