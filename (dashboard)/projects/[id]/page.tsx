'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as Avatar from '@radix-ui/react-avatar';
import * as Progress from '@radix-ui/react-progress';
import * as Tabs from '@radix-ui/react-tabs';
import {
  Activity,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit3,
  Flag,
  FolderKanban,
  Plus,
  Users,
} from 'lucide-react';
import { KanbanBoard } from '@/components/projects/KanbanBoard';
import { TaskDetailDrawer } from '@/components/tasks/TaskDetailDrawer';
import { Badge, ProjectStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { FullPageLoader, Skeleton } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import {
  useCreateMilestone,
  useCreateTask,
  useProject,
  useProjectActivity,
  useProjectMilestones,
  useTasks,
  useTeamMembers,
  useUpdateProject,
} from '@/hooks/useApi';
import { formatDate, formatRelativeTime, getInitials } from '@/lib/utils';
import { ProjectStatus, TaskPriority, TaskStatus } from '@/types';

const editProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name is required'),
  description: z.string().optional(),
  status: z.nativeEnum(ProjectStatus),
  progress: z.coerce.number().min(0).max(100),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
});

type EditProjectForm = z.infer<typeof editProjectSchema>;

const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Task title is required'),
  description: z.string().optional(),
  status: z.nativeEnum(TaskStatus),
  priority: z.nativeEnum(TaskPriority),
  assigneeId: z.string().optional(),
  dueDate: z.string().optional(),
});

type CreateTaskForm = z.infer<typeof createTaskSchema>;

const milestoneSchema = z.object({
  title: z.string().trim().min(2, 'Milestone title is required'),
  description: z.string().optional(),
  dueDate: z.string().optional(),
});

type MilestoneForm = z.infer<typeof milestoneSchema>;

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const { data: project, isLoading: projectLoading } = useProject(projectId);
  const { data: tasksData, isLoading: tasksLoading } = useTasks({
    projectId,
    limit: 100,
  });
  const { data: milestones = [] } = useProjectMilestones(projectId);
  const { data: activity = [] } = useProjectActivity(projectId);
  const { data: orgMembers = [] } = useTeamMembers();

  const updateProject = useUpdateProject();
  const createTask = useCreateTask();
  const createMilestone = useCreateMilestone(projectId);

  const [activeTab, setActiveTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [newMilestoneOpen, setNewMilestoneOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const editForm = useForm<EditProjectForm>({
    resolver: zodResolver(editProjectSchema),
  });

  const taskForm = useForm<CreateTaskForm>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      title: '',
      description: '',
      status: TaskStatus.TODO,
      priority: TaskPriority.MEDIUM,
      assigneeId: '',
      dueDate: '',
    },
  });

  const milestoneForm = useForm<MilestoneForm>({
    resolver: zodResolver(milestoneSchema),
    defaultValues: { title: '', description: '', dueDate: '' },
  });

  useEffect(() => {
    if (project && editOpen) {
      editForm.reset({
        name: project.name,
        description: project.description ?? '',
        status: project.status,
        progress: project.progress,
        startDate: project.startDate ? project.startDate.slice(0, 10) : '',
        dueDate: project.dueDate ? project.dueDate.slice(0, 10) : '',
      });
    }
  }, [project, editOpen, editForm]);

  if (projectLoading) {
    return <FullPageLoader message="Loading project details..." />;
  }

  if (!project) {
    return (
      <EmptyState
        icon={<FolderKanban className="h-6 w-6" />}
        title="Project not found"
        description="The requested project does not exist or you do not have permission to view it."
        action={
          <Button as={Link} href="/projects" variant="outline">
            Back to Projects
          </Button>
        }
      />
    );
  }

  const tasks = tasksData?.items ?? [];
  const membersList = project.members ?? orgMembers;
  const completedCount = tasks.filter((t) => t.status === TaskStatus.DONE).length;
  const inProgressCount = tasks.filter((t) => t.status === TaskStatus.IN_PROGRESS).length;

  const handleEditSubmit = async (values: EditProjectForm) => {
    await updateProject.mutateAsync({
      id: project.id,
      data: {
        ...values,
        startDate: values.startDate || undefined,
        dueDate: values.dueDate || undefined,
      },
    });
    setEditOpen(false);
  };

  const handleCreateTask = async (values: CreateTaskForm) => {
    await createTask.mutateAsync({
      projectId: project.id,
      title: values.title,
      description: values.description || undefined,
      status: values.status,
      priority: values.priority,
      assigneeId: values.assigneeId || null,
      dueDate: values.dueDate || null,
    });
    taskForm.reset();
    setNewTaskOpen(false);
  };

  const handleCreateMilestone = async (values: MilestoneForm) => {
    await createMilestone.mutateAsync({
      title: values.title,
      description: values.description || undefined,
      dueDate: values.dueDate || undefined,
    });
    milestoneForm.reset();
    setNewMilestoneOpen(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary-500 hover:text-secondary-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Projects
        </Link>
      </div>

      {/* Project Header */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                {project.key && (
                  <Badge variant="secondary" className="font-mono">
                    {project.key}
                  </Badge>
                )}
                <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
                  {project.name}
                </h1>
                <ProjectStatusBadge status={project.status} />
              </div>

              <p className="max-w-3xl text-sm text-secondary-600">
                {project.description || 'No description provided for this project.'}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-secondary-500">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  Start: {formatDate(project.startDate)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Flag className="h-3.5 w-3.5" />
                  Due: {formatDate(project.dueDate)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  {membersList.length} members
                </span>
              </div>
            </div>

            <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <div className="w-full sm:w-48">
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-secondary-500">Completion</span>
                  <span className="font-semibold text-secondary-800">
                    {project.progress}%
                  </span>
                </div>
                <Progress.Root
                  value={project.progress}
                  className="h-2.5 w-full overflow-hidden rounded-full bg-secondary-100"
                >
                  <Progress.Indicator
                    style={{ width: `${project.progress}%` }}
                    className="h-full bg-primary-600 transition-all"
                  />
                </Progress.Root>
              </div>

              <Button
                variant="outline"
                onClick={() => setEditOpen(true)}
                leftIcon={<Edit3 className="h-4 w-4" />}
              >
                Edit Project
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
        <Tabs.List className="flex flex-wrap gap-1 border-b border-secondary-200 pb-px">
          {[
            { value: 'overview', label: 'Overview' },
            { value: 'tasks', label: `Tasks (${tasks.length})` },
            { value: 'members', label: `Members (${membersList.length})` },
            { value: 'milestones', label: `Milestones (${milestones.length})` },
            { value: 'activity', label: 'Activity' },
          ].map((tab) => (
            <Tabs.Trigger
              key={tab.value}
              value={tab.value}
              className="border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-secondary-500 transition-colors hover:text-secondary-900 data-[state=active]:border-primary-600 data-[state=active]:text-primary-600"
            >
              {tab.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* Overview Tab */}
        <Tabs.Content value="overview" className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium uppercase text-secondary-500">
                  Total Tasks
                </p>
                <p className="mt-2 text-2xl font-bold text-secondary-900">
                  {tasks.length}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium uppercase text-secondary-500">
                  In Progress
                </p>
                <p className="mt-2 text-2xl font-bold text-primary-600">
                  {inProgressCount}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium uppercase text-secondary-500">
                  Completed
                </p>
                <p className="mt-2 text-2xl font-bold text-success-600">
                  {completedCount}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary-600" />
                Recent Project Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className="text-sm text-secondary-500">No recent activity yet.</p>
              ) : (
                <ul className="space-y-3">
                  {activity.slice(0, 6).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between border-b border-secondary-100 pb-2.5 text-sm last:border-0"
                    >
                      <span className="text-secondary-800">{item.description}</span>
                      <span className="text-xs text-secondary-400">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </Tabs.Content>

        {/* Tasks / Kanban Tab */}
        <Tabs.Content value="tasks" className="mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-secondary-900">
              Kanban Board
            </h2>
            <Button
              size="sm"
              onClick={() => {
                taskForm.setValue('status', TaskStatus.TODO);
                setNewTaskOpen(true);
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add Task
            </Button>
          </div>

          {tasksLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-80 w-full" />
              ))}
            </div>
          ) : (
            <KanbanBoard
              tasks={tasks}
              onSelectTask={(task) => setSelectedTaskId(task.id)}
              onAddTask={(status) => {
                taskForm.setValue('status', status);
                setNewTaskOpen(true);
              }}
            />
          )}
        </Tabs.Content>

        {/* Members Tab */}
        <Tabs.Content value="members" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Project Team</CardTitle>
            </CardHeader>
            <CardContent>
              {membersList.length === 0 ? (
                <p className="text-sm text-secondary-500">No members assigned yet.</p>
              ) : (
                <div className="divide-y divide-secondary-100">
                  {membersList.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between py-3"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar.Root className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-xs font-semibold text-white">
                          <Avatar.Image
                            src={member.user.avatarUrl ?? undefined}
                            alt={`${member.user.firstName} ${member.user.lastName}`}
                            className="h-full w-full object-cover"
                          />
                          <Avatar.Fallback>
                            {getInitials(member.user.firstName, member.user.lastName)}
                          </Avatar.Fallback>
                        </Avatar.Root>
                        <div>
                          <p className="text-sm font-medium text-secondary-900">
                            {member.user.firstName} {member.user.lastName}
                          </p>
                          <p className="text-xs text-secondary-500">
                            {member.user.email}
                          </p>
                        </div>
                      </div>
                      <Badge variant="primary">{member.role}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </Tabs.Content>

        {/* Milestones Tab */}
        <Tabs.Content value="milestones" className="mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-secondary-900">Milestones</h2>
            <Button
              size="sm"
              onClick={() => setNewMilestoneOpen(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add Milestone
            </Button>
          </div>

          {milestones.length === 0 ? (
            <EmptyState
              icon={<Flag className="h-6 w-6" />}
              title="No milestones defined"
              description="Break down your project delivery into clear target dates."
              action={{ label: 'Add Milestone', onClick: () => setNewMilestoneOpen(true) }}
            />
          ) : (
            <div className="space-y-3">
              {milestones.map((ms) => (
                <Card key={ms.id}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle2
                        className={
                          ms.status === 'COMPLETED'
                            ? 'mt-0.5 h-5 w-5 text-success-600'
                            : 'mt-0.5 h-5 w-5 text-secondary-300'
                        }
                      />
                      <div>
                        <p className="font-semibold text-secondary-900">{ms.title}</p>
                        {ms.description && (
                          <p className="text-xs text-secondary-500">{ms.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge
                        variant={
                          ms.status === 'COMPLETED'
                            ? 'success'
                            : ms.status === 'IN_PROGRESS'
                              ? 'primary'
                              : 'secondary'
                        }
                      >
                        {ms.status}
                      </Badge>
                      <span className="text-xs text-secondary-500">
                        {formatDate(ms.dueDate)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </Tabs.Content>

        {/* Activity Tab */}
        <Tabs.Content value="activity" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Full Activity Log</CardTitle>
            </CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className="text-sm text-secondary-500">No activity recorded.</p>
              ) : (
                <ol className="relative ml-2 space-y-4 border-l border-secondary-200 pl-4">
                  {activity.map((entry) => (
                    <li key={entry.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-primary-600" />
                      <p className="text-sm font-medium text-secondary-800">
                        {entry.description}
                      </p>
                      <p className="text-xs text-secondary-400">
                        {entry.user
                          ? `${entry.user.firstName} ${entry.user.lastName} • `
                          : ''}
                        {formatRelativeTime(entry.createdAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </Tabs.Content>
      </Tabs.Root>

      {/* Edit Project Modal */}
      <Modal
        open={editOpen}
        onOpenChange={setEditOpen}
        title="Edit Project"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-project-form"
              isLoading={updateProject.isPending}
            >
              Save Project
            </Button>
          </>
        }
      >
        <form
          id="edit-project-form"
          onSubmit={editForm.handleSubmit(handleEditSubmit)}
          className="space-y-4"
        >
          <Input
            label="Project Name"
            error={editForm.formState.errors.name?.message}
            required
            {...editForm.register('name')}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-secondary-700">
              Description
            </label>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-secondary-300 px-3 py-2 text-sm text-secondary-900"
              {...editForm.register('description')}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-secondary-700">
                Status
              </label>
              <select
                className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm"
                {...editForm.register('status')}
              >
                <option value={ProjectStatus.PLANNING}>Planning</option>
                <option value={ProjectStatus.ACTIVE}>Active</option>
                <option value={ProjectStatus.ON_HOLD}>On Hold</option>
                <option value={ProjectStatus.COMPLETED}>Completed</option>
                <option value={ProjectStatus.ARCHIVED}>Archived</option>
              </select>
            </div>
            <Input
              label="Progress (%)"
              type="number"
              min={0}
              max={100}
              {...editForm.register('progress')}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="Start Date" type="date" {...editForm.register('startDate')} />
            <Input label="Due Date" type="date" {...editForm.register('dueDate')} />
          </div>
        </form>
      </Modal>

      {/* New Task Modal */}
      <Modal
        open={newTaskOpen}
        onOpenChange={setNewTaskOpen}
        title="Add Task to Project"
        footer={
          <>
            <Button variant="outline" onClick={() => setNewTaskOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="project-new-task-form"
              isLoading={createTask.isPending}
            >
              Create Task
            </Button>
          </>
        }
      >
        <form
          id="project-new-task-form"
          onSubmit={taskForm.handleSubmit(handleCreateTask)}
          className="space-y-4"
        >
          <Input
            label="Title"
            placeholder="Implement OAuth callback validation"
            error={taskForm.formState.errors.title?.message}
            required
            {...taskForm.register('title')}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-secondary-700">
              Description
            </label>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-secondary-300 px-3 py-2 text-sm"
              {...taskForm.register('description')}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-secondary-700">Status</label>
              <select
                className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm"
                {...taskForm.register('status')}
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
                {...taskForm.register('priority')}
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
                {...taskForm.register('assigneeId')}
              >
                <option value="">Unassigned</option>
                {orgMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.firstName} {m.user.lastName}
                  </option>
                ))}
              </select>
            </div>
            <Input label="Due Date" type="date" {...taskForm.register('dueDate')} />
          </div>
        </form>
      </Modal>

      {/* New Milestone Modal */}
      <Modal
        open={newMilestoneOpen}
        onOpenChange={setNewMilestoneOpen}
        title="Add Milestone"
        footer={
          <>
            <Button variant="outline" onClick={() => setNewMilestoneOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-milestone-form"
              isLoading={createMilestone.isPending}
            >
              Add Milestone
            </Button>
          </>
        }
      >
        <form
          id="create-milestone-form"
          onSubmit={milestoneForm.handleSubmit(handleCreateMilestone)}
          className="space-y-4"
        >
          <Input
            label="Milestone Title"
            placeholder="Beta Release v1.0"
            error={milestoneForm.formState.errors.title?.message}
            required
            {...milestoneForm.register('title')}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-secondary-700">
              Description
            </label>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-secondary-300 px-3 py-2 text-sm"
              {...milestoneForm.register('description')}
            />
          </div>
          <Input label="Due Date" type="date" {...milestoneForm.register('dueDate')} />
        </form>
      </Modal>

      <TaskDetailDrawer
        taskId={selectedTaskId}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
        members={orgMembers}
      />
    </div>
  );
}
