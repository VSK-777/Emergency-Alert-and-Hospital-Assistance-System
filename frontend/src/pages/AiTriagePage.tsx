import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  HeartPulse,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { aiApi } from '../api/ai';
import { useAuthStore } from '../store/authStore';
import type { AiTriageResponse } from '../types';
import { StatusBadge } from '../components/common/Badge';
import {
  EmergencyAlertBanner,
  EmptyState,
  FormField,
  FormInput,
  FormSelect,
  FormTextarea,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';

export const AiTriagePage: React.FC = () => {
  const { user } = useAuthStore();
  const isCitizen = user?.role === 'CITIZEN' || user?.role === 'RESPONDER';

  const [symptoms, setSymptoms] = useState('');
  const [emergencyType, setEmergencyType] = useState('FALL_IMPACT');
  const [patientProfile, setPatientProfile] = useState(
    `Blood Group: ${user?.bloodGroup || 'O+'}, Allergies: ${
      user?.allergies || 'None'
    }, History: ${user?.medicalConditions || 'Healthy'}`
  );

  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<AiTriageResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptoms.trim()) return;
    setIsLoading(true);
    try {
      const response = await aiApi.generateTriage({
        query: symptoms.trim(),
        emergencyType,
        patientMedicalNotes: patientProfile,
      });
      setResult(response);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyReport = () => {
    if (!result) return;
    const reportText = `
EMERGENCY MEDICAL HANDOFF DOSSIER
==============================================
Institution: Vasireddy Venkatadri Institute of Technology (VVIT) CSP
Emergency Alert and Hospital Assistance System

TRIAGE ASSESSMENT: ${result.triageLevel}
AI Engine: ${result.providerSource}
Evaluation Timestamp: ${new Date().toLocaleString()}

PATIENT PROFILE:
${patientProfile}

INCIDENT SUMMARY & CLINICAL NOTES:
${result.summary}

IMMEDIATE FIRST-AID / RESPONDER PROTOCOLS:
${result.immediateActionSteps.map((s, i) => `${i + 1}. ${s}`).join('\n')}

HOSPITAL TRAUMA UNIT PREPARATION:
${result.hospitalPrepRecommendations.map((p) => `[ ] ${p}`).join('\n')}
==============================================
`.trim();

    navigator.clipboard.writeText(reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // CITIZEN VIEW
  if (isCitizen) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="AI Emergency & First-Aid Assistant"
          description="Immediate stabilization instructions, CPR guidance, and trauma precautions while help is en route."
          icon={<Sparkles className="h-5 w-5 text-[#2563EB]" />}
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Guidance Ready
            </span>
          }
        />

        <EmergencyAlertBanner
          tone="warning"
          badgeText="SAFETY NOTICE"
          title="Always prioritize emergency dispatch for life-threatening symptoms"
          description="If a person is unconscious, bleeding heavily, or unable to breathe, trigger the Emergency SOS button on your Citizen / Patient Portal or dial 108 immediately."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2 pb-2 border-b border-[var(--border-color)]">
              <HeartPulse className="h-4 w-4 text-[#DC2626]" />
              Describe the Emergency Situation
            </h2>

            <form onSubmit={handleEvaluate} className="space-y-4">
              <FormField label="Emergency Category" htmlFor="citEmergencyType">
                <FormSelect
                  id="citEmergencyType"
                  value={emergencyType}
                  onChange={(e) => setEmergencyType(e.target.value)}
                >
                  <option value="FALL_IMPACT">Accident Fall / Impact</option>
                  <option value="BLEEDING">Severe Bleeding / Cut</option>
                  <option value="FRACTURE">Suspected Fracture / Injury</option>
                  <option value="BURNS">Heat Burns / Scalds</option>
                  <option value="BREATHING_DISTRESS">Breathing Difficulty / Asthma</option>
                  <option value="CHOKING">Choking / Airway Obstruction</option>
                  <option value="CARDIAC_DISTRESS">Chest Pain / Unresponsiveness</option>
                </FormSelect>
              </FormField>

              <FormField label="What is happening right now?" htmlFor="citSymptoms" required>
                <FormTextarea
                  id="citSymptoms"
                  rows={4}
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="e.g. Person slipped and fell, complains of knee pain, fully conscious."
                  required
                />
              </FormField>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Quick emergency presets:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <SecondaryButton
                    size="sm"
                    onClick={() => {
                      setEmergencyType('BLEEDING');
                      setSymptoms(
                        'Deep laceration on forearm from broken glass, active bleeding, person is seated and conscious.'
                      );
                    }}
                  >
                    Deep Bleeding
                  </SecondaryButton>
                  <SecondaryButton
                    size="sm"
                    onClick={() => {
                      setEmergencyType('BURNS');
                      setSymptoms(
                        'Hot oil burn on hands, skin is red and blistering, urgent cooling advice needed.'
                      );
                    }}
                  >
                    Heat Burn
                  </SecondaryButton>
                  <SecondaryButton
                    size="sm"
                    onClick={() => {
                      setEmergencyType('CHOKING');
                      setSymptoms(
                        'Adult person is choking on food, unable to speak or cough effectively, clutching throat.'
                      );
                    }}
                  >
                    Choking Adult
                  </SecondaryButton>
                </div>
              </div>

              <PrimaryButton
                type="submit"
                fullWidth
                isLoading={isLoading}
                leftIcon={<Sparkles className="h-4 w-4" />}
              >
                {isLoading ? 'Analyzing Safety Guidelines...' : 'Get Immediate First-Aid Steps'}
              </PrimaryButton>
            </form>
          </div>

          <div className="lg:col-span-7">
            {result ? (
              <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase text-[var(--text-secondary)]">
                      Triage Level:
                    </span>
                    <StatusBadge status={result.triageLevel} variant="triage" />
                  </div>
                  <span className="rounded-md border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-blue-300">
                    {result.providerSource}
                  </span>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Situation Summary
                  </h3>
                  <p className="text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
                    {result.summary}
                  </p>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Immediate Action Steps
                  </h3>
                  {result.immediateActionSteps.map((step, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 text-xs"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white font-bold text-[10px]">
                        {idx + 1}
                      </span>
                      <p className="font-medium text-[var(--text-primary)] leading-relaxed">{step}</p>
                    </div>
                  ))}
                </div>

                <p className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 text-[11px] text-[var(--text-secondary)]">
                  First-aid steps support immediate stabilization and do not replace emergency medical evaluation.
                </p>
              </div>
            ) : (
              <EmptyState
                icon={<Sparkles className="h-6 w-6 text-[#2563EB]" />}
                title="First-Aid Guidance Ready"
                description="Select an emergency category or describe symptoms on the left to generate immediate first-aid steps."
                className="h-full min-h-[340px]"
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  // CLINICAL STAFF / RESPONDER / ADMIN VIEW
  return (
    <div className="space-y-6">
      <PageHeader
        title="Gemini AI Clinical Triage & Handoff Assistant"
        description="Structured trauma severity rating, field responder steps, and hospital ER bay readiness dossiers."
        icon={<Stethoscope className="h-5 w-5 text-[#2563EB]" />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
          <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2 pb-2 border-b border-[var(--border-color)]">
            <Stethoscope className="h-4 w-4 text-[#2563EB]" />
            Clinical Intake Parameters
          </h2>

          <form onSubmit={handleEvaluate} className="space-y-4">
            <FormField label="Emergency Classification" htmlFor="clinEmergencyType">
              <FormSelect
                id="clinEmergencyType"
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value)}
              >
                <option value="FALL_IMPACT">ESP32 / Wearable Sensor Impact</option>
                <option value="TRAUMA_VEHICULAR">High Velocity Collision</option>
                <option value="CARDIAC_ARREST">Cardiac Arrest / Arrhythmia</option>
                <option value="SEVERE_RESPIRATORY">Respiratory Distress / Anaphylaxis</option>
                <option value="NEUROLOGICAL_STROKE">Suspected Acute Stroke / Seizure</option>
              </FormSelect>
            </FormField>

            <FormField label="Clinical Observations & Vitals" htmlFor="clinSymptoms" required>
              <FormTextarea
                id="clinSymptoms"
                rows={4}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="Enter sensor telemetry, consciousness, heart rate, SpO2, or visible injuries..."
                required
              />
            </FormField>

            <FormField label="Patient Medical Profile Notes" htmlFor="clinNotes">
              <FormInput
                id="clinNotes"
                type="text"
                value={patientProfile}
                onChange={(e) => setPatientProfile(e.target.value)}
              />
            </FormField>

            <PrimaryButton
              type="submit"
              fullWidth
              isLoading={isLoading}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              {isLoading
                ? 'Running Gemini Clinical Evaluation...'
                : 'Generate Clinical Handoff Dossier'}
            </PrimaryButton>
          </form>
        </div>

        <div className="lg:col-span-7">
          {result ? (
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase text-[var(--text-secondary)]">
                    Assessment:
                  </span>
                  <StatusBadge status={result.triageLevel} variant="triage" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-blue-300">
                    {result.providerSource}
                  </span>
                  <SecondaryButton
                    size="sm"
                    onClick={handleCopyReport}
                    leftIcon={
                      copied ? (
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )
                    }
                  >
                    {copied ? 'Copied' : 'Copy Dossier'}
                  </SecondaryButton>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Executive Clinical Summary
                </h3>
                <p className="text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
                  {result.summary}
                </p>
              </div>

              {result.immediateActionSteps.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Immediate First-Responder Protocols
                  </h3>
                  {result.immediateActionSteps.map((step, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-2.5 text-xs"
                    >
                      <span className="font-bold text-[#2563EB] shrink-0">{idx + 1}.</span>
                      <span className="font-medium text-[var(--text-primary)]">{step}</span>
                    </div>
                  ))}
                </div>
              )}

              {result.hospitalPrepRecommendations.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Hospital Trauma Unit Recommendations
                  </h3>
                  {result.hospitalPrepRecommendations.map((prep, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 p-2.5 text-xs"
                    >
                      <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
                      <span className="font-medium text-[var(--text-primary)]">{prep}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              icon={<Sparkles className="h-6 w-6 text-[#2563EB]" />}
              title="AI Clinical Engine Ready"
              description="Submit patient observations and vitals to generate trauma ratings and ER readiness checklists."
              className="h-full min-h-[340px]"
            />
          )}
        </div>
      </div>
    </div>
  );
};
