import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');
const _kLastLatKey = 'last_live_gps_lat_v1';
const _kLastLngKey = 'last_live_gps_lng_v1';
const _kLastAccKey = 'last_live_gps_acc_v1';

class LocationState {
  final double? latitude;
  final double? longitude;
  final double? accuracyMeters;
  final bool isGpsLive;
  final bool permissionDenied;
  final bool serviceDisabled;
  final bool isLoading;
  final String? statusMessage;

  const LocationState({
    this.latitude,
    this.longitude,
    this.accuracyMeters,
    this.isGpsLive = false,
    this.permissionDenied = false,
    this.serviceDisabled = false,
    this.isLoading = false,
    this.statusMessage,
  });

  bool get hasFix =>
      latitude != null &&
      longitude != null &&
      !latitude!.isNaN &&
      !longitude!.isNaN;

  LocationState copyWith({
    double? latitude,
    double? longitude,
    double? accuracyMeters,
    bool? isGpsLive,
    bool? permissionDenied,
    bool? serviceDisabled,
    bool? isLoading,
    String? statusMessage,
  }) {
    return LocationState(
      latitude: latitude ?? this.latitude,
      longitude: longitude ?? this.longitude,
      accuracyMeters: accuracyMeters ?? this.accuracyMeters,
      isGpsLive: isGpsLive ?? this.isGpsLive,
      permissionDenied: permissionDenied ?? this.permissionDenied,
      serviceDisabled: serviceDisabled ?? this.serviceDisabled,
      isLoading: isLoading ?? this.isLoading,
      statusMessage: statusMessage,
    );
  }
}

/// Manages real-time device GPS coordinates with offline last-fix persistence.
class LocationNotifier extends StateNotifier<LocationState> {
  LocationNotifier() : super(const LocationState()) {
    if (!_isFlutterTest) {
      _restoreAndRefresh();
    }
  }

  Future<void> _restoreAndRefresh() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final lat = prefs.getDouble(_kLastLatKey);
      final lng = prefs.getDouble(_kLastLngKey);
      final acc = prefs.getDouble(_kLastAccKey);
      if (lat != null && lng != null && !state.isGpsLive) {
        state = state.copyWith(
          latitude: lat,
          longitude: lng,
          accuracyMeters: acc,
          isGpsLive: false,
        );
      }
    } catch (_) {}
    await refreshLocation();
  }

  Future<void> _saveGps(double lat, double lng, double? acc) async {
    if (_isFlutterTest) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setDouble(_kLastLatKey, lat);
      await prefs.setDouble(_kLastLngKey, lng);
      if (acc != null) await prefs.setDouble(_kLastAccKey, acc);
    } catch (_) {}
  }

  Future<LocationState> resolveBestGps() async {
    await refreshLocation();
    return state;
  }

  Future<void> refreshLocation() async {
    if (state.isLoading) return;
    state = state.copyWith(isLoading: true, statusMessage: null);

    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        final lastKnown = await Geolocator.getLastKnownPosition();
        if (lastKnown != null) {
          state = state.copyWith(
            latitude: lastKnown.latitude,
            longitude: lastKnown.longitude,
            accuracyMeters: lastKnown.accuracy,
            isGpsLive: true,
            serviceDisabled: true,
            isLoading: false,
            statusMessage: 'Using last known device GPS fix (GPS radio off).',
          );
          return;
        }
        state = state.copyWith(
          isLoading: false,
          serviceDisabled: true,
          statusMessage: state.isGpsLive
              ? 'GPS radio disabled. Retaining last locked position.'
              : 'Device GPS disabled. Enable GPS for exact coordinates.',
        );
        return;
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }

      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        state = state.copyWith(
          isLoading: false,
          permissionDenied: true,
          statusMessage:
              'Location permission denied. Enable GPS for accurate SOS dispatch.',
        );
        return;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 6),
        ),
      );

      await _saveGps(pos.latitude, pos.longitude, pos.accuracy);
      state = LocationState(
        latitude: pos.latitude,
        longitude: pos.longitude,
        accuracyMeters: pos.accuracy,
        isGpsLive: true,
        permissionDenied: false,
        serviceDisabled: false,
        isLoading: false,
        statusMessage: null,
      );
    } catch (_) {
      try {
        final lastKnown = await Geolocator.getLastKnownPosition();
        if (lastKnown != null) {
          await _saveGps(
            lastKnown.latitude,
            lastKnown.longitude,
            lastKnown.accuracy,
          );
          state = state.copyWith(
            latitude: lastKnown.latitude,
            longitude: lastKnown.longitude,
            accuracyMeters: lastKnown.accuracy,
            isGpsLive: true,
            isLoading: false,
            statusMessage: null,
          );
          return;
        }
      } catch (_) {}

      state = state.copyWith(
        isLoading: false,
        statusMessage: state.hasFix
            ? 'GPS refresh timed out. Retaining last verified device GPS.'
            : 'GPS signal unavailable. Enable location access for live coordinates.',
      );
    }
  }
}

final locationNotifierProvider =
    StateNotifierProvider<LocationNotifier, LocationState>((ref) {
      return LocationNotifier();
    });
