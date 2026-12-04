import 'dart:async';
import 'package:dio/dio.dart';
import '../constants/api_endpoints.dart';
import '../../providers/connectivity_provider.dart';
import '../storage/local_store.dart';

class ApiClient {
  final Dio dio;
  final LocalStore localStore;
  Future<void>? _warmupFuture;

  ApiClient({required this.localStore})
    : dio = Dio(
        BaseOptions(
          connectTimeout: const Duration(seconds: 45),
          sendTimeout: const Duration(seconds: 45),
          receiveTimeout: const Duration(seconds: 75),
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        ),
      ) {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final online = await isDeviceOnline();
          if (!online) {
            return handler.reject(
              DioException(
                requestOptions: options,
                type: DioExceptionType.connectionError,
                message:
                    'Active internet connection is required (Online-only mode).',
              ),
            );
          }

          final token = await localStore.getToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          return handler.next(options);
        },
        onError: (DioException error, handler) {
          return handler.next(error);
        },
      ),
    );
  }

  /// Sends a lightweight public request to wake up the cloud backend on Render
  /// if it has spun down due to inactivity. Never throws.
  Future<void> warmUpBackend() {
    _warmupFuture ??= () async {
      try {
        if (!await isDeviceOnline()) return;
        await dio.get(
          ApiEndpoints.hospitals,
          options: Options(
            sendTimeout: const Duration(seconds: 45),
            receiveTimeout: const Duration(seconds: 75),
          ),
        );
      } catch (_) {
        // Best-effort wake-up only
      }
    }();
    return _warmupFuture!;
  }

  /// Formats Dio and general network errors into concise, user-friendly messages
  /// without exposing internal developer timeout hints.
  static String formatError(Object error, String fallback) {
    if (error is DioException) {
      final data = error.response?.data;
      if (data is Map) {
        final errors = data['errors'];
        if (errors is Map && errors.isNotEmpty) {
          final firstError = errors.values.first;
          if (firstError != null && firstError.toString().isNotEmpty) {
            return firstError.toString();
          }
        }
        if (data['message'] != null && data['message'].toString().isNotEmpty) {
          return data['message'].toString();
        }
      }

      switch (error.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          return 'Cloud server is taking longer than usual to wake up. Please try again in a few seconds.';
        case DioExceptionType.connectionError:
          return 'Unable to reach the emergency cloud server. Check your internet connection and retry.';
        case DioExceptionType.badCertificate:
          return 'Secure connection verification failed. Please check your device date and network.';
        case DioExceptionType.badResponse:
          final code = error.response?.statusCode;
          if (code == 401) {
            return 'Invalid credentials or expired session. Please sign in again.';
          }
          if (code == 403) {
            return 'Access denied for your account role.';
          }
          if (code != null && code >= 500) {
            return 'Emergency cloud server encountered an internal error ($code). Please retry shortly.';
          }
          break;
        case DioExceptionType.cancel:
          return 'Request was cancelled.';
        case DioExceptionType.unknown:
        default:
          return fallback;
      }
    }
    return fallback;
  }
}
