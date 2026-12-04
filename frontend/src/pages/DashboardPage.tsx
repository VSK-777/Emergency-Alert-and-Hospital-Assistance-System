import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ambulance as AmbulanceIcon,
  Building2,
  Cpu,
  ExternalLink,
  Eye,
  HeartHandshake,
  Radio,
  Timer,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useEmergencyStore } from '../store/emergencyStore';
import { hospitalApi } from '../api/hospitals';
import { ambulanceApi } from '../api/ambulances';
import { responderApi } from '../api/responders';
import { deviceApi } from '../api/devices';
import type {
  Ambulance,
  EmergencyIncident,
  Hospital,
  Responder,
  SmartwatchDevice,
} from '../types';
import { StatCard } from '../components/common/StatCard';
import { QuickActionsBar } from '../components/dashboard/QuickActionsBar';
import { LiveEmergencyMap } from '../components/map/LiveEmergencyMap';
import { EmergencyTrendsChart } from '../components/dashboard/EmergencyTrendsChart';
import { HospitalLoadChart } from '../components/dashboard/HospitalLoadChart';
import { EmergencyDetailModal } from '../components/emergencies/EmergencyDetailModal';
import { StatusBadge } from '../components/common/Badge';
import { DataTable, type DataTableColumn, SecondaryButton } from '../components/ui';

export const DashboardPage: React.FC = () => {
  const {
    activeIncidents,
    allIncidents,
    fetchActiveIncidents,
    fetchAllIncidents,
    selectedIncident,
    setSelectedIncident,
  } = useEmergencyStore();

  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [ambulances, setAmbulances] = useState<Ambulance[]>([]);
  const [responders, setResponders] = useState<Responder[]>([]);
  const [devices, setDevices] = useState<SmartwatchDevice[]>([]);

  useEffect(() => {
    fetchActiveIncidents();
    fetchAllIncidents();
    hospitalApi.getHospitals().then(setHospitals).catch(() => {});
    ambulanceApi.getAmbulances().then(setAmbulances).catch(() => {});
    responderApi.getResponders().then(setResponders).catch(() => {});
    deviceApi.getDevices().then(setDevices).catch(() => {});

    const interval = setInterval(() => {
      fetchActiveIncidents();
      fetchAllIncidents();
    }, 10000);
    return () => clearInterval(interval);
  }, [fetchActiveIncidents, fetchAllIncidents]);

  const totalIcus = hospitals.reduce((acc, h) => acc + h.availableIcus, 0);
  const totalAmbulancesAvailable = ambulances.filter((a) => a.status === 'AVAILABLE').length;
  const onCallResponders = responders.filter((r) => r.isAvailable).length;

  const responseDurationsMs = allIncidents
    .map((inc) => {
      const start = new Date(inc.createdAt).getTime();
      const endStr = inc.resolvedAt || (inc.status !== 'PENDING' ? inc.updatedAt : undefined);
      if (!endStr || Number.isNaN(start)) return null;
      const end = new Date(endStr).getTime();
      return end > start ? end - start : null;
    })
    .filter((ms): ms is number => ms !== null);

  const avgResponseValue =
    responseDurationsMs.length > 0
      ? `${(
          responseDurationsMs.reduce((sum, ms) => sum + ms, 0) /
          responseDurationsMs.length /
          60000
        ).toFixed(1)}m`
      : '--';

  const trendSlots = [
    { label: '00:00', minHour: 0, maxHour: 3 },
    { label: '04:00', minHour: 4, maxHour: 7 },
    { label: '08:00', minHour: 8, maxHour: 11 },
    { label: '12:00', minHour: 12, maxHour: 15 },
    { label: '16:00', minHour: 16, maxHour: 19 },
    { label: '20:00', minHour: 20, maxHour: 23 },
  ];

  const trendData = [
    ...trendSlots.map((slot) => {
      const slotIncidents = allIncidents.filter((inc) => {
        const hour = new Date(inc.createdAt).getHours();
        return hour >= slot.minHour && hour <= slot.maxHour;
      });
      return {
        time: slot.label,
        falls: slotIncidents.filter((i) => i.source === 'SMARTWATCH_AUTO').length,
        sos: slotIncidents.filter((i) => i.source !== 'SMARTWATCH_AUTO').length,
        resolved: slotIncidents.filter((i) => i.status === 'RESOLVED').length,
      };
    }),
    {
      time: 'Now',
      falls: activeIncidents.filter((i) => i.source === 'SMARTWATCH_AUTO').length,
      sos: activeIncidents.filter((i) => i.source !== 'SMARTWATCH_AUTO').length,
      resolved: allIncidents.filter((i) => i.status === 'RESOLVED').length,
    },
  ];

  const queueColumns: DataTableColumn<EmergencyIncident>[] = [
    {
      key: 'id',
      header: 'Incident ID',
      render: (inc) => (
        <span className="font-mono font-bold text-[var(--text-primary)]">
          #{inc.id.slice(0, 10)}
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
      header: 'Patient / Victim',
      render: (inc) => (
        <div>
          <p className="font-semibold text-[var(--text-primary)]">
            {inc.patientName || 'Citizen User'}
          </p>
          <p className="text-[11px] font-mono text-[var(--text-secondary)]">
            {inc.patientPhone || 'Phone unlisted'}
          </p>
        </div>
      ),
    },
    {
      key: 'reason',
      header: 'Detection Summary',
      render: (inc) => (
        <p className="max-w-xs truncate text-[var(--text-secondary)]">{inc.detectionReason}</p>
      ),
    },
    {
      key: 'hospital',
      header: 'Assigned Hospital',
      render: (inc) => (
        <span className="font-semibold text-[#2563EB] dark:text-[#38BDF8]">
          {inc.assignedHospitalName || 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (inc) => <StatusBadge status={inc.status} />,
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (inc) => (
        <SecondaryButton
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5 text-[#2563EB]" />}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedIncident(inc);
          }}
        >
          Inspect
        </SecondaryButton>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <QuickActionsBar />

      {/* Network KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard
          title="Active Alerts"
          value={activeIncidents.length}
          subtitle="Real-time incidents"
          icon={AlertTriangle}
          color="red"
          trend={{
            value: activeIncidents.length > 0 ? `${activeIncidents.length} active` : 'Clear',
            isPositive: activeIncidents.length === 0,
          }}
        />
        <StatCard
          title="ESP32 Hardware"
          value={devices.length}
          subtitle="CSP-Triage-V1 fleet"
          icon={Cpu}
          color="cyan"
        />
        <StatCard
          title="Available ICUs"
          value={totalIcus}
          subtitle="Across partner hospitals"
          icon={Building2}
          color="blue"
        />
        <StatCard
          title="Ambulances Ready"
          value={`${totalAmbulancesAvailable}/${ambulances.length}`}
          subtitle="ALS & BLS units"
          icon={AmbulanceIcon}
          color="amber"
        />
        <StatCard
          title="On-Call Responders"
          value={onCallResponders}
          subtitle="Volunteers ready"
          icon={HeartHandshake}
          color="green"
        />
        <StatCard
          title="Avg Response Time"
          value={avgResponseValue}
          subtitle={
            responseDurationsMs.length > 0
              ? `${responseDurationsMs.length} timed dispatches`
              : 'Awaiting dispatch data'
          }
          icon={Timer}
          color="blue"
        />
      </div>

      {/* Live Regional Dispatch Map */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-[#DC2626] animate-pulse" />
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
              Live Regional Dispatch Map (VVIT & Surrounding Network)
            </h2>
          </div>
          <span className="text-xs text-[var(--text-secondary)]">
            Click any marker for dispatch actions
          </span>
        </div>

        <LiveEmergencyMap
          incidents={activeIncidents}
          hospitals={hospitals}
          ambulances={ambulances}
          responders={responders}
          height="440px"
          onSelectIncident={(inc) => setSelectedIncident(inc)}
        />
      </section>

      {/* Network Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <EmergencyTrendsChart data={trendData} />
        <HospitalLoadChart hospitals={hospitals} />
      </div>

      {/* Active Dispatch Queue */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#DC2626] animate-pulse" />
              Active Emergency Dispatch Queue ({activeIncidents.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Real-time updates received via Server-Sent Events (SSE)
            </p>
          </div>
          <Link
            to="/emergencies"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline"
          >
            <span>View Full Registry</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        <DataTable
          data={activeIncidents}
          columns={queueColumns}
          getRowKey={(inc) => inc.id}
          onRowClick={(inc) => setSelectedIncident(inc)}
          emptyTitle="All emergency corridors clear"
          emptyDescription="No active emergency alerts are currently open across the network."
        />
      </section>

      <EmergencyDetailModal
        incident={selectedIncident}
        isOpen={!!selectedIncident}
        onClose={() => setSelectedIncident(null)}
      />
    </div>
  );
};
