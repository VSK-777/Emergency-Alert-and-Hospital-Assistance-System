import React, { useEffect, useState } from 'react';
import { HeartHandshake, Radio, ShieldCheck } from 'lucide-react';
import { responderApi } from '../api/responders';
import { useEmergencyStore } from '../store/emergencyStore';
import type { Responder } from '../types';
import {
  EmptyState,
  FormSelect,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';
import { cn } from '../utils/cn';

export const RespondersPage: React.FC = () => {
  const [responders, setResponders] = useState<Responder[]>([]);
  const { activeIncidents, updateStatus } = useEmergencyStore();
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('');

  const loadResponders = () => {
    responderApi.getResponders().then(setResponders).catch(() => {});
  };

  useEffect(() => {
    loadResponders();
    if (activeIncidents.length > 0) {
      setSelectedIncidentId(activeIncidents[0].id);
    }
  }, [activeIncidents]);

  const handleToggleAvailability = async (r: Responder) => {
    try {
      await responderApi.updateAvailability(!r.isAvailable, r.latitude, r.longitude);
      loadResponders();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDispatchResponder = async (responderId: number) => {
    if (!selectedIncidentId) return;
    try {
      await updateStatus(selectedIncidentId, 'DISPATCHED', undefined, responderId);
      loadResponders();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Community First Responders & Volunteer Grid"
        description="Verified NSS, NCC, and community emergency volunteers ready for immediate pre-ambulance assistance."
        icon={<HeartHandshake className="h-5 w-5 text-[#10B981]" />}
        actions={
          activeIncidents.length > 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 px-3 py-1.5 text-xs">
              <span className="font-bold text-[#DC2626] dark:text-rose-300 flex items-center gap-1 whitespace-nowrap">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                Target Incident:
              </span>
              <FormSelect
                value={selectedIncidentId}
                onChange={(e) => setSelectedIncidentId(e.target.value)}
                className="py-1 h-7 text-xs w-auto"
              >
                {activeIncidents.map((i) => (
                  <option key={i.id} value={i.id}>
                    #{i.id.slice(0, 8)} ({i.patientName || 'Patient'})
                  </option>
                ))}
              </FormSelect>
            </div>
          ) : undefined
        }
      />

      {responders.length === 0 ? (
        <EmptyState
          icon={<HeartHandshake className="h-5 w-5" />}
          title="No verified responders found"
          description="Registered volunteer responders will appear here with their live availability and specializations."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {responders.map((resp) => {
            const skillsList = (resp.skills || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);

            return (
              <article
                key={resp.id}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/35 text-[#10B981]">
                        <HeartHandshake className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {resp.name}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {resp.organization || 'Community Volunteer'}
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold shrink-0',
                        resp.isAvailable
                          ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          resp.isAvailable ? 'bg-[#10B981]' : 'bg-slate-400'
                        )}
                      />
                      {resp.isAvailable ? 'ON CALL' : 'OFF DUTY'}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs pt-3 border-t border-[var(--border-color)]">
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">Specialization</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {resp.specialization}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">Direct Phone</span>
                      {resp.phoneNumber ? (
                        <a
                          href={`tel:${resp.phoneNumber}`}
                          className="text-[#2563EB] dark:text-[#38BDF8] font-mono hover:underline"
                        >
                          {resp.phoneNumber}
                        </a>
                      ) : (
                        <span className="text-[var(--text-secondary)]">Phone unlisted</span>
                      )}
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">Verification</span>
                      <span className="font-semibold text-[#10B981] flex items-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {resp.verificationStatus || 'Verified Volunteer'}
                      </span>
                    </div>
                  </div>

                  {skillsList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {skillsList.map((skill, idx) => (
                        <span
                          key={idx}
                          className="rounded border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--border-color)] flex items-center gap-2">
                  <SecondaryButton
                    size="sm"
                    fullWidth
                    onClick={() => handleToggleAvailability(resp)}
                  >
                    {resp.isAvailable ? 'Set Off-Duty' : 'Set Available'}
                  </SecondaryButton>

                  {resp.isAvailable && activeIncidents.length > 0 && (
                    <PrimaryButton
                      size="sm"
                      variant="success"
                      fullWidth
                      onClick={() => handleDispatchResponder(resp.id)}
                    >
                      Dispatch Now
                    </PrimaryButton>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
