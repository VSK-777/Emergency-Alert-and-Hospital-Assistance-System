import React, { useEffect, useState } from 'react';
import { Download, FileText, RefreshCw } from 'lucide-react';
import { auditApi } from '../api/audit';
import type { AuditLog } from '../types';
import { StatusBadge } from '../components/common/Badge';
import {
  DataTable,
  type DataTableColumn,
  PageHeader,
  PrimaryButton,
  SearchInput,
  SecondaryButton,
} from '../components/ui';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const loadLogs = async () => {
    setIsLoading(true);
    try {
      const data = await auditApi.getAuditLogs();
      setLogs(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const handleExportCsv = () => {
    const headers = [
      'Log ID',
      'Action',
      'Actor Email',
      'Actor Role',
      'Incident ID',
      'Details',
      'Timestamp',
    ];
    const rows = logs.map((l) => [
      l.id,
      l.action,
      l.actorEmail || 'SYSTEM',
      l.actorRole || 'SYSTEM',
      l.incidentId || '',
      `"${(l.details || '').replace(/"/g, '""')}"`,
      l.createdAt,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `vvit_csp_audit_logs_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const q = search.trim().toLowerCase();
  const filteredLogs = logs.filter(
    (l) =>
      q === '' ||
      l.action.toLowerCase().includes(q) ||
      (l.actorEmail && l.actorEmail.toLowerCase().includes(q)) ||
      (l.details && l.details.toLowerCase().includes(q)) ||
      (l.incidentId && l.incidentId.toLowerCase().includes(q))
  );

  const columns: DataTableColumn<AuditLog>[] = [
    {
      key: 'id',
      header: 'Log ID',
      render: (log) => (
        <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
          #{log.id}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (log) => (
        <span className="rounded-md border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-blue-300">
          {log.action}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Operator',
      render: (log) => (
        <span className="font-medium text-[var(--text-primary)]">
          {log.actorEmail || 'SYSTEM'}
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (log) => <StatusBadge status={log.actorRole || 'ADMIN'} variant="role" />,
    },
    {
      key: 'incidentId',
      header: 'Incident Ref',
      render: (log) => (
        <span className="font-mono text-[#2563EB] dark:text-[#38BDF8]">
          {log.incidentId ? `#${log.incidentId.slice(0, 10)}` : '—'}
        </span>
      ),
    },
    {
      key: 'details',
      header: 'Details',
      render: (log) => (
        <p className="max-w-xs truncate text-[var(--text-secondary)]">{log.details}</p>
      ),
    },
    {
      key: 'createdAt',
      header: 'Timestamp',
      align: 'right',
      render: (log) => (
        <span className="font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
          {new Date(log.createdAt).toLocaleString()}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Immutable Audit Trail & Regulatory Logs"
        description="Timestamped audit trail for emergency alerts, dispatch actions, and clinical handoff events."
        icon={<FileText className="h-5 w-5 text-[#2563EB]" />}
        actions={
          <>
            <SecondaryButton
              size="sm"
              isLoading={isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={loadLogs}
            >
              Refresh
            </SecondaryButton>
            <PrimaryButton
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExportCsv}
            >
              Export CSV
            </PrimaryButton>
          </>
        }
      />

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search by action, operator email, details, or incident ID..."
          className="flex-1 max-w-md"
        />
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          Showing {filteredLogs.length} verified entries
        </span>
      </div>

      <DataTable
        data={filteredLogs}
        columns={columns}
        getRowKey={(log) => log.id}
        isLoading={isLoading}
        emptyIcon={<FileText className="h-5 w-5" />}
        emptyTitle="No audit logs match search criteria"
        emptyDescription="Try adjusting your search keywords or refreshing the audit feed."
      />
    </div>
  );
};
