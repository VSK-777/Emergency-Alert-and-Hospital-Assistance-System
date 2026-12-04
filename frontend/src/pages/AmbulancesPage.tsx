import React, { useEffect, useState } from 'react';
import {
  Ambulance as AmbulanceIcon,
  Building2,
  Phone,
  PlusCircle,
  RefreshCw,
  User as UserIcon,
} from 'lucide-react';
import { ambulanceApi } from '../api/ambulances';
import { hospitalApi } from '../api/hospitals';
import { useAuthStore } from '../store/authStore';
import type { Ambulance, AmbulanceStatus, Hospital } from '../types';
import { StatusBadge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { VVIT_CAMPUS } from '../config/vvitLocation';
import {
  EmptyState,
  FormField,
  FormInput,
  FormSelect,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';
import { cn } from '../utils/cn';

const AMBULANCE_TABS = ['ALL', 'AVAILABLE', 'EN_ROUTE', 'AT_SCENE', 'COMPLETED', 'MAINTENANCE'];

export const AmbulancesPage: React.FC = () => {
  const [ambulances, setAmbulances] = useState<Ambulance[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const { user } = useAuthStore();
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newVehicleNumber, setNewVehicleNumber] = useState('');
  const [newType, setNewType] = useState<'ALS' | 'BLS'>('ALS');
  const [newDriverName, setNewDriverName] = useState('');
  const [newDriverPhone, setNewDriverPhone] = useState('');
  const [newHospitalId, setNewHospitalId] = useState<number>(0);
  const [newEquipment, setNewEquipment] = useState('Ventilator, Defibrillator, Oxygen');

  const canManageFleet = user?.role === 'ADMIN' || user?.role === 'HOSPITAL_STAFF';

  const loadData = () => {
    ambulanceApi.getAmbulances().then(setAmbulances).catch(() => {});
    hospitalApi
      .getHospitals()
      .then((list) => {
        setHospitals(list);
        if (list.length > 0) {
          setNewHospitalId((prev) => (prev > 0 ? prev : list[0].id));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleStatusChange = async (id: number, newStatus: AmbulanceStatus) => {
    try {
      await ambulanceApi.updateStatus(id, newStatus);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedHospital = hospitals.find((h) => h.id === newHospitalId);
      await ambulanceApi.createAmbulance({
        vehicleNumber: newVehicleNumber,
        vehicleType: newType,
        driverName: newDriverName,
        driverPhone: newDriverPhone,
        hospitalId: newHospitalId,
        equipment: newEquipment,
        latitude: selectedHospital?.latitude ?? VVIT_CAMPUS.lat,
        longitude: selectedHospital?.longitude ?? VVIT_CAMPUS.lng,
      });
      loadData();
      setIsCreateOpen(false);
      setNewVehicleNumber('');
      setNewDriverName('');
      setNewDriverPhone('');
    } catch (err) {
      console.error(err);
    }
  };

  const filteredAmbulances = ambulances.filter((a) =>
    statusFilter === 'ALL' ? true : a.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ambulance Fleet & Dispatch Operations"
        description="Real-time ALS/BLS unit availability, onboard equipment readiness, and receiving hospital stationing."
        icon={<AmbulanceIcon className="h-5 w-5 text-[#F59E0B]" />}
        actions={
          <>
            <SecondaryButton
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={loadData}
            >
              Refresh
            </SecondaryButton>
            {canManageFleet && (
              <PrimaryButton
                size="sm"
                leftIcon={<PlusCircle className="h-4 w-4" />}
                onClick={() => setIsCreateOpen(true)}
              >
                Register Ambulance
              </PrimaryButton>
            )}
          </>
        }
      />

      {/* Status Filter Strip */}
      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {AMBULANCE_TABS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors shrink-0',
                statusFilter === st
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          Showing {filteredAmbulances.length} of {ambulances.length} vehicles
        </span>
      </div>

      {filteredAmbulances.length === 0 ? (
        <EmptyState
          icon={<AmbulanceIcon className="h-5 w-5" />}
          title="No ambulances match status filter"
          description="Switch status filter above or register a new ambulance unit."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAmbulances.map((amb) => (
            <article
              key={amb.id}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/35 text-[#F59E0B] dark:text-amber-400">
                      <AmbulanceIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold font-mono text-[var(--text-primary)] truncate">
                        {amb.vehicleNumber}
                      </h3>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">
                        {amb.vehicleType === 'ALS'
                          ? 'Advanced Life Support (ALS)'
                          : 'Basic Life Support (BLS)'}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={amb.status} />
                </div>

                <div className="space-y-2 text-xs pt-3 border-t border-[var(--border-color)]">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                      <UserIcon className="h-3.5 w-3.5" />
                      Driver
                    </span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {amb.driverName}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5" />
                      Direct Phone
                    </span>
                    <a
                      href={`tel:${amb.driverPhone}`}
                      className="text-[#2563EB] dark:text-[#38BDF8] hover:underline font-mono font-medium"
                    >
                      {amb.driverPhone}
                    </a>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5" />
                      Station Base
                    </span>
                    <span className="font-medium text-[var(--text-primary)] truncate max-w-[165px]">
                      {amb.hospital?.name || 'Unassigned Base'}
                    </span>
                  </div>
                  {amb.equipment && (
                    <div className="pt-1 text-[11px] text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">Kit: </span>
                      {amb.equipment}
                    </div>
                  )}
                </div>
              </div>

              {canManageFleet && (
                <div className="pt-3 border-t border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Set State:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <SecondaryButton
                      size="sm"
                      tone="success"
                      disabled={amb.status === 'AVAILABLE'}
                      onClick={() => handleStatusChange(amb.id, 'AVAILABLE')}
                    >
                      Available
                    </SecondaryButton>
                    <SecondaryButton
                      size="sm"
                      disabled={amb.status === 'EN_ROUTE'}
                      onClick={() => handleStatusChange(amb.id, 'EN_ROUTE')}
                    >
                      En Route
                    </SecondaryButton>
                    <SecondaryButton
                      size="sm"
                      disabled={amb.status === 'MAINTENANCE'}
                      onClick={() => handleStatusChange(amb.id, 'MAINTENANCE')}
                    >
                      Service
                    </SecondaryButton>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Register Ambulance Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Register Response Ambulance"
        subtitle="Add a licensed emergency ambulance unit to the dispatch fleet"
        maxWidth="md"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <FormField label="Vehicle Registration Number" htmlFor="ambVehicleNo" required>
            <FormInput
              id="ambVehicleNo"
              type="text"
              value={newVehicleNumber}
              onChange={(e) => setNewVehicleNumber(e.target.value)}
              placeholder="e.g. AP 07 TA 4421"
              required
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Vehicle Type" htmlFor="ambType">
              <FormSelect
                id="ambType"
                value={newType}
                onChange={(e) => setNewType(e.target.value as 'ALS' | 'BLS')}
              >
                <option value="ALS">Advanced Life Support (ALS)</option>
                <option value="BLS">Basic Life Support (BLS)</option>
              </FormSelect>
            </FormField>

            <FormField label="Assigned Base Hospital" htmlFor="ambHosp">
              <FormSelect
                id="ambHosp"
                value={newHospitalId}
                onChange={(e) => setNewHospitalId(Number(e.target.value))}
              >
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </FormSelect>
            </FormField>
          </div>

          <FormField label="Driver Full Name" htmlFor="ambDriverName" required>
            <FormInput
              id="ambDriverName"
              type="text"
              value={newDriverName}
              onChange={(e) => setNewDriverName(e.target.value)}
              placeholder="e.g. Venkat Reddy K"
              required
            />
          </FormField>

          <FormField label="Driver Mobile Number" htmlFor="ambDriverPhone" required>
            <FormInput
              id="ambDriverPhone"
              type="text"
              value={newDriverPhone}
              onChange={(e) => setNewDriverPhone(e.target.value)}
              placeholder="e.g. +91 98765 43230"
              required
            />
          </FormField>

          <FormField label="Onboard Medical Equipment" htmlFor="ambEquip">
            <FormInput
              id="ambEquip"
              type="text"
              value={newEquipment}
              onChange={(e) => setNewEquipment(e.target.value)}
              placeholder="Ventilator, Defibrillator, Suction, Oxygen"
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
            <SecondaryButton size="sm" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm">
              Register Ambulance
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
