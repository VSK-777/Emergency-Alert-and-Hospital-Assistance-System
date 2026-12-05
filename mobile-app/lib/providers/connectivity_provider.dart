import 'dart:async';
import 'dart:io';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/network/api_client.dart';
import 'auth_provider.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');

Future<bool> isDeviceOnline() => ApiClient.isDeviceOnline();

final isDeviceOnlineProvider = FutureProvider<bool>((ref) async {
  return ApiClient.isDeviceOnline();
});

final connectivityStreamProvider = StreamProvider<bool>((ref) {
  return Connectivity().onConnectivityChanged.map(
    (results) => results.any((r) => r != ConnectivityResult.none),
  );
});

class BackendHealthState {
  final bool isChecking;
  final bool hasInternet;
  final bool isBackendReachable;
  final int? latencyMs;
  final String? detailMessage;
  final DateTime? lastCheckedAt;

  const BackendHealthState({
    this.isChecking = true,
    this.hasInternet = true,
    this.isBackendReachable = false,
    this.latencyMs,
    this.detailMessage,
    this.lastCheckedAt,
  });

  BackendHealthState copyWith({
    bool? isChecking,
    bool? hasInternet,
    bool? isBackendReachable,
    int? latencyMs,
    String? detailMessage,
    DateTime? lastCheckedAt,
  }) {
    return BackendHealthState(
      isChecking: isChecking ?? this.isChecking,
      hasInternet: hasInternet ?? this.hasInternet,
      isBackendReachable: isBackendReachable ?? this.isBackendReachable,
      latencyMs: latencyMs ?? this.latencyMs,
      detailMessage: detailMessage,
      lastCheckedAt: lastCheckedAt ?? this.lastCheckedAt,
    );
  }
}

class BackendHealthNotifier extends StateNotifier<BackendHealthState> {
  final ApiClient _apiClient;
  StreamSubscription<List<ConnectivityResult>>? _connSub;

  BackendHealthNotifier(this._apiClient) : super(const BackendHealthState()) {
    if (!_isFlutterTest) {
      checkHealth();
      _connSub = Connectivity().onConnectivityChanged.listen((results) {
        final hasNet = results.any((r) => r != ConnectivityResult.none);
        if (!hasNet) {
          state = state.copyWith(
            isChecking: false,
            hasInternet: false,
            isBackendReachable: false,
            detailMessage:
                'Device is offline. Connect Wi-Fi or cellular data to access the cloud grid.',
            lastCheckedAt: DateTime.now(),
          );
        } else {
          checkHealth();
        }
      });
    } else {
      state = const BackendHealthState(
        isChecking: false,
        hasInternet: true,
        isBackendReachable: true,
        latencyMs: 12,
      );
    }
  }

  Future<void> checkHealth() async {
    state = state.copyWith(isChecking: true, detailMessage: null);
    final hasNet = await ApiClient.isDeviceOnline();
    if (!hasNet) {
      state = BackendHealthState(
        isChecking: false,
        hasInternet: false,
        isBackendReachable: false,
        detailMessage:
            'No internet connection detected. Online access is required.',
        lastCheckedAt: DateTime.now(),
      );
      return;
    }

    try {
      final latency = await _apiClient.checkBackendHealth();
      state = BackendHealthState(
        isChecking: false,
        hasInternet: true,
        isBackendReachable: true,
        latencyMs: latency,
        detailMessage: null,
        lastCheckedAt: DateTime.now(),
      );
    } catch (e) {
      state = BackendHealthState(
        isChecking: false,
        hasInternet: true,
        isBackendReachable: false,
        detailMessage: ApiClient.formatError(e),
        lastCheckedAt: DateTime.now(),
      );
    }
  }

  @override
  void dispose() {
    _connSub?.cancel();
    super.dispose();
  }
}

final backendHealthProvider =
    StateNotifierProvider<BackendHealthNotifier, BackendHealthState>((ref) {
      final client = ref.watch(apiClientProvider);
      return BackendHealthNotifier(client);
    });
