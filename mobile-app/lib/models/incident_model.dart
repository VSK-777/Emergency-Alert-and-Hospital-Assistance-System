import '../core/constants/vvit_constants.dart';

class IncidentModel {
  final String id;
  final int? userId;
  final String? patientName;
  final String? patientPhone;
  final String? bloodGroup;
  final String? allergies;
  final String source;
  final String category;
  final String status;
  final double latitude;
  final double longitude;
  final double? accuracyMeters;
  final String detectionReason;
  final double detectionScore;
  final int? assignedHospitalId;
  final String? assignedHospitalName;
  final int? assignedResponderId;
  final String? assignedResponderName;
  final int? assignedAmbulanceId;
  final String? assignedAmbulanceReg;
  final String? hospitalAcknowledgement;
  final String? hospitalDeclineReason;
  final String? hospitalPreparationStatus;
  final String? responderAcceptanceStatus;
  final String? internalNotes;
  final String deliveryStatus;
  final String syncStatus;
  final String idempotencyKey;
  final DateTime createdAt;
  final DateTime? updatedAt;

  IncidentModel({
    required this.id,
    this.userId,
    this.patientName,
    this.patientPhone,
    this.bloodGroup,
    this.allergies,
    required this.source,
    this.category = 'MEDICAL_EMERGENCY',
    required this.status,
    required this.latitude,
    required this.longitude,
    this.accuracyMeters,
    required this.detectionReason,
    this.detectionScore = 1.0,
    this.assignedHospitalId,
    this.assignedHospitalName,
    this.assignedResponderId,
    this.assignedResponderName,
    this.assignedAmbulanceId,
    this.assignedAmbulanceReg,
    this.hospitalAcknowledgement,
    this.hospitalDeclineReason,
    this.hospitalPreparationStatus,
    this.responderAcceptanceStatus,
    this.internalNotes,
    this.deliveryStatus = 'Dispatched',
    this.syncStatus = 'SYNCED',
    required this.idempotencyKey,
    required this.createdAt,
    this.updatedAt,
  });

  factory IncidentModel.fromJson(Map<String, dynamic> json) {
    return IncidentModel(
      id: json['id']?.toString() ?? '',
      userId: _asInt(json['userId']),
      patientName: json['patientName']?.toString(),
      patientPhone: json['patientPhone']?.toString(),
      bloodGroup: json['bloodGroup']?.toString(),
      allergies: json['allergies']?.toString(),
      source: json['source']?.toString() ?? 'MOBILE_SOS',
      category: json['category']?.toString() ?? 'MEDICAL_EMERGENCY',
      status: json['status']?.toString() ?? 'PENDING',
      latitude:
          (json['latitude'] as num?)?.toDouble() ??
          VvitConstants.campusLatitude,
      longitude:
          (json['longitude'] as num?)?.toDouble() ??
          VvitConstants.campusLongitude,
      accuracyMeters: (json['accuracyMeters'] as num?)?.toDouble(),
      detectionReason:
          json['detectionReason']?.toString() ?? 'Emergency SOS Triggered',
      detectionScore: (json['detectionScore'] as num?)?.toDouble() ?? 1.0,
      assignedHospitalId: _asInt(json['assignedHospitalId']),
      assignedHospitalName: json['assignedHospitalName']?.toString(),
      assignedResponderId: _asInt(json['assignedResponderId']),
      assignedResponderName: json['assignedResponderName']?.toString(),
      assignedAmbulanceId: _asInt(json['assignedAmbulanceId']),
      assignedAmbulanceReg:
          (json['assignedAmbulanceReg'] ??
                  json['assignedAmbulancePlate'] ??
                  json['ambulanceReg'])
              ?.toString(),
      hospitalAcknowledgement: json['hospitalAcknowledgement']?.toString(),
      hospitalDeclineReason: json['hospitalDeclineReason']?.toString(),
      hospitalPreparationStatus: json['hospitalPreparationStatus']?.toString(),
      responderAcceptanceStatus: json['responderAcceptanceStatus']?.toString(),
      internalNotes: json['internalNotes']?.toString(),
      deliveryStatus: json['deliveryStatus']?.toString() ?? 'Delivered',
      syncStatus: json['syncStatus']?.toString() ?? 'SYNCED',
      idempotencyKey:
          (json['idempotencyKey'] ?? json['id'] ?? '').toString(),
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
      updatedAt: json['updatedAt'] != null
          ? DateTime.tryParse(json['updatedAt'].toString())
          : null,
    );
  }

  static int? _asInt(dynamic value) {
    if (value == null) return null;
    if (value is int) return value;
    return int.tryParse(value.toString());
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'userId': userId,
      'patientName': patientName,
      'patientPhone': patientPhone,
      'bloodGroup': bloodGroup,
      'allergies': allergies,
      'source': source,
      'category': category,
      'status': status,
      'latitude': latitude,
      'longitude': longitude,
      'accuracyMeters': accuracyMeters,
      'detectionReason': detectionReason,
      'detectionScore': detectionScore,
      'assignedHospitalId': assignedHospitalId,
      'assignedHospitalName': assignedHospitalName,
      'assignedResponderId': assignedResponderId,
      'assignedResponderName': assignedResponderName,
      'assignedAmbulanceId': assignedAmbulanceId,
      'assignedAmbulanceReg': assignedAmbulanceReg,
      'hospitalAcknowledgement': hospitalAcknowledgement,
      'hospitalDeclineReason': hospitalDeclineReason,
      'hospitalPreparationStatus': hospitalPreparationStatus,
      'responderAcceptanceStatus': responderAcceptanceStatus,
      'internalNotes': internalNotes,
      'deliveryStatus': deliveryStatus,
      'syncStatus': syncStatus,
      'idempotencyKey': idempotencyKey,
      'createdAt': createdAt.toIso8601String(),
      'updatedAt': updatedAt?.toIso8601String(),
    };
  }

  IncidentModel copyWith({
    String? status,
    String? category,
    String? assignedHospitalName,
    String? assignedResponderName,
    String? assignedAmbulanceReg,
    String? hospitalAcknowledgement,
    String? hospitalPreparationStatus,
    String? responderAcceptanceStatus,
    String? deliveryStatus,
    String? syncStatus,
  }) {
    return IncidentModel(
      id: id,
      userId: userId,
      patientName: patientName,
      patientPhone: patientPhone,
      bloodGroup: bloodGroup,
      allergies: allergies,
      source: source,
      category: category ?? this.category,
      status: status ?? this.status,
      latitude: latitude,
      longitude: longitude,
      accuracyMeters: accuracyMeters,
      detectionReason: detectionReason,
      detectionScore: detectionScore,
      assignedHospitalId: assignedHospitalId,
      assignedHospitalName: assignedHospitalName ?? this.assignedHospitalName,
      assignedResponderId: assignedResponderId,
      assignedResponderName:
          assignedResponderName ?? this.assignedResponderName,
      assignedAmbulanceId: assignedAmbulanceId,
      assignedAmbulanceReg: assignedAmbulanceReg ?? this.assignedAmbulanceReg,
      hospitalAcknowledgement:
          hospitalAcknowledgement ?? this.hospitalAcknowledgement,
      hospitalDeclineReason: hospitalDeclineReason,
      hospitalPreparationStatus:
          hospitalPreparationStatus ?? this.hospitalPreparationStatus,
      responderAcceptanceStatus:
          responderAcceptanceStatus ?? this.responderAcceptanceStatus,
      internalNotes: internalNotes,
      deliveryStatus: deliveryStatus ?? this.deliveryStatus,
      syncStatus: syncStatus ?? this.syncStatus,
      idempotencyKey: idempotencyKey,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }
}
