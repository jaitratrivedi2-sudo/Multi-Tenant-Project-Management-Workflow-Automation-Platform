'use client';

import React, { useState } from 'react';
import { Lock, Search, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { Table, type TableColumn } from '@/components/ui/Table';
import { useAuditLogs } from '@/hooks/useApi';
import { useAuth } from '@/hooks/useAuth';
import { formatDate } from '@/lib/utils';
import type { AuditLog } from '@/types';

export default function AuditLogsPage() {
  const { canViewAuditLogs } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const limit = 20;
  const { data, isLoading } = useAuditLogs({
    page,
    limit,
    search: search.trim() || undefined,
    status: statusFilter || undefined,
    resourceType: resourceFilter || undefined,
  });

  if (!canViewAuditLogs) {
    return (
      <EmptyState
        icon={<Lock className="h-6 w-6" />}
        title="Audit Logs Restricted"
        description="Only organization Administrators and Auditors can inspect compliance audit records."
      />
    );
  }

  const logs = data?.items ?? [];
  const meta = data?.meta ?? { page: 1, limit, total: logs.length, totalPages: 1 };

  const columns: TableColumn<AuditLog>[] = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      sortable: true,
      render: (log) => (
        <span className="whitespace-nowrap text-xs text-secondary-600">
          {formatDate(log.createdAt, 'MMM d, yyyy HH:mm')}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (log) => (
        <div>
          <p className="text-sm font-medium text-secondary-900">
            {log.actor
              ? `${log.actor.firstName} ${log.actor.lastName}`
              : log.actorId}
          </p>
          {log.actor?.email && (
            <p className="text-xs text-secondary-400">{log.actor.email}</p>
          )}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      sortable: true,
      render: (log) => <Badge variant="primary">{log.action}</Badge>,
    },
    {
      key: 'resourceType',
      header: 'Resource',
      sortable: true,
      render: (log) => (
        <span className="font-mono text-xs text-secondary-700">
          {log.resourceType}:{log.resourceId.slice(0, 8)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Outcome',
      render: (log) => (
        <Badge variant={log.status === 'SUCCESS' ? 'success' : 'danger'}>
          {log.status}
        </Badge>
      ),
    },
    {
      key: 'ipAddress',
      header: 'IP Address',
      render: (log) => (
        <span className="font-mono text-xs text-secondary-500">
          {log.ipAddress || '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-6 w-6 text-primary-600" />
          <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
            Audit Logs
          </h1>
        </div>
        <p className="text-sm text-secondary-500">
          Immutable tenant compliance trail across authentication, projects, tasks, and permissions.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-secondary-200 bg-card p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search actor, action, resource..."
            className="h-10 w-full rounded-lg border border-secondary-300 bg-white pl-9 pr-3 text-sm"
          />
        </div>

        <select
          aria-label="Filter by resource type"
          value={resourceFilter}
          onChange={(e) => {
            setResourceFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-lg border border-secondary-300 bg-white px-3 text-sm"
        >
          <option value="">All Resources</option>
          <option value="PROJECT">Project</option>
          <option value="TASK">Task</option>
          <option value="ORGANIZATION">Organization</option>
          <option value="USER">User</option>
        </select>

        <select
          aria-label="Filter by outcome"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-lg border border-secondary-300 bg-white px-3 text-sm"
        >
          <option value="">All Outcomes</option>
          <option value="SUCCESS">Success</option>
          <option value="FAILURE">Failure</option>
        </select>
      </div>

      <Table
        columns={columns}
        data={logs}
        isLoading={isLoading}
        onRowClick={(row) => setSelectedLog(row)}
        emptyTitle="No audit logs found"
        emptyDescription="Compliance events will appear here when actions occur."
        pagination={{
          page: meta.page,
          totalPages: meta.totalPages,
          total: meta.total,
          limit: meta.limit,
          onPageChange: setPage,
        }}
      />

      <Modal
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
        title="Audit Record Details"
        description={
          selectedLog
            ? `${selectedLog.action} on ${selectedLog.resourceType} (${selectedLog.resourceId})`
            : undefined
        }
        size="lg"
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-secondary-50 p-3">
              <div>
                <p className="font-semibold text-secondary-500">IP Address</p>
                <p className="font-mono text-secondary-900">
                  {selectedLog.ipAddress || '—'}
                </p>
              </div>
              <div>
                <p className="font-semibold text-secondary-500">User Agent</p>
                <p className="truncate text-secondary-900">
                  {selectedLog.userAgent || '—'}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1 font-semibold text-secondary-700">Previous State</p>
              <pre className="max-h-40 overflow-auto rounded-lg bg-secondary-900 p-3 text-secondary-100">
                {JSON.stringify(selectedLog.previousState ?? null, null, 2)}
              </pre>
            </div>

            <div>
              <p className="mb-1 font-semibold text-secondary-700">New State</p>
              <pre className="max-h-40 overflow-auto rounded-lg bg-secondary-900 p-3 text-secondary-100">
                {JSON.stringify(selectedLog.newState ?? null, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
