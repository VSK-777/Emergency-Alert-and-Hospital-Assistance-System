import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Activity } from 'lucide-react';

interface TrendPoint {
  time: string;
  falls: number;
  sos: number;
  resolved: number;
}

interface EmergencyTrendsChartProps {
  data: TrendPoint[];
}

export const EmergencyTrendsChart: React.FC<EmergencyTrendsChartProps> = ({ data }) => {
  return (
    <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#2563EB] dark:text-[#16B8C8]" />
            24-Hour Incident Volume & Resolution Trends
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Automatic sensor impact alerts vs. manual SOS activations and resolved cases
          </p>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id="colorSos" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#DC2626" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#DC2626" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="colorFalls" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#16B8C8" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#16B8C8" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="colorResolved" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10B981" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
            <XAxis
              dataKey="time"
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
            <Area
              type="monotone"
              dataKey="sos"
              name="Manual SOS"
              stroke="#DC2626"
              strokeWidth={2}
              fill="url(#colorSos)"
            />
            <Area
              type="monotone"
              dataKey="falls"
              name="Hardware / Watch"
              stroke="#16B8C8"
              strokeWidth={2}
              fill="url(#colorFalls)"
            />
            <Area
              type="monotone"
              dataKey="resolved"
              name="Resolved"
              stroke="#10B981"
              strokeWidth={2}
              fill="url(#colorResolved)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
