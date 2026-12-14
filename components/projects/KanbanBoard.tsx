'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import * as Avatar from '@radix-ui/react-avatar';
import { Calendar, GripVertical, MessageSquare, Plus } from 'lucide-react';
import { TaskPriorityBadge } from '@/components/ui/Badge';
import { useUpdateTask } from '@/hooks/useApi';
import { cn, formatDate, getInitials, isOverdue } from '@/lib/utils';
import { TaskStatus, type Task } from '@/types';

interface KanbanColumnConfig {
  status: TaskStatus;
  title: string;
  accentClass: string;
}

const COLUMNS: KanbanColumnConfig[] = [
  { status: TaskStatus.TODO, title: 'To Do', accentClass: 'bg-slate-400' },
  { status: TaskStatus.IN_PROGRESS, title: 'In Progress', accentClass: 'bg-primary-500' },
  { status: TaskStatus.IN_REVIEW, title: 'In Review', accentClass: 'bg-warning-500' },
  { status: TaskStatus.DONE, title: 'Done', accentClass: 'bg-success-500' },
];

export interface KanbanBoardProps {
  tasks: Task[];
  onSelectTask?: (task: Task) => void;
  onAddTask?: (status: TaskStatus) => void;
}

function KanbanCardContent({
  task,
  isOverlay = false,
}: {
  task: Task;
  isOverlay?: boolean;
}) {
  const overdue = isOverdue(task.dueDate, task.status === TaskStatus.DONE);

  return (
    <div
      className={cn(
        'rounded-xl border border-secondary-200 bg-white p-3.5 shadow-sm transition-shadow dark:border-secondary-800 dark:bg-secondary-900',
        isOverlay ? 'shadow-xl ring-2 ring-primary-500/40' : 'hover:border-primary-300 hover:shadow-md'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-sm font-medium text-secondary-900 dark:text-secondary-100">
          {task.title}
        </p>
        <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-secondary-300" />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <TaskPriorityBadge priority={task.priority} />
        {task.dueDate && (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-xs',
              overdue ? 'font-medium text-danger-600' : 'text-secondary-500'
            )}
          >
            <Calendar className="h-3 w-3" />
            {formatDate(task.dueDate, 'MMM d')}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-secondary-100 pt-2.5 dark:border-secondary-800">
        <div className="flex items-center gap-1.5 text-xs text-secondary-500">
          <MessageSquare className="h-3.5 w-3.5" />
          <span>{task.commentCount ?? 0}</span>
        </div>

        {task.assignee ? (
          <Avatar.Root
            title={`${task.assignee.firstName} ${task.assignee.lastName}`}
            className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-[10px] font-semibold text-white"
          >
            <Avatar.Image
              src={task.assignee.avatarUrl ?? undefined}
              alt={`${task.assignee.firstName} ${task.assignee.lastName}`}
              className="h-full w-full object-cover"
            />
            <Avatar.Fallback>
              {getInitials(task.assignee.firstName, task.assignee.lastName)}
            </Avatar.Fallback>
          </Avatar.Root>
        ) : (
          <span className="text-[11px] text-secondary-400">Unassigned</span>
        )}
      </div>
    </div>
  );
}

function SortableTaskCard({
  task,
  onSelect,
}: {
  task: Task;
  onSelect?: (task: Task) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: 'task',
      task,
    },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onSelect?.(task)}
      className={cn(
        'cursor-grab active:cursor-grabbing',
        isDragging && 'opacity-40'
      )}
    >
      <KanbanCardContent task={task} />
    </div>
  );
}

function KanbanColumn({
  config,
  tasks,
  onSelectTask,
  onAddTask,
}: {
  config: KanbanColumnConfig;
  tasks: Task[];
  onSelectTask?: (task: Task) => void;
  onAddTask?: (status: TaskStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: config.status,
    data: {
      type: 'column',
      status: config.status,
    },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex min-h-[460px] flex-col rounded-xl border border-secondary-200 bg-secondary-50/70 p-3 transition-colors dark:border-secondary-800 dark:bg-secondary-900/40',
        isOver && 'border-primary-400 bg-primary-50/40'
      )}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={cn('h-2.5 w-2.5 rounded-full', config.accentClass)} />
          <h3 className="text-sm font-semibold text-secondary-800 dark:text-secondary-100">
            {config.title}
          </h3>
          <span className="rounded-full bg-secondary-200/80 px-2 py-0.5 text-xs font-medium text-secondary-700">
            {tasks.length}
          </span>
        </div>
        {onAddTask && (
          <button
            type="button"
            onClick={() => onAddTask(config.status)}
            aria-label={`Add task to ${config.title}`}
            className="rounded-md p-1 text-secondary-400 hover:bg-secondary-200/70 hover:text-secondary-700"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-2.5">
          {tasks.map((task) => (
            <SortableTaskCard key={task.id} task={task} onSelect={onSelectTask} />
          ))}
          {tasks.length === 0 && (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-secondary-200 p-4 text-center text-xs text-secondary-400">
              Drop tasks here
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
}

export function KanbanBoard({
  tasks: initialTasks,
  onSelectTask,
  onAddTask,
}: KanbanBoardProps) {
  const [boardTasks, setBoardTasks] = useState<Task[]>(initialTasks);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const updateTask = useUpdateTask();

  useEffect(() => {
    setBoardTasks(initialTasks);
  }, [initialTasks]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const tasksByStatus = useMemo(() => {
    const grouped: Record<TaskStatus, Task[]> = {
      [TaskStatus.TODO]: [],
      [TaskStatus.IN_PROGRESS]: [],
      [TaskStatus.IN_REVIEW]: [],
      [TaskStatus.DONE]: [],
      [TaskStatus.CANCELLED]: [],
    };
    boardTasks.forEach((task) => {
      const bucket = grouped[task.status] ?? grouped[TaskStatus.TODO];
      bucket.push(task);
    });
    (Object.keys(grouped) as TaskStatus[]).forEach((statusKey) => {
      grouped[statusKey].sort((a, b) => a.position - b.position);
    });
    return grouped;
  }, [boardTasks]);

  const findTargetStatus = (overId: string): TaskStatus | null => {
    if (Object.values(TaskStatus).includes(overId as TaskStatus)) {
      return overId as TaskStatus;
    }
    const overTask = boardTasks.find((t) => t.id === overId);
    return overTask ? overTask.status : null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const dragged = boardTasks.find((t) => t.id === String(event.active.id)) ?? null;
    setActiveTask(dragged);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const draggedTask = boardTasks.find((t) => t.id === activeId);
    const targetStatus = findTargetStatus(overId);
    if (!draggedTask || !targetStatus || draggedTask.status === targetStatus) {
      return;
    }

    setBoardTasks((prev) =>
      prev.map((t) => (t.id === activeId ? { ...t, status: targetStatus } : t))
    );
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    const draggedSnapshot = activeTask;
    setActiveTask(null);

    if (!over || !draggedSnapshot) {
      setBoardTasks(initialTasks);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    const targetStatus = findTargetStatus(overId) ?? draggedSnapshot.status;

    const columnTasks = boardTasks.filter((t) => t.status === targetStatus);
    const oldIndex = columnTasks.findIndex((t) => t.id === activeId);
    const overIndex = columnTasks.findIndex((t) => t.id === overId);

    let reordered = columnTasks;
    if (oldIndex !== -1 && overIndex !== -1 && oldIndex !== overIndex) {
      reordered = arrayMove(columnTasks, oldIndex, overIndex);
    }

    const nextPosition = Math.max(
      0,
      reordered.findIndex((t) => t.id === activeId)
    );

    const statusChanged = draggedSnapshot.status !== targetStatus;
    const orderChanged = activeId !== overId;

    if (!statusChanged && !orderChanged) return;

    try {
      await updateTask.mutateAsync({
        id: activeId,
        data: {
          status: targetStatus,
          position: nextPosition,
          version: draggedSnapshot.version,
        },
      });
    } catch {
      setBoardTasks(initialTasks);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => (
          <KanbanColumn
            key={col.status}
            config={col}
            tasks={tasksByStatus[col.status]}
            onSelectTask={onSelectTask}
            onAddTask={onAddTask}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? <KanbanCardContent task={activeTask} isOverlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}
