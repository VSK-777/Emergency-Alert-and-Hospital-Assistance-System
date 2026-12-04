import 'package:dio/dio.dart';
import '../../providers/connectivity_provider.dart';
import '../storage/local_store.dart';

class ApiClient {
  final Dio dio;
  final LocalStore localStore;

  ApiClient({required this.localStore})
    : dio = Dio(
        BaseOptions(
          connectTimeout: const Duration(seconds: 10),
          receiveTimeout: const Duration(seconds: 12),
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
}
