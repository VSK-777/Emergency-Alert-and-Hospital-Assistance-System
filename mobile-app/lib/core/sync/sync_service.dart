import '../network/api_client.dart';
import '../storage/local_store.dart';
import '../../providers/connectivity_provider.dart';

class SyncService {
  final ApiClient apiClient;
  final LocalStore localStore;

  SyncService({required this.apiClient, required this.localStore});

  Future<bool> isOnline() => isDeviceOnline();
}
