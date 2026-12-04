import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:emergency_assistance_app/core/network/api_client.dart';
import 'package:emergency_assistance_app/core/storage/local_store.dart';

void main() {
  group('ApiClient configuration and error formatting', () {
    test('uses generous timeouts for cloud cold starts', () {
      final client = ApiClient(localStore: LocalStore());
      expect(
        client.dio.options.connectTimeout,
        greaterThanOrEqualTo(const Duration(seconds: 30)),
      );
      expect(
        client.dio.options.sendTimeout,
        greaterThanOrEqualTo(const Duration(seconds: 30)),
      );
      expect(
        client.dio.options.receiveTimeout,
        greaterThanOrEqualTo(const Duration(seconds: 60)),
      );
    });

    test('formats receiveTimeout without exposing raw Dio developer hints', () {
      final err = DioException(
        requestOptions: RequestOptions(path: '/auth/login'),
        type: DioExceptionType.receiveTimeout,
        message:
            'The request took longer than 0:00:12.000000 to receive data. RequestOptions.receiveTimeout',
      );
      final msg = ApiClient.formatError(err, 'Fallback');
      expect(msg, isNot(contains('RequestOptions')));
      expect(msg.toLowerCase(), contains('wake up'));
    });

    test('extracts validation field error from backend JSON map', () {
      final req = RequestOptions(path: '/auth/login');
      final err = DioException(
        requestOptions: req,
        type: DioExceptionType.badResponse,
        response: Response(
          requestOptions: req,
          statusCode: 400,
          data: {
            'status': 400,
            'message': 'Validation failed',
            'errors': {'password': 'Password must be at least 6 characters'},
          },
        ),
      );
      final msg = ApiClient.formatError(err, 'Fallback');
      expect(msg, equals('Password must be at least 6 characters'));
    });

    test('extracts top-level backend message when errors map is absent', () {
      final req = RequestOptions(path: '/auth/login');
      final err = DioException(
        requestOptions: req,
        type: DioExceptionType.badResponse,
        response: Response(
          requestOptions: req,
          statusCode: 401,
          data: {'status': 401, 'message': 'Invalid email or password'},
        ),
      );
      final msg = ApiClient.formatError(err, 'Fallback');
      expect(msg, equals('Invalid email or password'));
    });
  });
}
