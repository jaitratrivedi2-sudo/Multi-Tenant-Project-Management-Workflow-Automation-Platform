'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as Avatar from '@radix-ui/react-avatar';
import {
  BarChart3,
  Bell,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Layers,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { useNotificationStore } from '@/stores/notificationStore';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  requiresAuditRole?: boolean;
  badge?: number;
}

export interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const { user, organization, fullName, initials, canViewAuditLogs } = useAuth();
  const unreadCount = useNotificationStore((s) => s.unreadCount);

  const navItems: NavItem[] = [
    { label: 'Dashboard', href: '/overview', icon: LayoutDashboard },
    { label: 'Projects', href: '/projects', icon: FolderKanban },
    { label: 'Tasks', href: '/tasks', icon: CheckSquare },
    { label: 'Team', href: '/team', icon: Users },
    { label: 'Analytics', href: '/analytics', icon: BarChart3 },
    { label: 'Workflows', href: '/workflows', icon: Workflow },
    {
      label: 'Notifications',
      href: '/notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    {
      label: 'Audit Logs',
      href: '/audit-logs',
      icon: ShieldCheck,
      requiresAuditRole: true,
    },
    { label: 'Settings', href: '/settings', icon: Settings },
  ];

  const visibleItems = navItems.filter(
    (item) => !item.requiresAuditRole || canViewAuditLogs
  );

  const isRouteActive = (href: string) => {
    if (href === '/overview') {
      return pathname === '/overview' || pathname === '/';
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderContent = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;

    return (
      <div className="flex h-full flex-col bg-secondary-900 text-secondary-100">
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-secondary-800 px-4">
          <Link
            href="/overview"
            onClick={onCloseMobile}
            className={cn(
              'flex items-center gap-3 overflow-hidden',
              isCollapsed && 'justify-center w-full'
            )}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white shadow-sm">
              <Layers className="h-5 w-5" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-white">
                  WorkSphere
                </p>
                <p className="truncate text-xs text-secondary-400">
                  {organization?.name || 'Workspace'}
                </p>
              </div>
            )}
          </Link>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-secondary-400 hover:bg-secondary-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={cn(
                'hidden rounded-lg p-1.5 text-secondary-400 transition-colors hover:bg-secondary-800 hover:text-white lg:inline-flex',
                isCollapsed && 'absolute -right-3 top-5 z-20 border border-secondary-700 bg-secondary-900 shadow-md'
              )}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Sidebar Navigation"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4 scrollbar-thin"
        >
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                title={isCollapsed ? item.label : undefined}
                className={cn(
                  'group flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'text-secondary-300 hover:bg-secondary-800/80 hover:text-white',
                  isCollapsed && 'justify-center px-2'
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={cn(
                      'h-5 w-5 shrink-0',
                      active
                        ? 'text-white'
                        : 'text-secondary-400 group-hover:text-white'
                    )}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </div>

                {!isCollapsed && item.badge !== undefined && (
                  <span className="ml-2 inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-danger-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="border-t border-secondary-800 p-3">
          <div
            className={cn(
              'flex items-center gap-3 rounded-lg px-2 py-2',
              isCollapsed && 'justify-center px-0'
            )}
          >
            <Avatar.Root className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-xs font-semibold text-white">
              <Avatar.Image
                src={user?.avatarUrl ?? undefined}
                alt={fullName || 'User avatar'}
                className="h-full w-full object-cover"
              />
              <Avatar.Fallback delayMs={200}>{initials}</Avatar.Fallback>
            </Avatar.Root>
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">
                  {fullName || user?.email || 'WorkSphere User'}
                </p>
                <p className="truncate text-xs text-secondary-400">
                  {user?.orgRole || user?.role || 'MEMBER'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'relative hidden shrink-0 border-r border-secondary-800 transition-all duration-200 lg:block',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-secondary-950/60 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] shadow-xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
