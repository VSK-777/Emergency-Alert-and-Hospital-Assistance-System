import React, { useEffect, useState } from 'react';
import { Eye, MapPin, Radio, RefreshCw } from 'lucide-react';
import { useEmergencyStore } from '../store/emergencyStore';
import { useAuthStore } from '../store/authStore';
import { StatusBadge } from '../components/common/Badge';
import { LiveEmergencyMap } from '../components/map/LiveEmergencyMap';
import { EmergencyDetailModal } from '../components/emergencies/EmergencyDetailModal';
import type { EmergencyIncident } from '../types';
import {
  DataTable,
  type DataTableColumn,
  PageHeader,
  PrimaryButton,
  SearchInput,
  SecondaryButton,
} from '../components/ui';
import { cn } from '../utils/cn';

const STATUS_TABS = ['ALL', 'PENDING', 'DISPATCHED', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED'];
const SOURCE_TABS = [
  { id: 'ALL', label: 'All Sources' },
  { id: 'ESP32_HARDWARE', label: 'ESP32 Hardware' },
  { id: 'MOBILE_SOS', label: 'Manual SOS' },
];

export const LiveEmergenciesPage: React.FC = () => {
  const {
    activeIncidents,
    allIncidents,
    fetchActiveIncidents,
    fetchAllIncidents,
    selectedIncident,
    setSelectedIncident,
    updateStatus,
    isLoading,
  } = useEmergencyStore();
  const { user } = useAuthStore();
  const isCitizen = user?.role === 'CITIZEN';

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchActiveIncidents();
    fetchAllIncidents();
    const interval = setInterval(() => {
      fetchActiveIncidents();
      fetchAllIncidents();
    }, 8000);
    return () => clearInterval(interval);
  }, [fetchActiveIncidents, fetchAllIncidents]);

  const ongoingMapIncidents = [
    ...activeIncidents,
    ...allIncidents.filter(
      (inc) =>
        inc.status !== 'RESOLVED' &&
        inc.status !== 'CANCELLED' &&
        !activeIncidents.some((a) => a.id === inc.id)
    ),
  ];

  const filteredIncidents = allIncidents.filter((inc) => {
    const matchesStatus = statusFilter === 'ALL' || inc.status === statusFilter;
    const matchesSource =
      sourceFilter === 'ALL' ||
      inc.source === sourceFilter ||
      (sourceFilter === 'ESP32_HARDWARE' &&
        (inc.source === 'ESP32_HARDWARE' ||
          inc.source === 'ESP32_TRIAGE' ||
          inc.source === 'SMARTWATCH_AUTO' ||
          inc.source === 'SMARTWATCH_SENSOR')) ||
      (sourceFilter === 'MOBILE_SOS' && inc.source === 'MANUAL_SOS');

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      inc.id.toLowerCase().includes(q) ||
      (inc.patientName && inc.patientName.toLowerCase().includes(q)) ||
      (inc.detectionReason && inc.detectionReason.toLowerCase().includes(q));

    return matchesStatus && matchesSource && matchesSearch;
  });

  const columns: DataTableColumn<EmergencyIncident>[] = [
    {
      key: 'id',
      header: 'Incident ID',
      render: (inc) => (
        <span className="font-mono font-bold text-[var(--text-primary)]">
          #{inc.id.slice(0, 12)}
        </span>
      ),
    },
    {
      key: 'source',
      header: 'Source',
      render: (inc) => <StatusBadge status={inc.source} variant="source" />,
    },
    {
      key: 'patient',
      header: 'Patient Profile',
      render: (inc) => (
        <div>
          <p className="font-semibold text-[var(--text-primary)]">
            {inc.patientName || 'Unidentified Patient'}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {inc.bloodGroup || 'Blood unset'}
            {inc.patientPhone ? ` · ${inc.patientPhone}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'details',
      header: 'Detection Summary',
      render: (inc) => (
        <div className="max-w-[240px]">
          <p className="truncate font-medium text-[var(--text-primary)]">
            {inc.detectionReason}
          </p>
          {inc.detectionEvent && (
            <p className="text-[10px] font-mono text-[#DC2626] dark:text-rose-400">
              Impact: {inc.detectionEvent.accelerationMagnitude?.toFixed(2)}G | Gyro:{' '}
              {inc.detectionEvent.angularVelocity?.toFixed(2)} rad/s
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'hospital',
      header: 'Receiving Hospital',
      render: (inc) => (
        <span className="font-semibold text-[#2563EB] dark:text-[#38BDF8]">
          {inc.assignedHospitalName || 'Pending Assignment'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (inc) => <StatusBadge status={inc.status} />,
    },
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: (inc) => (
        <span className="font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
          {new Date(inc.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (inc) => (
        <div
          className="inline-flex items-center gap-1.5 whitespace-nowrap"
          onClick={(e) => e.stopPropagation()}
        >
          <SecondaryButton
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5 text-[#2563EB]" />}
            onClick={() => setSelectedIncident(inc)}
          >
            Inspect
          </SecondaryButton>
          {!isCitizen && inc.status === 'PENDING' && (
            <PrimaryButton
              size="sm"
              variant="danger"
              onClick={() => updateStatus(inc.id, 'DISPATCHED')}
            >
              Dispatch
            </PrimaryButton>
          )}
          {!isCitizen && inc.status === 'DISPATCHED' && (
            <PrimaryButton
              size="sm"
              variant="success"
              onClick={() => updateStatus(inc.id, 'RESOLVED')}
            >
              Resolve
            </PrimaryButton>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isCitizen ? 'My Emergency Incidents' : 'Live Emergency Incident Registry'}
        description={
          isCitizen
            ? 'Real-time feed and dispatch progress of your personal SOS and wearable alerts.'
            : 'Real-time log of all ESP32 automatic accident triggers and manual SOS dispatches.'
        }
        icon={<Radio className="h-5 w-5 text-[#DC2626]" />}
        actions={
          <SecondaryButton
            size="sm"
            isLoading={isLoading}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => fetchAllIncidents()}
          >
            Refresh
          </SecondaryButton>
        }
      />

      {/* Live Accident Zones Spatial View */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#DC2626]" />
              Live Accident Zones Map
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Real-time 500m emergency perimeter across active Phone SOS, Web SOS, ESP32, and Lab triggers.
            </p>
          </div>
        </div>
        <LiveEmergencyMap
          incidents={ongoingMapIncidents}
          height="320px"
          onSelectIncident={(inc) => setSelectedIncident(inc)}
        />
      </section>

      {/* Search & Filter Toolbar */}
      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search by incident ID, patient name, or detection reason..."
            className="flex-1 min-w-[220px]"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {SOURCE_TABS.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => setSourceFilter(src.id)}
                className={cn(
                  'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors border',
                  sourceFilter === src.id
                    ? 'border-[#102A43] dark:border-[#334766] bg-[#102A43] dark:bg-[#17243A] text-white'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {src.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-[var(--border-color)]">
          {STATUS_TABS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={cn(
                'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors shrink-0',
                statusFilter === s
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {s.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Incidents Data Table */}
      <DataTable
        data={filteredIncidents}
        columns={columns}
        getRowKey={(inc) => inc.id}
        onRowClick={(inc) => setSelectedIncident(inc)}
        isLoading={isLoading}
        emptyIcon={<Radio className="h-5 w-5" />}
        emptyTitle="No emergency incidents match current filters"
        emptyDescription="Adjust status filters or clear your search query to view all emergency records."
      />

      <EmergencyDetailModal
        incident={selectedIncident}
        isOpen={!!selectedIncident}
        onClose={() => setSelectedIncident(null)}
      />
    </div>
  );
};
