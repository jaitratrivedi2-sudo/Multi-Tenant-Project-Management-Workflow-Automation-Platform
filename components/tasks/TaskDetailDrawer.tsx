'use client';

import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Avatar from '@radix-ui/react-avatar';
import axios from 'axios';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Download,
  History,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Send,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, TaskPriorityBadge, TaskStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LoadingSpinner, Skeleton } from '@/components/ui/LoadingSpinner';
import {
  useAddTaskComment,
  useTask,
  useTaskActivity,
  useTaskAttachments,
  useTaskComments,
  useTeamMembers,
  useUpdateTask,
  useUploadTaskAttachment,
} from '@/hooks/useApi';
import { formatDate, formatFileSize, formatRelativeTime, getInitials } from '@/lib/utils';
import { TaskPriority, TaskStatus, type OrgMember } from '@/types';

export interface TaskDetailDrawerProps {
  taskId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members?: OrgMember[];
}

export function TaskDetailDrawer({
  taskId,
  open,
  onOpenChange,
  members: passedMembers,
}: TaskDetailDrawerProps) {
  const { data: task, isLoading, refetch } = useTask(open ? taskId : null);
  const { data: comments = [], isLoading: commentsLoading } = useTaskComments(
    open ? taskId : null
  );
  const { data: attachments = [], isLoading: attachmentsLoading } = useTaskAttachments(
    open ? taskId : null
  );
  const { data: activity = [], isLoading: activityLoading } = useTaskActivity(
    open ? taskId : null
  );
  const { data: fetchedMembers = [] } = useTeamMembers();
  const members = passedMembers ?? fetchedMembers;

  const updateTask = useUpdateTask();
  const addComment = useAddTaskComment(taskId ?? '');
  const uploadAttachment = useUploadTaskAttachment(taskId ?? '');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>(TaskStatus.TODO);
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.MEDIUM);
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [loadedVersion, setLoadedVersion] = useState<number>(1);
  const [hasConflict, setHasConflict] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [commentText, setCommentText] = useState('');

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setStatus(task.status);
    setPriority(task.priority);
    setAssigneeId(task.assigneeId ?? '');
    setDueDate(task.dueDate ? task.dueDate.slice(0, 10) : '');
    setLoadedVersion(task.version);
    setHasConflict(false);
    setIsDirty(false);
  }, [task]);

  const handleSave = async (forceOverwrite = false) => {
    if (!taskId || !title.trim()) {
      toast.error('Task title cannot be empty');
      return;
    }

    try {
      const updated = await updateTask.mutateAsync({
        id: taskId,
        data: {
          title: title.trim(),
          description: description.trim() || undefined,
          status,
          priority,
          assigneeId: assigneeId || null,
          dueDate: dueDate || null,
          version: forceOverwrite ? task?.version ?? loadedVersion : loadedVersion,
          forceOverwrite,
        },
      });
      setLoadedVersion(updated.version);
      setHasConflict(false);
      setIsDirty(false);
      toast.success('Task saved');
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setHasConflict(true);
        toast.error('Version conflict detected');
      }
    }
  };

  const handleReloadLatest = async () => {
    const res = await refetch();
    if (res.data) {
      setTitle(res.data.title);
      setDescription(res.data.description ?? '');
      setStatus(res.data.status);
      setPriority(res.data.priority);
      setAssigneeId(res.data.assigneeId ?? '');
      setDueDate(res.data.dueDate ? res.data.dueDate.slice(0, 10) : '');
      setLoadedVersion(res.data.version);
      setHasConflict(false);
      setIsDirty(false);
      toast.success('Reloaded latest version');
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || !taskId) return;
    await addComment.mutateAsync(trimmed);
    setCommentText('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !taskId) return;
    await uploadAttachment.mutateAsync(file);
    e.target.value = '';
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-secondary-950/40 backdrop-blur-sm" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-secondary-200 bg-white shadow-2xl focus:outline-none dark:border-secondary-800 dark:bg-secondary-950">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-secondary-200 px-6 py-4 dark:border-secondary-800">
            <div className="flex items-center gap-3">
              <Dialog.Title className="text-base font-semibold text-secondary-900 dark:text-secondary-50">
                Task Details
              </Dialog.Title>
              {task && <TaskStatusBadge status={task.status} />}
              {task && <TaskPriorityBadge priority={task.priority} />}
            </div>

            <div className="flex items-center gap-2">
              {isDirty && (
                <Button
                  size="sm"
                  onClick={() => handleSave(false)}
                  isLoading={updateTask.isPending}
                >
                  Save Changes
                </Button>
              )}
              <Dialog.Close
                aria-label="Close task drawer"
                className="rounded-lg p-1.5 text-secondary-400 hover:bg-secondary-100 hover:text-secondary-700"
              >
                <X className="h-5 w-5" />
              </Dialog.Close>
            </div>
          </div>

          <Dialog.Description className="sr-only">
            View and edit task details, comments, attachments, and activity history.
          </Dialog.Description>

          {/* Version Conflict Banner */}
          {hasConflict && (
            <div
              role="alert"
              className="flex flex-col gap-3 border-b border-warning-200 bg-warning-50 px-6 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5 text-sm text-warning-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Version Conflict Detected</p>
                  <p className="text-xs">
                    Another teammate updated this task (v{loadedVersion} vs newer server version).
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleReloadLatest}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Reload Latest
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => handleSave(true)}
                  isLoading={updateTask.isPending}
                >
                  Overwrite
                </Button>
              </div>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {isLoading || !task ? (
              <div className="space-y-4">
                <Skeleton className="h-8 w-3/4" />
                <Skeleton className="h-24 w-full" />
                <div className="grid grid-cols-2 gap-4">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Editable Title & Description */}
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="drawer-task-title"
                      className="mb-1 block text-xs font-medium uppercase tracking-wider text-secondary-500"
                    >
                      Title
                    </label>
                    <input
                      id="drawer-task-title"
                      type="text"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setIsDirty(true);
                      }}
                      className="w-full rounded-lg border border-secondary-200 bg-white px-3 py-2 text-lg font-semibold text-secondary-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="drawer-task-desc"
                      className="mb-1 block text-xs font-medium uppercase tracking-wider text-secondary-500"
                    >
                      Description
                    </label>
                    <textarea
                      id="drawer-task-desc"
                      rows={4}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        setIsDirty(true);
                      }}
                      placeholder="Add detailed requirements, acceptance criteria, or notes..."
                      className="w-full rounded-lg border border-secondary-200 bg-white px-3 py-2 text-sm text-secondary-800 placeholder:text-secondary-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                    />
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-secondary-200 bg-secondary-50/50 p-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="drawer-task-status"
                      className="mb-1 block text-xs font-medium text-secondary-600"
                    >
                      Status
                    </label>
                    <select
                      id="drawer-task-status"
                      value={status}
                      onChange={(e) => {
                        setStatus(e.target.value as TaskStatus);
                        setIsDirty(true);
                      }}
                      className="h-9 w-full rounded-lg border border-secondary-300 bg-white px-2.5 text-sm text-secondary-900 focus:border-primary-500 focus:outline-none"
                    >
                      <option value={TaskStatus.TODO}>To Do</option>
                      <option value={TaskStatus.IN_PROGRESS}>In Progress</option>
                      <option value={TaskStatus.IN_REVIEW}>In Review</option>
                      <option value={TaskStatus.DONE}>Done</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="drawer-task-priority"
                      className="mb-1 block text-xs font-medium text-secondary-600"
                    >
                      Priority
                    </label>
                    <select
                      id="drawer-task-priority"
                      value={priority}
                      onChange={(e) => {
                        setPriority(e.target.value as TaskPriority);
                        setIsDirty(true);
                      }}
                      className="h-9 w-full rounded-lg border border-secondary-300 bg-white px-2.5 text-sm text-secondary-900 focus:border-primary-500 focus:outline-none"
                    >
                      <option value={TaskPriority.LOW}>Low</option>
                      <option value={TaskPriority.MEDIUM}>Medium</option>
                      <option value={TaskPriority.HIGH}>High</option>
                      <option value={TaskPriority.URGENT}>Urgent</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="drawer-task-assignee"
                      className="mb-1 block text-xs font-medium text-secondary-600"
                    >
                      Assignee
                    </label>
                    <select
                      id="drawer-task-assignee"
                      value={assigneeId}
                      onChange={(e) => {
                        setAssigneeId(e.target.value);
                        setIsDirty(true);
                      }}
                      className="h-9 w-full rounded-lg border border-secondary-300 bg-white px-2.5 text-sm text-secondary-900 focus:border-primary-500 focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {members.map((member) => (
                        <option key={member.userId} value={member.userId}>
                          {member.user.firstName} {member.user.lastName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="drawer-task-due-date"
                      className="mb-1 block text-xs font-medium text-secondary-600"
                    >
                      Due Date
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-400" />
                      <input
                        id="drawer-task-due-date"
                        type="date"
                        value={dueDate}
                        onChange={(e) => {
                          setDueDate(e.target.value);
                          setIsDirty(true);
                        }}
                        className="h-9 w-full rounded-lg border border-secondary-300 bg-white pl-9 pr-2.5 text-sm text-secondary-900 focus:border-primary-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-secondary-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    Created {formatDate(task.createdAt)} &middot; Version v{task.version}
                  </span>
                  {isDirty && (
                    <Button
                      size="sm"
                      onClick={() => handleSave(false)}
                      isLoading={updateTask.isPending}
                    >
                      Save Updates
                    </Button>
                  )}
                </div>

                {/* Attachments Section */}
                <section className="space-y-3 border-t border-secondary-200 pt-5">
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-2 text-sm font-semibold text-secondary-900">
                      <Paperclip className="h-4 w-4 text-secondary-500" />
                      Attachments ({attachments.length})
                    </h4>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-secondary-300 px-3 py-1.5 text-xs font-medium text-secondary-700 hover:bg-secondary-50">
                      {uploadAttachment.isPending ? (
                        <LoadingSpinner size="sm" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>Upload file</span>
                      <input
                        type="file"
                        className="hidden"
                        onChange={handleFileUpload}
                        disabled={uploadAttachment.isPending}
                      />
                    </label>
                  </div>

                  {attachmentsLoading ? (
                    <Skeleton className="h-12 w-full" />
                  ) : attachments.length === 0 ? (
                    <p className="text-xs text-secondary-500">No files attached yet.</p>
                  ) : (
                    <ul className="space-y-2">
                      {attachments.map((file) => (
                        <li
                          key={file.id}
                          className="flex items-center justify-between rounded-lg border border-secondary-200 px-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-secondary-800">
                              {file.fileName}
                            </p>
                            <p className="text-xs text-secondary-400">
                              {formatFileSize(file.fileSize)} &middot;{' '}
                              {formatRelativeTime(file.createdAt)}
                            </p>
                          </div>
                          <a
                            href={file.url}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-3 rounded-md p-1.5 text-secondary-500 hover:bg-secondary-100 hover:text-primary-600"
                            aria-label={`Download ${file.fileName}`}
                          >
                            <Download className="h-4 w-4" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Comments Section */}
                <section className="space-y-4 border-t border-secondary-200 pt-5">
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-secondary-900">
                    <MessageSquare className="h-4 w-4 text-secondary-500" />
                    Comments ({comments.length})
                  </h4>

                  <form onSubmit={handleCommentSubmit} className="flex gap-2">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Write a comment..."
                      className="h-10 flex-1 rounded-lg border border-secondary-300 px-3 text-sm text-secondary-900 placeholder:text-secondary-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                    />
                    <Button
                      type="submit"
                      size="md"
                      isLoading={addComment.isPending}
                      disabled={!commentText.trim()}
                      rightIcon={<Send className="h-3.5 w-3.5" />}
                    >
                      Post
                    </Button>
                  </form>

                  {commentsLoading ? (
                    <Skeleton className="h-16 w-full" />
                  ) : comments.length === 0 ? (
                    <p className="text-xs text-secondary-500">
                      No comments yet. Start the discussion above.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {comments.map((comment) => (
                        <div
                          key={comment.id}
                          className="flex gap-3 rounded-lg border border-secondary-100 bg-secondary-50/50 p-3"
                        >
                          <Avatar.Root className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-xs font-semibold text-white">
                            <Avatar.Image
                              src={comment.author.avatarUrl ?? undefined}
                              alt={`${comment.author.firstName} ${comment.author.lastName}`}
                              className="h-full w-full object-cover"
                            />
                            <Avatar.Fallback>
                              {getInitials(comment.author.firstName, comment.author.lastName)}
                            </Avatar.Fallback>
                          </Avatar.Root>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-secondary-900">
                                {comment.author.firstName} {comment.author.lastName}
                              </span>
                              <span className="text-[11px] text-secondary-400">
                                {formatRelativeTime(comment.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-sm text-secondary-700">
                              {comment.content}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Activity Timeline */}
                <section className="space-y-3 border-t border-secondary-200 pt-5">
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-secondary-900">
                    <History className="h-4 w-4 text-secondary-500" />
                    Activity Timeline
                  </h4>

                  {activityLoading ? (
                    <Skeleton className="h-16 w-full" />
                  ) : activity.length === 0 ? (
                    <p className="text-xs text-secondary-500">No activity recorded yet.</p>
                  ) : (
                    <ol className="relative ml-2 space-y-3 border-l border-secondary-200 pl-4">
                      {activity.map((entry) => (
                        <li key={entry.id} className="relative text-xs">
                          <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-primary-500" />
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-secondary-800">
                              {entry.description}
                            </span>
                            <Badge variant="secondary" className="text-[10px]">
                              {entry.action}
                            </Badge>
                          </div>
                          <span className="text-[11px] text-secondary-400">
                            {entry.user
                              ? `${entry.user.firstName} ${entry.user.lastName} • `
                              : ''}
                            {formatRelativeTime(entry.createdAt)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
