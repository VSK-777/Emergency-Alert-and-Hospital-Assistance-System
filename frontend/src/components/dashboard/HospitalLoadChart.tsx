import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Building2 } from 'lucide-react';
import type { Hospital } from '../../types';

interface HospitalLoadChartProps {
  hospitals: Hospital[];
}

export const HospitalLoadChart: React.FC<HospitalLoadChartProps> = ({ hospitals }) => {
  const chartData = hospitals.map((h) => ({
    name: h.name.length > 18 ? `${h.name.slice(0, 18)}...` : h.name,
    availableIcus: h.availableIcus,
    availableAmbulances: h.availableAmbulances,
  }));

  return (
    <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
          <Building2 className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
          Hospital ICU & Ambulance Availability
        </h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Live ICU beds and dispatch-ready ambulances across partner medical facilities
        </p>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--border-color)' }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: '0.5rem',
                color: 'var(--text-primary)',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
            <Bar
              dataKey="availableIcus"
              name="Available ICUs"
              fill="#2563EB"
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="availableAmbulances"
              name="Ready Ambulances"
              fill="#10B981"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
