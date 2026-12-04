import React, { useEffect, useState } from 'react';
import { Award, Save, Server, Settings, User as UserIcon } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { authApi } from '../api/auth';
import { StatusBadge } from '../components/common/Badge';
import {
  EmergencyAlertBanner,
  FormField,
  FormInput,
  FormSelect,
  FormTextarea,
  PageHeader,
  PrimaryButton,
} from '../components/ui';

export const SettingsPage: React.FC = () => {
  const { user, setUser } = useAuthStore();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || '');
  const [bloodGroup, setBloodGroup] = useState(user?.bloodGroup || '');
  const [allergies, setAllergies] = useState(user?.allergies || '');
  const [medicalConditions, setMedicalConditions] = useState(user?.medicalConditions || '');

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || '');
      setPhoneNumber(user.phoneNumber || '');
      setBloodGroup(user.bloodGroup || '');
      setAllergies(user.allergies || '');
      setMedicalConditions(user.medicalConditions || '');
    }
  }, [user]);

  const [isSaving, setIsSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSavedFeedback(false);
    try {
      const updated = await authApi.updateProfile({
        fullName,
        phoneNumber,
        bloodGroup,
        allergies,
        medicalConditions,
      });
      setUser(updated);
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 3000);
    } catch (err) {
      console.error('Failed to update profile:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile Configuration & Account Parameters"
        description="Personal emergency medical parameters, verified contact details, and institutional project dossier."
        icon={<Settings className="h-5 w-5 text-[#2563EB]" />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Emergency Medical Profile Form */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
            <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-[#2563EB]" />
              Emergency Medical Profile
            </h2>
            {user && <StatusBadge status={user.role} variant="role" />}
          </div>

          {savedFeedback && (
            <EmergencyAlertBanner
              tone="success"
              badgeText="SAVED"
              title="Profile synchronized"
              description="Your emergency medical details and contact profile are now up to date."
            />
          )}

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Full Legal Name" htmlFor="setFullName" required>
                <FormInput
                  id="setFullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </FormField>

              <FormField label="Primary Mobile Number" htmlFor="setPhone" required>
                <FormInput
                  id="setPhone"
                  type="text"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Blood Group" htmlFor="setBlood">
                <FormSelect
                  id="setBlood"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                >
                  <option value="">Not provided</option>
                  <option value="A+">A+ (A Positive)</option>
                  <option value="A-">A- (A Negative)</option>
                  <option value="B+">B+ (B Positive)</option>
                  <option value="B-">B- (B Negative)</option>
                  <option value="AB+">AB+ (AB Positive)</option>
                  <option value="AB-">AB- (AB Negative)</option>
                  <option value="O+">O+ (O Positive)</option>
                  <option value="O-">O- (O Negative)</option>
                </FormSelect>
              </FormField>

              <FormField label="Known Drug & Food Allergies" htmlFor="setAllergies">
                <FormInput
                  id="setAllergies"
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="e.g. Penicillin, Peanuts, Sulfa"
                />
              </FormField>
            </div>

            <FormField label="Pre-existing Chronic Medical Conditions" htmlFor="setConditions">
              <FormTextarea
                id="setConditions"
                rows={3}
                value={medicalConditions}
                onChange={(e) => setMedicalConditions(e.target.value)}
                placeholder="e.g. Asthma, Diabetes, Hypertension"
              />
            </FormField>

            <div className="flex justify-end pt-3 border-t border-[var(--border-color)]">
              <PrimaryButton
                type="submit"
                isLoading={isSaving}
                leftIcon={<Save className="h-4 w-4" />}
              >
                {isSaving ? 'Saving Changes...' : 'Save Emergency Profile'}
              </PrimaryButton>
            </div>
          </form>
        </section>

        {/* Right Column: Project Dossier & Admin Diagnostics */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-color)]">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 text-[#2563EB]">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)] leading-tight">
                  Emergency Alert & Hospital Assistance System
                </h3>
                <p className="text-[11px] font-semibold text-[#2563EB] dark:text-[#38BDF8]">
                  Community Service Project (CSP)
                </p>
              </div>
            </div>

            <dl className="space-y-2 text-xs text-[var(--text-secondary)]">
              <div>
                <dt className="inline">Institution: </dt>
                <dd className="inline font-semibold text-[var(--text-primary)]">
                  Vasireddy Venkatadri Institute of Technology (VVIT)
                </dd>
              </div>
              <div>
                <dt className="inline">Department: </dt>
                <dd className="inline font-semibold text-[var(--text-primary)]">
                  Computer Science and Engineering
                </dd>
              </div>
              <div>
                <dt className="inline">Batch: </dt>
                <dd className="inline font-semibold text-[var(--text-primary)]">
                  Batch 8 (Community Service Project)
                </dd>
              </div>
              <div>
                <dt className="inline">Prepared By: </dt>
                <dd className="inline font-bold text-[#2563EB] dark:text-[#38BDF8]">
                  VSK (Reg. No: 24BQ1A054O)
                </dd>
              </div>
              <div>
                <dt className="inline">Project Guide: </dt>
                <dd className="inline font-semibold text-[var(--text-primary)]">
                  Mr. G. Lakshmi Narayana (Assistant Professor)
                </dd>
              </div>
            </dl>
          </section>

          {isAdmin && (
            <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2 pb-2 border-b border-[var(--border-color)]">
                <Server className="h-4 w-4 text-[#2563EB]" />
                Administrative Telemetry Grid
              </h3>

              <div className="space-y-2 text-[var(--text-secondary)]">
                <div className="flex justify-between gap-2">
                  <span>Cloud Shared Backend:</span>
                  <span className="font-mono font-bold text-[#10B981]">
                    Online (Render / Spring Boot)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Real-Time Broadcast:</span>
                  <span className="font-mono font-bold text-[#10B981]">
                    Server-Sent Events (SSE)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>AI Clinical Engine:</span>
                  <span className="font-mono font-bold text-[#2563EB] dark:text-[#38BDF8]">
                    Gemini 1.5 Flash
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Hardware Companion:</span>
                  <span className="font-mono font-bold text-[#10B981]">
                    ESP32 + MPU6050 / MAX30102
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Mobile Companion App:</span>
                  <span className="font-mono font-bold text-[#10B981]">Flutter + Dart</span>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
