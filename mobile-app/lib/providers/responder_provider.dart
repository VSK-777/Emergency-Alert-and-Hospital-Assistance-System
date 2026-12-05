import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/constants/vvit_constants.dart';
import '../core/network/api_client.dart';
import '../models/incident_model.dart';
import '../models/responder_model.dart';
import 'auth_provider.dart';
import 'location_provider.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');

class ResponderState {
  final ResponderModel? myResponder;
  final IncidentModel? activeAssignment;
  final List<IncidentModel> nearbyEmergencies;
  final List<ResponderModel> nearbyResponders;
  final bool isLoading;
  final bool isUpdating;
  final String? errorMessage;

  const ResponderState({
    this.myResponder,
    this.activeAssignment,
    this.nearbyEmergencies = const [],
    this.nearbyResponders = const [],
    this.isLoading = false,
    this.isUpdating = false,
    this.errorMessage,
  });

  bool get isAvailable => myResponder?.isAvailable ?? false;

  ResponderState copyWith({
    ResponderModel? myResponder,
    IncidentModel? activeAssignment,
    bool clearAssignment = false,
    List<IncidentModel>? nearbyEmergencies,
    List<ResponderModel>? nearbyResponders,
    bool? isLoading,
    bool? isUpdating,
    String? errorMessage,
  }) {
    return ResponderState(
      myResponder: myResponder ?? this.myResponder,
      activeAssignment: clearAssignment
          ? null
          : (activeAssignment ?? this.activeAssignment),
      nearbyEmergencies: nearbyEmergencies ?? this.nearbyEmergencies,
      nearbyResponders: nearbyResponders ?? this.nearbyResponders,
      isLoading: isLoading ?? this.isLoading,
      isUpdating: isUpdating ?? this.isUpdating,
      errorMessage: errorMessage,
    );
  }
}

class ResponderNotifier extends StateNotifier<ResponderState> {
  final ApiClient _apiClient;
  final LocationState Function() _getLocation;
  final bool Function() _canAccessResponderPortal;

  ResponderNotifier(
    this._apiClient,
    this._getLocation,
    this._canAccessResponderPortal,
  ) : super(const ResponderState()) {
    if (!_isFlutterTest && _canAccessResponderPortal()) {
      loadResponderDashboard();
    }
  }

  Future<void> loadResponderDashboard() async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    final loc = _getLocation();
    final double lat = loc.isGpsLive
        ? loc.latitude
        : VvitConstants.campusLatitude;
    final double lng = loc.isGpsLive
        ? loc.longitude
        : VvitConstants.campusLongitude;

    try {
      ResponderModel? me;
      IncidentModel? active;

      if (_canAccessResponderPortal()) {
        final meResp = await _apiClient.dio.get(ApiEndpoints.respondersMe);
        if (meResp.data is Map) {
          final map = Map<String, dynamic>.from(meResp.data);
          if (map['responder'] is Map) {
            me = ResponderModel.fromJson(
              Map<String, dynamic>.from(map['responder']),
            );
          }
          if (map['activeAssignment'] is Map) {
            active = IncidentModel.fromJson(
              Map<String, dynamic>.from(map['activeAssignment']),
            );
          }
        }
      }

      List<IncidentModel> emergencies = const [];
      if (_canAccessResponderPortal()) {
        final emResp = await _apiClient.dio.get(
          ApiEndpoints.respondersNearbyEmergencies,
        );
        if (emResp.data is List) {
          emergencies = (emResp.data as List)
              .map(
                (e) => IncidentModel.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList();
        }
      }

      List<ResponderModel> network = const [];
      final respNet = await _apiClient.dio.get(
        ApiEndpoints.responders,
        queryParameters: {'latitude': lat, 'longitude': lng},
      );
      if (respNet.data is List) {
        network = (respNet.data as List)
            .map((r) => ResponderModel.fromJson(Map<String, dynamic>.from(r)))
            .toList();
      }

      state = ResponderState(
        myResponder: me,
        activeAssignment: active,
        nearbyEmergencies: emergencies,
        nearbyResponders: network,
        isLoading: false,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: ApiClient.formatError(e),
      );
    }
  }

  Future<bool> toggleAvailability(bool available) async {
    state = state.copyWith(isUpdating: true, errorMessage: null);
    final loc = _getLocation();
    try {
      final resp = await _apiClient.dio.put(
        ApiEndpoints.responderAvailability,
        queryParameters: {
          'isAvailable': available,
          if (loc.isGpsLive) 'latitude': loc.latitude,
          if (loc.isGpsLive) 'longitude': loc.longitude,
        },
      );
      if (resp.statusCode == 200 && resp.data is Map) {
        final updated = ResponderModel.fromJson(
          Map<String, dynamic>.from(resp.data),
        );
        state = state.copyWith(
          myResponder: updated,
          isUpdating: false,
          errorMessage: null,
        );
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

  Future<bool> claimAssignment(String incidentId) async {
    state = state.copyWith(isUpdating: true, errorMessage: null);
    try {
      final resp = await _apiClient.dio.post(
        ApiEndpoints.responderClaim(incidentId),
      );
      if (resp.statusCode == 200 && resp.data is Map) {
        final claimed = IncidentModel.fromJson(
          Map<String, dynamic>.from(resp.data),
        );
        state = state.copyWith(
          activeAssignment: claimed,
          nearbyEmergencies: state.nearbyEmergencies
              .where((i) => i.id != claimed.id)
              .toList(),
          isUpdating: false,
          errorMessage: null,
        );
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

  Future<bool> updateMissionStage(String incidentId, String stage) async {
    state = state.copyWith(isUpdating: true, errorMessage: null);
    try {
      final resp = await _apiClient.dio.post(
        ApiEndpoints.responderMissionStatus(incidentId),
        data: {'status': stage},
      );
      if (resp.statusCode == 200 && resp.data is Map) {
        final updated = IncidentModel.fromJson(
          Map<String, dynamic>.from(resp.data),
        );
        final finished =
            updated.status == 'RESOLVED' ||
            updated.status == 'CANCELLED' ||
            stage == 'UNABLE_TO_ASSIST';
        state = state.copyWith(
          activeAssignment: finished ? null : updated,
          clearAssignment: finished,
          isUpdating: false,
          errorMessage: null,
        );
        await loadResponderDashboard();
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

  Future<bool> declineAssignment(String incidentId, {String? reason}) async {
    state = state.copyWith(isUpdating: true, errorMessage: null);
    try {
      final resp = await _apiClient.dio.post(
        ApiEndpoints.responderDecline(incidentId),
        data: {if (reason != null && reason.isNotEmpty) 'reason': reason},
      );
      if (resp.statusCode == 200) {
        state = state.copyWith(
          nearbyEmergencies: state.nearbyEmergencies
              .where((i) => i.id != incidentId)
              .toList(),
          isUpdating: false,
          errorMessage: null,
        );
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

final responderNotifierProvider =
    StateNotifierProvider<ResponderNotifier, ResponderState>((ref) {
      final client = ref.watch(apiClientProvider);
      final authState = ref.watch(authNotifierProvider);
      final canAccess =
          authState.status == AuthStatus.authenticated &&
          (authState.user?.role == 'RESPONDER' ||
              authState.user?.role == 'ADMIN');
      return ResponderNotifier(
        client,
        () => ref.read(locationNotifierProvider),
        () => canAccess,
      );
    });
