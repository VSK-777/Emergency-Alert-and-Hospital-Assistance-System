import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/theme/app_theme.dart';
import 'providers/emergency_provider.dart';
import 'providers/theme_provider.dart';
import 'router/app_router.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: EmergencyAssistanceApp()));
}

class EmergencyAssistanceApp extends ConsumerStatefulWidget {
  const EmergencyAssistanceApp({super.key});

  @override
  ConsumerState<EmergencyAssistanceApp> createState() =>
      _EmergencyAssistanceAppState();
}

class _EmergencyAssistanceAppState extends ConsumerState<EmergencyAssistanceApp>
    with WidgetsBindingObserver {
  static const _channel = MethodChannel('net.vvit.csp.emergency/notifications');

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _checkPendingNotifications();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _checkPendingNotifications();
    }
  }

  Future<void> _checkPendingNotifications() async {
    try {
      final result = await _channel.invokeMethod('getPendingNotificationRoute');
      if (result != null && result is Map) {
        final route = result['route'] as String?;
        final incidentId = result['incidentId'] as String?;
        if (route == 'sos') {
          if (incidentId != null && incidentId.contains('escalated')) {
            ref
                .read(emergencyNotifierProvider.notifier)
                .startEmergencyCountdown(
                  source: 'SMARTWATCH_AUTO',
                  category: 'ROAD_ACCIDENT',
                  reason: 'Confirmed critical smartwatch SOS escalation',
                  immediate: true,
                );
          } else {
            ref
                .read(emergencyNotifierProvider.notifier)
                .triggerIncomingSmartwatchAlert(
                  incidentId: incidentId ?? 'wear-inc',
                  reason: 'High-impact fall detected by Wear OS',
                  peakAccelG: 3.6,
                );
          }
          ref.read(appRouterProvider).go('/sos');
        }
      }
    } catch (_) {
      // Ignored on non-Android platforms or unit test harness
    }
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(appRouterProvider);
    final themeMode = ref.watch(themeModeProvider);

    return MaterialApp.router(
      title: 'Emergency Alert & Hospital Assistance',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: themeMode,
      routerConfig: router,
    );
  }
}
