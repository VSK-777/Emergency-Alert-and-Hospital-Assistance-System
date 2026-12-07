import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../models/hospital_model.dart';
import 'auth_provider.dart';
import 'location_provider.dart';

/// Fetches live verified partner hospitals from Spring Boot + Neon PostgreSQL,
/// sorted by distance from the user's current live GPS coordinates when available.
final hospitalsProvider = FutureProvider<List<HospitalModel>>((ref) async {
  final apiClient = ref.watch(apiClientProvider);
  final loc = ref.watch(locationNotifierProvider);

  final resp = await apiClient.dio.get(
    ApiEndpoints.hospitals,
    queryParameters: loc.hasFix
        ? {'latitude': loc.latitude, 'longitude': loc.longitude}
        : null,
  );

  final list = resp.data is List ? resp.data as List : const [];
  return list
      .map((item) => HospitalModel.fromJson(Map<String, dynamic>.from(item)))
      .toList();
});
