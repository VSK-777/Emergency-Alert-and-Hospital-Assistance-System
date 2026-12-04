class AiTriageModel {
  final String query;
  final String category;
  final String urgency; // CRITICAL, URGENT, STABLE
  final String summary;
  final List<String> immediateSteps;
  final List<String> warnings;
  final bool cprRequired;
  final double confidenceScore;

  AiTriageModel({
    required this.query,
    required this.category,
    required this.urgency,
    required this.summary,
    required this.immediateSteps,
    this.warnings = const [],
    this.cprRequired = false,
    this.confidenceScore = 0.95,
  });

  factory AiTriageModel.fromJson(
    Map<String, dynamic> json, {
    String query = '',
  }) {
    return AiTriageModel(
      query: query.isNotEmpty ? query : (json['query'] ?? ''),
      category:
          json['category'] ?? json['detectedEmergency'] ?? 'Medical Emergency',
      urgency: json['urgency'] ?? json['severity'] ?? 'URGENT',
      summary:
          json['summary'] ??
          json['triageSummary'] ??
          'Clinical triage response received.',
      immediateSteps:
          (json['immediateSteps'] as List?)
              ?.map((e) => e.toString())
              .toList() ??
          (json['steps'] as List?)?.map((e) => e.toString()).toList() ??
          [],
      warnings:
          (json['warnings'] as List?)?.map((e) => e.toString()).toList() ?? [],
      cprRequired: json['cprRequired'] ?? false,
      confidenceScore: (json['confidenceScore'] as num?)?.toDouble() ?? 0.90,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'query': query,
      'category': category,
      'urgency': urgency,
      'summary': summary,
      'immediateSteps': immediateSteps,
      'warnings': warnings,
      'cprRequired': cprRequired,
      'confidenceScore': confidenceScore,
    };
  }
}
