import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Secure token-only storage for online JWT session persistence.
/// Application profiles, incidents, hospitals, and medical records are NEVER
/// stored offline in SQLite or SharedPreferences — Neon PostgreSQL via the
/// Spring Boot REST API is the single source of truth.
class LocalStore {
  static const _keyAuthToken = 'auth_jwt_token';

  final FlutterSecureStorage _secureStorage;

  LocalStore({FlutterSecureStorage? secureStorage})
    : _secureStorage =
          secureStorage ??
          const FlutterSecureStorage(
            aOptions: AndroidOptions(encryptedSharedPreferences: true),
          );

  Future<void> saveToken(String token) async {
    await _secureStorage.write(key: _keyAuthToken, value: token);
  }

  Future<String?> getToken() async {
    try {
      return await _secureStorage.read(key: _keyAuthToken);
    } catch (_) {
      return null;
    }
  }

  Future<void> clearToken() async {
    try {
      await _secureStorage.delete(key: _keyAuthToken);
    } catch (_) {}
  }

  Future<void> clearAll() async {
    try {
      await _secureStorage.deleteAll();
    } catch (_) {}
  }
}
