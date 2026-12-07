import React, { useEffect, useState } from 'react';
import { Building2, Crosshair, PlusCircle } from 'lucide-react';
import { hospitalApi } from '../api/hospitals';
import { useEmergencyStore } from '../store/emergencyStore';
import { useAuthStore } from '../store/authStore';
import type { Hospital } from '../types';
import { Modal } from '../components/common/Modal';
import { resolvePresentGps } from '../utils/liveGps';
import {
  EmptyState,
  FormField,
  FormInput,
  HospitalCard,
  PageHeader,
  PrimaryButton,
  SearchInput,
  SecondaryButton,
} from '../components/ui';

export const HospitalsPage: React.FC = () => {
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const { activeIncidents } = useEmergencyStore();
  const { user } = useAuthStore();

  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedHospital, setSelectedHospital] = useState<Hospital | null>(null);

  const [editIcus, setEditIcus] = useState(0);
  const [editAmbulances, setEditAmbulances] = useState(0);
  const [editCapacity, setEditCapacity] = useState(0);

  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newLat, setNewLat] = useState<string>('');
  const [newLng, setNewLng] = useState<string>('');

  const canManageHospitals = user?.role === 'ADMIN';
  const isHospitalStaff = user?.role === 'HOSPITAL_STAFF';

  const loadHospitals = () => {
    hospitalApi
      .getHospitals()
      .then((data) => setHospitals(data || []))
      .catch(() => setHospitals([]));
  };

  useEffect(() => {
    loadHospitals();
  }, []);

  const openEditModal = (h: Hospital) => {
    setSelectedHospital(h);
    setEditIcus(h.availableIcus);
    setEditAmbulances(h.availableAmbulances);
    setEditCapacity(h.emergencyCapacity);
    setIsUpdateModalOpen(true);
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHospital) return;
    try {
      await hospitalApi.updateHospital(selectedHospital.id, {
        availableIcus: editIcus,
        availableAmbulances: editAmbulances,
        emergencyCapacity: editCapacity,
      });
      loadHospitals();
      setIsUpdateModalOpen(false);
    } catch (err) {
      console.error('Failed to update hospital:', err);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLat = parseFloat(newLat);
    const parsedLng = parseFloat(newLng);
    if (Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) return;
    try {
      await hospitalApi.createHospital({
        name: newName,
        address: newAddress,
        phoneNumber: newPhone,
        latitude: parsedLat,
        longitude: parsedLng,
        emergencyCapacity: 30,
        availableIcus: 6,
        availableAmbulances: 3,
      });
      loadHospitals();
      setIsCreateModalOpen(false);
      setNewName('');
      setNewAddress('');
      setNewPhone('');
      setNewLat('');
      setNewLng('');
    } catch (err) {
      console.error('Failed to create hospital:', err);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredHospitals = hospitals.filter(
    (h) =>
      q === '' ||
      h.name.toLowerCase().includes(q) ||
      h.address.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Emergency Hospital Network & Readiness"
        description="Real-time ICU bed availability, ambulance capacity, and verified emergency reception centers."
        icon={<Building2 className="h-5 w-5 text-[#2563EB]" />}
        actions={
          canManageHospitals ? (
            <PrimaryButton
              size="sm"
              leftIcon={<PlusCircle className="h-4 w-4" />}
              onClick={() => setIsCreateModalOpen(true)}
            >
              Register Partner Hospital
            </PrimaryButton>
          ) : undefined
        }
      />

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search partner hospitals by name or address..."
          className="flex-1 max-w-md"
        />
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          Showing {filteredHospitals.length} of {hospitals.length} partner facilities
        </span>
      </div>

      {filteredHospitals.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="No partner hospitals found"
          description="Clear search criteria or register a hospital facility to populate the directory."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredHospitals.map((hospital) => {
            const incomingCount = activeIncidents.filter(
              (i) => i.assignedHospitalId === hospital.id
            ).length;
            const canEditThisHospital =
              canManageHospitals || (isHospitalStaff && user?.hospitalId === hospital.id);

            return (
              <HospitalCard
                key={hospital.id}
                hospital={hospital}
                incomingCount={incomingCount}
                canEdit={canEditThisHospital}
                onEdit={openEditModal}
              />
            );
          })}
        </div>
      )}

      {/* Update Capacity Modal */}
      <Modal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        title={`Update Capacity — ${selectedHospital?.name || ''}`}
        subtitle="Authorized hospital bed and fleet capacity controls"
        maxWidth="sm"
      >
        <form onSubmit={handleUpdateSubmit} className="space-y-4">
          <FormField label="Available ICU Beds" htmlFor="hospEditIcus" required>
            <FormInput
              id="hospEditIcus"
              type="number"
              min={0}
              value={editIcus}
              onChange={(e) => setEditIcus(parseInt(e.target.value, 10) || 0)}
              required
            />
          </FormField>

          <FormField label="Available Emergency Ambulances" htmlFor="hospEditAmb" required>
            <FormInput
              id="hospEditAmb"
              type="number"
              min={0}
              value={editAmbulances}
              onChange={(e) => setEditAmbulances(parseInt(e.target.value, 10) || 0)}
              required
            />
          </FormField>

          <FormField label="Total Emergency Capacity" htmlFor="hospEditCap" required>
            <FormInput
              id="hospEditCap"
              type="number"
              min={0}
              value={editCapacity}
              onChange={(e) => setEditCapacity(parseInt(e.target.value, 10) || 0)}
              required
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
            <SecondaryButton size="sm" onClick={() => setIsUpdateModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm">
              Save Capacity
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Register Partner Hospital Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Register Partner Hospital"
        subtitle="Add a licensed emergency medical facility to the dispatch grid"
        maxWidth="md"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <FormField label="Hospital Full Name" htmlFor="hospNewName" required>
            <FormInput
              id="hospNewName"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. NRI General Hospital Emergency Center"
              required
            />
          </FormField>

          <FormField label="Physical Address" htmlFor="hospNewAddr" required>
            <FormInput
              id="hospNewAddr"
              type="text"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              placeholder="e.g. Mangalagiri Main Road, Guntur District"
              required
            />
          </FormField>

          <FormField label="Emergency Trauma Phone" htmlFor="hospNewPhone" required>
            <FormInput
              id="hospNewPhone"
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="e.g. +91 863 2345678"
              required
            />
          </FormField>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Facility GPS Coordinates
              </span>
              <button
                type="button"
                onClick={() => {
                  resolvePresentGps({ timeoutMs: 4500 }).then((gps) => {
                    if (gps) {
                      setNewLat(gps.lat.toFixed(6));
                      setNewLng(gps.lng.toFixed(6));
                    }
                  });
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline"
              >
                <Crosshair className="h-3 w-3" />
                Use My Live GPS
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3.5">
              <FormField label="Latitude" htmlFor="hospNewLat" required>
                <FormInput
                  id="hospNewLat"
                  type="number"
                  step="any"
                  value={newLat}
                  onChange={(e) => setNewLat(e.target.value)}
                  placeholder="Enter GPS latitude"
                  required
                />
              </FormField>
              <FormField label="Longitude" htmlFor="hospNewLng" required>
                <FormInput
                  id="hospNewLng"
                  type="number"
                  step="any"
                  value={newLng}
                  onChange={(e) => setNewLng(e.target.value)}
                  placeholder="Enter GPS longitude"
                  required
                />
              </FormField>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
            <SecondaryButton size="sm" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm">
              Register Facility
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
