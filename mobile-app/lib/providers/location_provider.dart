import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import '../core/constants/vvit_constants.dart';

bool get _isFlutterTest => Platform.environment.containsKey('FLUTTER_TEST');

class LocationState {
  final double latitude;
  final double longitude;
  final double? accuracyMeters;
  final bool isGpsLive;
  final bool permissionDenied;
  final bool serviceDisabled;
  final bool isLoading;
  final String? statusMessage;

  const LocationState({
    this.latitude = VvitConstants.campusLatitude,
    this.longitude = VvitConstants.campusLongitude,
    this.accuracyMeters,
    this.isGpsLive = false,
    this.permissionDenied = false,
    this.serviceDisabled = false,
    this.isLoading = false,
    this.statusMessage,
  });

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

/// Manages real-time device GPS coordinates without storing fake local history.
class LocationNotifier extends StateNotifier<LocationState> {
  LocationNotifier() : super(const LocationState()) {
    if (!_isFlutterTest) {
      refreshLocation();
    }
  }

  Future<void> refreshLocation() async {
    if (state.isLoading) return;
    state = state.copyWith(isLoading: true, statusMessage: null);

    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        state = state.copyWith(
          isLoading: false,
          isGpsLive: false,
          serviceDisabled: true,
          statusMessage:
              'Device GPS is disabled. Map centered on ${VvitConstants.campusShortName}.',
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
          isGpsLive: false,
          permissionDenied: true,
          statusMessage:
              'Location permission denied. Enable GPS for accurate SOS dispatch.',
        );
        return;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 8),
        ),
      );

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
      state = state.copyWith(
        isLoading: false,
        isGpsLive: false,
        statusMessage:
            'GPS fix timed out. Showing ${VvitConstants.campusShortName} anchor until signal locks.',
      );
    }
  }
}

final locationNotifierProvider =
    StateNotifierProvider<LocationNotifier, LocationState>((ref) {
      return LocationNotifier();
    });
