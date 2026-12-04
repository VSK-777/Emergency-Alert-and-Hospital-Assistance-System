import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../providers/auth_provider.dart';
import '../views/ai/ai_assistant_screen.dart';
import '../views/ambulance/ambulance_screen.dart';
import '../views/auth/login_screen.dart';
import '../views/auth/register_screen.dart';
import '../views/contacts/contacts_screen.dart';
import '../views/expenses/expenses_screen.dart';
import '../views/first_aid/first_aid_screen.dart';
import '../views/hardware/hardware_triage_screen.dart';
import '../views/home/home_screen.dart';
import '../views/hospitals/hospitals_screen.dart';
import '../views/map/live_map_screen.dart';
import '../views/notifications/notifications_screen.dart';
import '../views/profile/profile_screen.dart';
import '../views/responder/responder_dashboard_screen.dart';
import '../views/sos/sos_screen.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final authRefresh = ValueNotifier<int>(0);
  ref.listen<AuthState>(authNotifierProvider, (_, _) {
    authRefresh.value++;
  });
  ref.onDispose(authRefresh.dispose);

  return GoRouter(
    initialLocation: '/login',
    refreshListenable: authRefresh,
    redirect: (context, state) {
      final authState = ref.read(authNotifierProvider);
      if (authState.isLoading) return null;

      final loc = state.matchedLocation;
      final isAuthRoute = loc == '/login' || loc == '/register';

      if (!authState.isAuthenticated && !isAuthRoute) {
        return '/login';
      }
      if (authState.isAuthenticated && isAuthRoute) {
        return '/home';
      }
      return null;
    },
    routes: [
      GoRoute(path: '/home', builder: (context, state) => const HomeScreen()),
      GoRoute(path: '/login', builder: (context, state) => const LoginScreen()),
      GoRoute(
        path: '/register',
        builder: (context, state) => const RegisterScreen(),
      ),
      GoRoute(path: '/sos', builder: (context, state) => const SosScreen()),
      GoRoute(
        path: '/first-aid',
        builder: (context, state) => const FirstAidScreen(),
      ),
      GoRoute(
        path: '/map',
        builder: (context, state) => const LiveMapScreen(),
      ),
      GoRoute(
        path: '/hospitals',
        builder: (context, state) => const HospitalsScreen(),
      ),
      GoRoute(
        path: '/ambulance',
        builder: (context, state) => const AmbulanceScreen(),
      ),
      GoRoute(
        path: '/responder',
        builder: (context, state) => const ResponderDashboardScreen(),
      ),
      GoRoute(
        path: '/ai',
        builder: (context, state) => const AiAssistantScreen(),
      ),
      GoRoute(
        path: '/contacts',
        builder: (context, state) => const ContactsScreen(),
      ),
      GoRoute(
        path: '/hardware',
        builder: (context, state) => const HardwareTriageScreen(),
      ),
      GoRoute(
        path: '/watch',
        builder: (context, state) => const HardwareTriageScreen(),
      ),
      GoRoute(
        path: '/profile',
        builder: (context, state) => const ProfileScreen(),
      ),
      GoRoute(
        path: '/expenses',
        builder: (context, state) => const ExpensesScreen(),
      ),
      GoRoute(
        path: '/notifications',
        builder: (context, state) => const NotificationsScreen(),
      ),
    ],
  );
});
