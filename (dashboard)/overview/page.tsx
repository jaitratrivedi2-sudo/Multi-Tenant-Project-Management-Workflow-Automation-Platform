'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import * as Progress from '@radix-ui/react-progress';
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Layers,
  ListTodo,
} from 'lucide-react';
import { TaskDetailDrawer } from '@/components/tasks/TaskDetailDrawer';
import {
  ProjectStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/LoadingSpinner';
import {
  useOverviewStats,
  useProjects,
  useRecentActivity,
  useTasks,
} from '@/hooks/useApi';
import { useAuth } from '@/hooks/useAuth';
import { cn, formatDate, formatRelativeTime, isOverdue } from '@/lib/utils';
import { ProjectStatus, TaskStatus } from '@/types';

interface StatCardProps {
  title: string;
  value: number;
  change: number;
  icon: React.ReactNode;
  accentClass: string;
  isLoading?: boolean;
}

function StatCard({
  title,
  value,
  change,
  icon,
  accentClass,
  isLoading,
}: StatCardProps) {
  const isPositive = change >= 0;

  return (
    <Card>
      <CardContent className="p-6">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-4 w-24" />
          </div>
        ) : (
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-secondary-500">{title}</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-secondary-900 dark:text-white">
                {value}
              </p>
              <div className="mt-2 flex items-center gap-1 text-xs font-medium">
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5',
                    isPositive
                      ? 'bg-success-50 text-success-700'
                      : 'bg-danger-50 text-danger-700'
                  )}
                >
                  {isPositive ? (
                    <ArrowUpRight className="h-3 w-3" />
                  ) : (
                    <ArrowDownRight className="h-3 w-3" />
                  )}
                  {Math.abs(change)}%
                </span>
                <span className="text-secondary-400">vs last 30d</span>
              </div>
            </div>
            <div
              className={cn(
                'flex h-11 w-11 items-center justify-center rounded-xl',
                accentClass
              )}
            >
              {icon}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function OverviewPage() {
  const { user, fullName } = useAuth();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const { data: overviewStats, isLoading: statsLoading } = useOverviewStats();
  const { data: projectsData, isLoading: projectsLoading } = useProjects({
    limit: 5,
    page: 1,
  });
  const { data: myTasksData, isLoading: tasksLoading } = useTasks({
    assigneeId: user?.id,
    limit: 10,
    page: 1,
  });
  const { data: activityLogs = [], isLoading: activityLoading } = useRecentActivity(8);

  const recentProjects = projectsData?.items ?? [];
  const myTasks = myTasksData?.items ?? [];

  const computedStats = {
    totalProjects: overviewStats?.totalProjects ?? projectsData?.meta?.total ?? recentProjects.length,
    totalProjectsChange: overviewStats?.totalProjectsChange ?? 0,
    activeProjects:
      overviewStats?.activeProjects ??
      recentProjects.filter((p) => p.status === ProjectStatus.ACTIVE).length,
    activeProjectsChange: overviewStats?.activeProjectsChange ?? 0,
    pendingTasks:
      overviewStats?.pendingTasks ??
      myTasks.filter((t) => t.status !== TaskStatus.DONE).length,
    pendingTasksChange: overviewStats?.pendingTasksChange ?? 0,
    overdueTasks:
      overviewStats?.overdueTasks ??
      myTasks.filter((t) => isOverdue(t.dueDate, t.status === TaskStatus.DONE)).length,
    overdueTasksChange: overviewStats?.overdueTasksChange ?? 0,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
            Welcome back{fullName ? `, ${fullName.split(' ')[0]}` : ''}
          </h1>
          <p className="text-sm text-secondary-500">
            Here is a live overview of your projects, assigned tasks, and team activity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button as={Link} href="/projects" variant="outline" size="sm">
            Browse Projects
          </Button>
          <Button as={Link} href="/tasks" size="sm">
            View All Tasks
          </Button>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Projects"
          value={computedStats.totalProjects}
          change={computedStats.totalProjectsChange}
          isLoading={statsLoading && projectsLoading}
          accentClass="bg-primary-50 text-primary-600"
          icon={<FolderKanban className="h-5 w-5" />}
        />
        <StatCard
          title="Active Projects"
          value={computedStats.activeProjects}
          change={computedStats.activeProjectsChange}
          isLoading={statsLoading && projectsLoading}
          accentClass="bg-success-50 text-success-600"
          icon={<Layers className="h-5 w-5" />}
        />
        <StatCard
          title="Pending Tasks"
          value={computedStats.pendingTasks}
          change={computedStats.pendingTasksChange}
          isLoading={statsLoading && tasksLoading}
          accentClass="bg-warning-50 text-warning-600"
          icon={<ListTodo className="h-5 w-5" />}
        />
        <StatCard
          title="Overdue Tasks"
          value={computedStats.overdueTasks}
          change={computedStats.overdueTasksChange}
          isLoading={statsLoading && tasksLoading}
          accentClass="bg-danger-50 text-danger-600"
          icon={<AlertCircle className="h-5 w-5" />}
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 Columns: My Tasks & Recent Projects */}
        <div className="space-y-6 lg:col-span-2">
          {/* Recent Projects */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Recent Projects</CardTitle>
                <CardDescription>Latest initiatives across your organization</CardDescription>
              </div>
              <Link
                href="/projects"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent>
              {projectsLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : recentProjects.length === 0 ? (
                <EmptyState
                  title="No projects yet"
                  description="Create your first project to organize tasks and collaborate with your team."
                  className="py-8"
                />
              ) : (
                <div className="divide-y divide-secondary-100 dark:divide-secondary-800">
                  {recentProjects.map((project) => (
                    <Link
                      key={project.id}
                      href={`/projects/${project.id}`}
                      className="flex flex-col gap-3 py-3.5 transition-colors hover:bg-secondary-50/70 sm:flex-row sm:items-center sm:justify-between px-2 rounded-lg"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2.5">
                          <span className="truncate font-semibold text-secondary-900 dark:text-secondary-100">
                            {project.name}
                          </span>
                          <ProjectStatusBadge status={project.status} />
                        </div>
                        <p className="mt-1 truncate text-xs text-secondary-500">
                          {project.description || 'No description provided'}
                        </p>
                      </div>

                      <div className="flex w-full items-center gap-4 sm:w-52 shrink-0">
                        <div className="flex-1">
                          <div className="mb-1 flex justify-between text-xs text-secondary-500">
                            <span>Progress</span>
                            <span className="font-medium text-secondary-700">
                              {project.progress}%
                            </span>
                          </div>
                          <Progress.Root
                            value={project.progress}
                            className="h-2 w-full overflow-hidden rounded-full bg-secondary-100"
                          >
                            <Progress.Indicator
                              style={{ width: `${project.progress}%` }}
                              className="h-full bg-primary-600 transition-all"
                            />
                          </Progress.Root>
                        </div>
                        <span className="text-xs text-secondary-400">
                          {project.dueDate ? formatDate(project.dueDate, 'MMM d') : '—'}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* My Tasks */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>My Tasks</CardTitle>
                <CardDescription>Last 10 tasks assigned to you</CardDescription>
              </div>
              <Link
                href="/tasks"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
              >
                All tasks
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent>
              {tasksLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : myTasks.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-6 w-6" />}
                  title="You're all caught up"
                  description="No tasks are currently assigned to you."
                  className="py-8"
                />
              ) : (
                <div className="divide-y divide-secondary-100 dark:divide-secondary-800">
                  {myTasks.map((task) => {
                    const overdue = isOverdue(task.dueDate, task.status === TaskStatus.DONE);
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-secondary-50"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-secondary-900">
                            {task.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-secondary-500">
                            {task.project?.name || 'Project task'}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <TaskPriorityBadge priority={task.priority} />
                          <TaskStatusBadge status={task.status} />
                          {task.dueDate && (
                            <span
                              className={cn(
                                'hidden items-center gap-1 text-xs sm:inline-flex',
                                overdue ? 'font-semibold text-danger-600' : 'text-secondary-400'
                              )}
                            >
                              <Clock className="h-3 w-3" />
                              {formatDate(task.dueDate, 'MMM d')}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Activity Feed */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary-600" />
              Recent Activity
            </CardTitle>
            <CardDescription>Real-time updates across your workspace</CardDescription>
          </CardHeader>
          <CardContent>
            {activityLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : activityLogs.length === 0 ? (
              <p className="py-6 text-center text-sm text-secondary-500">
                No recent workspace activity yet.
              </p>
            ) : (
              <ol className="relative ml-2 space-y-4 border-l border-secondary-200 pl-4">
                {activityLogs.map((item) => (
                  <li key={item.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-primary-600" />
                    <p className="text-sm text-secondary-800">{item.description}</p>
                    <p className="mt-0.5 text-xs text-secondary-400">
                      {item.user
                        ? `${item.user.firstName} ${item.user.lastName} • `
                        : ''}
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <TaskDetailDrawer
        taskId={selectedTaskId}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
      />
    </div>
  );
}
