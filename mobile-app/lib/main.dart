import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/theme/app_theme.dart';
import 'router/app_router.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: EmergencyAssistanceApp()));
}

class EmergencyAssistanceApp extends ConsumerStatefulWidget {
  const EmergencyAssistanceApp({super.key});

  @override
  ConsumerState<EmergencyAssistanceApp> createState() =>
      _EmergencyAssistanceAppState();
}

class _EmergencyAssistanceAppState
    extends ConsumerState<EmergencyAssistanceApp>
    with WidgetsBindingObserver {
  static const _channel = MethodChannel('net.vvit.csp.emergency/notifications');

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _checkPendingRoute();
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _checkPendingRoute();
    }
  }

  Future<void> _checkPendingRoute() async {
    try {
      final res = await _channel.invokeMethod<Map<dynamic, dynamic>>(
        'getPendingNotificationRoute',
      );
      if (res != null && res.containsKey('route')) {
        final route = res['route'] as String;
        if (route.isNotEmpty) {
          ref.read(appRouterProvider).go(route);
        }
      }
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(appRouterProvider);
    return MaterialApp.router(
      title: 'Emergency Alert & Hospital Assistance',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: ThemeMode.light,
      routerConfig: router,
    );
  }
}
