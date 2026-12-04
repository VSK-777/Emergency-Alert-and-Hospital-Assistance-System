import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../models/notification_model.dart';
import 'auth_provider.dart';

class NotificationState {
  final bool isLoading;
  final List<NotificationModel> notifications;
  final int unreadCount;
  final String? errorMessage;

  NotificationState({
    this.isLoading = false,
    this.notifications = const [],
    this.unreadCount = 0,
    this.errorMessage,
  });

  NotificationState copyWith({
    bool? isLoading,
    List<NotificationModel>? notifications,
    int? unreadCount,
    String? errorMessage,
  }) {
    return NotificationState(
      isLoading: isLoading ?? this.isLoading,
      notifications: notifications ?? this.notifications,
      unreadCount: unreadCount ?? this.unreadCount,
      errorMessage: errorMessage,
    );
  }
}

class NotificationNotifier extends StateNotifier<NotificationState> {
  final ApiClient apiClient;

  NotificationNotifier({required this.apiClient}) : super(NotificationState());

  Future<void> loadIncidentNotifications(String incidentId) async {
    if (incidentId.isEmpty) return;
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final response = await apiClient.dio.get(
        ApiEndpoints.notificationsByIncident(incidentId),
      );
      if (response.statusCode == 200 && response.data is List) {
        final list = (response.data as List)
            .map((e) => NotificationModel.fromJson(e))
            .toList();
        list.sort((a, b) => b.timestamp.compareTo(a.timestamp));
        state = state.copyWith(
          isLoading: false,
          notifications: list,
          unreadCount: list.where((n) => !n.isRead).length,
          errorMessage: null,
        );
        return;
      }
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Unable to fetch incident notifications.',
      );
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Notifications require an active online connection.',
      );
    }
  }

  void addNotification(NotificationModel notif) {
    final updated = [notif, ...state.notifications];
    state = state.copyWith(
      notifications: updated,
      unreadCount: updated.where((n) => !n.isRead).length,
    );
  }

  void markAsRead(String id) {
    final updated = state.notifications.map((n) {
      if (n.id == id) {
        return n.copyWith(isRead: true);
      }
      return n;
    }).toList();

    state = state.copyWith(
      notifications: updated,
      unreadCount: updated.where((n) => !n.isRead).length,
    );
  }

  void markAllAsRead() {
    final updated = state.notifications
        .map((n) => n.copyWith(isRead: true))
        .toList();
    state = state.copyWith(notifications: updated, unreadCount: 0);
  }
}

final notificationNotifierProvider =
    StateNotifierProvider<NotificationNotifier, NotificationState>((ref) {
      final apiClient = ref.watch(apiClientProvider);
      return NotificationNotifier(apiClient: apiClient);
    });
