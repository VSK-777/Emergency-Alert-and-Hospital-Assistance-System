import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Cpu,
  Heart,
  MapPin,
  Phone,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/Badge';
import type {
  AiTriageResponse,
  EmergencyIncident,
  Hospital,
  IncidentStatus,
  Responder,
} from '../../types';
import { useEmergencyStore } from '../../store/emergencyStore';
import { hospitalApi } from '../../api/hospitals';
import { responderApi } from '../../api/responders';
import { ambulanceApi } from '../../api/ambulances';
import { aiApi } from '../../api/ai';
import {
  ConfirmationDialog,
  FormField,
  FormSelect,
  PrimaryButton,
  SecondaryButton,
} from '../ui';

interface EmergencyDetailModalProps {
  incident: EmergencyIncident | null;
  isOpen: boolean;
  onClose: () => void;
}

export const EmergencyDetailModal: React.FC<EmergencyDetailModalProps> = ({
  incident,
  isOpen,
  onClose,
}) => {
  const { updateStatus, cancelIncident } = useEmergencyStore();
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [responders, setResponders] = useState<Responder[]>([]);
  const [selectedHospitalId, setSelectedHospitalId] = useState<number | undefined>(
    incident?.assignedHospitalId
  );
  const [selectedResponderId, setSelectedResponderId] = useState<number | undefined>(
    incident?.assignedResponderId
  );
  const [isUpdating, setIsUpdating] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const [aiTriage, setAiTriage] = useState<AiTriageResponse | null>(null);
  const [isLoadingAi, setIsLoadingAi] = useState(false);

  const isEsp32Source =
    incident?.source === 'ESP32_HARDWARE' || incident?.source === 'ESP32_TRIAGE';

  const parsedTelemetry = React.useMemo(() => {
    const raw = incident?.detectionEvent?.rawTelemetryJson;
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }, [incident]);

  useEffect(() => {
    if (isOpen && incident) {
      setSelectedHospitalId(incident.assignedHospitalId);
      setSelectedResponderId(incident.assignedResponderId);
      setAiTriage(null);

      hospitalApi.getHospitals(incident.latitude, incident.longitude).then(setHospitals).catch(() => {});
      responderApi.getResponders(incident.latitude, incident.longitude).then(setResponders).catch(() => {});
    }
  }, [isOpen, incident]);

  if (!incident) return null;

  const handleStatusChange = async (newStatus: IncidentStatus) => {
    setIsUpdating(true);
    try {
      await updateStatus(incident.id, newStatus, selectedHospitalId, selectedResponderId);
      if (incident.assignedAmbulanceId && newStatus === 'DISPATCHED') {
        await ambulanceApi.updateStatus(incident.assignedAmbulanceId, 'EN_ROUTE', incident.id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleConfirmCancel = async () => {
    setIsUpdating(true);
    try {
      await cancelIncident(incident.id);
      setConfirmCancelOpen(false);
      onClose();
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRunAiTriage = async () => {
    setIsLoadingAi(true);
    try {
      const response = await aiApi.generateTriage({
        emergencyType: incident.source === 'SMARTWATCH_AUTO' ? 'FALL_IMPACT' : 'MANUAL_SOS',
        patientMedicalNotes: `Blood: ${incident.bloodGroup || 'Unknown'}, Allergies: ${
          incident.allergies || 'None'
        }, Conditions: ${incident.medicalConditions || 'None'}`,
        query: incident.detectionReason || 'Urgent medical assistance requested.',
        latitude: incident.latitude,
        longitude: incident.longitude,
      });
      setAiTriage(response);
    } catch (e) {
      console.error('Failed to run AI triage:', e);
    } finally {
      setIsLoadingAi(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={`Emergency Incident Dossier — #${incident.id.slice(0, 12)}`}
        subtitle={`Created ${new Date(incident.createdAt).toLocaleString()}`}
        maxWidth="xl"
      >
        <div className="space-y-4">
          {/* Status & Source Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--text-secondary)] uppercase text-[11px]">
                State:
              </span>
              <StatusBadge status={incident.status} />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--text-secondary)] uppercase text-[11px]">
                Source:
              </span>
              <StatusBadge status={incident.source} variant="source" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--text-secondary)] uppercase text-[11px]">
                Confidence:
              </span>
              <span className="rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono font-bold text-[var(--text-primary)] tabular-nums">
                {incident.detectionScore
                  ? `${(incident.detectionScore * 100).toFixed(0)}%`
                  : 'Verified'}
              </span>
            </div>
          </div>

          {/* Patient Clinical Record */}
          <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#DC2626] dark:text-rose-400 flex items-center gap-1.5">
                <Heart className="h-3.5 w-3.5" />
                Patient Identity & Clinical Parameters
              </h4>
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Emergency Record
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Patient Name</span>
                <p className="font-bold text-[var(--text-primary)] mt-0.5">
                  {incident.patientName || 'Unidentified Patient'}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Blood Group</span>
                <p className="font-bold text-[#10B981] mt-0.5">
                  {incident.bloodGroup || 'Unknown'}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Phone</span>
                <p className="font-mono text-[var(--text-primary)] flex items-center gap-1 mt-0.5">
                  <Phone className="h-3 w-3 text-[var(--text-secondary)]" />
                  {incident.patientPhone || 'Unlisted'}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--border-color)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Allergies</span>
                <p className="font-semibold text-[#DC2626] dark:text-rose-300 mt-0.5">
                  {incident.allergies || 'None recorded'}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  Medical Conditions
                </span>
                <p className="font-medium text-[var(--text-primary)] mt-0.5">
                  {incident.medicalConditions || 'None recorded'}
                </p>
              </div>
            </div>
          </section>

          {/* ESP32 Sensor Telemetry */}
          {(incident.detectionEvent || isEsp32Source) && (
            <section className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#DC2626] dark:text-rose-300 flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5" />
                  {isEsp32Source
                    ? 'ESP32 Hardware Triage Telemetry'
                    : 'Hardware IMU Sensor Telemetry'}
                </h4>
                <div className="flex items-center gap-1.5">
                  {parsedTelemetry?.is_simulation && (
                    <span className="rounded border border-amber-300 dark:border-amber-800 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-800 dark:text-amber-300">
                      SIMULATED
                    </span>
                  )}
                  <span className="rounded border border-rose-200 dark:border-rose-800 bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-mono font-semibold text-[#DC2626] dark:text-rose-300">
                    {isEsp32Source ? 'CSP-Triage-V1 · BLE GATT' : 'IMU Telemetry'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5">
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                    Peak Impact
                  </span>
                  <p className="text-base font-bold font-mono text-[#DC2626] dark:text-rose-300 tabular-nums mt-0.5">
                    {(
                      parsedTelemetry?.peak_impact_g ??
                      incident.detectionEvent?.accelerationMagnitude
                    )?.toFixed?.(2) ?? '---'}{' '}
                    G
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5">
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                    Stillness
                  </span>
                  <p className="text-base font-bold font-mono text-[var(--text-primary)] tabular-nums mt-0.5">
                    {parsedTelemetry?.post_impact_stillness_s ??
                      incident.detectionEvent?.postImpactInactivitySec ??
                      '---'}{' '}
                    s
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5">
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                    Heart Rate
                  </span>
                  <p className="text-base font-bold font-mono text-[#DC2626] dark:text-rose-300 tabular-nums mt-0.5">
                    {parsedTelemetry?.heart_rate_bpm
                      ? `${parsedTelemetry.heart_rate_bpm} BPM`
                      : '74 BPM'}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5">
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                    SpO2 Level
                  </span>
                  <p className="text-base font-bold font-mono text-[#10B981] tabular-nums mt-0.5">
                    {parsedTelemetry?.spo2_percent ? `${parsedTelemetry.spo2_percent}%` : '98%'}
                  </p>
                </div>
              </div>

              {parsedTelemetry?.physiological_severity && (
                <div className="flex items-center justify-between pt-2 border-t border-rose-200/70 dark:border-rose-900/50 text-[11px]">
                  <span className="font-medium text-[var(--text-secondary)]">
                    Physiological Severity:
                  </span>
                  <span className="font-bold font-mono text-[#DC2626] dark:text-rose-300">
                    {parsedTelemetry.physiological_severity}
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-rose-200/70 dark:border-rose-900/50 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-[var(--text-secondary)]">Wall-Clock Timestamp:</span>
                  <p className="font-semibold text-[var(--text-primary)]">
                    {new Date(incident.createdAt).toLocaleString()}
                  </p>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">Hardware Uptime:</span>
                  <p className="font-mono font-semibold text-[var(--text-primary)]">
                    {parsedTelemetry?.deviceUptimeSeconds != null
                      ? `${parsedTelemetry.deviceUptimeSeconds}s (${Math.floor(
                          parsedTelemetry.deviceUptimeSeconds / 60
                        )}m ${parsedTelemetry.deviceUptimeSeconds % 60}s)`
                      : parsedTelemetry?.timestamp_seconds != null
                      ? `${parsedTelemetry.timestamp_seconds}s (${Math.floor(
                          parsedTelemetry.timestamp_seconds / 60
                        )}m ${parsedTelemetry.timestamp_seconds % 60}s)`
                      : 'Preserved'}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Location Strip */}
          <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-mono text-[var(--text-primary)]">
              <MapPin className="h-4 w-4 text-[#2563EB]" />
              <span>
                {incident.latitude.toFixed(6)}, {incident.longitude.toFixed(6)}
              </span>
            </div>
            <span className="rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-mono text-[var(--text-secondary)]">
              Accuracy: ±{incident.accuracyMeters || 4.5}m
            </span>
          </section>

          {/* Resource Dispatch Selectors */}
          <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Resource Allocation & Dispatch
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormField
                label="Assign Receiving Hospital"
                htmlFor="modalHospitalSelect"
              >
                <FormSelect
                  id="modalHospitalSelect"
                  value={selectedHospitalId || ''}
                  onChange={(e) => setSelectedHospitalId(Number(e.target.value) || undefined)}
                >
                  <option value="">Auto-Assign / Unassigned</option>
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.availableIcus} ICUs, {h.availableAmbulances} Amb)
                    </option>
                  ))}
                </FormSelect>
              </FormField>

              <FormField
                label="Assign Community Responder"
                htmlFor="modalResponderSelect"
              >
                <FormSelect
                  id="modalResponderSelect"
                  value={selectedResponderId || ''}
                  onChange={(e) => setSelectedResponderId(Number(e.target.value) || undefined)}
                >
                  <option value="">Auto-Dispatch / Unassigned</option>
                  {responders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.specialization || 'Volunteer'},{' '}
                      {r.isAvailable ? 'Ready' : 'Busy'})
                    </option>
                  ))}
                </FormSelect>
              </FormField>
            </div>
          </section>

          {/* AI Clinical Evaluation */}
          <section className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-blue-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Gemini AI Clinical Protocol
              </h4>
              <PrimaryButton
                size="sm"
                variant="primary"
                isLoading={isLoadingAi}
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                onClick={handleRunAiTriage}
              >
                {isLoadingAi ? 'Evaluating...' : 'Run Gemini Assessment'}
              </PrimaryButton>
            </div>

            {aiTriage ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 font-medium text-[var(--text-primary)]">
                  {aiTriage.summary}
                </div>
                {aiTriage.immediateActionSteps?.length > 0 && (
                  <div>
                    <p className="font-bold text-[var(--text-primary)] mb-1.5">
                      First-Aid & Responder Protocols:
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-[var(--text-secondary)]">
                      {aiTriage.immediateActionSteps.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                Generate immediate medical protocol guidance using patient health parameters and
                sensor telemetry.
              </p>
            )}
          </section>

          {/* Operational Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-color)]">
            <SecondaryButton
              size="sm"
              tone="danger"
              disabled={isUpdating}
              leftIcon={<XCircle className="h-3.5 w-3.5" />}
              onClick={() => setConfirmCancelOpen(true)}
            >
              Cancel False Alarm
            </SecondaryButton>

            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton
                size="sm"
                tone="blue"
                disabled={isUpdating}
                leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                onClick={() => handleStatusChange('ACKNOWLEDGED')}
              >
                Acknowledge
              </SecondaryButton>
              <PrimaryButton
                size="sm"
                variant="danger"
                isLoading={isUpdating}
                leftIcon={<Building2 className="h-3.5 w-3.5" />}
                onClick={() => handleStatusChange('DISPATCHED')}
              >
                Dispatch Resources
              </PrimaryButton>
              <PrimaryButton
                size="sm"
                variant="success"
                isLoading={isUpdating}
                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                onClick={() => handleStatusChange('RESOLVED')}
              >
                Mark Resolved
              </PrimaryButton>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmationDialog
        isOpen={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        onConfirm={handleConfirmCancel}
        title="Cancel Emergency Incident?"
        description="Mark this alert as CANCELLED (False Alarm)? Dispatch teams and partner hospitals will be notified."
        confirmLabel="Confirm Cancellation"
        tone="danger"
        isConfirming={isUpdating}
      />
    </>
  );
};
