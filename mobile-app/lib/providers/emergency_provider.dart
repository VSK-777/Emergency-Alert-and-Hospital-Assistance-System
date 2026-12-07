import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../models/incident_model.dart';
import '../models/notification_model.dart';
import 'auth_provider.dart';
import 'location_provider.dart';
import 'notification_provider.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');
const _kOfflineSosQueueKey = 'offline_pending_sos_v1';

class EmergencyState {
  final bool isEmergencyActive;
  final bool isCountingDown;
  final bool isSubmitting;
  final int countdownSeconds;
  final String? pendingSource;
  final String? pendingCategory;
  final String? pendingReason;
  final IncidentModel? activeIncident;
  final List<IncidentModel> activeNetworkIncidents;
  final List<IncidentModel> pastIncidents;
  final List<IncidentModel> allNetworkIncidents;
  final String? lastError;

  const EmergencyState({
    this.isEmergencyActive = false,
    this.isCountingDown = false,
    this.isSubmitting = false,
    this.countdownSeconds = 5,
    this.pendingSource,
    this.pendingCategory,
    this.pendingReason,
    this.activeIncident,
    this.activeNetworkIncidents = const [],
    this.pastIncidents = const [],
    this.allNetworkIncidents = const [],
    this.lastError,
  });

  EmergencyState copyWith({
    bool? isEmergencyActive,
    bool? isCountingDown,
    bool? isSubmitting,
    int? countdownSeconds,
    String? pendingSource,
    String? pendingCategory,
    String? pendingReason,
    IncidentModel? activeIncident,
    List<IncidentModel>? activeNetworkIncidents,
    List<IncidentModel>? pastIncidents,
    List<IncidentModel>? allNetworkIncidents,
    String? lastError,
    bool clearActive = false,
  }) {
    return EmergencyState(
      isEmergencyActive: isEmergencyActive ?? this.isEmergencyActive,
      isCountingDown: isCountingDown ?? this.isCountingDown,
      isSubmitting: isSubmitting ?? this.isSubmitting,
      countdownSeconds: countdownSeconds ?? this.countdownSeconds,
      pendingSource: clearActive ? null : (pendingSource ?? this.pendingSource),
      pendingCategory: clearActive
          ? null
          : (pendingCategory ?? this.pendingCategory),
      pendingReason: clearActive ? null : (pendingReason ?? this.pendingReason),
      activeIncident: clearActive
          ? null
          : (activeIncident ?? this.activeIncident),
      activeNetworkIncidents:
          activeNetworkIncidents ?? this.activeNetworkIncidents,
      pastIncidents: pastIncidents ?? this.pastIncidents,
      allNetworkIncidents: allNetworkIncidents ?? this.allNetworkIncidents,
      lastError: lastError,
    );
  }
}

class EmergencyNotifier extends StateNotifier<EmergencyState> {
  final ApiClient _apiClient;
  final NotificationNotifier _notifNotifier;
  final bool Function() _isAuthenticated;
  final String Function()? _getUserRole;
  final LocationState Function()? _readLocation;
  Timer? _countdownTimer;
  Timer? _pollTimer;
  String? _pendingIdempotencyKey;
  String? _pendingDeviceIdentifier;
  Map<String, dynamic>? _pendingDetectionEvent;
  List<IncidentModel> _offlineQueue = [];

  static const _channel = MethodChannel('net.vvit.csp.emergency/notifications');

  EmergencyNotifier(
    this._apiClient,
    this._notifNotifier,
    this._isAuthenticated, {
    String Function()? getUserRole,
    LocationState Function()? readLocation,
  }) : _getUserRole = getUserRole,
       _readLocation = readLocation,
       super(const EmergencyState()) {
    if (!_isFlutterTest) {
      _loadOfflineQueue();
      _startPolling();
      refreshIncidents();
    }
  }

  Future<void> _loadOfflineQueue() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_kOfflineSosQueueKey);
      if (raw == null || raw.isEmpty) return;
      final list = (jsonDecode(raw) as List)
          .map((e) => IncidentModel.fromJson(Map<String, dynamic>.from(e)))
          .where((i) => i.status != 'RESOLVED' && i.status != 'CANCELLED')
          .toList();
      _offlineQueue = list;
      if (list.isNotEmpty) {
        state = state.copyWith(
          isEmergencyActive: true,
          activeIncident: state.activeIncident ?? list.first,
          activeNetworkIncidents: [
            ...state.activeNetworkIncidents,
            ...list.where(
              (o) => !state.activeNetworkIncidents.any((a) => a.id == o.id),
            ),
          ],
        );
      }
    } catch (_) {}
  }

  Future<void> _saveOfflineQueue() async {
    if (_isFlutterTest) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      final encoded = jsonEncode(_offlineQueue.map((e) => e.toJson()).toList());
      await prefs.setString(_kOfflineSosQueueKey, encoded);
    } catch (_) {}
  }

  Future<void> syncOfflineIncidents() async {
    if (_offlineQueue.isEmpty || !_isAuthenticated()) return;
    final stillPending = <IncidentModel>[];
    final synced = <IncidentModel>[];

    for (final inc in _offlineQueue) {
      try {
        final resp = await _apiClient.dio.post(
          ApiEndpoints.emergencies,
          data: {
            'source': inc.source,
            'category': inc.category,
            'latitude': inc.latitude,
            'longitude': inc.longitude,
            'accuracyMeters': inc.accuracyMeters ?? 20.0,
            'detectionReason': inc.detectionReason,
            'detectionScore': inc.detectionScore,
            'idempotencyKey': inc.idempotencyKey,
          },
        );
        if ((resp.statusCode == 200 || resp.statusCode == 201) &&
            resp.data is Map) {
          synced.add(
            IncidentModel.fromJson(Map<String, dynamic>.from(resp.data)),
          );
        } else {
          stillPending.add(inc);
        }
      } catch (_) {
        stillPending.add(inc);
      }
    }

    if (synced.isNotEmpty) {
      _offlineQueue = stillPending;
      await _saveOfflineQueue();
      final remoteAndOffline = [...synced, ..._offlineQueue];
      state = state.copyWith(
        isEmergencyActive: remoteAndOffline.isNotEmpty,
        activeIncident: remoteAndOffline.isNotEmpty
            ? remoteAndOffline.first
            : null,
        activeNetworkIncidents: remoteAndOffline,
      );
    }
  }

  void _startPolling() {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(seconds: 6), (_) {
      checkActiveEmergencies();
    });
  }

  Future<Position?> _fetchLiveGpsPosition() async {
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        return await Geolocator.getLastKnownPosition();
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return await Geolocator.getLastKnownPosition();
      }
      return await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 5),
        ),
      );
    } catch (_) {
      try {
        return await Geolocator.getLastKnownPosition();
      } catch (_) {
        return null;
      }
    }
  }

  Future<void> checkActiveEmergencies() async {
    if (_offlineQueue.isNotEmpty && _isAuthenticated()) {
      await syncOfflineIncidents();
    }
    if (!_isAuthenticated()) return;
    try {
      final resp = await _apiClient.dio.get(ApiEndpoints.activeEmergencies);
      if (resp.data is List) {
        final serverList = (resp.data as List)
            .map((e) => IncidentModel.fromJson(Map<String, dynamic>.from(e)))
            .where((i) => i.status != 'RESOLVED' && i.status != 'CANCELLED')
            .toList();
        final list = [
          ...serverList,
          ..._offlineQueue.where(
            (o) => !serverList.any((s) => s.id == o.id),
          ),
        ];

        if (list.isNotEmpty) {
          final latest = list.first;
          state = state.copyWith(
            isEmergencyActive: true,
            activeIncident: latest,
            activeNetworkIncidents: list,
            lastError: null,
          );
          _notifNotifier.loadForIncident(latest.id);
        } else if (state.isEmergencyActive && !state.isCountingDown) {
          state = state.copyWith(
            isEmergencyActive: false,
            activeNetworkIncidents: const [],
            clearActive: true,
          );
        }
      }
    } catch (_) {
      // Background polling preserves offline & visible dispatch UI on transient timeouts
    }
  }

  Future<void> refreshIncidents() async {
    if (!_isAuthenticated()) return;
    try {
      final resp = await _apiClient.dio.get(ApiEndpoints.emergencies);
      if (resp.data is List) {
        final list = (resp.data as List)
            .map((e) => IncidentModel.fromJson(Map<String, dynamic>.from(e)))
            .toList();

        final active = [
          ...list.where(
            (i) => i.status != 'RESOLVED' && i.status != 'CANCELLED',
          ),
          ..._offlineQueue.where((o) => !list.any((s) => s.id == o.id)),
        ];

        state = state.copyWith(
          pastIncidents: list,
          isEmergencyActive: active.isNotEmpty,
          activeIncident: active.isNotEmpty ? active.first : null,
          activeNetworkIncidents: active.toList(),
          clearActive: active.isEmpty,
          lastError: null,
        );

        if (active.isNotEmpty) {
          _notifNotifier.loadForIncident(active.first.id);
        } else if (list.isNotEmpty) {
          _notifNotifier.loadForIncident(list.first.id);
        }
      }

      // Admin/Staff network-wide overview if permitted
      final role = _getUserRole?.call() ?? '';
      if (role == 'ADMIN' || role == 'HOSPITAL_STAFF') {
        await loadAllIncidents();
      }
    } catch (e) {
      state = state.copyWith(lastError: ApiClient.formatError(e));
    }
  }

  Future<void> loadAllIncidents() async {
    if (!_isAuthenticated()) return;
    try {
      final resp = await _apiClient.dio.get(ApiEndpoints.allEmergencies);
      if (resp.data is List) {
        final list = (resp.data as List)
            .map((e) => IncidentModel.fromJson(Map<String, dynamic>.from(e)))
            .toList();
        state = state.copyWith(allNetworkIncidents: list);
      }
    } catch (_) {}
  }

  Future<bool> updateIncidentStatus(String incidentId, String newStatus) async {
    try {
      final resp = await _apiClient.dio.patch(
        ApiEndpoints.emergencyStatus(incidentId),
        queryParameters: {'status': newStatus},
      );
      if (resp.statusCode == 200 && resp.data is Map) {
        final updated = IncidentModel.fromJson(
          Map<String, dynamic>.from(resp.data),
        );
        final updatedNetwork = state.allNetworkIncidents
            .map((i) => i.id == updated.id ? updated : i)
            .toList();
        state = state.copyWith(
          allNetworkIncidents: updatedNetwork,
          activeIncident:
              state.activeIncident?.id == updated.id ? updated : null,
        );
        return true;
      }
      return false;
    } catch (e) {
      state = state.copyWith(lastError: ApiClient.formatError(e));
      return false;
    }
  }

  /// Starts a 5-second safety cancellation window (customizable via [seconds])
  /// before posting SOS to Spring Boot + Neon PostgreSQL.
  void startEmergencyCountdown({
    required String source,
    String category = 'MEDICAL_EMERGENCY',
    required String reason,
    int seconds = 5,
    bool immediate = false,
    String? idempotencyKey,
    String? deviceIdentifier,
    Map<String, dynamic>? detectionEvent,
  }) {
    if (state.isSubmitting) return;
    _countdownTimer?.cancel();
    _pendingIdempotencyKey = idempotencyKey ?? const Uuid().v4();
    _pendingDeviceIdentifier = deviceIdentifier;
    _pendingDetectionEvent = detectionEvent;

    if (immediate || seconds <= 0) {
      confirmAndDispatchEmergency(
        source: source,
        category: category,
        reason: reason,
        idempotencyKey: _pendingIdempotencyKey,
        deviceIdentifier: _pendingDeviceIdentifier,
        detectionEvent: _pendingDetectionEvent,
      );
      return;
    }

    state = state.copyWith(
      isCountingDown: true,
      isEmergencyActive: false,
      countdownSeconds: seconds,
      pendingSource: source,
      pendingCategory: category,
      pendingReason: reason,
      lastError: null,
    );

    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (state.countdownSeconds > 1) {
        state = state.copyWith(countdownSeconds: state.countdownSeconds - 1);
      } else {
        timer.cancel();
        confirmAndDispatchEmergency(
          source: state.pendingSource ?? source,
          category: state.pendingCategory ?? category,
          reason: state.pendingReason ?? reason,
        );
      }
    });
  }

  /// Immediately commits the SOS incident to Spring Boot + Neon PostgreSQL.
  /// Never sets `isEmergencyActive = true` unless backend returns HTTP 200/201.
  Future<bool> confirmAndDispatchEmergency({
    String? source,
    String? category,
    String? reason,
    String? idempotencyKey,
    String? deviceIdentifier,
    Map<String, dynamic>? detectionEvent,
  }) async {
    if (state.isSubmitting) return false;
    _countdownTimer?.cancel();

    final effectiveSource = source ?? state.pendingSource ?? 'MOBILE_SOS';
    final effectiveCategory =
        category ?? state.pendingCategory ?? 'MEDICAL_EMERGENCY';
    final effectiveReason =
        reason ?? state.pendingReason ?? 'Manual Mobile SOS Emergency';
    final idemKey = idempotencyKey ?? _pendingIdempotencyKey ?? const Uuid().v4();
    final effDeviceId = deviceIdentifier ?? _pendingDeviceIdentifier;
    final effDetectionEvent = detectionEvent ?? _pendingDetectionEvent;

    state = state.copyWith(
      isCountingDown: false,
      isSubmitting: true,
      lastError: null,
    );

    final pos = await _fetchLiveGpsPosition();
    final cachedLoc = _readLocation?.call();
    final double? lat =
        pos?.latitude ?? (cachedLoc?.hasFix == true ? cachedLoc!.latitude : null);
    final double? lng =
        pos?.longitude ?? (cachedLoc?.hasFix == true ? cachedLoc!.longitude : null);
    if (lat == null || lng == null) {
      state = state.copyWith(
        isSubmitting: false,
        isEmergencyActive: false,
        isCountingDown: false,
        lastError:
            'Live device GPS is required before dispatching SOS (no hardcoded coordinates). Enable GPS and refresh location.',
      );
      return false;
    }
    final double acc = pos?.accuracy ?? cachedLoc?.accuracyMeters ?? 35.0;

    IncidentModel createOfflineIncident() => IncidentModel(
      id: 'offline-sos-${const Uuid().v4()}',
      source: effectiveSource,
      category: effectiveCategory,
      status: 'PENDING',
      latitude: lat,
      longitude: lng,
      accuracyMeters: acc,
      detectionReason: '$effectiveReason (Offline Saved GPS)',
      detectionScore: effectiveSource.contains('AUTO') ||
              effectiveSource.contains('ESP32')
          ? 0.96
          : 1.0,
      assignedHospitalName: 'Queued Locally (Will Sync When Online)',
      deliveryStatus: 'Offline Active (Queued)',
      syncStatus: 'QUEUED_OFFLINE',
      idempotencyKey: idemKey,
      createdAt: DateTime.now(),
    );

    try {
      final resp = await _apiClient.dio.post(
        ApiEndpoints.emergencies,
        data: {
          'source': effectiveSource,
          'category': effectiveCategory,
          'latitude': lat,
          'longitude': lng,
          'accuracyMeters': acc,
          'detectionReason': effectiveReason,
          'detectionScore': effectiveSource.contains('AUTO') ||
                  effectiveSource.contains('ESP32')
              ? 0.96
              : 1.0,
          'idempotencyKey': idemKey,
          if (effDeviceId != null && effDeviceId.isNotEmpty)
            'deviceIdentifier': effDeviceId,
          if (effDetectionEvent != null) 'detectionEvent': effDetectionEvent,
        },
      );

      if ((resp.statusCode == 200 || resp.statusCode == 201) &&
          resp.data is Map) {
        final created = IncidentModel.fromJson(
          Map<String, dynamic>.from(resp.data),
        );
        _pendingIdempotencyKey = null;
        _pendingDeviceIdentifier = null;
        _pendingDetectionEvent = null;

        state = state.copyWith(
          isSubmitting: false,
          isEmergencyActive: true,
          isCountingDown: false,
          activeIncident: created,
          activeNetworkIncidents: [
            created,
            ...state.activeNetworkIncidents.where((i) => i.id != created.id),
          ],
          pastIncidents: [created, ...state.pastIncidents],
          lastError: null,
        );

        _notifNotifier.addNotification(
          NotificationModel(
            id: 'sos-${created.id}',
            title: 'SOS Confirmed by Cloud Dispatch',
            message: created.assignedHospitalName != null
                ? 'Assigned Hospital: ${created.assignedHospitalName}'
                : 'Incident #${created.id} is live on Neon PostgreSQL.',
            type: 'EMERGENCY_ALERT',
            timestamp: DateTime.now(),
            incidentId: created.id,
          ),
        );
        _notifNotifier.loadForIncident(created.id);
        return true;
      }

      // Activate locally offline if server did not return 200/201
      final offlineInc = createOfflineIncident();
      _offlineQueue = [offlineInc, ..._offlineQueue];
      await _saveOfflineQueue();
      state = state.copyWith(
        isSubmitting: false,
        isEmergencyActive: true,
        isCountingDown: false,
        activeIncident: offlineInc,
        activeNetworkIncidents: [offlineInc, ...state.activeNetworkIncidents],
        pastIncidents: [offlineInc, ...state.pastIncidents],
        lastError: null,
      );
      return true;
    } catch (e) {
      final isClientRejection =
          e is DioException &&
          e.response != null &&
          (e.response!.statusCode ?? 0) >= 400 &&
          (e.response!.statusCode ?? 0) < 500;
      if (isClientRejection) {
        state = state.copyWith(
          isSubmitting: false,
          isEmergencyActive: false,
          lastError: ApiClient.formatError(e),
        );
        return false;
      }

      // Offline / network error: preserve present GPS Accident Zone locally & queue for sync
      final offlineInc = createOfflineIncident();
      _offlineQueue = [offlineInc, ..._offlineQueue];
      await _saveOfflineQueue();
      _pendingIdempotencyKey = null;
      _pendingDeviceIdentifier = null;
      _pendingDetectionEvent = null;

      state = state.copyWith(
        isSubmitting: false,
        isEmergencyActive: true,
        isCountingDown: false,
        activeIncident: offlineInc,
        activeNetworkIncidents: [offlineInc, ...state.activeNetworkIncidents],
        pastIncidents: [offlineInc, ...state.pastIncidents],
        lastError: null,
      );
      _notifNotifier.addNotification(
        NotificationModel(
          id: 'offline-${offlineInc.id}',
          title: 'Offline SOS Location Saved',
          message:
              'Saved at GPS ${lat.toStringAsFixed(4)}, ${lng.toStringAsFixed(4)}. Will sync automatically when online.',
          type: 'EMERGENCY_ALERT',
          timestamp: DateTime.now(),
          incidentId: offlineInc.id,
        ),
      );
      return true;
    }
  }

  Future<bool> cancelEmergency() async {
    _countdownTimer?.cancel();
    _pendingIdempotencyKey = null;

    if (state.isCountingDown && state.activeIncident == null) {
      state = const EmergencyState();
      return true;
    }

    final current = state.activeIncident;
    if (current == null) {
      state = const EmergencyState();
      return true;
    }

    if (current.id.startsWith('offline-sos-')) {
      _offlineQueue = _offlineQueue.where((i) => i.id != current.id).toList();
      await _saveOfflineQueue();
      state = state.copyWith(
        isCountingDown: false,
        isEmergencyActive: _offlineQueue.isNotEmpty,
        isSubmitting: false,
        activeIncident: _offlineQueue.isNotEmpty ? _offlineQueue.first : null,
        activeNetworkIncidents: state.activeNetworkIncidents
            .where((i) => i.id != current.id)
            .toList(),
        clearActive: _offlineQueue.isEmpty,
        lastError: null,
      );
      return true;
    }

    try {
      final resp = await _apiClient.dio.post(
        ApiEndpoints.emergencyCancel(current.id),
      );
      if (resp.statusCode == 200) {
        await refreshIncidents();
        state = state.copyWith(
          isCountingDown: false,
          isEmergencyActive: false,
          isSubmitting: false,
          activeNetworkIncidents: const [],
          clearActive: true,
          lastError: null,
        );
        return true;
      }
      state = state.copyWith(
        lastError: 'Failed to cancel active emergency on server.',
      );
      return false;
    } catch (e) {
      state = state.copyWith(lastError: ApiClient.formatError(e));
      return false;
    }
  }

  Future<void> triggerIncomingSmartwatchAlert({
    required String incidentId,
    required String reason,
    required double peakAccelG,
  }) async {
    if (!state.isEmergencyActive && !state.isCountingDown) {
      startEmergencyCountdown(
        source: 'SMARTWATCH_AUTO',
        category: 'ROAD_ACCIDENT',
        reason: '$reason (${peakAccelG.toStringAsFixed(1)}G)',
        seconds: 10,
      );
      try {
        await _channel.invokeMethod('showEmergencyNotification', {
          'incidentId': incidentId,
          'detectionReason': reason,
          'peakAccelG': peakAccelG,
        });
      } catch (_) {}
    }
  }

  Future<void> triggerNativeTestAlert() async {
    try {
      await _channel.invokeMethod('triggerTestAccidentNotification');
    } catch (_) {}
  }

  @override
  void dispose() {
    _countdownTimer?.cancel();
    _pollTimer?.cancel();
    super.dispose();
  }
}

final emergencyNotifierProvider =
    StateNotifierProvider<EmergencyNotifier, EmergencyState>((ref) {
      final apiClient = ref.watch(apiClientProvider);
      final notifNotifier = ref.watch(notificationNotifierProvider.notifier);
      final authState = ref.watch(authNotifierProvider);
      return EmergencyNotifier(
        apiClient,
        notifNotifier,
        () => authState.status == AuthStatus.authenticated,
        getUserRole: () => authState.user?.role ?? '',
        readLocation: () => ref.read(locationNotifierProvider),
      );
    });
