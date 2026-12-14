'use client';

import React, { useState } from 'react';
import * as Switch from '@radix-ui/react-switch';
import { Plus, Trash2, Workflow, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Table, type TableColumn } from '@/components/ui/Table';
import {
  useCreateWorkflowRule,
  useDeleteWorkflowRule,
  useProjects,
  useUpdateWorkflowRule,
  useWorkflowRules,
} from '@/hooks/useApi';
import { formatDate } from '@/lib/utils';
import type {
  WorkflowAction,
  WorkflowCondition,
  WorkflowConditionOperator,
  WorkflowRule,
  WorkflowTriggerEvent,
} from '@/types';

const TRIGGER_OPTIONS: Array<{ value: WorkflowTriggerEvent; label: string }> = [
  { value: 'TASK_OVERDUE', label: 'Task Overdue' },
  { value: 'TASK_ASSIGNED', label: 'Task Assigned' },
  { value: 'TASK_STATUS_CHANGED', label: 'Task Status Changed' },
  { value: 'MILESTONE_COMPLETED', label: 'Milestone Completed' },
  { value: 'TASK_CREATED', label: 'Task Created' },
];

const OPERATOR_OPTIONS: Array<{ value: WorkflowConditionOperator; label: string }> = [
  { value: 'equals', label: 'Equals' },
  { value: 'not_equals', label: 'Not Equals' },
  { value: 'greater_than', label: 'Greater Than' },
  { value: 'less_than', label: 'Less Than' },
  { value: 'contains', label: 'Contains' },
];

const EMAIL_TEMPLATES = [
  { value: 'task-assigned', label: 'Task Assigned' },
  { value: 'task-overdue', label: 'Task Overdue' },
  { value: 'milestone-completed', label: 'Milestone Completed' },
  { value: 'invitation', label: 'Team Invitation' },
  { value: 'welcome', label: 'Welcome' },
];

const RECIPIENT_OPTIONS: Array<{
  value: 'assignee' | 'manager' | 'all_members';
  label: string;
}> = [
  { value: 'assignee', label: 'Task Assignee' },
  { value: 'manager', label: 'Project Manager' },
  { value: 'all_members', label: 'All Organization Members' },
];

type BuilderAction =
  | {
      type: 'SEND_NOTIFICATION';
      title: string;
      message: string;
      to: 'assignee' | 'manager' | 'all_members';
    }
  | {
      type: 'SEND_EMAIL';
      template: string;
      to: 'assignee' | 'manager' | 'all_members';
    };

export default function WorkflowsPage() {
  const { data: rules = [], isLoading } = useWorkflowRules();
  const { data: projectsData } = useProjects({ limit: 100 });
  const createRule = useCreateWorkflowRule();
  const updateRule = useUpdateWorkflowRule();
  const deleteRule = useDeleteWorkflowRule();

  const [createOpen, setCreateOpen] = useState(false);
  const [ruleToDelete, setRuleToDelete] = useState<WorkflowRule | null>(null);

  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [triggerEvent, setTriggerEvent] =
    useState<WorkflowTriggerEvent>('TASK_OVERDUE');
  const [conditions, setConditions] = useState<WorkflowCondition[]>([]);
  const [actions, setActions] = useState<BuilderAction[]>([
    {
      type: 'SEND_NOTIFICATION',
      title: 'Task Update Alert',
      message: 'A workflow trigger fired for task {{title}}',
      to: 'assignee',
    },
  ]);

  const projects = projectsData?.items ?? [];

  const resetBuilder = () => {
    setName('');
    setProjectId('');
    setTriggerEvent('TASK_OVERDUE');
    setConditions([]);
    setActions([
      {
        type: 'SEND_NOTIFICATION',
        title: 'Task Update Alert',
        message: 'A workflow trigger fired for task {{title}}',
        to: 'assignee',
      },
    ]);
  };

  const addCondition = () => {
    setConditions((prev) => [
      ...prev,
      { field: 'priority', operator: 'equals', value: 'HIGH' },
    ]);
  };

  const updateCondition = (
    idx: number,
    patch: Partial<WorkflowCondition>
  ) => {
    setConditions((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const removeCondition = (idx: number) => {
    setConditions((prev) => prev.filter((_, i) => i !== idx));
  };

  const addAction = () => {
    setActions((prev) => [
      ...prev,
      {
        type: 'SEND_EMAIL',
        template: 'task-overdue',
        to: 'assignee',
      },
    ]);
  };

  const switchActionType = (
    idx: number,
    nextType: 'SEND_NOTIFICATION' | 'SEND_EMAIL'
  ) => {
    setActions((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (nextType === 'SEND_EMAIL') {
          return {
            type: 'SEND_EMAIL',
            template: 'task-overdue',
            to: item.to,
          };
        }
        return {
          type: 'SEND_NOTIFICATION',
          title: 'Workflow Notification',
          message: 'Automated update for {{title}}',
          to: item.to,
        };
      })
    );
  };

  const updateActionField = (
    idx: number,
    patch: Partial<BuilderAction>
  ) => {
    setActions((prev) =>
      prev.map((item, i) =>
        i === idx ? ({ ...item, ...patch } as BuilderAction) : item
      )
    );
  };

  const removeAction = (idx: number) => {
    if (actions.length <= 1) {
      toast.error('At least one workflow action is required');
      return;
    }
    setActions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error('Please enter a rule name (minimum 2 characters)');
      return;
    }

    const sanitizedConditions = conditions.filter(
      (c) => c.field.trim() !== '' && String(c.value).trim() !== ''
    );

    await createRule.mutateAsync({
      name: name.trim(),
      projectId: projectId || null,
      triggerEvent,
      conditions: sanitizedConditions,
      actions: actions as WorkflowAction[],
      isActive: true,
    });

    resetBuilder();
    setCreateOpen(false);
  };

  const columns: TableColumn<WorkflowRule>[] = [
    {
      key: 'name',
      header: 'Rule Name',
      sortable: true,
      render: (rule) => (
        <div>
          <p className="font-semibold text-secondary-900">{rule.name}</p>
          <p className="text-xs text-secondary-400">
            Created {formatDate(rule.createdAt)}
          </p>
        </div>
      ),
    },
    {
      key: 'triggerEvent',
      header: 'Trigger',
      sortable: true,
      render: (rule) => (
        <Badge variant="primary">
          <span className="inline-flex items-center gap-1">
            <Zap className="h-3 w-3" />
            {rule.triggerEvent || rule.trigger}
          </span>
        </Badge>
      ),
    },
    {
      key: 'conditions',
      header: 'Conditions',
      render: (rule) => (
        <span className="text-xs text-secondary-600">
          {rule.conditions?.length
            ? `${rule.conditions.length} condition${rule.conditions.length > 1 ? 's' : ''}`
            : 'Always runs'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (rule) => (
        <Badge variant="secondary">
          {rule.actions?.length ?? 0} action
          {(rule.actions?.length ?? 0) === 1 ? '' : 's'}
        </Badge>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      sortable: true,
      render: (rule) => (
        <div className="flex items-center gap-2">
          <Switch.Root
            checked={rule.isActive}
            onCheckedChange={(checked) =>
              updateRule.mutate({
                ruleId: rule.id,
                data: { isActive: checked },
              })
            }
            aria-label={`Toggle ${rule.name}`}
            className="relative h-6 w-11 cursor-pointer rounded-full bg-secondary-300 transition-colors data-[state=checked]:bg-primary-600"
          >
            <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5" />
          </Switch.Root>
          <span className="text-xs font-medium text-secondary-600">
            {rule.isActive ? 'Active' : 'Paused'}
          </span>
        </div>
      ),
    },
    {
      key: 'delete',
      header: '',
      render: (rule) => (
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Delete ${rule.name}`}
          onClick={() => setRuleToDelete(rule)}
        >
          <Trash2 className="h-4 w-4 text-danger-600" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <Workflow className="h-6 w-6 text-primary-600" />
            <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
              Workflow Automation
            </h1>
          </div>
          <p className="text-sm text-secondary-500">
            Automate notifications and emails when project and task events occur.
          </p>
        </div>

        <Button
          onClick={() => setCreateOpen(true)}
          leftIcon={<Plus className="h-4 w-4" />}
        >
          Create New Rule
        </Button>
      </div>

      <Table
        columns={columns}
        data={rules}
        isLoading={isLoading}
        emptyTitle="No workflow rules configured"
        emptyDescription="Create an automated rule to notify teammates or send alerts when tasks change or become overdue."
        emptyAction={{
          label: 'Create New Rule',
          onClick: () => setCreateOpen(true),
        }}
      />

      {/* Create Workflow Rule Modal */}
      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Workflow Rule"
        description="Define a trigger event, optional conditions, and automated actions."
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setCreateOpen(false);
                resetBuilder();
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-workflow-form"
              isLoading={createRule.isPending}
            >
              Create Rule
            </Button>
          </>
        }
      >
        <form
          id="create-workflow-form"
          onSubmit={handleCreateSubmit}
          className="space-y-5"
        >
          <Input
            label="Rule Name"
            placeholder="Notify manager when high-priority task is overdue"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="workflow-trigger"
                className="block text-sm font-medium text-secondary-700"
              >
                Trigger Event
              </label>
              <select
                id="workflow-trigger"
                value={triggerEvent}
                onChange={(e) =>
                  setTriggerEvent(e.target.value as WorkflowTriggerEvent)
                }
                className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm text-secondary-900"
              >
                {TRIGGER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="workflow-project"
                className="block text-sm font-medium text-secondary-700"
              >
                Project Scope (Optional)
              </label>
              <select
                id="workflow-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm text-secondary-900"
              >
                <option value="">All Projects in Organization</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Conditions Builder */}
          <div className="space-y-3 rounded-xl border border-secondary-200 bg-secondary-50/50 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-secondary-900">
                  Conditions
                </h4>
                <p className="text-xs text-secondary-500">
                  Only execute actions when all conditions match
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addCondition}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                Add Condition
              </Button>
            </div>

            {conditions.length === 0 ? (
              <p className="text-xs text-secondary-500">
                No conditions added — this rule will fire on every matching trigger event.
              </p>
            ) : (
              <div className="space-y-2">
                {conditions.map((cond, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center"
                  >
                    <input
                      type="text"
                      placeholder="Field (e.g. priority, status)"
                      value={cond.field}
                      onChange={(e) =>
                        updateCondition(idx, { field: e.target.value })
                      }
                      className="h-9 rounded-lg border border-secondary-300 bg-white px-2.5 text-xs sm:col-span-4"
                    />
                    <select
                      aria-label={`Condition ${idx + 1} operator`}
                      value={cond.operator}
                      onChange={(e) =>
                        updateCondition(idx, {
                          operator: e.target.value as WorkflowConditionOperator,
                        })
                      }
                      className="h-9 rounded-lg border border-secondary-300 bg-white px-2.5 text-xs sm:col-span-3"
                    >
                      {OPERATOR_OPTIONS.map((op) => (
                        <option key={op.value} value={op.value}>
                          {op.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Value (e.g. HIGH)"
                      value={String(cond.value)}
                      onChange={(e) =>
                        updateCondition(idx, { value: e.target.value })
                      }
                      className="h-9 rounded-lg border border-secondary-300 bg-white px-2.5 text-xs sm:col-span-4"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove condition ${idx + 1}`}
                      onClick={() => removeCondition(idx)}
                      className="sm:col-span-1"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actions Builder */}
          <div className="space-y-3 rounded-xl border border-secondary-200 bg-secondary-50/50 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-secondary-900">
                  Actions
                </h4>
                <p className="text-xs text-secondary-500">
                  Choose notifications or emails to dispatch
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addAction}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                Add Action
              </Button>
            </div>

            <div className="space-y-3">
              {actions.map((action, idx) => (
                <div
                  key={idx}
                  className="space-y-3 rounded-lg border border-secondary-200 bg-white p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Action ${idx + 1} type`}
                        value={action.type}
                        onChange={(e) =>
                          switchActionType(
                            idx,
                            e.target.value as 'SEND_NOTIFICATION' | 'SEND_EMAIL'
                          )
                        }
                        className="h-9 rounded-lg border border-secondary-300 bg-white px-2.5 text-xs font-medium"
                      >
                        <option value="SEND_NOTIFICATION">
                          Send In-App Notification
                        </option>
                        <option value="SEND_EMAIL">Send Email</option>
                      </select>

                      <select
                        aria-label={`Action ${idx + 1} recipient`}
                        value={action.to}
                        onChange={(e) =>
                          updateActionField(idx, {
                            to: e.target.value as
                              | 'assignee'
                              | 'manager'
                              | 'all_members',
                          })
                        }
                        className="h-9 rounded-lg border border-secondary-300 bg-white px-2.5 text-xs"
                      >
                        {RECIPIENT_OPTIONS.map((rec) => (
                          <option key={rec.value} value={rec.value}>
                            To: {rec.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove action ${idx + 1}`}
                      onClick={() => removeAction(idx)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                    </Button>
                  </div>

                  {action.type === 'SEND_EMAIL' ? (
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-secondary-600">
                        Email Template
                      </label>
                      <select
                        aria-label={`Action ${idx + 1} email template`}
                        value={action.template}
                        onChange={(e) =>
                          updateActionField(idx, { template: e.target.value })
                        }
                        className="h-9 w-full rounded-lg border border-secondary-300 bg-white px-2.5 text-xs"
                      >
                        {EMAIL_TEMPLATES.map((tpl) => (
                          <option key={tpl.value} value={tpl.value}>
                            {tpl.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Notification title"
                        value={action.title}
                        onChange={(e) =>
                          updateActionField(idx, { title: e.target.value })
                        }
                        className="h-9 rounded-lg border border-secondary-300 px-2.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Notification message"
                        value={action.message}
                        onChange={(e) =>
                          updateActionField(idx, { message: e.target.value })
                        }
                        className="h-9 rounded-lg border border-secondary-300 px-2.5 text-xs"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(ruleToDelete)}
        onOpenChange={(open) => {
          if (!open) setRuleToDelete(null);
        }}
        title="Delete Workflow Rule"
        description={`Are you sure you want to delete "${ruleToDelete?.name}"? This action cannot be undone.`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setRuleToDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={deleteRule.isPending}
              onClick={async () => {
                if (!ruleToDelete) return;
                await deleteRule.mutateAsync(ruleToDelete.id);
                setRuleToDelete(null);
              }}
            >
              Delete Rule
            </Button>
          </>
        }
      >
        <p className="text-sm text-secondary-600">
          Automated triggers associated with this rule will stop running immediately.
        </p>
      </Modal>
    </div>
  );
}
