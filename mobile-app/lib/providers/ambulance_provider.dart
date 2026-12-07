import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../models/ambulance_model.dart';
import 'auth_provider.dart';

class AmbulanceState {
  final bool isLoading;
  final List<AmbulanceModel> ambulances;
  final AmbulanceModel? activeAmbulance;
  final String? errorMessage;
  final String? dispatchStatusMessage;

  AmbulanceState({
    this.isLoading = false,
    this.ambulances = const [],
    this.activeAmbulance,
    this.errorMessage,
    this.dispatchStatusMessage,
  });

  AmbulanceState copyWith({
    bool? isLoading,
    List<AmbulanceModel>? ambulances,
    AmbulanceModel? activeAmbulance,
    String? errorMessage,
    String? dispatchStatusMessage,
  }) {
    return AmbulanceState(
      isLoading: isLoading ?? this.isLoading,
      ambulances: ambulances ?? this.ambulances,
      activeAmbulance: activeAmbulance ?? this.activeAmbulance,
      errorMessage: errorMessage,
      dispatchStatusMessage:
          dispatchStatusMessage ?? this.dispatchStatusMessage,
    );
  }
}

bool get _isFlutterTestAmb => Platform.environment.containsKey('FLUTTER_TEST');

class AmbulanceNotifier extends StateNotifier<AmbulanceState> {
  final ApiClient apiClient;

  AmbulanceNotifier({required this.apiClient})
    : super(AmbulanceState(isLoading: !_isFlutterTestAmb)) {
    if (!_isFlutterTestAmb) {
      loadAmbulances();
    }
  }

  Future<void> loadAmbulances() async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final response = await apiClient.dio.get(ApiEndpoints.ambulances);
      if (response.statusCode == 200 && response.data is List) {
        final list = (response.data as List)
            .map((e) => AmbulanceModel.fromJson(e))
            .toList();
        state = state.copyWith(ambulances: list, isLoading: false);
        return;
      }
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Unexpected server response while loading fleet.',
      );
    } catch (e) {
      final msg = ApiClient.formatError(
        e,
        'Unable to reach fleet server. Online connection required.',
      );
      state = state.copyWith(isLoading: false, errorMessage: msg);
    }
  }

  void selectAmbulance(AmbulanceModel amb) {
    state = state.copyWith(activeAmbulance: amb);
  }

  Future<bool> advanceDispatchStatus(
    int id,
    String newStatus, {
    String? incidentId,
  }) async {
    try {
      final response = await apiClient.dio.patch(
        '${ApiEndpoints.ambulances}/$id/status',
        queryParameters: {
          'status': newStatus,
          if (incidentId != null) 'incidentId': incidentId,
        },
      );
      if (response.statusCode != 200) {
        return false;
      }

      final updated = state.ambulances.map((a) {
        if (a.id == id) {
          return a.copyWith(status: newStatus, assignedIncidentId: incidentId);
        }
        return a;
      }).toList();

      AmbulanceModel? updatedActive = state.activeAmbulance?.id == id
          ? state.activeAmbulance!.copyWith(
              status: newStatus,
              assignedIncidentId: incidentId,
            )
          : state.activeAmbulance;

      state = state.copyWith(
        ambulances: updated,
        activeAmbulance: updatedActive,
        dispatchStatusMessage: 'Ambulance status updated to $newStatus',
        errorMessage: null,
      );
      return true;
    } catch (e) {
      final msg = ApiClient.formatError(
        e,
        'Failed to update ambulance status online.',
      );
      state = state.copyWith(errorMessage: msg);
      return false;
    }
  }
}

final ambulanceNotifierProvider =
    StateNotifierProvider<AmbulanceNotifier, AmbulanceState>((ref) {
      ref.watch(authNotifierProvider.select((s) => s.isAuthenticated));
      final apiClient = ref.watch(apiClientProvider);
      return AmbulanceNotifier(apiClient: apiClient);
    });
