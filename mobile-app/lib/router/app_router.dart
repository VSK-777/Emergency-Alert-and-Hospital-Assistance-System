import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../providers/auth_provider.dart';
import '../views/admin/admin_dashboard_screen.dart';
import '../views/ai/ai_assistant_screen.dart';
import '../views/ambulance/ambulance_screen.dart';
import '../views/auth/login_screen.dart';
import '../views/auth/register_screen.dart';
import '../views/contacts/contacts_screen.dart';
import '../views/expenses/expenses_screen.dart';
import '../views/first_aid/first_aid_screen.dart';
import '../views/hardware/hardware_triage_screen.dart';
import '../views/hospital_staff/hospital_staff_dashboard_screen.dart';
import '../views/hospitals/hospitals_screen.dart';
import '../views/map/live_map_screen.dart';
import '../views/notifications/notifications_screen.dart';
import '../views/profile/medical_id_screen.dart';
import '../views/profile/profile_screen.dart';
import '../views/responder/responder_dashboard_screen.dart';
import '../views/shell/mobile_shell_screen.dart';
import '../views/simulation/simulation_screen.dart';
import '../views/sos/sos_screen.dart';

class _RouterRefreshNotifier extends ChangeNotifier {
  _RouterRefreshNotifier(Ref ref) {
    ref.listen<AuthState>(authNotifierProvider, (_, __) {
      notifyListeners();
    });
  }
}

final appRouterProvider = Provider<GoRouter>((ref) {
  final refreshNotifier = _RouterRefreshNotifier(ref);

  return GoRouter(
    initialLocation: '/login',
    refreshListenable: refreshNotifier,
    redirect: (context, state) {
      final authState = ref.read(authNotifierProvider);
      final isLoggedIn = authState.status == AuthStatus.authenticated;
      final role = authState.user?.role ?? 'CITIZEN';
      final loc = state.matchedLocation;

      if (authState.status == AuthStatus.initial) return null;

      if (!isLoggedIn && loc != '/login' && loc != '/register') {
        return '/login';
      }
      if (isLoggedIn && (loc == '/login' || loc == '/register')) {
        return '/home';
      }

      // Role-based access enforcement
      if (isLoggedIn) {
        if (loc == '/admin' && role != 'ADMIN') {
          return '/home';
        }
        if (loc == '/hospital-portal' &&
            role != 'HOSPITAL_STAFF' &&
            role != 'ADMIN') {
          return '/home';
        }
        if (loc == '/responder' && role != 'RESPONDER' && role != 'ADMIN') {
          return '/home';
        }
      }
      return null;
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: '/register',
        builder: (context, state) => const RegisterScreen(),
      ),
      GoRoute(
        path: '/home',
        builder: (context, state) => const MobileShellScreen(),
      ),
      GoRoute(
        path: '/sos',
        builder: (context, state) => const SosScreen(),
      ),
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
        path: '/hospital-portal',
        builder: (context, state) => const HospitalStaffDashboardScreen(),
      ),
      GoRoute(
        path: '/admin',
        builder: (context, state) => const AdminDashboardScreen(),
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
        path: '/simulation',
        builder: (context, state) => const SimulationScreen(),
      ),
      GoRoute(
        path: '/medical-id',
        builder: (context, state) => const MedicalIdScreen(),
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
