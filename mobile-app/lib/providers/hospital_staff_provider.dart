import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../models/hospital_model.dart';
import '../models/incident_model.dart';
import 'auth_provider.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');

class HospitalStaffState {
  final HospitalModel? myHospital;
  final List<IncidentModel> incomingEmergencies;
  final bool isLoading;
  final bool isUpdating;
  final String? errorMessage;

  const HospitalStaffState({
    this.myHospital,
    this.incomingEmergencies = const [],
    this.isLoading = false,
    this.isUpdating = false,
    this.errorMessage,
  });

  HospitalStaffState copyWith({
    HospitalModel? myHospital,
    List<IncidentModel>? incomingEmergencies,
    bool? isLoading,
    bool? isUpdating,
    String? errorMessage,
  }) {
    return HospitalStaffState(
      myHospital: myHospital ?? this.myHospital,
      incomingEmergencies: incomingEmergencies ?? this.incomingEmergencies,
      isLoading: isLoading ?? this.isLoading,
      isUpdating: isUpdating ?? this.isUpdating,
      errorMessage: errorMessage,
    );
  }
}

class HospitalStaffNotifier extends StateNotifier<HospitalStaffState> {
  final ApiClient _apiClient;
  final bool Function() _isStaffOrAdmin;

  HospitalStaffNotifier(this._apiClient, this._isStaffOrAdmin)
    : super(const HospitalStaffState()) {
    if (!_isFlutterTest && _isStaffOrAdmin()) {
      loadHospitalPortal();
    }
  }

  Future<void> loadHospitalPortal() async {
    if (!_isStaffOrAdmin()) return;
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final hResp = await _apiClient.dio.get(ApiEndpoints.hospitalsMy);
      if (hResp.data is! Map) {
        state = state.copyWith(
          isLoading: false,
          errorMessage: 'No hospital assignment linked to this staff account.',
        );
        return;
      }

      final hospital = HospitalModel.fromJson(
        Map<String, dynamic>.from(hResp.data),
      );
      final emResp = await _apiClient.dio.get(
        ApiEndpoints.hospitalEmergencies(hospital.id),
      );
      final list = emResp.data is List
          ? (emResp.data as List)
                .map(
                  (e) => IncidentModel.fromJson(Map<String, dynamic>.from(e)),
                )
                .toList()
          : const <IncidentModel>[];

      state = HospitalStaffState(
        myHospital: hospital,
        incomingEmergencies: list,
        isLoading: false,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: ApiClient.formatError(e),
      );
    }
  }

  Future<bool> acknowledgeIncident({
    required String incidentId,
    required String action, // ACKNOWLEDGE, ACCEPT, DECLINE
    String? reason,
  }) async {
    final hospital = state.myHospital;
    if (hospital == null) return false;

    state = state.copyWith(isUpdating: true, errorMessage: null);
    try {
      final resp = await _apiClient.dio.post(
        ApiEndpoints.hospitalAcknowledge(hospital.id, incidentId),
        data: {
          'action': action,
          if (reason != null && reason.isNotEmpty) 'reason': reason,
        },
      );
      if (resp.statusCode == 200 && resp.data is Map) {
        final updated = IncidentModel.fromJson(
          Map<String, dynamic>.from(resp.data),
        );
        final list = state.incomingEmergencies
            .map((i) => i.id == updated.id ? updated : i)
            .toList();
        state = state.copyWith(incomingEmergencies: list, isUpdating: false);
        return true;
      }
      state = state.copyWith(isUpdating: false);
      return false;
    } catch (e) {
      state = state.copyWith(
        isUpdating: false,
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }

  Future<bool> updatePreparationStatus({
    required String incidentId,
    required String status,
  }) async {
    final hospital = state.myHospital;
    if (hospital == null) return false;

    state = state.copyWith(isUpdating: true, errorMessage: null);
    try {
      final resp = await _apiClient.dio.post(
        ApiEndpoints.hospitalPreparation(hospital.id, incidentId),
        data: {'status': status},
      );
      if (resp.statusCode == 200 && resp.data is Map) {
        final updated = IncidentModel.fromJson(
          Map<String, dynamic>.from(resp.data),
        );
        final list = state.incomingEmergencies
            .map((i) => i.id == updated.id ? updated : i)
            .toList();
        state = state.copyWith(incomingEmergencies: list, isUpdating: false);
        return true;
      }
      state = state.copyWith(isUpdating: false);
      return false;
    } catch (e) {
      state = state.copyWith(
        isUpdating: false,
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }

  Future<bool> updateHospitalCapacity({
    required int emergencyCapacity,
    required int availableIcus,
    required int availableAmbulances,
  }) async {
    final hospital = state.myHospital;
    if (hospital == null) return false;

    state = state.copyWith(isUpdating: true, errorMessage: null);
    try {
      final resp = await _apiClient.dio.put(
        ApiEndpoints.hospitalById(hospital.id),
        data: {
          'emergencyCapacity': emergencyCapacity,
          'availableIcus': availableIcus,
          'availableAmbulances': availableAmbulances,
        },
      );
      if (resp.statusCode == 200 && resp.data is Map) {
        final updatedHospital = HospitalModel.fromJson(
          Map<String, dynamic>.from(resp.data),
        );
        state = state.copyWith(myHospital: updatedHospital, isUpdating: false);
        return true;
      }
      state = state.copyWith(isUpdating: false);
      return false;
    } catch (e) {
      state = state.copyWith(
        isUpdating: false,
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }
}

final hospitalStaffNotifierProvider =
    StateNotifierProvider<HospitalStaffNotifier, HospitalStaffState>((ref) {
      final client = ref.watch(apiClientProvider);
      final authState = ref.watch(authNotifierProvider);
      final allowed =
          authState.status == AuthStatus.authenticated &&
          (authState.user?.role == 'HOSPITAL_STAFF' ||
              authState.user?.role == 'ADMIN');
      return HospitalStaffNotifier(client, () => allowed);
    });
