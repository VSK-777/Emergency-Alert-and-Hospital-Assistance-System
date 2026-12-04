import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/constants/vvit_constants.dart';
import '../core/network/api_client.dart';
import '../models/responder_model.dart';
import 'auth_provider.dart';

class ResponderState {
  final bool isLoading;
  final bool isOnCall;
  final List<ResponderModel> nearbyResponders;
  final ResponderModel? currentProfile;
  final Map<String, dynamic>? pendingDispatchAlert;
  final String? activeMissionId;
  final String? statusMessage;
  final String? errorMessage;

  ResponderState({
    this.isLoading = false,
    this.isOnCall = true,
    this.nearbyResponders = const [],
    this.currentProfile,
    this.pendingDispatchAlert,
    this.activeMissionId,
    this.statusMessage,
    this.errorMessage,
  });

  ResponderState copyWith({
    bool? isLoading,
    bool? isOnCall,
    List<ResponderModel>? nearbyResponders,
    ResponderModel? currentProfile,
    Map<String, dynamic>? pendingDispatchAlert,
    bool clearPendingAlert = false,
    String? activeMissionId,
    bool clearActiveMission = false,
    String? statusMessage,
    String? errorMessage,
  }) {
    return ResponderState(
      isLoading: isLoading ?? this.isLoading,
      isOnCall: isOnCall ?? this.isOnCall,
      nearbyResponders: nearbyResponders ?? this.nearbyResponders,
      currentProfile: currentProfile ?? this.currentProfile,
      pendingDispatchAlert: clearPendingAlert
          ? null
          : (pendingDispatchAlert ?? this.pendingDispatchAlert),
      activeMissionId: clearActiveMission
          ? null
          : (activeMissionId ?? this.activeMissionId),
      statusMessage: statusMessage ?? this.statusMessage,
      errorMessage: errorMessage,
    );
  }
}

class ResponderNotifier extends StateNotifier<ResponderState> {
  final ApiClient apiClient;

  ResponderNotifier({required this.apiClient})
    : super(ResponderState(isLoading: true)) {
    loadNearbyResponders(
      VvitConstants.campusLatitude,
      VvitConstants.campusLongitude,
    );
  }

  Future<void> loadNearbyResponders(double lat, double lng) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final response = await apiClient.dio.get(
        ApiEndpoints.respondersNearby(lat, lng),
      );
      if (response.statusCode == 200 && response.data is List) {
        final list = (response.data as List)
            .map((e) => ResponderModel.fromJson(e))
            .toList();
        state = state.copyWith(
          nearbyResponders: list,
          isLoading: false,
          errorMessage: null,
        );
        return;
      }
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Unexpected response while loading responders.',
      );
    } catch (e) {
      final msg = ApiClient.formatError(
        e,
        'Unable to load responders. Active internet connection required.',
      );
      state = state.copyWith(isLoading: false, errorMessage: msg);
    }
  }

  Future<bool> toggleAvailability(bool isAvailable) async {
    final prev = state.isOnCall;
    state = state.copyWith(isOnCall: isAvailable, errorMessage: null);
    try {
      await apiClient.dio.put(
        ApiEndpoints.responderAvailability,
        queryParameters: {'isAvailable': isAvailable},
      );
      return true;
    } catch (e) {
      state = state.copyWith(
        isOnCall: prev,
        errorMessage: 'Failed to update responder status online.',
      );
      return false;
    }
  }

  void triggerSimulatedDispatchAlert(Map<String, dynamic> incidentData) {
    state = state.copyWith(
      pendingDispatchAlert: incidentData,
      statusMessage:
          'New Emergency in your area (${incidentData['distance'] ?? 'nearby'})',
    );
  }

  void acceptMission(String incidentId) {
    state = state.copyWith(
      clearPendingAlert: true,
      activeMissionId: incidentId,
      statusMessage: 'Mission Accepted! Navigating to emergency location...',
    );
  }

  void declineMission() {
    state = state.copyWith(
      clearPendingAlert: true,
      statusMessage:
          'Dispatch request declined. Forwarded to next available volunteer.',
    );
  }

  void completeMission() {
    state = state.copyWith(
      clearActiveMission: true,
      statusMessage:
          'Emergency assistance marked complete. Thank you for your service!',
    );
  }
}

final responderNotifierProvider =
    StateNotifierProvider<ResponderNotifier, ResponderState>((ref) {
      ref.watch(authNotifierProvider.select((s) => s.isAuthenticated));
      final apiClient = ref.watch(apiClientProvider);
      return ResponderNotifier(apiClient: apiClient);
    });
