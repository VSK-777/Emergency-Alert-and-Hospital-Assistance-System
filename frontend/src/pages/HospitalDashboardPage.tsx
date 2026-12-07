import React, { useCallback, useEffect, useState } from 'react';
import {
  Ambulance as AmbulanceIcon,
  BedDouble,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit,
  Heart,
  Phone,
  Radio,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { hospitalApi } from '../api/hospitals';
import { useAuthStore } from '../store/authStore';
import { useEmergencyStore } from '../store/emergencyStore';
import type { EmergencyIncident, Hospital } from '../types';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { LiveEmergencyMap } from '../components/map/LiveEmergencyMap';
import { VVIT_CAMPUS } from '../config/vvitLocation';
import {
  EmergencyAlertBanner,
  EmptyState,
  ErrorState,
  FormField,
  FormInput,
  FormSelect,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';
import { cn } from '../utils/cn';

const PREP_MILESTONES: Array<{ code: string; label: string }> = [
  { code: 'PREPARATION_STARTED', label: 'Trauma Bay Initiated' },
  { code: 'TRAUMA_NOTIFIED', label: 'Trauma Team Alerted' },
  { code: 'RESOURCES_PREPARED', label: 'Blood & O2 Ready' },
  { code: 'PATIENT_EXPECTED', label: 'Patient Expected' },
  { code: 'PATIENT_ARRIVED', label: 'Arrived at ER' },
  { code: 'ADMITTED', label: 'Admitted & Treated' },
];

export const HospitalDashboardPage: React.FC = () => {
  const { user } = useAuthStore();
  const sseActiveIncidents = useEmergencyStore((s) => s.activeIncidents);
  const [hospital, setHospital] = useState<Hospital | null>(null);
  const [emergencies, setEmergencies] = useState<EmergencyIncident[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<EmergencyIncident | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Decline Modal State
  const [declineModalOpen, setDeclineModalOpen] = useState(false);
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState('No ICU Beds Currently Available');
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  // Capacity Edit Modal State
  const [capacityModalOpen, setCapacityModalOpen] = useState(false);
  const [editIcus, setEditIcus] = useState(0);
  const [editAmbulances, setEditAmbulances] = useState(0);
  const [editCapacity, setEditCapacity] = useState(0);

  const loadHospitalData = useCallback(async () => {
    try {
      const myHospital = await hospitalApi.getMyHospital();
      setHospital(myHospital);
      setLoadError(null);

      const list: EmergencyIncident[] = await hospitalApi.getHospitalEmergencies(myHospital.id);
      setEmergencies(list);
      setSelectedIncident((prev) => {
        if (!prev) return list[0] || null;
        return list.find((item) => item.id === prev.id) || list[0] || null;
      });
    } catch (err: any) {
      console.error('Failed to load hospital command dashboard:', err);
      setLoadError(
        err.response?.data?.message ||
          'Unable to load assigned hospital profile. Verify your staff account assignment.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHospitalData();
    const interval = setInterval(loadHospitalData, 10000);
    return () => clearInterval(interval);
  }, [loadHospitalData]);

  useEffect(() => {
    if (sseActiveIncidents.length > 0) {
      loadHospitalData();
    }
  }, [sseActiveIncidents, loadHospitalData]);

  const handleAcknowledge = async (
    incidentId: string,
    action: 'ACKNOWLEDGE' | 'ACCEPT' | 'DECLINE',
    reason?: string
  ) => {
    if (!hospital) return;
    setIsSubmittingAction(true);
    try {
      await hospitalApi.acknowledgeIncident(hospital.id, incidentId, action, reason);
      await loadHospitalData();
      setDeclineModalOpen(false);
      setDeclineTargetId(null);
    } catch (err) {
      console.error('Failed to update hospital acknowledgement:', err);
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleUpdatePrep = async (incidentId: string, status: string) => {
    if (!hospital) return;
    setIsSubmittingAction(true);
    try {
      await hospitalApi.updatePreparationStatus(hospital.id, incidentId, status);
      await loadHospitalData();
    } catch (err) {
      console.error('Failed to update trauma bay preparation:', err);
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const openCapacityModal = () => {
    if (!hospital) return;
    setEditIcus(hospital.availableIcus);
    setEditAmbulances(hospital.availableAmbulances);
    setEditCapacity(hospital.emergencyCapacity);
    setCapacityModalOpen(true);
  };

  const handleSaveCapacity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hospital) return;
    setIsSubmittingAction(true);
    try {
      await hospitalApi.updateHospital(hospital.id, {
        availableIcus: editIcus,
        availableAmbulances: editAmbulances,
        emergencyCapacity: editCapacity,
      });
      setCapacityModalOpen(false);
      await loadHospitalData();
    } catch (err) {
      console.error('Failed to update hospital capacity:', err);
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const pendingAckCount = emergencies.filter(
    (e) =>
      !e.hospitalAcknowledgement ||
      e.hospitalAcknowledgement === 'PENDING' ||
      e.status === 'HOSPITAL_NOTIFIED'
  ).length;
  const acceptedCount = emergencies.filter(
    (e) =>
      e.hospitalAcknowledgement === 'ACCEPTED' ||
      e.status === 'HOSPITAL_ACCEPTED' ||
      e.status === 'AMBULANCE_DISPATCHED'
  ).length;

  const currentPrepIdx = selectedIncident
    ? PREP_MILESTONES.findIndex((m) => m.code === selectedIncident.hospitalPreparationStatus)
    : -1;

  if (isLoading && !hospital && !loadError) {
    return <LoadingState message="Synchronizing hospital intake desk..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={hospital?.name || 'Hospital Emergency Command'}
        description={
          hospital
            ? `${hospital.address} · Emergency Desk: ${hospital.phoneNumber}`
            : `Signed in as ${user?.fullName || 'Hospital Staff'}`
        }
        icon={<Building2 className="h-5 w-5 text-[#2563EB]" />}
        badge={
          hospital && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              ER Intake Active
            </span>
          )
        }
        actions={
          <>
            <SecondaryButton
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={loadHospitalData}
            >
              Sync Feed
            </SecondaryButton>
            {hospital && (
              <PrimaryButton
                size="sm"
                leftIcon={<Edit className="h-3.5 w-3.5" />}
                onClick={openCapacityModal}
              >
                Update Bed & ICU Capacity
              </PrimaryButton>
            )}
          </>
        }
      />

      {loadError && (
        <ErrorState
          title="Hospital Command Sync Notice"
          message={loadError}
          onRetry={loadHospitalData}
        />
      )}

      {/* Hospital KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Pending Acknowledgement"
          value={pendingAckCount}
          subtitle="Awaiting triage confirmation"
          icon={Radio}
          color="red"
        />
        <StatCard
          title="Accepted Incoming Cases"
          value={acceptedCount}
          subtitle="Active ER trauma intakes"
          icon={ClipboardCheck}
          color="green"
        />
        <StatCard
          title="Available ICUs"
          value={hospital ? `${hospital.availableIcus} / ${hospital.emergencyCapacity}` : '--'}
          subtitle="Critical care capacity"
          icon={BedDouble}
          color="blue"
        />
        <StatCard
          title="Hospital Ambulances"
          value={hospital?.availableAmbulances ?? '--'}
          subtitle="Stationed ALS/BLS fleet"
          icon={AmbulanceIcon}
          color="amber"
        />
      </div>

      {/* Interactive Hospital Spatial Overview */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
              Hospital Perimeter & Inbound Emergency Map
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Live locations of inbound emergency alerts and partner ambulances around your facility.
            </p>
          </div>
        </div>
        <LiveEmergencyMap
          incidents={emergencies}
          hospitals={hospital ? [hospital] : []}
          initialCenter={
            hospital ? [hospital.latitude, hospital.longitude] : [VVIT_CAMPUS.lat, VVIT_CAMPUS.lng]
          }
          height="360px"
          onSelectIncident={(inc) => setSelectedIncident(inc)}
        />
      </section>

      {/* Incoming Triage Queue + Preparation Dossier Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Incoming Cases List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Incoming Emergency Feed ({emergencies.length})
            </h2>
            <span className="text-[11px] text-[var(--text-secondary)]">
              Select a case to manage intake
            </span>
          </div>

          {emergencies.length === 0 ? (
            <EmptyState
              icon={<Radio className="h-5 w-5" />}
              title="No active hospital emergencies"
              description="Inbound cases routed to your trauma facility will appear here immediately."
            />
          ) : (
            <div className="space-y-3">
              {emergencies.map((inc) => {
                const isSelected = selectedIncident?.id === inc.id;
                const isPendingAck =
                  !inc.hospitalAcknowledgement ||
                  inc.hospitalAcknowledgement === 'PENDING' ||
                  inc.status === 'HOSPITAL_NOTIFIED';

                return (
                  <div
                    key={inc.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedIncident(inc)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedIncident(inc);
                      }
                    }}
                    className={cn(
                      'rounded-xl border p-4 space-y-3 transition-colors cursor-pointer bg-[var(--bg-surface)]',
                      isSelected
                        ? 'border-[#2563EB] ring-2 ring-[#2563EB]/15'
                        : 'border-[var(--border-color)] hover:border-[var(--border-strong)]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                            #{inc.id.slice(0, 10)}
                          </span>
                          <StatusBadge status={inc.source} variant="source" />
                        </div>
                        <p className="mt-1 text-sm font-bold text-[var(--text-primary)] truncate">
                          {inc.patientName || 'Unidentified Patient'}
                        </p>
                      </div>
                      <StatusBadge status={inc.status} />
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                      {inc.detectionReason || 'Emergency dispatch assigned to facility.'}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)]">
                      <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1 font-mono">
                        <Clock className="h-3 w-3" />
                        {new Date(inc.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>

                      {isPendingAck && (
                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <PrimaryButton
                            size="sm"
                            variant="success"
                            onClick={() => handleAcknowledge(inc.id, 'ACCEPT')}
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                          >
                            Accept Case
                          </PrimaryButton>
                          <SecondaryButton
                            size="sm"
                            tone="danger"
                            onClick={() => {
                              setDeclineTargetId(inc.id);
                              setDeclineModalOpen(true);
                            }}
                            leftIcon={<XCircle className="h-3.5 w-3.5" />}
                          >
                            Decline
                          </SecondaryButton>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Patient Triage & Trauma Bay Preparation */}
        <div className="lg:col-span-7">
          {selectedIncident ? (
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-color)]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#2563EB] dark:text-[#38BDF8]">
                      CASE #{selectedIncident.id.slice(0, 12)}
                    </span>
                    <StatusBadge status={selectedIncident.status} />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] mt-1">
                    {selectedIncident.patientName || 'Incoming Emergency Patient'}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {selectedIncident.detectionReason}
                  </p>
                </div>

                {selectedIncident.hospitalAcknowledgement !== 'ACCEPTED' && (
                  <div className="flex items-center gap-2">
                    <PrimaryButton
                      size="sm"
                      variant="success"
                      isLoading={isSubmittingAction}
                      onClick={() => handleAcknowledge(selectedIncident.id, 'ACCEPT')}
                    >
                      Accept Intake
                    </PrimaryButton>
                    <SecondaryButton
                      size="sm"
                      tone="danger"
                      onClick={() => {
                        setDeclineTargetId(selectedIncident.id);
                        setDeclineModalOpen(true);
                      }}
                    >
                      Decline
                    </SecondaryButton>
                  </div>
                )}
              </div>

              {selectedIncident.hospitalDeclineReason && (
                <EmergencyAlertBanner
                  tone="warning"
                  badgeText="DECLINED"
                  title="Case declined by hospital intake"
                  description={selectedIncident.hospitalDeclineReason}
                />
              )}

              {/* Clinical Handover Dossier */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)] block">
                    Blood Group
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-[#DC2626] dark:text-rose-300">
                    <Heart className="h-3.5 w-3.5" />
                    {selectedIncident.bloodGroup || 'Unknown'}
                  </span>
                </div>

                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)] block">
                    Allergies
                  </span>
                  <span className="mt-1 font-semibold text-[#DC2626] dark:text-rose-300 block">
                    {selectedIncident.allergies || 'None recorded'}
                  </span>
                </div>

                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)] block">
                    Conditions
                  </span>
                  <span className="mt-1 font-medium text-[var(--text-primary)] block">
                    {selectedIncident.medicalConditions || 'None recorded'}
                  </span>
                </div>

                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)] block">
                    Patient Phone
                  </span>
                  {selectedIncident.patientPhone ? (
                    <a
                      href={`tel:${selectedIncident.patientPhone}`}
                      className="mt-1 font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline flex items-center gap-1 font-mono"
                    >
                      <Phone className="h-3 w-3" />
                      {selectedIncident.patientPhone}
                    </a>
                  ) : (
                    <span className="mt-1 text-[var(--text-secondary)] block">Unlisted</span>
                  )}
                </div>
              </div>

              {/* 6-Stage Trauma Preparation Milestones */}
              <div className="space-y-3 pt-2 border-t border-[var(--border-color)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                      ER & Trauma Bay Preparation Pipeline
                    </h4>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Click any readiness stage to update live hospital coordination status
                    </p>
                  </div>
                  {selectedIncident.hospitalPreparationStatus && (
                    <StatusBadge status={selectedIncident.hospitalPreparationStatus} />
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {PREP_MILESTONES.map((step, idx) => {
                    const isCurrent = currentPrepIdx === idx;
                    const isCompleted = currentPrepIdx > idx;

                    return (
                      <button
                        key={step.code}
                        type="button"
                        disabled={isSubmittingAction}
                        onClick={() => handleUpdatePrep(selectedIncident.id, step.code)}
                        className={cn(
                          'rounded-lg border p-3 text-left transition-colors disabled:opacity-50',
                          isCurrent
                            ? 'border-[#2563EB] bg-[#2563EB] text-white'
                            : isCompleted
                            ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200'
                            : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                        )}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
                          Stage {idx + 1}
                        </div>
                        <div className="text-xs font-bold mt-0.5 leading-snug">{step.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<ShieldAlert className="h-5 w-5" />}
              title="Select an emergency case"
              description="Choose any incident from the incoming feed on the left to inspect patient health data and update ER trauma readiness."
              className="h-full min-h-[320px]"
            />
          )}
        </div>
      </section>

      {/* Update Capacity Modal */}
      <Modal
        isOpen={capacityModalOpen}
        onClose={() => setCapacityModalOpen(false)}
        title="Update Bed & ICU Capacity"
        subtitle={hospital?.name}
        maxWidth="sm"
      >
        <form onSubmit={handleSaveCapacity} className="space-y-4">
          <FormField label="Available ICU Beds" htmlFor="editIcus" required>
            <FormInput
              id="editIcus"
              type="number"
              min={0}
              value={editIcus}
              onChange={(e) => setEditIcus(parseInt(e.target.value, 10) || 0)}
              required
            />
          </FormField>

          <FormField label="Available Hospital Ambulances" htmlFor="editAmbulances" required>
            <FormInput
              id="editAmbulances"
              type="number"
              min={0}
              value={editAmbulances}
              onChange={(e) => setEditAmbulances(parseInt(e.target.value, 10) || 0)}
              required
            />
          </FormField>

          <FormField label="Total Emergency Capacity" htmlFor="editTotalCap" required>
            <FormInput
              id="editTotalCap"
              type="number"
              min={0}
              value={editCapacity}
              onChange={(e) => setEditCapacity(parseInt(e.target.value, 10) || 0)}
              required
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
            <SecondaryButton size="sm" onClick={() => setCapacityModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmittingAction}>
              Save Capacity
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Decline Case Reason Modal */}
      <Modal
        isOpen={declineModalOpen}
        onClose={() => setDeclineModalOpen(false)}
        title="Decline Emergency Transfer"
        subtitle="Specify reason so dispatch can immediately re-route the patient."
        maxWidth="sm"
      >
        <div className="space-y-4">
          <FormField label="Decline Reason" htmlFor="declineReason">
            <FormSelect
              id="declineReason"
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
            >
              <option value="No ICU Beds Currently Available">
                No ICU Beds Currently Available
              </option>
              <option value="Trauma Surgical Suite Occupied">
                Trauma Surgical Suite Occupied
              </option>
              <option value="Specialty Trauma Surgeon Unavailable">
                Specialty Trauma Surgeon Unavailable
              </option>
              <option value="Hospital Emergency Diversion Active">
                Hospital Emergency Diversion Active
              </option>
            </FormSelect>
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
            <SecondaryButton size="sm" onClick={() => setDeclineModalOpen(false)}>
              Back
            </SecondaryButton>
            <PrimaryButton
              size="sm"
              variant="danger"
              isLoading={isSubmittingAction}
              onClick={() =>
                declineTargetId && handleAcknowledge(declineTargetId, 'DECLINE', declineReason)
              }
            >
              Confirm Decline
            </PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
};
