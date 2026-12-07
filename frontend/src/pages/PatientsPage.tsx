import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CreditCard,
  Download,
  Edit3,
  FileText,
  Heart,
  Paperclip,
  PlusCircle,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { patientApi } from '../api/patients';
import { contactApi } from '../api/contacts';
import { fileApi, type MedicalDocument } from '../api/files';
import { useAuthStore } from '../store/authStore';
import type { EmergencyContact, MedicalExpense, User } from '../types';
import { Modal } from '../components/common/Modal';
import { StatusBadge } from '../components/common/Badge';
import {
  ConfirmationDialog,
  EmptyState,
  FormField,
  FormInput,
  FormSelect,
  IconButton,
  PageHeader,
  PrimaryButton,
  SearchInput,
  SecondaryButton,
} from '../components/ui';

export const PatientsPage: React.FC = () => {
  const { user, updateProfile } = useAuthStore();
  const [patients, setPatients] = useState<User[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<User | null>(null);
  const [expenses, setExpenses] = useState<MedicalExpense[]>([]);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [isExpensesModalOpen, setIsExpensesModalOpen] = useState(false);
  const [isIdCardOpen, setIsIdCardOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [isEditMedicalOpen, setIsEditMedicalOpen] = useState(false);
  const [editBloodGroup, setEditBloodGroup] = useState(user?.bloodGroup || '');
  const [editAllergies, setEditAllergies] = useState(user?.allergies || '');
  const [editConditions, setEditConditions] = useState(user?.medicalConditions || '');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  const [isAddContactOpen, setIsAddContactOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactRelation, setContactRelation] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [isAddingContact, setIsAddingContact] = useState(false);

  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deleteDocId, setDeleteDocId] = useState<number | null>(null);

  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('1200.00');
  const [expenseCategory, setExpenseCategory] = useState<
    'AMBULANCE' | 'EMERGENCY_ICU' | 'MEDICATION'
  >('AMBULANCE');

  const isCitizen = user?.role === 'CITIZEN';

  useEffect(() => {
    if (user) {
      setEditBloodGroup(user.bloodGroup || '');
      setEditAllergies(user.allergies || '');
      setEditConditions(user.medicalConditions || '');
    }
  }, [user]);

  const loadDocuments = async () => {
    try {
      const data = await fileApi.getMyDocuments();
      setDocuments(data);
    } catch (err) {
      console.error('Failed to load medical documents:', err);
    }
  };

  const loadContacts = async () => {
    try {
      const data = await contactApi.getContacts();
      setContacts(data);
    } catch (err) {
      console.error('Failed to load emergency contacts:', err);
    }
  };

  useEffect(() => {
    if (!isCitizen) {
      patientApi.getPatients('CITIZEN').then(setPatients).catch(console.error);
    } else {
      patientApi.getMyExpenses().then(setExpenses).catch(console.error);
      loadContacts();
      loadDocuments();
    }
  }, [isCitizen]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('File exceeds 10MB limit.');
      return;
    }
    setIsUploadingFile(true);
    setUploadError(null);
    try {
      await fileApi.uploadFile(file, 'MEDICAL_RECORD');
      await loadDocuments();
    } catch (err: any) {
      setUploadError(err.response?.data?.message || 'Failed to upload document.');
    } finally {
      setIsUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleConfirmDeleteDocument = async () => {
    if (deleteDocId === null) return;
    try {
      await fileApi.deleteFile(deleteDocId);
      setDocuments((prev) => prev.filter((d) => d.id !== deleteDocId));
      setDeleteDocId(null);
    } catch (err: any) {
      setUploadError(err.response?.data?.message || 'Failed to delete document.');
      setDeleteDocId(null);
    }
  };

  const handleUpdateMedicalProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdatingProfile(true);
    try {
      await updateProfile({
        bloodGroup: editBloodGroup.trim() ? editBloodGroup.trim() : undefined,
        allergies: editAllergies.trim() ? editAllergies.trim() : undefined,
        medicalConditions: editConditions.trim() ? editConditions.trim() : undefined,
      });
      setIsEditMedicalOpen(false);
    } catch (err) {
      console.error('Failed to update medical profile:', err);
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim()) return;
    setIsAddingContact(true);
    try {
      await contactApi.addContact({
        name: contactName.trim(),
        relationship: contactRelation.trim() || 'Emergency Contact',
        phoneNumber: contactPhone.trim(),
        isPrimary: contacts.length === 0,
      });
      setContactName('');
      setContactRelation('');
      setContactPhone('');
      setIsAddContactOpen(false);
      await loadContacts();
    } catch (err) {
      console.error('Failed to add contact:', err);
    } finally {
      setIsAddingContact(false);
    }
  };

  const handleDeleteContact = async (id: number) => {
    try {
      await contactApi.deleteContact(id);
      await loadContacts();
    } catch (err) {
      console.error('Failed to delete contact:', err);
    }
  };

  const openExpensesModal = async (patient: User) => {
    setSelectedPatient(patient);
    try {
      const data = await patientApi.getMyExpenses();
      setExpenses(data);
      setIsExpensesModalOpen(true);
    } catch (e) {
      console.error(e);
    }
  };

  const openIdCard = (patient: User) => {
    setSelectedPatient(patient);
    setIsIdCardOpen(true);
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await patientApi.createExpense({
        category: expenseCategory,
        description: expenseDesc,
        amount: parseFloat(expenseAmount),
        status: 'VERIFIED',
      });
      const data = await patientApi.getMyExpenses();
      setExpenses(data);
      setIsAddExpenseOpen(false);
      setExpenseDesc('');
    } catch (err) {
      console.error(err);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredPatients = patients.filter(
    (p) =>
      q === '' ||
      p.fullName.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      (p.bloodGroup && p.bloodGroup.toLowerCase().includes(q)) ||
      (p.medicalConditions && p.medicalConditions.toLowerCase().includes(q))
  );

  // CITIZEN / PATIENT UNIFIED VIEW
  if (isCitizen) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="My Digital Medical ID & Emergency Health Dossier"
          description="Unified Citizen / Patient medical profile, allergies, emergency contacts, documents, and care invoices."
          icon={<Heart className="h-5 w-5 text-[#DC2626]" />}
          actions={
            <>
              <SecondaryButton
                size="sm"
                tone="blue"
                leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                onClick={() => setIsEditMedicalOpen(true)}
              >
                Update Medical Profile
              </SecondaryButton>
              <SecondaryButton
                size="sm"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() => window.print()}
              >
                Print Emergency ID Card
              </SecondaryButton>
            </>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Digital Medical ID & Contacts */}
          <div className="lg:col-span-6">
            <section className="rounded-xl border border-[var(--border-color)] border-t-4 border-t-[#DC2626] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--border-color)]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#DC2626] text-white font-bold text-sm tabular-nums">
                    {user?.bloodGroup || <Activity className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[var(--text-primary)] truncate">
                      {user?.fullName || 'Citizen User'}
                    </h3>
                    <p className="text-xs font-mono text-[var(--text-secondary)]">
                      {user?.phoneNumber || 'Phone not provided'}
                    </p>
                  </div>
                </div>
                <span className="rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-[11px] font-bold text-[#DC2626] dark:text-rose-300 shrink-0">
                  Blood: {user?.bloodGroup || 'Unset'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
                    Known Allergies
                  </span>
                  <span
                    className={
                      user?.allergies
                        ? 'font-semibold text-[#DC2626] dark:text-rose-300'
                        : 'text-[var(--text-secondary)] italic'
                    }
                  >
                    {user?.allergies || 'Not provided.'}
                  </span>
                </div>
                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
                    Chronic Conditions
                  </span>
                  <span
                    className={
                      user?.medicalConditions
                        ? 'font-medium text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] italic'
                    }
                  >
                    {user?.medicalConditions || 'Not provided.'}
                  </span>
                </div>
              </div>

              {/* Emergency Contacts */}
              <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Verified Emergency Contacts ({contacts.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAddContactOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline no-print"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add Contact
                  </button>
                </div>

                {contacts.length === 0 ? (
                  <p className="text-[var(--text-secondary)] italic">No contacts added yet.</p>
                ) : (
                  <div className="space-y-2">
                    {contacts.map((contact) => (
                      <div
                        key={contact.id}
                        className="flex items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--text-primary)] truncate">
                            {contact.name}{' '}
                            <span className="font-normal text-[var(--text-secondary)]">
                              ({contact.relationship})
                            </span>
                          </p>
                          <p className="text-[11px] font-mono text-[var(--text-secondary)]">
                            {contact.phoneNumber}
                          </p>
                        </div>
                        <IconButton
                          label={`Remove contact ${contact.name}`}
                          size="sm"
                          tone="danger"
                          className="no-print"
                          onClick={() => handleDeleteContact(contact.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#10B981]" />
                <span>
                  Protected by HIPAA & DPDP standards. Shared with responders and receiving
                  hospitals only during active dispatches.
                </span>
              </div>
            </section>
          </div>

          {/* Medical Documents & Care Costs */}
          <div className="lg:col-span-6 space-y-5">
            <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#2563EB]" />
                  Medical Documents & Prescriptions
                </h3>
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{isUploadingFile ? 'Uploading...' : 'Upload File'}</span>
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    onChange={handleFileUpload}
                    disabled={isUploadingFile}
                    className="hidden"
                  />
                </label>
              </div>

              {uploadError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 p-2.5 text-xs text-[#DC2626] dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {documents.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--text-secondary)]">
                  <Paperclip className="h-5 w-5 mx-auto mb-1.5 opacity-60" />
                  No medical reports uploaded yet. Upload PDF reports, scans, or prescriptions (&lt;10MB).
                </div>
              ) : (
                <div className="space-y-2">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <FileText className="h-4 w-4 shrink-0 text-[#2563EB]" />
                        <div className="truncate">
                          <p className="font-semibold text-[var(--text-primary)] truncate">
                            {doc.originalFileName || doc.fileName}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {((doc.fileSizeBytes || 0) / 1024).toFixed(1)} KB ·{' '}
                            {new Date(doc.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={doc.fileUrl || fileApi.getDownloadUrl(doc.id)}
                          target="_blank"
                          rel="noreferrer"
                          title="Download document"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                        <IconButton
                          label={`Delete ${doc.originalFileName || doc.fileName}`}
                          size="sm"
                          tone="danger"
                          onClick={() => setDeleteDocId(doc.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </IconButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-[var(--text-secondary)]">
                Files are encrypted in cloud storage with signed URL access during trauma handoffs.
              </p>
            </section>

            {/* Transparent Care Costs */}
            <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2 pb-2 border-b border-[var(--border-color)]">
                <CreditCard className="h-4 w-4 text-[#2563EB]" />
                Emergency Care Costs & Invoices
              </h3>

              {expenses.length === 0 ? (
                <p className="py-5 text-center text-xs text-[var(--text-secondary)]">
                  No emergency hospitalization or ambulance expenses recorded.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {expenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {exp.description}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          {exp.category} · Invoice #{exp.id} ·{' '}
                          {new Date(exp.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                          ₹{exp.amount.toFixed(2)}
                        </p>
                        <StatusBadge status={exp.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Edit Medical Profile Modal */}
        <Modal
          isOpen={isEditMedicalOpen}
          onClose={() => setIsEditMedicalOpen(false)}
          title="Update Medical Profile"
          subtitle="Record verified emergency medical parameters"
          maxWidth="sm"
        >
          <form onSubmit={handleUpdateMedicalProfile} className="space-y-4">
            <FormField label="Blood Group" htmlFor="editBloodGroup">
              <FormSelect
                id="editBloodGroup"
                value={editBloodGroup}
                onChange={(e) => setEditBloodGroup(e.target.value)}
              >
                <option value="">Not provided</option>
                <option value="A+">A+</option>
                <option value="A-">A-</option>
                <option value="B+">B+</option>
                <option value="B-">B-</option>
                <option value="AB+">AB+</option>
                <option value="AB-">AB-</option>
                <option value="O+">O+</option>
                <option value="O-">O-</option>
              </FormSelect>
            </FormField>

            <FormField label="Known Allergies" htmlFor="editAllergies">
              <FormInput
                id="editAllergies"
                type="text"
                value={editAllergies}
                onChange={(e) => setEditAllergies(e.target.value)}
                placeholder="e.g. Penicillin, Peanuts"
              />
            </FormField>

            <FormField label="Chronic Medical Conditions" htmlFor="editConditions">
              <FormInput
                id="editConditions"
                type="text"
                value={editConditions}
                onChange={(e) => setEditConditions(e.target.value)}
                placeholder="e.g. Hypertension, Diabetes"
              />
            </FormField>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
              <SecondaryButton size="sm" onClick={() => setIsEditMedicalOpen(false)}>
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" size="sm" isLoading={isUpdatingProfile}>
                Save Profile
              </PrimaryButton>
            </div>
          </form>
        </Modal>

        {/* Add Contact Modal */}
        <Modal
          isOpen={isAddContactOpen}
          onClose={() => setIsAddContactOpen(false)}
          title="Add Emergency Contact"
          subtitle="Contacts receive immediate alerts during active emergencies"
          maxWidth="sm"
        >
          <form onSubmit={handleAddContact} className="space-y-4">
            <FormField label="Full Name" htmlFor="contactName" required>
              <FormInput
                id="contactName"
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Ramesh Kumar"
                required
              />
            </FormField>

            <FormField label="Relationship" htmlFor="contactRelation">
              <FormInput
                id="contactRelation"
                type="text"
                value={contactRelation}
                onChange={(e) => setContactRelation(e.target.value)}
                placeholder="e.g. Brother, Parent, Spouse"
              />
            </FormField>

            <FormField label="Phone Number" htmlFor="contactPhone" required>
              <FormInput
                id="contactPhone"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                required
              />
            </FormField>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
              <SecondaryButton size="sm" onClick={() => setIsAddContactOpen(false)}>
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" size="sm" isLoading={isAddingContact}>
                Add Contact
              </PrimaryButton>
            </div>
          </form>
        </Modal>

        <ConfirmationDialog
          isOpen={deleteDocId !== null}
          onClose={() => setDeleteDocId(null)}
          onConfirm={handleConfirmDeleteDocument}
          title="Delete Medical Document?"
          description="This permanently removes the file from encrypted storage. First responders will no longer see it during handoffs."
          confirmLabel="Delete Document"
          tone="danger"
        />
      </div>
    );
  }

  // ADMIN / STAFF DIRECTORY VIEW
  return (
    <div className="space-y-6">
      <PageHeader
        title="Citizen / Patient Care Registry & Dossiers"
        description="Registered citizens and patients, verified blood groups, chronic medical notes, and emergency billing history."
        icon={<Users className="h-5 w-5 text-[#2563EB]" />}
      />

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search by citizen/patient name, email, blood group, or condition..."
          className="flex-1 max-w-md"
        />
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          Showing {filteredPatients.length} registered citizens / patients
        </span>
      </div>

      {filteredPatients.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No patients match search criteria"
          description="Try clearing the search query or checking patient spelling."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPatients.map((patient) => (
            <article
              key={patient.id}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 text-xs font-bold text-[#2563EB] dark:text-blue-300">
                      {patient.bloodGroup || 'N/A'}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                        {patient.fullName}
                      </h3>
                      <p className="text-xs font-mono text-[var(--text-secondary)] truncate">
                        {patient.phoneNumber || 'Phone unlisted'}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status="CITIZEN" variant="role" />
                </div>

                <div className="space-y-1.5 text-xs pt-3 border-t border-[var(--border-color)]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Blood Group</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {patient.bloodGroup || 'Not provided'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Allergies</span>
                    <span className="font-semibold text-[#DC2626] dark:text-rose-300">
                      {patient.allergies || 'Not recorded'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Conditions</span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {patient.medicalConditions || 'None recorded'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Account</span>
                    <span className="truncate max-w-[165px] font-mono text-[11px] text-[var(--text-secondary)]">
                      {patient.email}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[var(--border-color)]">
                <SecondaryButton
                  size="sm"
                  fullWidth
                  leftIcon={<FileText className="h-3.5 w-3.5 text-[#2563EB]" />}
                  onClick={() => openIdCard(patient)}
                >
                  Medical ID
                </SecondaryButton>
                <SecondaryButton
                  size="sm"
                  fullWidth
                  leftIcon={<CreditCard className="h-3.5 w-3.5 text-[#10B981]" />}
                  onClick={() => openExpensesModal(patient)}
                >
                  Expenses
                </SecondaryButton>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* ID Card Modal */}
      <Modal
        isOpen={isIdCardOpen}
        onClose={() => setIsIdCardOpen(false)}
        title="Digital Emergency Health ID Card"
        subtitle="Verified Patient Medical Dossier"
        maxWidth="sm"
      >
        {selectedPatient && (
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
              <div>
                <h4 className="text-base font-bold text-[var(--text-primary)]">
                  {selectedPatient.fullName}
                </h4>
                <p className="text-xs font-mono text-[var(--text-secondary)]">
                  {selectedPatient.phoneNumber || 'Phone unlisted'}
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-[#DC2626] text-white flex items-center justify-center font-bold text-xs">
                {selectedPatient.bloodGroup || 'N/A'}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <p>
                <span className="text-[var(--text-secondary)]">Blood Group: </span>
                <strong className="text-[var(--text-primary)]">
                  {selectedPatient.bloodGroup || 'Not provided'}
                </strong>
              </p>
              <p>
                <span className="text-[var(--text-secondary)]">Allergies: </span>
                <strong className="text-[#DC2626] dark:text-rose-300">
                  {selectedPatient.allergies || 'Not recorded'}
                </strong>
              </p>
              <p>
                <span className="text-[var(--text-secondary)]">Conditions: </span>
                <strong className="text-[var(--text-primary)]">
                  {selectedPatient.medicalConditions || 'None recorded'}
                </strong>
              </p>
              <p>
                <span className="text-[var(--text-secondary)]">Email: </span>
                <span className="font-mono text-[var(--text-secondary)]">
                  {selectedPatient.email}
                </span>
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <PrimaryButton size="sm" onClick={() => setIsIdCardOpen(false)}>
                Close Dossier
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>

      {/* Expenses Modal */}
      <Modal
        isOpen={isExpensesModalOpen}
        onClose={() => setIsExpensesModalOpen(false)}
        title={`Medical Care Costs — ${selectedPatient?.fullName || ''}`}
        subtitle="Hospitalization & Dispatch Billing History"
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--text-secondary)]">Verified Billing Records</span>
            <PrimaryButton
              size="sm"
              leftIcon={<PlusCircle className="h-3.5 w-3.5" />}
              onClick={() => setIsAddExpenseOpen(true)}
            >
              Add Care Charge
            </PrimaryButton>
          </div>

          <div className="space-y-2">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-bold text-[var(--text-primary)]">{exp.description}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {exp.category} · #{exp.id}
                  </p>
                </div>
                <div className="text-right space-y-1">
                  <p className="font-bold text-[var(--text-primary)] tabular-nums">
                    ₹{exp.amount.toFixed(2)}
                  </p>
                  <StatusBadge status={exp.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Add Expense Modal */}
      <Modal
        isOpen={isAddExpenseOpen}
        onClose={() => setIsAddExpenseOpen(false)}
        title="Add Emergency Care Charge"
        subtitle="Log verified service expense for patient care"
        maxWidth="sm"
      >
        <form onSubmit={handleAddExpense} className="space-y-4">
          <FormField label="Category" htmlFor="expenseCat">
            <FormSelect
              id="expenseCat"
              value={expenseCategory}
              onChange={(e) => setExpenseCategory(e.target.value as any)}
            >
              <option value="AMBULANCE">Emergency Ambulance Transit</option>
              <option value="EMERGENCY_ICU">ICU Trauma Stabilization</option>
              <option value="MEDICATION">Critical Medication & Infusion</option>
            </FormSelect>
          </FormField>

          <FormField label="Description" htmlFor="expenseDesc" required>
            <FormInput
              id="expenseDesc"
              type="text"
              value={expenseDesc}
              onChange={(e) => setExpenseDesc(e.target.value)}
              placeholder="e.g. ALS Ambulance Oxygen Support"
              required
            />
          </FormField>

          <FormField label="Amount (INR)" htmlFor="expenseAmt" required>
            <FormInput
              id="expenseAmt"
              type="number"
              step="any"
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              required
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
            <SecondaryButton size="sm" onClick={() => setIsAddExpenseOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm">
              Save Charge
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
