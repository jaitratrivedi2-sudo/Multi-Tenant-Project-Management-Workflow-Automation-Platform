import React from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?:
    | {
        label: string;
        onClick: () => void;
      }
    | React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  const isConfigAction =
    action !== null &&
    typeof action === 'object' &&
    !React.isValidElement(action) &&
    'label' in action &&
    'onClick' in action;

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-secondary-300 bg-secondary-50/50 px-6 py-12 text-center dark:border-secondary-700 dark:bg-secondary-900/30',
        className
      )}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-950/60 dark:text-primary-400">
        {icon || <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-semibold text-secondary-900 dark:text-secondary-100">
        {title}
      </h3>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-secondary-500 dark:text-secondary-400">
          {description}
        </p>
      )}
      {action && (
        <div className="mt-5">
          {isConfigAction ? (
            <Button onClick={(action as { label: string; onClick: () => void }).onClick}>
              {(action as { label: string; onClick: () => void }).label}
            </Button>
          ) : (
            (action as React.ReactNode)
          )}
        </div>
      )}
    </div>
  );
}
