import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Launches Android system intents for emergency phone calls and
/// OpenStreetMap navigation without adding third-party pub dependencies.
class ExternalLauncherService {
  ExternalLauncherService._();

  static const MethodChannel _channel = MethodChannel(
    'net.vvit.csp.emergency/launcher',
  );

  /// Launches the device dialer pre-filled with [phoneNumber].
  static Future<bool> dialPhone(String phoneNumber) async {
    final cleaned = phoneNumber.replaceAll(RegExp(r'[^0-9+#*]'), '');
    if (cleaned.isEmpty || defaultTargetPlatform != TargetPlatform.android) {
      return false;
    }
    try {
      final result = await _channel.invokeMethod<bool>('dialPhone', {
        'phone': cleaned,
      });
      return result == true;
    } catch (_) {
      return false;
    }
  }

  /// Opens an external browser / map app pointing to OpenStreetMap directions
  /// or pinned hospital/incident coordinates.
  static Future<bool> openOpenStreetMapDirections({
    required double targetLat,
    required double targetLng,
    double? originLat,
    double? originLng,
  }) async {
    if (defaultTargetPlatform != TargetPlatform.android) {
      return false;
    }
    final String url;
    if (originLat != null && originLng != null) {
      url =
          'https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=$originLat%2C$originLng%3B$targetLat%2C$targetLng';
    } else {
      url =
          'https://www.openstreetmap.org/?mlat=$targetLat&mlon=$targetLng#map=16/$targetLat/$targetLng';
    }
    return openUrl(url);
  }

  static Future<bool> openUrl(String url) async {
    if (url.trim().isEmpty || defaultTargetPlatform != TargetPlatform.android) {
      return false;
    }
    try {
      final result = await _channel.invokeMethod<bool>('openUrl', {
        'url': url.trim(),
      });
      return result == true;
    } catch (_) {
      return false;
    }
  }
}
