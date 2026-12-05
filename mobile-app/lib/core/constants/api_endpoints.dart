class ApiEndpoints {
  // Live Cloud Production Backend on Render (backed by Neon PostgreSQL)
  static const String liveBackendUrl =
      'https://emergency-alert-and-hospital-assistance.onrender.com/api/v1';

  // Configurable base URL with live cloud production default
  static String get baseUrl {
    const envUrl = String.fromEnvironment('BACKEND_URL');
    if (envUrl.isNotEmpty) return envUrl;
    return liveBackendUrl;
  }

  // Authentication & User Profile
  static String get authLogin => '$baseUrl/auth/login';
  static String get authRegister => '$baseUrl/auth/register';
  static String get authMe => '$baseUrl/auth/me';
  static String get usersProfile => '$baseUrl/users/profile';

  // Emergencies
  static String get emergencies => '$baseUrl/emergencies';
  static String get activeEmergencies => '$baseUrl/emergencies/active';
  static String get allEmergencies => '$baseUrl/emergencies/all';
  static String get emergencyStream => '$baseUrl/emergencies/stream';
  static String get emergenciesStreamTicket =>
      '$baseUrl/emergencies/stream-ticket';
  static String emergencyById(String id) => '$baseUrl/emergencies/$id';
  static String emergencyStatus(String id) => '$baseUrl/emergencies/$id/status';
  static String emergencyCancel(String id) => '$baseUrl/emergencies/$id/cancel';

  // Hospitals
  static String get hospitals => '$baseUrl/hospitals';
  static String get hospitalsMy => '$baseUrl/hospitals/my';
  static String hospitalNearby(
    double lat,
    double lng, {
    double radiusKm = 25.0,
  }) => '$baseUrl/hospitals/nearby?lat=$lat&lng=$lng&radiusKm=$radiusKm';
  static String hospitalById(int id) => '$baseUrl/hospitals/$id';
  static String hospitalEmergencies(int id) =>
      '$baseUrl/hospitals/$id/emergencies';
  static String hospitalAcknowledge(int id, String incidentId) =>
      '$baseUrl/hospitals/$id/emergencies/$incidentId/acknowledge';
  static String hospitalPreparation(int id, String incidentId) =>
      '$baseUrl/hospitals/$id/emergencies/$incidentId/preparation';

  // Ambulances
  static String get ambulances => '$baseUrl/ambulances';
  static String ambulanceById(int id) => '$baseUrl/ambulances/$id';
  static String ambulanceStatus(int id) => '$baseUrl/ambulances/$id/status';
  static String ambulanceLocation(int id) => '$baseUrl/ambulances/$id/location';

  // Responders
  static String get responders => '$baseUrl/responders';
  static String get respondersMe => '$baseUrl/responders/me';
  static String get respondersNearbyEmergencies =>
      '$baseUrl/responders/nearby-emergencies';
  static String respondersNearby(double lat, double lng) =>
      '$baseUrl/responders?latitude=$lat&longitude=$lng';
  static String get responderAvailability => '$baseUrl/responders/availability';
  static String responderClaim(String incidentId) =>
      '$baseUrl/responders/assignments/$incidentId/claim';
  static String responderMissionStatus(String incidentId) =>
      '$baseUrl/responders/assignments/$incidentId/status';
  static String responderDecline(String incidentId) =>
      '$baseUrl/responders/assignments/$incidentId/decline';

  // Admin & Audit
  static String get adminStats => '$baseUrl/admin/stats';
  static String adminVerifyHospital(int id) =>
      '$baseUrl/admin/hospitals/$id/verify';
  static String adminVerifyResponder(int id) =>
      '$baseUrl/admin/responders/$id/verify';
  static String adminUserStatus(int id) => '$baseUrl/admin/users/$id/status';
  static String get auditLogs => '$baseUrl/audit-logs';

  // Emergency Contacts & Sync
  static String get emergencyContacts => '$baseUrl/emergency-contacts';
  static String emergencyContactById(int id) =>
      '$baseUrl/emergency-contacts/$id';
  static String get syncBatch => '$baseUrl/sync';

  // Medical Expenses
  static String get expenses => '$baseUrl/medical-expenses';
  static String get myExpenses => '$baseUrl/medical-expenses/my';
  static String expensesByIncident(String incidentId) =>
      '$baseUrl/medical-expenses/incident/$incidentId';

  // AI Assistant Triage
  static String get aiTriage => '$baseUrl/ai/triage';

  // Notifications
  static String get notifications => '$baseUrl/notifications';
  static String notificationsByIncident(String incidentId) =>
      '$baseUrl/notifications/incident/$incidentId';

  // Devices & ESP32 Hardware Triage
  static String get devices => '$baseUrl/devices';
  static String get devicePairingChallenge => '$baseUrl/devices/pairing-challenge';
  static String get deviceClaim => '$baseUrl/devices/claim';
  static String get deviceTelemetry => '$baseUrl/devices/telemetry';
  static String deviceById(String id) => '$baseUrl/devices/$id';
  static String deviceTelemetryLatest(String id) =>
      '$baseUrl/devices/$id/telemetry/latest';
  static String deviceTelemetryHistory(String id) =>
      '$baseUrl/devices/$id/telemetry/history';
  static String deviceBridgeStatus(String id) =>
      '$baseUrl/devices/$id/bridge-status';
  static String get esp32TelemetryLatest =>
      '$baseUrl/devices/CSP-Triage-V1/telemetry/latest';
  static String get esp32TelemetryHistory =>
      '$baseUrl/devices/CSP-Triage-V1/telemetry/history';

  // Files & Medical Documents (Cloud Storage)
  static String get filesUpload => '$baseUrl/files/upload';
  static String get filesMy => '$baseUrl/files/my';
  static String fileDownload(int id) => '$baseUrl/files/$id/download';
  static String fileById(int id) => '$baseUrl/files/$id';
}
