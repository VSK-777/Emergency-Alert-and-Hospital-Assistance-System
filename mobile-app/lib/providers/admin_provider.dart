import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../models/ambulance_model.dart';
import '../models/hospital_model.dart';
import '../models/incident_model.dart';
import '../models/responder_model.dart';
import 'auth_provider.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');

class AuditLogItem {
  final String id;
  final String action;
  final String actorEmail;
  final String details;
  final DateTime createdAt;

  AuditLogItem({
    required this.id,
    required this.action,
    required this.actorEmail,
    required this.details,
    required this.createdAt,
  });

  factory AuditLogItem.fromJson(Map<String, dynamic> json) {
    return AuditLogItem(
      id: (json['id'] ?? '').toString(),
      action: (json['action'] ?? 'SYSTEM_EVENT').toString(),
      actorEmail:
          (json['actorEmail'] ?? json['performedBy'] ?? 'SYSTEM').toString(),
      details: (json['details'] ?? '').toString(),
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }
}

class AdminState {
  final Map<String, dynamic> stats;
  final List<IncidentModel> allIncidents;
  final List<HospitalModel> hospitals;
  final List<ResponderModel> responders;
  final List<AmbulanceModel> ambulances;
  final List<AuditLogItem> auditLogs;
  final bool isLoading;
  final bool isUpdating;
  final String? errorMessage;

  const AdminState({
    this.stats = const {},
    this.allIncidents = const [],
    this.hospitals = const [],
    this.responders = const [],
    this.ambulances = const [],
    this.auditLogs = const [],
    this.isLoading = false,
    this.isUpdating = false,
    this.errorMessage,
  });

  int statInt(String key) {
    final val = stats[key];
    if (val is int) return val;
    if (val is num) return val.toInt();
    return int.tryParse(val?.toString() ?? '0') ?? 0;
  }

  AdminState copyWith({
    Map<String, dynamic>? stats,
    List<IncidentModel>? allIncidents,
    List<HospitalModel>? hospitals,
    List<ResponderModel>? responders,
    List<AmbulanceModel>? ambulances,
    List<AuditLogItem>? auditLogs,
    bool? isLoading,
    bool? isUpdating,
    String? errorMessage,
  }) {
    return AdminState(
      stats: stats ?? this.stats,
      allIncidents: allIncidents ?? this.allIncidents,
      hospitals: hospitals ?? this.hospitals,
      responders: responders ?? this.responders,
      ambulances: ambulances ?? this.ambulances,
      auditLogs: auditLogs ?? this.auditLogs,
      isLoading: isLoading ?? this.isLoading,
      isUpdating: isUpdating ?? this.isUpdating,
      errorMessage: errorMessage,
    );
  }
}

class AdminNotifier extends StateNotifier<AdminState> {
  final ApiClient _apiClient;
  final bool Function() _isAdmin;

  AdminNotifier(this._apiClient, this._isAdmin) : super(const AdminState()) {
    if (!_isFlutterTest && _isAdmin()) {
      loadAdminDashboard();
    }
  }

  Future<void> loadAdminDashboard() async {
    if (!_isAdmin()) return;
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final results = await Future.wait([
        _apiClient.dio.get(ApiEndpoints.adminStats),
        _apiClient.dio.get(ApiEndpoints.allEmergencies),
        _apiClient.dio.get(ApiEndpoints.hospitals),
        _apiClient.dio.get(ApiEndpoints.responders),
        _apiClient.dio.get(ApiEndpoints.ambulances),
        _apiClient.dio.get(ApiEndpoints.auditLogs),
      ]);

      final statsMap = results[0].data is Map
          ? Map<String, dynamic>.from(results[0].data)
          : <String, dynamic>{};

      final incidents = results[1].data is List
          ? (results[1].data as List)
                .map(
                  (e) => IncidentModel.fromJson(Map<String, dynamic>.from(e)),
                )
                .toList()
          : const <IncidentModel>[];

      final hospitals = results[2].data is List
          ? (results[2].data as List)
                .map(
                  (h) => HospitalModel.fromJson(Map<String, dynamic>.from(h)),
                )
                .toList()
          : const <HospitalModel>[];

      final responders = results[3].data is List
          ? (results[3].data as List)
                .map(
                  (r) => ResponderModel.fromJson(Map<String, dynamic>.from(r)),
                )
                .toList()
          : const <ResponderModel>[];

      final ambulances = results[4].data is List
          ? (results[4].data as List)
                .map(
                  (a) => AmbulanceModel.fromJson(Map<String, dynamic>.from(a)),
                )
                .toList()
          : const <AmbulanceModel>[];

      final logs = results[5].data is List
          ? (results[5].data as List)
                .take(40)
                .map((l) => AuditLogItem.fromJson(Map<String, dynamic>.from(l)))
                .toList()
          : const <AuditLogItem>[];

      state = AdminState(
        stats: statsMap,
        allIncidents: incidents,
        hospitals: hospitals,
        responders: responders,
        ambulances: ambulances,
        auditLogs: logs,
        isLoading: false,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: ApiClient.formatError(e),
      );
    }
  }

  Future<bool> updateIncidentStatus(String incidentId, String status) async {
    state = state.copyWith(isUpdating: true, errorMessage: null);
    try {
      await _apiClient.dio.patch(
        ApiEndpoints.emergencyStatus(incidentId),
        queryParameters: {'status': status},
      );
      await loadAdminDashboard();
      return true;
    } catch (e) {
      state = state.copyWith(
        isUpdating: false,
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }

  Future<bool> verifyResponder(int responderId, String status) async {
    state = state.copyWith(isUpdating: true, errorMessage: null);
    try {
      await _apiClient.dio.put(
        ApiEndpoints.adminVerifyResponder(responderId),
        queryParameters: {'status': status},
      );
      await loadAdminDashboard();
      return true;
    } catch (e) {
      state = state.copyWith(
        isUpdating: false,
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }
}

final adminNotifierProvider = StateNotifierProvider<AdminNotifier, AdminState>((
  ref,
) {
  final client = ref.watch(apiClientProvider);
  final authState = ref.watch(authNotifierProvider);
  final isAdmin =
      authState.status == AuthStatus.authenticated &&
      authState.user?.role == 'ADMIN';
  return AdminNotifier(client, () => isAdmin);
});
