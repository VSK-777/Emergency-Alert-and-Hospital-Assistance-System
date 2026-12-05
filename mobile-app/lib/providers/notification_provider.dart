import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../models/notification_model.dart';
import 'auth_provider.dart';

class NotificationState {
  final List<NotificationModel> notifications;
  final int unreadCount;
  final bool isLoading;
  final String? errorMessage;

  const NotificationState({
    this.notifications = const [],
    this.unreadCount = 0,
    this.isLoading = false,
    this.errorMessage,
  });

  NotificationState copyWith({
    List<NotificationModel>? notifications,
    int? unreadCount,
    bool? isLoading,
    String? errorMessage,
  }) {
    return NotificationState(
      notifications: notifications ?? this.notifications,
      unreadCount: unreadCount ?? this.unreadCount,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: errorMessage,
    );
  }
}

class NotificationNotifier extends StateNotifier<NotificationState> {
  final ApiClient _apiClient;

  NotificationNotifier(this._apiClient) : super(const NotificationState());

  Future<void> loadForIncident(String incidentId) async {
    if (incidentId.isEmpty) return;
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final resp = await _apiClient.dio.get(
        ApiEndpoints.notificationsByIncident(incidentId),
      );
      if (resp.data is List) {
        final serverItems = (resp.data as List)
            .map(
              (json) => NotificationModel.fromJson(
                Map<String, dynamic>.from(json),
              ),
            )
            .toList();

        // Preserve any unread/read local toggles for already seen notifications
        final existingById = {
          for (final item in state.notifications) item.id: item,
        };
        final merged = serverItems.map((item) {
          final existing = existingById[item.id];
          if (existing != null && existing.isRead) {
            return item.copyWith(isRead: true);
          }
          return item;
        }).toList();

        state = NotificationState(
          notifications: merged,
          unreadCount: merged.where((n) => !n.isRead).length,
          isLoading: false,
        );
      } else {
        state = state.copyWith(isLoading: false);
      }
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: ApiClient.formatError(e),
      );
    }
  }

  void addNotification(NotificationModel notification) {
    if (state.notifications.any((n) => n.id == notification.id)) return;
    final list = [notification, ...state.notifications];
    state = state.copyWith(
      notifications: list,
      unreadCount: list.where((n) => !n.isRead).length,
    );
  }

  void markAsRead(String id) {
    final list = state.notifications.map((n) {
      return n.id == id ? n.copyWith(isRead: true) : n;
    }).toList();
    state = state.copyWith(
      notifications: list,
      unreadCount: list.where((n) => !n.isRead).length,
    );
  }

  void markAllAsRead() {
    final list = state.notifications
        .map((n) => n.copyWith(isRead: true))
        .toList();
    state = state.copyWith(notifications: list, unreadCount: 0);
  }
}

final notificationNotifierProvider =
    StateNotifierProvider<NotificationNotifier, NotificationState>((ref) {
      final apiClient = ref.watch(apiClientProvider);
      return NotificationNotifier(apiClient);
    });
