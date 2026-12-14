import React from 'react';
import { cn } from '@/lib/utils';

export type CardVariant = 'default' | 'bordered' | 'elevated' | 'interactive';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const variantClasses: Record<CardVariant, string> = {
  default: 'border border-secondary-200 bg-card text-card-foreground shadow-sm dark:border-secondary-800',
  bordered: 'border border-secondary-300 bg-card text-card-foreground dark:border-secondary-700',
  elevated: 'border border-secondary-100 bg-card text-card-foreground shadow-md dark:border-secondary-800',
  interactive:
    'border border-secondary-200 bg-card text-card-foreground shadow-sm transition-all duration-150 hover:border-primary-300 hover:shadow-md dark:border-secondary-800 dark:hover:border-primary-700',
};

export function Card({ variant = 'default', className, ...props }: CardProps) {
  return (
    <div
      className={cn('rounded-xl', variantClasses[variant], className)}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col space-y-1.5 px-6 py-5', className)}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn(
        'text-base font-semibold leading-none tracking-tight text-secondary-900 dark:text-secondary-50',
        className
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-sm text-secondary-500 dark:text-secondary-400', className)}
      {...props}
    />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-6 pb-5', className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between border-t border-secondary-100 px-6 py-4 dark:border-secondary-800',
        className
      )}
      {...props}
    />
  );
}
