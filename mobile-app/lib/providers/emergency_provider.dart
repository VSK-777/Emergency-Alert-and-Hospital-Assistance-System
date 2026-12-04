import 'dart:async';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:uuid/uuid.dart';
import '../core/constants/api_endpoints.dart';
import '../core/constants/vvit_constants.dart';
import '../core/network/api_client.dart';
import '../core/storage/local_store.dart';
import '../core/sync/sync_service.dart';
import '../models/incident_model.dart';
import 'auth_provider.dart';

final syncServiceProvider = Provider<SyncService>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  final localStore = ref.watch(localStoreProvider);
  return SyncService(apiClient: apiClient, localStore: localStore);
});

class EmergencyState {
  final bool isCountdownActive;
  final int countdownSeconds;
  final IncidentModel? activeIncident;
  final List<IncidentModel> incidentHistory;
  final bool isSyncing;
  final String? statusMessage;
  final IncidentModel? incomingSmartwatchAlert;
  final double currentLatitude;
  final double currentLongitude;
  final String selectedCategory;

  EmergencyState({
    this.isCountdownActive = false,
    this.countdownSeconds = 10,
    this.activeIncident,
    this.incidentHistory = const [],
    this.isSyncing = false,
    this.statusMessage,
    this.incomingSmartwatchAlert,
    this.currentLatitude = VvitConstants.campusLatitude,
    this.currentLongitude = VvitConstants.campusLongitude,
    this.selectedCategory = 'MEDICAL_EMERGENCY',
  });

  EmergencyState copyWith({
    bool? isCountdownActive,
    int? countdownSeconds,
    IncidentModel? activeIncident,
    bool clearActiveIncident = false,
    List<IncidentModel>? incidentHistory,
    bool? isSyncing,
    String? statusMessage,
    IncidentModel? incomingSmartwatchAlert,
    bool clearIncomingAlert = false,
    double? currentLatitude,
    double? currentLongitude,
    String? selectedCategory,
  }) {
    return EmergencyState(
      isCountdownActive: isCountdownActive ?? this.isCountdownActive,
      countdownSeconds: countdownSeconds ?? this.countdownSeconds,
      activeIncident: clearActiveIncident
          ? null
          : (activeIncident ?? this.activeIncident),
      incidentHistory: incidentHistory ?? this.incidentHistory,
      isSyncing: isSyncing ?? this.isSyncing,
      statusMessage: statusMessage ?? this.statusMessage,
      incomingSmartwatchAlert: clearIncomingAlert
          ? null
          : (incomingSmartwatchAlert ?? this.incomingSmartwatchAlert),
      currentLatitude: currentLatitude ?? this.currentLatitude,
      currentLongitude: currentLongitude ?? this.currentLongitude,
      selectedCategory: selectedCategory ?? this.selectedCategory,
    );
  }
}

class EmergencyNotifier extends StateNotifier<EmergencyState> {
  final ApiClient apiClient;
  final LocalStore localStore;
  final SyncService syncService;
  final bool isAuthenticated;
  Timer? _countdownTimer;
  Timer? _pollTimer;
  final Set<String> _seenIncidentIds = {};

  EmergencyNotifier({
    required this.apiClient,
    required this.localStore,
    required this.syncService,
    required this.isAuthenticated,
  }) : super(EmergencyState()) {
    _fetchGpsLocation();
    if (isAuthenticated) {
      _startLiveMonitoring();
    }
  }

  Future<void> _fetchGpsLocation() async {
    try {
      final lastLoc = await localStore.getLastKnownLocation();
      state = state.copyWith(
        currentLatitude:
            (lastLoc['lat'] as num?)?.toDouble() ?? VvitConstants.campusLatitude,
        currentLongitude:
            (lastLoc['lng'] as num?)?.toDouble() ??
            VvitConstants.campusLongitude,
      );

      if (!kIsWeb) {
        final bool serviceEnabled = await Geolocator.isLocationServiceEnabled();
        if (!serviceEnabled) return;

        LocationPermission permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied) {
          permission = await Geolocator.requestPermission();
          if (permission == LocationPermission.denied) return;
        }
        if (permission == LocationPermission.deniedForever) return;

        final pos = await Geolocator.getCurrentPosition(
          timeLimit: const Duration(seconds: 4),
        );
        state = state.copyWith(
          currentLatitude: pos.latitude,
          currentLongitude: pos.longitude,
        );
        await localStore.saveLastKnownLocation(pos.latitude, pos.longitude);
      }
    } catch (_) {
      // Fallback stays at VVIT Nambur campus coordinates
    }
  }

  void setCategory(String category) {
    state = state.copyWith(selectedCategory: category);
  }

  void _startLiveMonitoring() {
    if (!kIsWeb) {
      try {
        if (Platform.environment.containsKey('FLUTTER_TEST')) {
          return;
        }
      } catch (_) {}
    }

    refreshIncidents();
    _pollTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      checkActiveEmergencies();
    });
  }

  Future<void> refreshIncidents() async {
    final token = await localStore.getToken();
    if (token == null || token.isEmpty) {
      if (mounted) state = state.copyWith(isSyncing: false);
      return;
    }
    state = state.copyWith(isSyncing: true);
    try {
      final response = await apiClient.dio.get(ApiEndpoints.emergencies);
      if (response.statusCode == 200 && response.data is List) {
        final incidents = (response.data as List)
            .map((e) => IncidentModel.fromJson(e))
            .toList();
        incidents.sort((a, b) => b.createdAt.compareTo(a.createdAt));

        IncidentModel? latestActive;
        for (final inc in incidents) {
          if (inc.status != 'RESOLVED' && inc.status != 'CANCELLED') {
            latestActive = inc;
            break;
          }
        }

        if (mounted) {
          state = state.copyWith(
            incidentHistory: incidents,
            activeIncident: latestActive,
            clearActiveIncident: latestActive == null,
            isSyncing: false,
          );
        }
        return;
      }
    } catch (e) {
      if (mounted) {
        state = state.copyWith(
          isSyncing: false,
          statusMessage: ApiClient.formatError(
            e,
            'Unable to refresh live emergencies. Online connection required.',
          ),
        );
      }
      return;
    }
    if (mounted) {
      state = state.copyWith(isSyncing: false);
    }
  }

  Future<void> checkActiveEmergencies() async {
    final token = await localStore.getToken();
    if (token == null || token.isEmpty) return;
    try {
      final response = await apiClient.dio.get(ApiEndpoints.activeEmergencies);
      if (response.statusCode == 200 && response.data is List) {
        final list = (response.data as List)
            .map((e) => IncidentModel.fromJson(e))
            .toList();
        if (list.isEmpty) return;

        final watchIncidents = list
            .where(
              (inc) =>
                  inc.source == 'ESP32_HARDWARE' ||
                  inc.source == 'ESP32_TRIAGE' ||
                  inc.source == 'SMARTWATCH_AUTO' ||
                  inc.source == 'SMARTWATCH_SOS',
            )
            .toList();

        if (watchIncidents.isNotEmpty) {
          watchIncidents.sort((a, b) => b.createdAt.compareTo(a.createdAt));
          final latest = watchIncidents.first;

          if (!_seenIncidentIds.contains(latest.id)) {
            _seenIncidentIds.add(latest.id);
            await refreshIncidents();

            try {
              const channel = MethodChannel(
                'net.vvit.csp.emergency/notifications',
              );
              await channel.invokeMethod('showEmergencyNotification', {
                'incidentId': latest.id,
                'detectionReason': latest.detectionReason,
                'peakAccelG': latest.detectionScore * 3.5,
              });
            } catch (_) {}

            if (mounted) {
              final prefix =
                  (latest.source == 'ESP32_HARDWARE' ||
                      latest.source == 'ESP32_TRIAGE')
                  ? 'ESP32 Hardware Triage Alert'
                  : 'Automatic Detection Alert';
              state = state.copyWith(
                incomingSmartwatchAlert: latest,
                statusMessage: '$prefix: ${latest.detectionReason}',
              );
            }
          }
        }
      }
    } catch (_) {
      // Online polling will retry on next interval
    }
  }

  void dismissIncomingAlert() {
    state = state.copyWith(clearIncomingAlert: true);
  }

  void startEmergencyCountdown({
    required String source,
    required String reason,
    String? category,
    double score = 1.0,
    int countdownDuration = 10,
  }) {
    _countdownTimer?.cancel();

    final selectedCat = category ?? state.selectedCategory;
    final incidentId = const Uuid().v4();
    final preliminaryIncident = IncidentModel(
      id: incidentId,
      source: source,
      category: selectedCat,
      status: 'PENDING',
      latitude: state.currentLatitude,
      longitude: state.currentLongitude,
      accuracyMeters: 4.5,
      detectionReason: reason,
      detectionScore: score,
      deliveryStatus: 'Countdown Active (Online)',
      syncStatus: 'PENDING',
      idempotencyKey: 'key-$incidentId',
      createdAt: DateTime.now(),
    );

    state = state.copyWith(
      isCountdownActive: true,
      countdownSeconds: countdownDuration,
      activeIncident: preliminaryIncident,
      statusMessage: 'Emergency countdown started. Tap "I\'M OK" to cancel.',
    );

    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (state.countdownSeconds > 1) {
        state = state.copyWith(countdownSeconds: state.countdownSeconds - 1);
      } else {
        timer.cancel();
        state = state.copyWith(isCountdownActive: false, countdownSeconds: 0);
        if (state.activeIncident != null) {
          confirmAndDispatchEmergency(state.activeIncident!);
        }
      }
    });
  }

  Future<void> cancelEmergency() async {
    _countdownTimer?.cancel();
    final current = state.activeIncident;
    if (current != null && current.syncStatus == 'SYNCED') {
      try {
        await apiClient.dio.post(ApiEndpoints.emergencyCancel(current.id));
        await refreshIncidents();
      } catch (_) {}
    }
    state = state.copyWith(
      isCountdownActive: false,
      countdownSeconds: 10,
      clearActiveIncident: true,
      statusMessage: 'Emergency alert cancelled.',
    );
  }

  Future<void> confirmAndDispatchEmergency(IncidentModel incident) async {
    final online = await syncService.isOnline();
    if (!online) {
      state = state.copyWith(
        statusMessage:
            'Active internet connection is required to dispatch SOS (Online-only mode).',
        activeIncident: incident.copyWith(
          status: 'FAILED',
          deliveryStatus: 'Failed — No Internet Connection',
          syncStatus: 'FAILED',
        ),
      );
      return;
    }

    try {
      state = state.copyWith(
        statusMessage:
            'Dispatching live emergency alert to nearest hospital & responders...',
        activeIncident: incident.copyWith(deliveryStatus: 'Sending...'),
      );
      final response = await apiClient.dio.post(
        ApiEndpoints.emergencies,
        data: incident.toJson(),
      );

      if ((response.statusCode == 201 || response.statusCode == 200) &&
          response.data is Map) {
        final data = Map<String, dynamic>.from(response.data as Map);
        final updatedIncident = IncidentModel.fromJson(data).copyWith(
          deliveryStatus: 'Delivered to Live Dispatch Grid',
          syncStatus: 'SYNCED',
        );

        await refreshIncidents();

        state = state.copyWith(
          activeIncident: updatedIncident,
          statusMessage: 'Alert delivered! Live emergency dispatch active.',
        );
        return;
      }

      state = state.copyWith(
        statusMessage: 'Server failed to accept emergency dispatch.',
        activeIncident: incident.copyWith(
          deliveryStatus: 'Delivery failed',
          syncStatus: 'FAILED',
        ),
      );
    } catch (e) {
      final errMsg = ApiClient.formatError(
        e,
        'Unable to reach emergency server. Ensure internet connection and retry.',
      );
      state = state.copyWith(
        statusMessage: errMsg,
        activeIncident: incident.copyWith(
          deliveryStatus: 'Delivery failed',
          syncStatus: 'FAILED',
        ),
      );
    }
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
      final localStore = ref.watch(localStoreProvider);
      final syncService = ref.watch(syncServiceProvider);
      final isAuthenticated = ref.watch(
        authNotifierProvider.select((s) => s.isAuthenticated),
      );
      return EmergencyNotifier(
        apiClient: apiClient,
        localStore: localStore,
        syncService: syncService,
        isAuthenticated: isAuthenticated,
      );
    });
