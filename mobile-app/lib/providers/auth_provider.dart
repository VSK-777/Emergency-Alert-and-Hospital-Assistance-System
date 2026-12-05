import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../core/storage/local_store.dart';
import '../models/user_model.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');

final localStoreProvider = Provider<LocalStore>((ref) => LocalStore());

final apiClientProvider = Provider<ApiClient>((ref) {
  final store = ref.watch(localStoreProvider);
  return ApiClient(localStore: store);
});

enum AuthStatus { initial, authenticated, unauthenticated, loading }

class AuthState {
  final AuthStatus status;
  final UserModel? user;
  final String? errorMessage;

  const AuthState({
    this.status = AuthStatus.initial,
    this.user,
    this.errorMessage,
  });

  bool get isAuthenticated => status == AuthStatus.authenticated;

  AuthState copyWith({
    AuthStatus? status,
    UserModel? user,
    String? errorMessage,
  }) {
    return AuthState(
      status: status ?? this.status,
      user: user ?? this.user,
      errorMessage: errorMessage,
    );
  }
}

class AuthNotifier extends StateNotifier<AuthState> {
  final ApiClient _apiClient;
  final LocalStore _localStore;

  AuthNotifier(this._apiClient, this._localStore) : super(const AuthState()) {
    if (!_isFlutterTest) {
      checkInitialAuth();
    } else {
      state = const AuthState(status: AuthStatus.unauthenticated);
    }
  }

  /// Strictly online session validation against Spring Boot `/auth/me`.
  Future<void> checkInitialAuth() async {
    _apiClient.warmUpBackend();

    final token = await _localStore.getToken();
    if (token == null || token.isEmpty) {
      state = const AuthState(status: AuthStatus.unauthenticated);
      return;
    }

    state = state.copyWith(status: AuthStatus.loading, errorMessage: null);
    try {
      final resp = await _apiClient.dio.get(ApiEndpoints.authMe);
      if (resp.statusCode == 200 && resp.data is Map) {
        final user = UserModel.fromJson(Map<String, dynamic>.from(resp.data));
        state = AuthState(status: AuthStatus.authenticated, user: user);
        return;
      }
      await _localStore.clearToken();
      state = const AuthState(status: AuthStatus.unauthenticated);
    } on DioException catch (e) {
      if (e.response?.statusCode == 401 || e.response?.statusCode == 403) {
        await _localStore.clearToken();
        state = const AuthState(
          status: AuthStatus.unauthenticated,
          errorMessage: 'Session expired. Please sign in again.',
        );
      } else {
        // Keep secure token so user can tap retry without losing session,
        // while requiring explicit server confirmation before entering portal.
        state = AuthState(
          status: AuthStatus.unauthenticated,
          errorMessage: ApiClient.formatError(e),
        );
      }
    } catch (e) {
      state = AuthState(
        status: AuthStatus.unauthenticated,
        errorMessage: ApiClient.formatError(e),
      );
    }
  }

  Future<bool> login(String email, String password) async {
    state = state.copyWith(status: AuthStatus.loading, errorMessage: null);
    try {
      final resp = await _apiClient.dio.post(
        ApiEndpoints.authLogin,
        data: {'email': email.trim(), 'password': password},
      );

      final data = resp.data;
      if (data is Map && (data['accessToken'] != null || data['token'] != null)) {
        final token = (data['accessToken'] ?? data['token']).toString();
        await _localStore.saveToken(token);

        UserModel user;
        if (data['user'] is Map) {
          user = UserModel.fromJson(Map<String, dynamic>.from(data['user']));
        } else {
          final meResp = await _apiClient.dio.get(ApiEndpoints.authMe);
          user = UserModel.fromJson(Map<String, dynamic>.from(meResp.data));
        }

        state = AuthState(status: AuthStatus.authenticated, user: user);
        return true;
      }
      state = const AuthState(
        status: AuthStatus.unauthenticated,
        errorMessage: 'Invalid response received from authentication server.',
      );
      return false;
    } catch (e) {
      state = AuthState(
        status: AuthStatus.unauthenticated,
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }

  Future<bool> register({
    required String fullName,
    required String email,
    required String phoneNumber,
    required String password,
    required String role,
    String? bloodGroup,
    String? allergies,
    String? medicalConditions,
    String? organization,
    String? hospitalName,
  }) async {
    state = state.copyWith(status: AuthStatus.loading, errorMessage: null);
    try {
      final payload = <String, dynamic>{
        'fullName': fullName.trim(),
        'email': email.trim(),
        'phoneNumber': phoneNumber.trim(),
        'password': password,
        'role': role,
        if (bloodGroup != null && bloodGroup.trim().isNotEmpty)
          'bloodGroup': bloodGroup.trim(),
        if (allergies != null && allergies.trim().isNotEmpty)
          'allergies': allergies.trim(),
        if (medicalConditions != null && medicalConditions.trim().isNotEmpty)
          'medicalConditions': medicalConditions.trim(),
        if (organization != null && organization.trim().isNotEmpty)
          'organization': organization.trim(),
        if (hospitalName != null && hospitalName.trim().isNotEmpty)
          'hospitalName': hospitalName.trim(),
      };

      final resp = await _apiClient.dio.post(
        ApiEndpoints.authRegister,
        data: payload,
      );

      final data = resp.data;
      if (data is Map && (data['accessToken'] != null || data['token'] != null)) {
        final token = (data['accessToken'] ?? data['token']).toString();
        await _localStore.saveToken(token);

        final UserModel user;
        if (data['user'] is Map) {
          user = UserModel.fromJson(Map<String, dynamic>.from(data['user']));
        } else {
          final meResp = await _apiClient.dio.get(ApiEndpoints.authMe);
          user = UserModel.fromJson(Map<String, dynamic>.from(meResp.data));
        }

        state = AuthState(status: AuthStatus.authenticated, user: user);
        return true;
      }

      state = const AuthState(
        status: AuthStatus.unauthenticated,
        errorMessage: 'Registration completed, please sign in with your account.',
      );
      return false;
    } catch (e) {
      state = AuthState(
        status: AuthStatus.unauthenticated,
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }

  Future<bool> updateProfile({
    String? fullName,
    String? phoneNumber,
    String? bloodGroup,
    String? allergies,
    String? medicalConditions,
    String? emergencyContactName,
    String? emergencyContactPhone,
  }) async {
    try {
      final resp = await _apiClient.dio.put(
        ApiEndpoints.usersProfile,
        data: {
          if (fullName != null) 'fullName': fullName.trim(),
          if (phoneNumber != null) 'phoneNumber': phoneNumber.trim(),
          if (bloodGroup != null) 'bloodGroup': bloodGroup.trim(),
          if (allergies != null) 'allergies': allergies.trim(),
          if (medicalConditions != null)
            'medicalConditions': medicalConditions.trim(),
          if (emergencyContactName != null)
            'emergencyContactName': emergencyContactName.trim(),
          if (emergencyContactPhone != null)
            'emergencyContactPhone': emergencyContactPhone.trim(),
        },
      );
      if (resp.statusCode == 200 && resp.data is Map) {
        final updatedUser = UserModel.fromJson(
          Map<String, dynamic>.from(resp.data),
        );
        state = state.copyWith(user: updatedUser, errorMessage: null);
        return true;
      }
      return false;
    } catch (e) {
      state = state.copyWith(errorMessage: ApiClient.formatError(e));
      return false;
    }
  }

  Future<void> logout() async {
    await _localStore.clearAll();
    state = const AuthState(status: AuthStatus.unauthenticated);
  }
}

final authNotifierProvider = StateNotifierProvider<AuthNotifier, AuthState>((
  ref,
) {
  final client = ref.watch(apiClientProvider);
  final store = ref.watch(localStoreProvider);
  return AuthNotifier(client, store);
});
