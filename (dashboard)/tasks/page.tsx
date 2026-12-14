'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as Avatar from '@radix-ui/react-avatar';
import {
  CheckSquare,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { TaskDetailDrawer } from '@/components/tasks/TaskDetailDrawer';
import { TaskPriorityBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { TableSkeleton } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import { Table, type TableColumn } from '@/components/ui/Table';
import {
  useBulkUpdateTasks,
  useCreateTask,
  useDeleteTask,
  useProjects,
  useTasks,
  useTeamMembers,
  useUpdateTask,
} from '@/hooks/useApi';
import { cn, formatDate, getInitials, isOverdue } from '@/lib/utils';
import { TaskPriority, TaskStatus, type Task } from '@/types';

const createTaskSchema = z.object({
  projectId: z.string().min(1, 'Please select a project'),
  title: z.string().trim().min(2, 'Task title is required'),
  description: z.string().optional(),
  status: z.nativeEnum(TaskStatus),
  priority: z.nativeEnum(TaskPriority),
  assigneeId: z.string().optional(),
  dueDate: z.string().optional(),
});

type CreateTaskForm = z.infer<typeof createTaskSchema>;

function TasksPageContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get('search') ?? '';

  const [search, setSearch] = useState(initialSearch);
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'ALL'>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'ALL'>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<string>('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  const limit = 15;
  const { data: tasksData, isLoading } = useTasks({
    page,
    limit,
    search: search.trim() || undefined,
    projectId: projectFilter || undefined,
    status: statusFilter,
    priority: priorityFilter,
    assigneeId: assigneeFilter || undefined,
    sortBy,
    sortOrder,
  });

  const { data: projectsData } = useProjects({ limit: 100 });
  const { data: members = [] } = useTeamMembers();

  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const bulkUpdateTasks = useBulkUpdateTasks();

  const projects = projectsData?.items ?? [];
  const tasks = tasksData?.items ?? [];
  const meta = tasksData?.meta ?? { page: 1, limit, total: tasks.length, totalPages: 1 };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateTaskForm>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      projectId: '',
      title: '',
      description: '',
      status: TaskStatus.TODO,
      priority: TaskPriority.MEDIUM,
      assigneeId: '',
      dueDate: '',
    },
  });

  const handleSort = (key: string) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortOrder('asc');
    }
  };

  const handleInlineStatusChange = async (
    task: Task,
    nextStatus: TaskStatus
  ) => {
    await updateTask.mutateAsync({
      id: task.id,
      data: { status: nextStatus, version: task.version },
    });
  };

  const handleBulkStatus = async (status: TaskStatus) => {
    if (selectedIds.length === 0) return;
    await bulkUpdateTasks.mutateAsync({
      ids: selectedIds,
      data: { status },
    });
    setSelectedIds([]);
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    await Promise.all(selectedIds.map((id) => deleteTask.mutateAsync(id)));
    setSelectedIds([]);
  };

  const onCreateSubmit = async (values: CreateTaskForm) => {
    await createTask.mutateAsync({
      projectId: values.projectId,
      title: values.title,
      description: values.description || undefined,
      status: values.status,
      priority: values.priority,
      assigneeId: values.assigneeId || null,
      dueDate: values.dueDate || null,
    });
    reset();
    setCreateOpen(false);
  };

  const columns: TableColumn<Task>[] = [
    {
      key: 'title',
      header: 'Task',
      sortable: true,
      render: (task) => (
        <div className="max-w-xs">
          <p className="truncate font-medium text-secondary-900">{task.title}</p>
          {task.project && (
            <p className="truncate text-xs text-secondary-400">
              {task.project.name}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (task) => (
        <div onClick={(e) => e.stopPropagation()}>
          <select
            aria-label={`Status for ${task.title}`}
            value={task.status}
            onChange={(e) =>
              handleInlineStatusChange(task, e.target.value as TaskStatus)
            }
            className="h-8 rounded-md border border-secondary-200 bg-white px-2 text-xs font-medium text-secondary-800 focus:border-primary-500 focus:outline-none"
          >
            <option value={TaskStatus.TODO}>To Do</option>
            <option value={TaskStatus.IN_PROGRESS}>In Progress</option>
            <option value={TaskStatus.IN_REVIEW}>In Review</option>
            <option value={TaskStatus.DONE}>Done</option>
          </select>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      sortable: true,
      render: (task) => <TaskPriorityBadge priority={task.priority} />,
    },
    {
      key: 'assignee',
      header: 'Assignee',
      render: (task) =>
        task.assignee ? (
          <div className="flex items-center gap-2">
            <Avatar.Root className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-[10px] font-semibold text-white">
              <Avatar.Image
                src={task.assignee.avatarUrl ?? undefined}
                alt={`${task.assignee.firstName} ${task.assignee.lastName}`}
                className="h-full w-full object-cover"
              />
              <Avatar.Fallback>
                {getInitials(task.assignee.firstName, task.assignee.lastName)}
              </Avatar.Fallback>
            </Avatar.Root>
            <span className="text-xs text-secondary-700">
              {task.assignee.firstName} {task.assignee.lastName}
            </span>
          </div>
        ) : (
          <span className="text-xs text-secondary-400">Unassigned</span>
        ),
    },
    {
      key: 'dueDate',
      header: 'Due Date',
      sortable: true,
      render: (task) => {
        const overdue = isOverdue(task.dueDate, task.status === TaskStatus.DONE);
        return (
          <span
            className={cn(
              'text-xs',
              overdue ? 'font-semibold text-danger-600' : 'text-secondary-600'
            )}
          >
            {formatDate(task.dueDate)}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
            Tasks
          </h1>
          <p className="text-sm text-secondary-500">
            Track, filter, and update work items across all projects.
          </p>
        </div>
        <Button
          onClick={() => setCreateOpen(true)}
          leftIcon={<Plus className="h-4 w-4" />}
        >
          New Task
        </Button>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-secondary-200 bg-card p-4 md:grid-cols-2 xl:grid-cols-5">
        <div className="relative xl:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search tasks..."
            className="h-10 w-full rounded-lg border border-secondary-300 bg-white pl-9 pr-3 text-sm text-secondary-900 focus:border-primary-500 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by project"
          value={projectFilter}
          onChange={(e) => {
            setProjectFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-lg border border-secondary-300 bg-white px-3 text-sm text-secondary-800"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as TaskStatus | 'ALL');
            setPage(1);
          }}
          className="h-10 rounded-lg border border-secondary-300 bg-white px-3 text-sm text-secondary-800"
        >
          <option value="ALL">All Statuses</option>
          <option value={TaskStatus.TODO}>To Do</option>
          <option value={TaskStatus.IN_PROGRESS}>In Progress</option>
          <option value={TaskStatus.IN_REVIEW}>In Review</option>
          <option value={TaskStatus.DONE}>Done</option>
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value as TaskPriority | 'ALL');
            setPage(1);
          }}
          className="h-10 rounded-lg border border-secondary-300 bg-white px-3 text-sm text-secondary-800"
        >
          <option value="ALL">All Priorities</option>
          <option value={TaskPriority.LOW}>Low</option>
          <option value={TaskPriority.MEDIUM}>Medium</option>
          <option value={TaskPriority.HIGH}>High</option>
          <option value={TaskPriority.URGENT}>Urgent</option>
        </select>

        <select
          aria-label="Filter by assignee"
          value={assigneeFilter}
          onChange={(e) => {
            setAssigneeFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-lg border border-secondary-300 bg-white px-3 text-sm text-secondary-800"
        >
          <option value="">All Assignees</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.user.firstName} {m.user.lastName}
            </option>
          ))}
        </select>
      </div>

      {/* Bulk Action Toolbar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3">
          <span className="text-sm font-medium text-primary-900">
            {selectedIds.length} task{selectedIds.length > 1 ? 's' : ''} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleBulkStatus(TaskStatus.IN_PROGRESS)}
              isLoading={bulkUpdateTasks.isPending}
            >
              Move to In Progress
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => handleBulkStatus(TaskStatus.DONE)}
              isLoading={bulkUpdateTasks.isPending}
            >
              Mark Done
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={handleBulkDelete}
              isLoading={deleteTask.isPending}
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            >
              Delete
            </Button>
          </div>
        </div>
      )}

      {/* Sortable Tasks Table */}
      <Table
        columns={columns}
        data={tasks}
        isLoading={isLoading}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={handleSort}
        selectable
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        onRowClick={(task) => setActiveTaskId(task.id)}
        emptyTitle="No tasks match your filters"
        emptyDescription="Create a new task or clear your active filters."
        emptyAction={{
          label: 'Create Task',
          onClick: () => setCreateOpen(true),
        }}
        pagination={{
          page: meta.page,
          totalPages: meta.totalPages,
          total: meta.total,
          limit: meta.limit,
          onPageChange: setPage,
        }}
      />

      {/* Create Task Modal */}
      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Task"
        description="Assign a new task to a project."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-task-modal-form"
              isLoading={createTask.isPending}
              leftIcon={<CheckSquare className="h-4 w-4" />}
            >
              Create Task
            </Button>
          </>
        }
      >
        <form
          id="create-task-modal-form"
          onSubmit={handleSubmit(onCreateSubmit)}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="task-project-select"
              className="block text-sm font-medium text-secondary-700"
            >
              Project <span className="text-danger-600">*</span>
            </label>
            <select
              id="task-project-select"
              className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm"
              {...register('projectId')}
            >
              <option value="">Select project...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {errors.projectId && (
              <p className="text-xs font-medium text-danger-600">
                {errors.projectId.message}
              </p>
            )}
          </div>

          <Input
            label="Task Title"
            placeholder="Design database migration script"
            error={errors.title?.message}
            required
            {...register('title')}
          />

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-secondary-700">
              Description
            </label>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-secondary-300 px-3 py-2 text-sm"
              {...register('description')}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-secondary-700">Status</label>
              <select
                className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm"
                {...register('status')}
              >
                <option value={TaskStatus.TODO}>To Do</option>
                <option value={TaskStatus.IN_PROGRESS}>In Progress</option>
                <option value={TaskStatus.IN_REVIEW}>In Review</option>
                <option value={TaskStatus.DONE}>Done</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-secondary-700">
                Priority
              </label>
              <select
                className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm"
                {...register('priority')}
              >
                <option value={TaskPriority.LOW}>Low</option>
                <option value={TaskPriority.MEDIUM}>Medium</option>
                <option value={TaskPriority.HIGH}>High</option>
                <option value={TaskPriority.URGENT}>Urgent</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-secondary-700">
                Assignee
              </label>
              <select
                className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm"
                {...register('assigneeId')}
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.firstName} {m.user.lastName}
                  </option>
                ))}
              </select>
            </div>
            <Input label="Due Date" type="date" {...register('dueDate')} />
          </div>
        </form>
      </Modal>

      <TaskDetailDrawer
        taskId={activeTaskId}
        open={Boolean(activeTaskId)}
        onOpenChange={(open) => {
          if (!open) setActiveTaskId(null);
        }}
        members={members}
      />
    </div>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} columns={5} />}>
      <TasksPageContent />
    </Suspense>
  );
}
