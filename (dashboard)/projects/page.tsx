'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as Avatar from '@radix-ui/react-avatar';
import * as Progress from '@radix-ui/react-progress';
import {
  Calendar,
  CheckSquare,
  FolderKanban,
  LayoutGrid,
  List,
  Plus,
  Search,
} from 'lucide-react';
import { ProjectStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { CardSkeleton } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import { Table, type TableColumn } from '@/components/ui/Table';
import { useCreateProject, useProjects, useTeamMembers } from '@/hooks/useApi';
import { cn, formatDate, getInitials } from '@/lib/utils';
import { ProjectStatus, type Project } from '@/types';

const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters'),
  key: z
    .string()
    .trim()
    .max(10, 'Key must be 10 characters or fewer')
    .optional(),
  description: z.string().optional(),
  status: z.nativeEnum(ProjectStatus),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  managerId: z.string().optional(),
});

type CreateProjectForm = z.infer<typeof createProjectSchema>;

export default function ProjectsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'ALL'>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const limit = 9;
  const { data, isLoading } = useProjects({
    page,
    limit,
    search: search.trim() || undefined,
    status: statusFilter,
  });
  const { data: members = [] } = useTeamMembers();
  const createProject = useCreateProject();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateProjectForm>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: {
      name: '',
      key: '',
      description: '',
      status: ProjectStatus.ACTIVE,
      startDate: '',
      dueDate: '',
      managerId: '',
    },
  });

  const projects = data?.items ?? [];
  const meta = data?.meta ?? { page: 1, limit, total: projects.length, totalPages: 1 };

  const onCreateSubmit = async (values: CreateProjectForm) => {
    await createProject.mutateAsync({
      name: values.name,
      key: values.key || undefined,
      description: values.description || undefined,
      status: values.status,
      startDate: values.startDate || undefined,
      dueDate: values.dueDate || undefined,
      managerId: values.managerId || undefined,
    });
    reset();
    setCreateOpen(false);
  };

  const tableColumns: TableColumn<Project>[] = [
    {
      key: 'name',
      header: 'Project',
      sortable: true,
      render: (project) => (
        <Link href={`/projects/${project.id}`} className="group block">
          <p className="font-semibold text-secondary-900 group-hover:text-primary-600">
            {project.name}
          </p>
          {project.description && (
            <p className="line-clamp-1 text-xs text-secondary-500">
              {project.description}
            </p>
          )}
        </Link>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (project) => <ProjectStatusBadge status={project.status} />,
    },
    {
      key: 'progress',
      header: 'Progress',
      sortable: true,
      render: (project) => (
        <div className="flex w-36 items-center gap-2">
          <Progress.Root
            value={project.progress}
            className="h-2 flex-1 overflow-hidden rounded-full bg-secondary-100"
          >
            <Progress.Indicator
              style={{ width: `${project.progress}%` }}
              className="h-full bg-primary-600"
            />
          </Progress.Root>
          <span className="text-xs font-medium text-secondary-600">
            {project.progress}%
          </span>
        </div>
      ),
    },
    {
      key: 'manager',
      header: 'Manager',
      render: (project) =>
        project.manager ? (
          <span className="text-sm text-secondary-700">
            {project.manager.firstName} {project.manager.lastName}
          </span>
        ) : (
          <span className="text-xs text-secondary-400">Unassigned</span>
        ),
    },
    {
      key: 'taskCount',
      header: 'Tasks',
      sortable: true,
      render: (project) => (
        <span className="text-sm text-secondary-700">{project.taskCount ?? 0}</span>
      ),
    },
    {
      key: 'dueDate',
      header: 'Due Date',
      sortable: true,
      render: (project) => (
        <span className="text-sm text-secondary-600">
          {formatDate(project.dueDate)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
            Projects
          </h1>
          <p className="text-sm text-secondary-500">
            Manage delivery milestones, Kanban boards, and cross-functional teams.
          </p>
        </div>

        <Button
          onClick={() => setCreateOpen(true)}
          leftIcon={<Plus className="h-4 w-4" />}
        >
          New Project
        </Button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-secondary-200 bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search projects by name or key..."
              className="h-10 w-full rounded-lg border border-secondary-300 bg-white pl-9 pr-3 text-sm text-secondary-900 placeholder:text-secondary-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            />
          </div>

          <select
            aria-label="Filter by project status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as ProjectStatus | 'ALL');
              setPage(1);
            }}
            className="h-10 rounded-lg border border-secondary-300 bg-white px-3 text-sm text-secondary-800 focus:border-primary-500 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value={ProjectStatus.PLANNING}>Planning</option>
            <option value={ProjectStatus.ACTIVE}>Active</option>
            <option value={ProjectStatus.ON_HOLD}>On Hold</option>
            <option value={ProjectStatus.COMPLETED}>Completed</option>
            <option value={ProjectStatus.ARCHIVED}>Archived</option>
          </select>
        </div>

        <div className="flex items-center gap-1 self-end rounded-lg border border-secondary-200 bg-secondary-50 p-1 sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            className={cn(
              'rounded-md p-1.5 transition-colors',
              viewMode === 'grid'
                ? 'bg-white text-primary-600 shadow-sm'
                : 'text-secondary-500 hover:text-secondary-800'
            )}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="List view"
            className={cn(
              'rounded-md p-1.5 transition-colors',
              viewMode === 'list'
                ? 'bg-white text-primary-600 shadow-sm'
                : 'text-secondary-500 hover:text-secondary-800'
            )}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      {viewMode === 'list' ? (
        <Table
          columns={tableColumns}
          data={projects}
          isLoading={isLoading}
          emptyTitle="No projects found"
          emptyDescription="Create a new project or adjust your search criteria."
          emptyAction={{ label: 'New Project', onClick: () => setCreateOpen(true) }}
          pagination={{
            page: meta.page,
            totalPages: meta.totalPages,
            total: meta.total,
            limit: meta.limit,
            onPageChange: setPage,
          }}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <CardSkeleton key={idx} />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="No projects found"
          description="Get started by creating your first project for this organization."
          action={{ label: 'Create Project', onClick: () => setCreateOpen(true) }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <Link key={project.id} href={`/projects/${project.id}`} className="block">
                <Card variant="interactive" className="flex h-full flex-col">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="line-clamp-1 text-base">
                        {project.name}
                      </CardTitle>
                      <ProjectStatusBadge status={project.status} />
                    </div>
                    <CardDescription className="line-clamp-2 min-h-[2.5rem]">
                      {project.description || 'No description provided'}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="flex-1 space-y-3">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="text-secondary-500">Progress</span>
                        <span className="font-semibold text-secondary-800">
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
                  </CardContent>

                  <CardFooter className="text-xs text-secondary-500">
                    <div className="flex items-center gap-2">
                      {project.manager ? (
                        <>
                          <Avatar.Root className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-[10px] font-semibold text-white">
                            <Avatar.Image
                              src={project.manager.avatarUrl ?? undefined}
                              alt={`${project.manager.firstName} ${project.manager.lastName}`}
                              className="h-full w-full object-cover"
                            />
                            <Avatar.Fallback>
                              {getInitials(
                                project.manager.firstName,
                                project.manager.lastName
                              )}
                            </Avatar.Fallback>
                          </Avatar.Root>
                          <span className="truncate max-w-[110px]">
                            {project.manager.firstName} {project.manager.lastName}
                          </span>
                        </>
                      ) : (
                        <span>Unassigned</span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <CheckSquare className="h-3.5 w-3.5" />
                        {project.taskCount ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(project.dueDate, 'MMM d')}
                      </span>
                    </div>
                  </CardFooter>
                </Card>
              </Link>
            ))}
          </div>

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-secondary-200 bg-card px-4 py-3">
              <span className="text-xs text-secondary-500">
                Page {meta.page} of {meta.totalPages} ({meta.total} projects)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create Project Modal */}
      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create New Project"
        description="Set up a new project workspace for your team."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-project-form"
              isLoading={createProject.isPending}
            >
              Create Project
            </Button>
          </>
        }
      >
        <form
          id="create-project-form"
          onSubmit={handleSubmit(onCreateSubmit)}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="Project Name"
                placeholder="Customer Portal Redesign"
                error={errors.name?.message}
                required
                {...register('name')}
              />
            </div>
            <Input
              label="Key"
              placeholder="CPR"
              error={errors.key?.message}
              {...register('key')}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="project-desc"
              className="block text-sm font-medium text-secondary-700"
            >
              Description
            </label>
            <textarea
              id="project-desc"
              rows={3}
              placeholder="Outline goals, deliverables, and key stakeholders..."
              className="w-full rounded-lg border border-secondary-300 px-3 py-2 text-sm text-secondary-900 placeholder:text-secondary-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              {...register('description')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="project-status"
                className="block text-sm font-medium text-secondary-700"
              >
                Status
              </label>
              <select
                id="project-status"
                className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm text-secondary-900 focus:border-primary-500 focus:outline-none"
                {...register('status')}
              >
                <option value={ProjectStatus.PLANNING}>Planning</option>
                <option value={ProjectStatus.ACTIVE}>Active</option>
                <option value={ProjectStatus.ON_HOLD}>On Hold</option>
                <option value={ProjectStatus.COMPLETED}>Completed</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="project-manager"
                className="block text-sm font-medium text-secondary-700"
              >
                Project Manager
              </label>
              <select
                id="project-manager"
                className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm text-secondary-900 focus:border-primary-500 focus:outline-none"
                {...register('managerId')}
              >
                <option value="">Select manager...</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.firstName} {m.user.lastName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Start Date" type="date" {...register('startDate')} />
            <Input label="Due Date" type="date" {...register('dueDate')} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
