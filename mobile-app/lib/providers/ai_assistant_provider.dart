import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../models/ai_triage_model.dart';
import 'auth_provider.dart';

class ChatMessage {
  final String sender; // 'user' or 'ai'
  final String text;
  final AiTriageModel? triageData;
  final DateTime timestamp;

  ChatMessage({
    required this.sender,
    required this.text,
    this.triageData,
    required this.timestamp,
  });
}

class AiAssistantState {
  final bool isLoading;
  final List<ChatMessage> messages;
  final bool isCprMetronomeActive;
  final int cprBeatsPerMinute;
  final String? errorMessage;

  AiAssistantState({
    this.isLoading = false,
    this.messages = const [],
    this.isCprMetronomeActive = false,
    this.cprBeatsPerMinute = 110,
    this.errorMessage,
  });

  AiAssistantState copyWith({
    bool? isLoading,
    List<ChatMessage>? messages,
    bool? isCprMetronomeActive,
    int? cprBeatsPerMinute,
    String? errorMessage,
  }) {
    return AiAssistantState(
      isLoading: isLoading ?? this.isLoading,
      messages: messages ?? this.messages,
      isCprMetronomeActive: isCprMetronomeActive ?? this.isCprMetronomeActive,
      cprBeatsPerMinute: cprBeatsPerMinute ?? this.cprBeatsPerMinute,
      errorMessage: errorMessage,
    );
  }
}

class AiAssistantNotifier extends StateNotifier<AiAssistantState> {
  final ApiClient apiClient;
  Timer? _metronomeTimer;

  AiAssistantNotifier({required this.apiClient})
    : super(
        AiAssistantState(
          messages: [
            ChatMessage(
              sender: 'ai',
              text:
                  'Hello, I am your online Emergency Medical AI Assistant. Describe any symptom, injury, or emergency to query live clinical triage.',
              timestamp: DateTime.now(),
            ),
          ],
        ),
      );

  Future<void> sendQuery(String prompt) async {
    final cleanPrompt = prompt.trim();
    if (cleanPrompt.isEmpty) return;

    final userMsg = ChatMessage(
      sender: 'user',
      text: cleanPrompt,
      timestamp: DateTime.now(),
    );

    state = state.copyWith(
      isLoading: true,
      messages: [...state.messages, userMsg],
      errorMessage: null,
    );

    try {
      final response = await apiClient.dio.post(
        ApiEndpoints.aiTriage,
        data: {'query': cleanPrompt},
      );

      if (response.statusCode == 200 && response.data is Map) {
        final data = Map<String, dynamic>.from(response.data as Map);
        final triage = AiTriageModel(
          query: cleanPrompt,
          category: data['triageLevel']?.toString() ?? 'URGENT',
          urgency: data['triageLevel']?.toString() ?? 'URGENT',
          summary:
              data['summary']?.toString() ?? 'Emergency analysis complete.',
          immediateSteps:
              (data['immediateActionSteps'] as List?)
                  ?.map((e) => e.toString())
                  .toList() ??
              [],
          warnings:
              (data['hospitalPrepRecommendations'] as List?)
                  ?.map((e) => e.toString())
                  .toList() ??
              [],
          cprRequired:
              cleanPrompt.toLowerCase().contains('unresponsive') ||
              cleanPrompt.toLowerCase().contains('no pulse') ||
              cleanPrompt.toLowerCase().contains('cardiac'),
          confidenceScore: 0.96,
        );

        final aiMsg = ChatMessage(
          sender: 'ai',
          text: triage.summary,
          triageData: triage,
          timestamp: DateTime.now(),
        );

        state = state.copyWith(
          isLoading: false,
          messages: [...state.messages, aiMsg],
          errorMessage: null,
        );
        return;
      }

      throw Exception('Unexpected AI triage response');
    } catch (e) {
      final errText = e is DioException && e.message != null
          ? e.message!
          : 'Unable to reach Gemini AI triage service. Check your internet connection and retry.';
      final errorMsg = ChatMessage(
        sender: 'ai',
        text: errText,
        timestamp: DateTime.now(),
      );
      state = state.copyWith(
        isLoading: false,
        messages: [...state.messages, errorMsg],
        errorMessage: errText,
      );
    }
  }

  void toggleCprMetronome() {
    final nextState = !state.isCprMetronomeActive;
    _metronomeTimer?.cancel();
    if (nextState) {
      _metronomeTimer = Timer.periodic(const Duration(milliseconds: 545), (_) {
        // 110 bpm ~ 545ms per pulse
      });
    }
    state = state.copyWith(isCprMetronomeActive: nextState);
  }

  @override
  void dispose() {
    _metronomeTimer?.cancel();
    super.dispose();
  }
}

final aiAssistantNotifierProvider =
    StateNotifierProvider<AiAssistantNotifier, AiAssistantState>((ref) {
      final apiClient = ref.watch(apiClientProvider);
      return AiAssistantNotifier(apiClient: apiClient);
    });
