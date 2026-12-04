import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/constants/vvit_constants.dart';
import '../models/hospital_model.dart';
import 'auth_provider.dart';

final hospitalsProvider = FutureProvider<List<HospitalModel>>((ref) async {
  final apiClient = ref.watch(apiClientProvider);
  final localStore = ref.watch(localStoreProvider);
  final lastLoc = await localStore.getLastKnownLocation();
  final lat = (lastLoc['lat'] as num?)?.toDouble() ?? VvitConstants.campusLatitude;
  final lng = (lastLoc['lng'] as num?)?.toDouble() ?? VvitConstants.campusLongitude;

  final response = await apiClient.dio.get(
    ApiEndpoints.hospitals,
    queryParameters: {'latitude': lat, 'longitude': lng},
  );

  if (response.statusCode == 200 && response.data is List) {
    return (response.data as List)
        .map((e) => HospitalModel.fromJson(e))
        .toList();
  }
  throw Exception('Unable to load hospitals from server.');
});
