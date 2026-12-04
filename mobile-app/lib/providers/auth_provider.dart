import 'dart:async';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../core/storage/local_store.dart';
import '../models/user_model.dart';
import 'connectivity_provider.dart';

final localStoreProvider = Provider<LocalStore>((ref) => LocalStore());

final apiClientProvider = Provider<ApiClient>((ref) {
  final localStore = ref.watch(localStoreProvider);
  return ApiClient(localStore: localStore);
});

class AuthState {
  final bool isLoading;
  final bool isAuthenticated;
  final UserModel? user;
  final String? errorMessage;

  AuthState({
    this.isLoading = false,
    this.isAuthenticated = false,
    this.user,
    this.errorMessage,
  });

  AuthState copyWith({
    bool? isLoading,
    bool? isAuthenticated,
    UserModel? user,
    String? errorMessage,
  }) {
    return AuthState(
      isLoading: isLoading ?? this.isLoading,
      isAuthenticated: isAuthenticated ?? this.isAuthenticated,
      user: user ?? this.user,
      errorMessage: errorMessage,
    );
  }
}

class AuthNotifier extends StateNotifier<AuthState> {
  final ApiClient apiClient;
  final LocalStore localStore;

  AuthNotifier({required this.apiClient, required this.localStore})
    : super(AuthState(isLoading: true)) {
    bool inTest = false;
    if (!kIsWeb) {
      try {
        inTest = Platform.environment.containsKey('FLUTTER_TEST');
      } catch (_) {}
    }
    if (!inTest) {
      unawaited(apiClient.warmUpBackend());
    }
    checkInitialAuth();
  }

  void clearError() {
    if (state.errorMessage != null) {
      state = state.copyWith(errorMessage: null);
    }
  }

  String _formatDioError(Object e, String fallback) {
    return ApiClient.formatError(e, fallback);
  }

  Future<void> checkInitialAuth() async {
    final token = await localStore.getToken();
    if (token == null || token.isEmpty) {
      state = AuthState(isAuthenticated: false, isLoading: false);
      return;
    }

    final online = await isDeviceOnline();
    if (!online) {
      state = AuthState(
        isAuthenticated: false,
        isLoading: false,
        errorMessage: 'Internet connection required to verify your session.',
      );
      return;
    }

    try {
      final response = await apiClient.dio.get(ApiEndpoints.authMe);
      if (response.statusCode == 200 && response.data is Map) {
        final user = UserModel.fromJson(
          Map<String, dynamic>.from(response.data as Map),
        );
        await localStore.saveUserProfile(user.toJson());
        state = AuthState(isAuthenticated: true, user: user, isLoading: false);
        return;
      }
    } catch (e) {
      if (e is DioException && e.response?.statusCode == 401) {
        await localStore.clearToken();
      }
    }

    state = AuthState(
      isAuthenticated: false,
      isLoading: false,
      errorMessage: 'Session expired or server unreachable. Please sign in online.',
    );
  }

  Future<bool> login(String email, String password) async {
    if (!await isDeviceOnline()) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Active internet connection required to sign in.',
      );
      return false;
    }

    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final response = await apiClient.dio.post(
        ApiEndpoints.authLogin,
        data: {'email': email.trim(), 'password': password},
      );

      if (response.statusCode == 200 && response.data is Map) {
        final data = Map<String, dynamic>.from(response.data as Map);
        final token = data['token']?.toString() ?? '';
        var user = UserModel(
          id: (data['id'] as num?)?.toInt() ?? 0,
          email: data['email']?.toString() ?? email.trim(),
          fullName: data['fullName']?.toString() ?? '',
          phoneNumber: data['phoneNumber']?.toString() ?? '',
          role: data['role']?.toString() ?? 'CITIZEN',
          bloodGroup: data['bloodGroup']?.toString(),
          allergies: data['allergies']?.toString(),
          medicalConditions: data['medicalConditions']?.toString(),
        );

        await localStore.saveToken(token);
        try {
          final meResp = await apiClient.dio.get(ApiEndpoints.authMe);
          if (meResp.statusCode == 200 && meResp.data is Map) {
            user = UserModel.fromJson(
              Map<String, dynamic>.from(meResp.data as Map),
            );
          }
        } catch (_) {}

        await localStore.saveUserProfile(user.toJson());
        state = AuthState(isAuthenticated: true, user: user, isLoading: false);
        return true;
      }
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: _formatDioError(
          e,
          'Login failed. Please check credentials and internet connectivity.',
        ),
      );
    }
    return false;
  }

  Future<bool> register(Map<String, dynamic> regData) async {
    if (!await isDeviceOnline()) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Active internet connection required to register.',
      );
      return false;
    }

    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final response = await apiClient.dio.post(
        ApiEndpoints.authRegister,
        data: regData,
      );

      if (response.statusCode == 201 && response.data is Map) {
        final data = Map<String, dynamic>.from(response.data as Map);
        final token = data['token']?.toString() ?? '';
        final user = UserModel(
          id: (data['id'] as num?)?.toInt() ?? 0,
          email: data['email']?.toString() ?? regData['email']?.toString() ?? '',
          fullName: data['fullName']?.toString() ?? regData['fullName']?.toString() ?? '',
          phoneNumber: data['phoneNumber']?.toString() ?? regData['phoneNumber']?.toString() ?? '',
          role: data['role']?.toString() ?? 'CITIZEN',
          bloodGroup: regData['bloodGroup']?.toString(),
          allergies: regData['allergies']?.toString(),
          medicalConditions: regData['medicalConditions']?.toString(),
          organization: regData['organization']?.toString(),
        );

        await localStore.saveToken(token);
        await localStore.saveUserProfile(user.toJson());

        state = AuthState(isAuthenticated: true, user: user, isLoading: false);
        return true;
      }
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: _formatDioError(e, 'Registration failed. Please try again.'),
      );
    }
    return false;
  }

  Future<bool> updateProfile(UserModel updatedUser) async {
    try {
      final response = await apiClient.dio.put(
        ApiEndpoints.usersProfile,
        data: {
          'fullName': updatedUser.fullName,
          'phoneNumber': updatedUser.phoneNumber,
          'bloodGroup': updatedUser.bloodGroup,
          'allergies': updatedUser.allergies,
          'medicalConditions': updatedUser.medicalConditions,
        },
      );
      if (response.statusCode == 200) {
        final saved = response.data is Map
            ? UserModel.fromJson(Map<String, dynamic>.from(response.data as Map))
            : updatedUser;
        await localStore.saveUserProfile(saved.toJson());
        state = state.copyWith(user: saved);
        return true;
      }
    } catch (e) {
      state = state.copyWith(
        errorMessage: _formatDioError(e, 'Failed to save profile online.'),
      );
    }
    return false;
  }

  Future<void> logout() async {
    await localStore.clearToken();
    state = AuthState(isAuthenticated: false, user: null);
  }
}

final authNotifierProvider = StateNotifierProvider<AuthNotifier, AuthState>((
  ref,
) {
  final apiClient = ref.watch(apiClientProvider);
  final localStore = ref.watch(localStoreProvider);
  return AuthNotifier(apiClient: apiClient, localStore: localStore);
});
