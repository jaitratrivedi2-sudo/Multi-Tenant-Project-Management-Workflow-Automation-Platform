'use client';

import React, { useMemo, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  FolderKanban,
  MessageSquare,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/LoadingSpinner';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/hooks/useApi';
import { cn, formatRelativeTime } from '@/lib/utils';
import { useNotificationStore } from '@/stores/notificationStore';
import { NotificationType } from '@/types';

const typeIcons: Record<string, React.ReactNode> = {
  [NotificationType.TASK_ASSIGNED]: <Check className="h-4 w-4 text-primary-600" />,
  [NotificationType.TASK_UPDATED]: <FolderKanban className="h-4 w-4 text-sky-600" />,
  [NotificationType.TASK_COMMENTED]: <MessageSquare className="h-4 w-4 text-indigo-600" />,
  [NotificationType.TASK_OVERDUE]: <AlertTriangle className="h-4 w-4 text-danger-600" />,
  [NotificationType.PROJECT_UPDATED]: <FolderKanban className="h-4 w-4 text-success-600" />,
  [NotificationType.MEMBER_INVITED]: <UserPlus className="h-4 w-4 text-primary-600" />,
  [NotificationType.DEADLINE_APPROACHING]: <AlertTriangle className="h-4 w-4 text-warning-600" />,
  [NotificationType.WORKFLOW_ACTION]: <Bell className="h-4 w-4 text-primary-600" />,
  [NotificationType.SYSTEM]: <Bell className="h-4 w-4 text-secondary-600" />,
};

export default function NotificationsPage() {
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const { data, isLoading } = useNotifications({ page: 1, limit: 50 });
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const {
    notifications: storeNotifications,
    unreadCount,
    isConnected,
  } = useNotificationStore();

  const notifications = useMemo(() => {
    const fetched = data?.items ?? [];
    if (storeNotifications.length === 0) return fetched;
    const map = new Map(fetched.map((item) => [item.id, item]));
    storeNotifications.forEach((item) => map.set(item.id, item));
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [data, storeNotifications]);

  const filtered = useMemo(
    () => (tab === 'unread' ? notifications.filter((n) => !n.isRead) : notifications),
    [notifications, tab]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
              Notifications
            </h1>
            <Badge variant={isConnected ? 'success' : 'secondary'}>
              {isConnected ? (
                <span className="inline-flex items-center gap-1">
                  <Wifi className="h-3 w-3" /> Live
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <WifiOff className="h-3 w-3" /> Offline
                </span>
              )}
            </Badge>
          </div>
          <p className="text-sm text-secondary-500">
            Stay up to date with real-time task, project, and mention alerts.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          disabled={unreadCount === 0}
          isLoading={markAllRead.isPending}
          onClick={() => markAllRead.mutate()}
          leftIcon={<CheckCheck className="h-4 w-4" />}
        >
          Mark all read
        </Button>
      </div>

      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as 'all' | 'unread')}>
        <Tabs.List className="flex gap-2 border-b border-secondary-200 pb-px">
          <Tabs.Trigger
            value="all"
            className="border-b-2 border-transparent px-4 py-2 text-sm font-medium text-secondary-500 hover:text-secondary-900 data-[state=active]:border-primary-600 data-[state=active]:text-primary-600"
          >
            All ({notifications.length})
          </Tabs.Trigger>
          <Tabs.Trigger
            value="unread"
            className="border-b-2 border-transparent px-4 py-2 text-sm font-medium text-secondary-500 hover:text-secondary-900 data-[state=active]:border-primary-600 data-[state=active]:text-primary-600"
          >
            Unread ({unreadCount})
          </Tabs.Trigger>
        </Tabs.List>

        <div className="mt-5">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title={
                tab === 'unread' ? 'No unread notifications' : 'No notifications yet'
              }
              description={
                tab === 'unread'
                  ? "You're all caught up on workspace notifications."
                  : 'Notifications will appear here in real time as your team collaborates.'
              }
            />
          ) : (
            <Card>
              <CardContent className="divide-y divide-secondary-100 p-0">
                {filtered.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-start justify-between gap-4 px-5 py-4 transition-colors',
                      !item.isRead && 'bg-primary-50/40'
                    )}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary-100">
                        {typeIcons[item.type] ?? (
                          <Bell className="h-4 w-4 text-secondary-600" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-secondary-900">
                            {item.title}
                          </p>
                          {!item.isRead && (
                            <span className="h-2 w-2 rounded-full bg-primary-600" />
                          )}
                        </div>
                        <p className="mt-0.5 text-sm text-secondary-600">
                          {item.message}
                        </p>
                        <p className="mt-1 text-xs text-secondary-400">
                          {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                    </div>

                    {!item.isRead && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => markRead.mutate(item.id)}
                        isLoading={markRead.isPending}
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </Tabs.Root>
    </div>
  );
}
