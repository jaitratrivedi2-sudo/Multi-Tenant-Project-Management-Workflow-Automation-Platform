'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as Avatar from '@radix-ui/react-avatar';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  Bell,
  ChevronRight,
  LogOut,
  Menu,
  Search,
  Settings,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { cn, formatRelativeTime } from '@/lib/utils';
import { useNotificationStore } from '@/stores/notificationStore';

export interface TopBarProps {
  onOpenMobileMenu: () => void;
}

const segmentLabels: Record<string, string> = {
  overview: 'Dashboard',
  projects: 'Projects',
  tasks: 'Tasks',
  team: 'Team',
  analytics: 'Analytics',
  workflows: 'Workflows',
  notifications: 'Notifications',
  'audit-logs': 'Audit Logs',
  settings: 'Settings',
};

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, fullName, initials, logout } = useAuth();
  const { notifications, unreadCount, isConnected } = useNotificationStore();
  const [searchQuery, setSearchQuery] = useState('');

  const breadcrumbs = useMemo(() => {
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length === 0) {
      return [{ label: 'Dashboard', href: '/overview' }];
    }

    return segments.map((segment, index) => {
      const href = `/${segments.slice(0, index + 1).join('/')}`;
      const label =
        segmentLabels[segment] ||
        (segment.length > 20 ? `${segment.slice(0, 8)}...` : segment);
      return { label, href };
    });
  }, [pathname]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    router.push(`/tasks?search=${encodeURIComponent(trimmed)}`);
  };

  const recentNotifications = notifications.slice(0, 5);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-secondary-200 bg-white/95 px-4 backdrop-blur sm:px-6 dark:border-secondary-800 dark:bg-secondary-950/95">
      {/* Left: Mobile menu + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex rounded-lg p-2 text-secondary-600 hover:bg-secondary-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-sm sm:flex">
          <Link
            href="/overview"
            className="font-medium text-secondary-500 hover:text-secondary-900"
          >
            WorkSphere
          </Link>
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.href}>
                <ChevronRight className="h-4 w-4 text-secondary-400" />
                {isLast ? (
                  <span className="truncate font-semibold text-secondary-900 dark:text-secondary-100">
                    {crumb.label}
                  </span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="truncate font-medium text-secondary-500 hover:text-secondary-900"
                  >
                    {crumb.label}
                  </Link>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {/* Right: Search, Notifications, User Dropdown */}
      <div className="flex items-center gap-2 sm:gap-3">
        <form onSubmit={handleSearchSubmit} className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks & projects..."
            aria-label="Global search"
            className="h-9 w-56 rounded-lg border border-secondary-200 bg-secondary-50 pl-9 pr-3 text-sm text-secondary-900 placeholder:text-secondary-400 transition-all focus:w-72 focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
        </form>

        {/* Notifications Dropdown */}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-secondary-200 bg-white text-secondary-600 transition-colors hover:bg-secondary-50 hover:text-secondary-900"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-danger-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
              <span
                title={isConnected ? 'Live updates connected' : 'Live updates offline'}
                className={cn(
                  'absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full',
                  isConnected ? 'bg-success-500' : 'bg-secondary-300'
                )}
              />
            </button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              className="z-50 w-80 rounded-xl border border-secondary-200 bg-white p-1 shadow-lg"
            >
              <div className="flex items-center justify-between border-b border-secondary-100 px-3 py-2">
                <span className="text-sm font-semibold text-secondary-900">
                  Notifications
                </span>
                <span className="text-xs text-secondary-500">
                  {unreadCount} unread
                </span>
              </div>

              {recentNotifications.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-secondary-500">
                  No notifications yet
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto py-1">
                  {recentNotifications.map((item) => (
                    <DropdownMenu.Item
                      key={item.id}
                      onSelect={() => router.push('/notifications')}
                      className={cn(
                        'flex cursor-pointer flex-col gap-0.5 rounded-lg px-3 py-2 text-left outline-none hover:bg-secondary-50',
                        !item.isRead && 'bg-primary-50/40'
                      )}
                    >
                      <span className="text-xs font-semibold text-secondary-900">
                        {item.title}
                      </span>
                      <span className="line-clamp-2 text-xs text-secondary-600">
                        {item.message}
                      </span>
                      <span className="text-[11px] text-secondary-400">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </DropdownMenu.Item>
                  ))}
                </div>
              )}

              <DropdownMenu.Separator className="my-1 h-px bg-secondary-100" />
              <DropdownMenu.Item
                onSelect={() => router.push('/notifications')}
                className="cursor-pointer rounded-lg px-3 py-2 text-center text-xs font-medium text-primary-600 outline-none hover:bg-primary-50"
              >
                View all notifications
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        {/* User Avatar Dropdown */}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              aria-label="User menu"
              className="flex items-center gap-2 rounded-lg p-1 transition-colors hover:bg-secondary-100 focus:outline-none focus:ring-2 focus:ring-primary-500/30"
            >
              <Avatar.Root className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-xs font-semibold text-white">
                <Avatar.Image
                  src={user?.avatarUrl ?? undefined}
                  alt={fullName || 'User'}
                  className="h-full w-full object-cover"
                />
                <Avatar.Fallback delayMs={200}>{initials}</Avatar.Fallback>
              </Avatar.Root>
              <span className="hidden text-sm font-medium text-secondary-700 sm:inline">
                {user?.firstName || 'Account'}
              </span>
            </button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              className="z-50 w-56 rounded-xl border border-secondary-200 bg-white p-1.5 shadow-lg"
            >
              <div className="border-b border-secondary-100 px-3 py-2">
                <p className="truncate text-sm font-semibold text-secondary-900">
                  {fullName || 'User'}
                </p>
                <p className="truncate text-xs text-secondary-500">
                  {user?.email || ''}
                </p>
              </div>

              <DropdownMenu.Item
                onSelect={() => router.push('/settings?tab=profile')}
                className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-secondary-700 outline-none hover:bg-secondary-100"
              >
                <UserIcon className="h-4 w-4 text-secondary-400" />
                Profile
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onSelect={() => router.push('/settings')}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-secondary-700 outline-none hover:bg-secondary-100"
              >
                <Settings className="h-4 w-4 text-secondary-400" />
                Settings
              </DropdownMenu.Item>

              <DropdownMenu.Separator className="my-1 h-px bg-secondary-100" />

              <DropdownMenu.Item
                onSelect={() => {
                  void logout();
                }}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger-600 outline-none hover:bg-danger-50"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </header>
  );
}
