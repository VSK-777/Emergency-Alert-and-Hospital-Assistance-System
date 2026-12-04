import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/api_endpoints.dart';
import '../core/network/api_client.dart';
import '../models/medical_expense_model.dart';
import 'auth_provider.dart';

class ExpenseState {
  final bool isLoading;
  final List<MedicalExpenseModel> expenses;
  final double totalExpenditure;
  final String? errorMessage;

  ExpenseState({
    this.isLoading = false,
    this.expenses = const [],
    this.totalExpenditure = 0.0,
    this.errorMessage,
  });

  ExpenseState copyWith({
    bool? isLoading,
    List<MedicalExpenseModel>? expenses,
    double? totalExpenditure,
    String? errorMessage,
  }) {
    return ExpenseState(
      isLoading: isLoading ?? this.isLoading,
      expenses: expenses ?? this.expenses,
      totalExpenditure: totalExpenditure ?? this.totalExpenditure,
      errorMessage: errorMessage,
    );
  }
}

class ExpenseNotifier extends StateNotifier<ExpenseState> {
  final ApiClient apiClient;

  ExpenseNotifier({required this.apiClient})
    : super(ExpenseState(isLoading: true)) {
    loadExpenses();
  }

  Future<void> loadExpenses() async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final response = await apiClient.dio.get(ApiEndpoints.myExpenses);
      if (response.statusCode == 200 && response.data is List) {
        final list = (response.data as List)
            .map((e) => MedicalExpenseModel.fromJson(e))
            .toList();
        final double sum = list.fold(0.0, (acc, item) => acc + item.amount);
        state = state.copyWith(
          expenses: list,
          totalExpenditure: sum,
          isLoading: false,
          errorMessage: null,
        );
        return;
      }
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Unexpected server response loading expenses.',
      );
    } catch (e) {
      final msg = e is DioException && e.message != null
          ? e.message!
          : 'Unable to load expenses. Active internet connection required.';
      state = state.copyWith(isLoading: false, errorMessage: msg);
    }
  }

  Future<bool> addExpense({
    required String category,
    required String description,
    required double amount,
    String? incidentId,
  }) async {
    state = state.copyWith(errorMessage: null);
    try {
      final payload = {
        'category': category,
        'description': description,
        'amount': amount,
        if (incidentId != null && incidentId.isNotEmpty)
          'incidentId': incidentId,
      };
      final response = await apiClient.dio.post(
        ApiEndpoints.expenses,
        data: payload,
      );
      if (response.statusCode == 201 || response.statusCode == 200) {
        await loadExpenses();
        return true;
      }
      state = state.copyWith(
        errorMessage: 'Server rejected expense submission.',
      );
      return false;
    } catch (e) {
      final msg = e is DioException && e.message != null
          ? e.message!
          : 'Failed to save medical expense online.';
      state = state.copyWith(errorMessage: msg);
      return false;
    }
  }
}

final expenseNotifierProvider =
    StateNotifierProvider<ExpenseNotifier, ExpenseState>((ref) {
      final apiClient = ref.watch(apiClientProvider);
      return ExpenseNotifier(apiClient: apiClient);
    });
