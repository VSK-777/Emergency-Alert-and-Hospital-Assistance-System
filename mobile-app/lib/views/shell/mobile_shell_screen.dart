import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/auth_provider.dart';
import '../admin/admin_dashboard_screen.dart';
import '../ambulance/ambulance_screen.dart';
import '../home/home_screen.dart';
import '../hospital_staff/hospital_staff_dashboard_screen.dart';
import '../hospitals/hospitals_screen.dart';
import '../map/live_map_screen.dart';
import '../notifications/notifications_screen.dart';
import '../profile/medical_id_screen.dart';
import '../profile/profile_screen.dart';
import '../responder/responder_dashboard_screen.dart';
import '../sos/sos_screen.dart';

class _RoleTabItem {
  final String label;
  final IconData icon;
  final IconData selectedIcon;
  final Widget screen;

  const _RoleTabItem({
    required this.label,
    required this.icon,
    required this.selectedIcon,
    required this.screen,
  });
}

/// Role-driven unified bottom navigation shell matching the SaaS portal layout
/// across CITIZEN, RESPONDER, HOSPITAL_STAFF, and ADMIN accounts.
class MobileShellScreen extends ConsumerStatefulWidget {
  const MobileShellScreen({super.key});

  @override
  ConsumerState<MobileShellScreen> createState() => _MobileShellScreenState();
}

class _MobileShellScreenState extends ConsumerState<MobileShellScreen> {
  int _selectedIndex = 0;
  final Set<int> _mountedIndices = {0};

  List<_RoleTabItem> _tabsForRole(String role) {
    switch (role) {
      case 'RESPONDER':
        return const [
          _RoleTabItem(
            label: 'Missions',
            icon: Icons.medical_services_outlined,
            selectedIcon: AppIcons.responder,
            screen: ResponderDashboardScreen(),
          ),
          _RoleTabItem(
            label: 'Map',
            icon: Icons.map_outlined,
            selectedIcon: AppIcons.map,
            screen: LiveMapScreen(),
          ),
          _RoleTabItem(
            label: 'SOS',
            icon: Icons.sos_outlined,
            selectedIcon: AppIcons.emergencySos,
            screen: SosScreen(),
          ),
          _RoleTabItem(
            label: 'Alerts',
            icon: Icons.notifications_outlined,
            selectedIcon: Icons.notifications_rounded,
            screen: NotificationsScreen(),
          ),
          _RoleTabItem(
            label: 'Profile',
            icon: Icons.person_outline_rounded,
            selectedIcon: Icons.person_rounded,
            screen: ProfileScreen(),
          ),
        ];

      case 'HOSPITAL_STAFF':
        return const [
          _RoleTabItem(
            label: 'Triage',
            icon: Icons.local_hospital_outlined,
            selectedIcon: AppIcons.hospital,
            screen: HospitalStaffDashboardScreen(initialTab: 0),
          ),
          _RoleTabItem(
            label: 'Map',
            icon: Icons.map_outlined,
            selectedIcon: AppIcons.map,
            screen: LiveMapScreen(),
          ),
          _RoleTabItem(
            label: 'Capacity',
            icon: Icons.bed_outlined,
            selectedIcon: Icons.bed_rounded,
            screen: HospitalStaffDashboardScreen(initialTab: 1),
          ),
          _RoleTabItem(
            label: 'Fleet',
            icon: Icons.airport_shuttle_outlined,
            selectedIcon: AppIcons.ambulance,
            screen: AmbulanceScreen(),
          ),
          _RoleTabItem(
            label: 'Profile',
            icon: Icons.person_outline_rounded,
            selectedIcon: Icons.person_rounded,
            screen: ProfileScreen(),
          ),
        ];

      case 'ADMIN':
        return const [
          _RoleTabItem(
            label: 'Command',
            icon: Icons.dashboard_outlined,
            selectedIcon: Icons.dashboard_rounded,
            screen: AdminDashboardScreen(sectionIndex: 0),
          ),
          _RoleTabItem(
            label: 'Incidents',
            icon: Icons.crisis_alert_outlined,
            selectedIcon: Icons.crisis_alert_rounded,
            screen: AdminDashboardScreen(sectionIndex: 1),
          ),
          _RoleTabItem(
            label: 'Map',
            icon: Icons.map_outlined,
            selectedIcon: AppIcons.map,
            screen: LiveMapScreen(),
          ),
          _RoleTabItem(
            label: 'Network',
            icon: Icons.hub_outlined,
            selectedIcon: Icons.hub_rounded,
            screen: AdminDashboardScreen(sectionIndex: 2),
          ),
          _RoleTabItem(
            label: 'Profile',
            icon: Icons.person_outline_rounded,
            selectedIcon: Icons.person_rounded,
            screen: ProfileScreen(),
          ),
        ];

      case 'CITIZEN':
      default:
        return const [
          _RoleTabItem(
            label: 'Home',
            icon: Icons.home_outlined,
            selectedIcon: Icons.home_rounded,
            screen: HomeScreen(),
          ),
          _RoleTabItem(
            label: 'Hospitals',
            icon: Icons.local_hospital_outlined,
            selectedIcon: AppIcons.hospital,
            screen: HospitalsScreen(),
          ),
          _RoleTabItem(
            label: 'SOS',
            icon: Icons.sos_outlined,
            selectedIcon: AppIcons.emergencySos,
            screen: SosScreen(),
          ),
          _RoleTabItem(
            label: 'Medical ID',
            icon: Icons.badge_outlined,
            selectedIcon: Icons.badge_rounded,
            screen: MedicalIdScreen(),
          ),
          _RoleTabItem(
            label: 'Profile',
            icon: Icons.person_outline_rounded,
            selectedIcon: Icons.person_rounded,
            screen: ProfileScreen(),
          ),
        ];
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final role = ref.watch(authNotifierProvider).user?.role ?? 'CITIZEN';
    final tabs = _tabsForRole(role);
    final safeIndex = _selectedIndex.clamp(0, tabs.length - 1);

    return Scaffold(
      body: IndexedStack(
        index: safeIndex,
        children: List.generate(
          tabs.length,
          (i) => _mountedIndices.contains(i)
              ? tabs[i].screen
              : const SizedBox.shrink(),
        ),
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          border: Border(top: BorderSide(color: c.border, width: 1)),
        ),
        child: NavigationBar(
          selectedIndex: safeIndex,
          onDestinationSelected: (idx) => setState(() {
            _selectedIndex = idx;
            _mountedIndices.add(idx);
          }),
          destinations: tabs
              .map(
                (tab) => NavigationDestination(
                  icon: Icon(
                    tab.icon,
                    color: tab.label == 'SOS' ? c.danger : null,
                  ),
                  selectedIcon: Icon(
                    tab.selectedIcon,
                    color: tab.label == 'SOS' ? c.danger : null,
                  ),
                  label: tab.label,
                ),
              )
              .toList(),
        ),
      ),
    );
  }
}
