'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { EmptyState, type EmptyStateProps } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSpinner';

export interface TableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render?: (row: T) => React.ReactNode;
  className?: string;
  headerClassName?: string;
}

export interface TablePaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
}

export interface TableProps<T> {
  columns: TableColumn<T>[];
  data: T[];
  keyExtractor?: (row: T, index: number) => string;
  isLoading?: boolean;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  onRowClick?: (row: T) => void;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: EmptyStateProps['action'];
  pagination?: TablePaginationProps;
  className?: string;
}

export function Table<T extends Record<string, any>>({
  columns,
  data,
  keyExtractor,
  isLoading = false,
  sortBy: controlledSortBy,
  sortOrder: controlledSortOrder,
  onSort,
  onRowClick,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your filters or create a new item.',
  emptyAction,
  pagination,
  className,
}: TableProps<T>) {
  const [internalSortBy, setInternalSortBy] = useState<string | null>(null);
  const [internalSortOrder, setInternalSortOrder] = useState<'asc' | 'desc'>('asc');

  const activeSortBy = controlledSortBy ?? internalSortBy;
  const activeSortOrder = controlledSortOrder ?? internalSortOrder;

  const getRowKey = (row: T, index: number): string => {
    if (keyExtractor) return keyExtractor(row, index);
    if (typeof row.id === 'string' || typeof row.id === 'number') {
      return String(row.id);
    }
    return String(index);
  };

  const handleSortClick = (column: TableColumn<T>) => {
    if (!column.sortable) return;
    if (onSort) {
      onSort(column.key);
      return;
    }
    if (internalSortBy === column.key) {
      setInternalSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setInternalSortBy(column.key);
      setInternalSortOrder('asc');
    }
  };

  const displayData = useMemo(() => {
    if (onSort || !activeSortBy) return data;
    const col = columns.find((c) => c.key === activeSortBy);
    if (!col) return data;

    return [...data].sort((a, b) => {
      const valA = col.sortValue ? col.sortValue(a) : a[activeSortBy];
      const valB = col.sortValue ? col.sortValue(b) : b[activeSortBy];
      const strA = valA == null ? '' : String(valA);
      const strB = valB == null ? '' : String(valB);

      if (typeof valA === 'number' && typeof valB === 'number') {
        return activeSortOrder === 'asc' ? valA - valB : valB - valA;
      }
      return activeSortOrder === 'asc'
        ? strA.localeCompare(strB)
        : strB.localeCompare(strA);
    });
  }, [data, columns, activeSortBy, activeSortOrder, onSort]);

  const allRowIds = useMemo(
    () => displayData.map((row, idx) => getRowKey(row, idx)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [displayData]
  );

  const allSelected =
    allRowIds.length > 0 && allRowIds.every((id) => selectedIds.includes(id));

  const toggleSelectAll = () => {
    if (!onSelectionChange) return;
    if (allSelected) {
      onSelectionChange([]);
    } else {
      onSelectionChange(allRowIds);
    }
  };

  const toggleSelectRow = (rowId: string) => {
    if (!onSelectionChange) return;
    if (selectedIds.includes(rowId)) {
      onSelectionChange(selectedIds.filter((id) => id !== rowId));
    } else {
      onSelectionChange([...selectedIds, rowId]);
    }
  };

  if (isLoading) {
    return (
      <div className={cn('rounded-xl border border-secondary-200 bg-card', className)}>
        <TableSkeleton rows={6} columns={columns.length + (selectable ? 1 : 0)} />
      </div>
    );
  }

  if (displayData.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
        className={className}
      />
    );
  }

  const startItem = pagination ? (pagination.page - 1) * pagination.limit + 1 : 1;
  const endItem = pagination
    ? Math.min(pagination.page * pagination.limit, pagination.total)
    : displayData.length;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-secondary-200 bg-card shadow-sm dark:border-secondary-800',
        className
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-secondary-200 bg-secondary-50/80 dark:border-secondary-800 dark:bg-secondary-900/50">
              {selectable && (
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all rows"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 rounded border-secondary-300 text-primary-600 focus:ring-primary-500"
                  />
                </th>
              )}
              {columns.map((column) => {
                const isSorted = activeSortBy === column.key;
                return (
                  <th
                    key={column.key}
                    className={cn(
                      'px-4 py-3 text-xs font-semibold uppercase tracking-wider text-secondary-500 dark:text-secondary-400',
                      column.sortable && 'cursor-pointer select-none hover:text-secondary-800',
                      column.headerClassName
                    )}
                    onClick={() => handleSortClick(column)}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <span>{column.header}</span>
                      {column.sortable && (
                        <span className="text-secondary-400">
                          {isSorted ? (
                            activeSortOrder === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-primary-600" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-primary-600" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-secondary-100 dark:divide-secondary-800">
            {displayData.map((row, idx) => {
              const rowKey = getRowKey(row, idx);
              const isSelected = selectedIds.includes(rowKey);

              return (
                <tr
                  key={rowKey}
                  onClick={() => onRowClick?.(row)}
                  className={cn(
                    'transition-colors hover:bg-secondary-50/80 dark:hover:bg-secondary-800/40',
                    onRowClick && 'cursor-pointer',
                    isSelected && 'bg-primary-50/50 dark:bg-primary-950/20'
                  )}
                >
                  {selectable && (
                    <td
                      className="w-10 px-4 py-3.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Select row ${rowKey}`}
                        checked={isSelected}
                        onChange={() => toggleSelectRow(rowKey)}
                        className="h-4 w-4 rounded border-secondary-300 text-primary-600 focus:ring-primary-500"
                      />
                    </td>
                  )}
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        'px-4 py-3.5 text-secondary-700 dark:text-secondary-200',
                        column.className
                      )}
                    >
                      {column.render
                        ? column.render(row)
                        : (row[column.key] as React.ReactNode) ?? '—'}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-secondary-100 px-4 py-3 sm:flex-row dark:border-secondary-800">
          <p className="text-xs text-secondary-500">
            Showing <span className="font-medium text-secondary-700">{startItem}</span> to{' '}
            <span className="font-medium text-secondary-700">{endItem}</span> of{' '}
            <span className="font-medium text-secondary-700">{pagination.total}</span> results
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
            >
              Previous
            </Button>
            <span className="px-2 text-xs font-medium text-secondary-600">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
