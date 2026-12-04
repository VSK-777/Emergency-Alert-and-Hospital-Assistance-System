import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../constants/vvit_constants.dart';

class LocalStore {
  static const String _keyToken = 'auth_jwt_token';
  static const String _keyUser = 'session_user_profile';
  static const String _keyLastLocation = 'last_known_location';

  final FlutterSecureStorage _secureStorage = const FlutterSecureStorage();

  // Auth Token
  Future<void> saveToken(String token) async {
    try {
      await _secureStorage.write(key: _keyToken, value: token);
    } catch (_) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_keyToken, token);
    }
  }

  Future<String?> getToken() async {
    try {
      final token = await _secureStorage.read(key: _keyToken);
      if (token != null && token.isNotEmpty) return token;
    } catch (_) {}
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_keyToken);
  }

  Future<void> clearToken() async {
    try {
      await _secureStorage.delete(key: _keyToken);
    } catch (_) {}
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_keyToken);
    await prefs.remove(_keyUser);
  }

  // Verified User Session Profile
  Future<void> saveUserProfile(Map<String, dynamic> userMap) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_keyUser, jsonEncode(userMap));
  }

  Future<Map<String, dynamic>?> getUserProfile() async {
    final prefs = await SharedPreferences.getInstance();
    final data = prefs.getString(_keyUser);
    if (data == null) return null;
    try {
      return jsonDecode(data) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  // Last Known Location (defaults to VVIT Nambur Campus anchor when GPS unavailable)
  Future<void> saveLastKnownLocation(double lat, double lng) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _keyLastLocation,
      jsonEncode({
        'lat': lat,
        'lng': lng,
        'timestamp': DateTime.now().toIso8601String(),
      }),
    );
  }

  Future<Map<String, dynamic>> getLastKnownLocation() async {
    final prefs = await SharedPreferences.getInstance();
    final data = prefs.getString(_keyLastLocation);
    if (data != null) {
      try {
        return jsonDecode(data) as Map<String, dynamic>;
      } catch (_) {}
    }
    return {
      'lat': VvitConstants.campusLatitude,
      'lng': VvitConstants.campusLongitude,
      'timestamp': DateTime.now().toIso8601String(),
    };
  }
}
