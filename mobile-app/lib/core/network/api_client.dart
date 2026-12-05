import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import '../constants/api_endpoints.dart';
import '../storage/local_store.dart';

class ApiClient {
  late final Dio dio;
  final LocalStore _localStore;

  static Future<bool> isDeviceOnline() async {
    try {
      final results = await Connectivity().checkConnectivity();
      return results.any((r) => r != ConnectivityResult.none);
    } catch (_) {
      return false;
    }
  }

  ApiClient({required LocalStore localStore}) : _localStore = localStore {
    dio = Dio(
      BaseOptions(
        baseUrl: ApiEndpoints.baseUrl,
        connectTimeout: const Duration(seconds: 45),
        sendTimeout: const Duration(seconds: 45),
        receiveTimeout: const Duration(seconds: 75),
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      ),
    );

    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final isOnline = await isDeviceOnline();
          if (!isOnline) {
            return handler.reject(
              DioException(
                requestOptions: options,
                type: DioExceptionType.connectionError,
                error:
                    'No internet connection. Reconnect Wi-Fi or mobile data to use this online app.',
              ),
            );
          }

          final token = await _localStore.getToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          return handler.next(options);
        },
        onError: (DioException e, handler) {
          return handler.next(e);
        },
      ),
    );
  }

  /// Pings the live Spring Boot + Neon PostgreSQL backend and returns latency in ms.
  Future<int> checkBackendHealth() async {
    final stopwatch = Stopwatch()..start();
    final response = await dio.get(
      ApiEndpoints.hospitals,
      options: Options(
        connectTimeout: const Duration(seconds: 25),
        receiveTimeout: const Duration(seconds: 25),
      ),
    );
    stopwatch.stop();
    if (response.statusCode != null &&
        response.statusCode! >= 200 &&
        response.statusCode! < 300) {
      return stopwatch.elapsedMilliseconds;
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      type: DioExceptionType.badResponse,
    );
  }

  /// Non-blocking warm-up ping on app start to mitigate Render free-tier cold starts.
  Future<void> warmUpBackend() async {
    try {
      await checkBackendHealth();
    } catch (_) {
      // Non-critical warm-up ping
    }
  }

  /// Translates network / backend Dio errors into user-readable clinical messages.
  static String formatError(
    dynamic e, [
    String fallback = 'Unexpected network failure.',
  ]) {
    if (e is DioException) {
      if (e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.receiveTimeout ||
          e.type == DioExceptionType.sendTimeout) {
        return 'The cloud server is taking a moment to wake up. Please retry in a few seconds.';
      }
      if (e.type == DioExceptionType.connectionError) {
        return e.error?.toString().isNotEmpty == true
            ? e.error.toString()
            : 'Cannot reach the cloud emergency server. Verify internet access.';
      }
      if (e.response != null) {
        final data = e.response?.data;
        if (data is Map) {
          if (data['errors'] is Map && (data['errors'] as Map).isNotEmpty) {
            final firstValue = (data['errors'] as Map).values.first;
            if (firstValue != null && firstValue.toString().isNotEmpty) {
              return firstValue.toString();
            }
          }
          if (data['message'] != null &&
              data['message'].toString().isNotEmpty) {
            return data['message'].toString();
          }
        }
        if (e.response?.statusCode == 401) {
          return 'Session expired or invalid credentials. Please sign in again.';
        }
        if (e.response?.statusCode == 403) {
          return 'Access denied for your current role permissions.';
        }
        if (e.response?.statusCode == 409) {
          return 'Record conflict (already exists or modified concurrently).';
        }
        return 'Server returned status ${e.response?.statusCode}.';
      }
    }
    final cleaned = e?.toString().replaceAll('Exception: ', '');
    return (cleaned != null && cleaned.isNotEmpty) ? cleaned : fallback;
  }
}
