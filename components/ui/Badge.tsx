import React from 'react';
import { cn } from '@/lib/utils';
import { ProjectStatus, TaskPriority, TaskStatus } from '@/types';

export type BadgeVariant =
  | 'default'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  dot?: boolean;
}

const variantClasses: Record<BadgeVariant, string> = {
  default: 'bg-secondary-100 text-secondary-700 border-secondary-200 dark:bg-secondary-800 dark:text-secondary-200',
  primary: 'bg-primary-50 text-primary-700 border-primary-200 dark:bg-primary-950/60 dark:text-primary-300',
  secondary: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300',
  success: 'bg-success-50 text-success-700 border-success-200 dark:bg-green-950/50 dark:text-green-300',
  warning: 'bg-warning-50 text-warning-700 border-warning-200 dark:bg-amber-950/50 dark:text-amber-300',
  danger: 'bg-danger-50 text-danger-700 border-danger-200 dark:bg-red-950/50 dark:text-red-300',
  info: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300',
};

const dotColors: Record<BadgeVariant, string> = {
  default: 'bg-secondary-500',
  primary: 'bg-primary-600',
  secondary: 'bg-slate-500',
  success: 'bg-success-600',
  warning: 'bg-warning-500',
  danger: 'bg-danger-600',
  info: 'bg-sky-600',
};

const sizeClasses: Record<'sm' | 'md', string> = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-xs',
};

export function Badge({
  variant = 'default',
  size = 'sm',
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-medium leading-none whitespace-nowrap',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dotColors[variant])} />}
      {children}
    </span>
  );
}

const taskStatusMeta: Record<TaskStatus, { label: string; variant: BadgeVariant }> = {
  [TaskStatus.TODO]: { label: 'To Do', variant: 'secondary' },
  [TaskStatus.IN_PROGRESS]: { label: 'In Progress', variant: 'primary' },
  [TaskStatus.IN_REVIEW]: { label: 'In Review', variant: 'warning' },
  [TaskStatus.DONE]: { label: 'Done', variant: 'success' },
  [TaskStatus.CANCELLED]: { label: 'Cancelled', variant: 'default' },
};

const taskPriorityMeta: Record<TaskPriority, { label: string; variant: BadgeVariant }> = {
  [TaskPriority.LOW]: { label: 'Low', variant: 'secondary' },
  [TaskPriority.MEDIUM]: { label: 'Medium', variant: 'info' },
  [TaskPriority.HIGH]: { label: 'High', variant: 'warning' },
  [TaskPriority.URGENT]: { label: 'Urgent', variant: 'danger' },
  [TaskPriority.CRITICAL]: { label: 'Critical', variant: 'danger' },
};

const projectStatusMeta: Record<ProjectStatus, { label: string; variant: BadgeVariant }> = {
  [ProjectStatus.PLANNING]: { label: 'Planning', variant: 'secondary' },
  [ProjectStatus.ACTIVE]: { label: 'Active', variant: 'primary' },
  [ProjectStatus.ON_HOLD]: { label: 'On Hold', variant: 'warning' },
  [ProjectStatus.COMPLETED]: { label: 'Completed', variant: 'success' },
  [ProjectStatus.CANCELLED]: { label: 'Cancelled', variant: 'default' },
  [ProjectStatus.ARCHIVED]: { label: 'Archived', variant: 'default' },
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const meta = taskStatusMeta[status] ?? { label: status, variant: 'default' as BadgeVariant };
  return (
    <Badge variant={meta.variant} dot>
      {meta.label}
    </Badge>
  );
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  const meta = taskPriorityMeta[priority] ?? { label: priority, variant: 'default' as BadgeVariant };
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const meta = projectStatusMeta[status] ?? { label: status, variant: 'default' as BadgeVariant };
  return (
    <Badge variant={meta.variant} dot>
      {meta.label}
    </Badge>
  );
}
