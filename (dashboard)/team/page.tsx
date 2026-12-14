'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as Avatar from '@radix-ui/react-avatar';
import {
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import { Table, type TableColumn } from '@/components/ui/Table';
import {
  useCreateTeam,
  useDeleteTeam,
  useInviteMember,
  useRemoveMember,
  useTeamMembers,
  useTeams,
  useUpdateMemberRole,
} from '@/hooks/useApi';
import { useAuth } from '@/hooks/useAuth';
import { formatDate, getInitials } from '@/lib/utils';
import { OrgRole, type OrgMember, type Team } from '@/types';

const inviteSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  role: z.nativeEnum(OrgRole),
});

const createTeamSchema = z.object({
  name: z.string().trim().min(2, 'Team name must be at least 2 characters'),
  description: z.string().optional(),
});

export default function TeamPage() {
  const { user, isAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<OrgMember | null>(null);
  const [teamToDelete, setTeamToDelete] = useState<Team | null>(null);

  const { data: members = [], isLoading: membersLoading } = useTeamMembers({
    search: search.trim() || undefined,
  });
  const { data: teams = [], isLoading: teamsLoading } = useTeams();

  const inviteMember = useInviteMember();
  const updateRole = useUpdateMemberRole();
  const removeMember = useRemoveMember();
  const createTeam = useCreateTeam();
  const deleteTeam = useDeleteTeam();

  const inviteForm = useForm<z.infer<typeof inviteSchema>>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', role: OrgRole.MEMBER },
  });

  const teamForm = useForm<z.infer<typeof createTeamSchema>>({
    resolver: zodResolver(createTeamSchema),
    defaultValues: { name: '', description: '' },
  });

  const isOwner = user?.orgRole === OrgRole.OWNER;

  const columns: TableColumn<OrgMember>[] = [
    {
      key: 'user',
      header: 'Member',
      sortable: true,
      sortValue: (m) => `${m.user.firstName} ${m.user.lastName}`,
      render: (m) => (
        <div className="flex items-center gap-3">
          <Avatar.Root className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-xs font-semibold text-white">
            <Avatar.Image
              src={m.user.avatarUrl ?? undefined}
              alt={`${m.user.firstName} ${m.user.lastName}`}
              className="h-full w-full object-cover"
            />
            <Avatar.Fallback>
              {getInitials(m.user.firstName, m.user.lastName)}
            </Avatar.Fallback>
          </Avatar.Root>
          <div>
            <p className="font-medium text-secondary-900">
              {m.user.firstName} {m.user.lastName}
            </p>
            <p className="text-xs text-secondary-500">{m.user.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'email',
      header: 'Email',
      sortable: true,
      sortValue: (m) => m.user.email,
      render: (m) => (
        <span className="text-sm text-secondary-600">{m.user.email}</span>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      sortable: true,
      render: (m) =>
        (isOwner || isAdmin) && m.userId !== user?.id && m.role !== OrgRole.OWNER ? (
          <select
            aria-label={`Role for ${m.user.email}`}
            value={m.role}
            onChange={(e) =>
              updateRole.mutate({
                userId: m.userId,
                role: e.target.value as OrgRole,
              })
            }
            className="h-8 rounded-md border border-secondary-300 bg-white px-2 text-xs font-medium text-secondary-800"
          >
            <option value={OrgRole.ADMIN}>Admin</option>
            <option value={OrgRole.MEMBER}>Member</option>
            <option value={OrgRole.AUDITOR}>Auditor</option>
          </select>
        ) : (
          <Badge variant={m.role === OrgRole.OWNER ? 'primary' : 'secondary'}>
            {m.role}
          </Badge>
        ),
    },
    {
      key: 'joinedAt',
      header: 'Joined Date',
      sortable: true,
      render: (m) => (
        <span className="text-xs text-secondary-500">
          {formatDate(m.joinedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (m) =>
        isAdmin && m.userId !== user?.id && m.role !== OrgRole.OWNER ? (
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Remove ${m.user.email}`}
            onClick={() => setMemberToRemove(m)}
          >
            <Trash2 className="h-4 w-4 text-danger-600" />
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
            Team &amp; Members
          </h1>
          <p className="text-sm text-secondary-500">
            Manage organization members, permissions, and functional teams.
          </p>
        </div>

        <Button
          onClick={() => setInviteOpen(true)}
          leftIcon={<UserPlus className="h-4 w-4" />}
        >
          Invite Member
        </Button>
      </div>

      {/* Members Search & Table */}
      <section className="space-y-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter members by name or email..."
            className="h-10 w-full rounded-lg border border-secondary-300 bg-white pl-9 pr-3 text-sm text-secondary-900 focus:border-primary-500 focus:outline-none"
          />
        </div>

        <Table
          columns={columns}
          data={members}
          isLoading={membersLoading}
          emptyTitle="No team members found"
          emptyDescription="Invite colleagues to collaborate inside your WorkSphere organization."
          emptyAction={{
            label: 'Invite Member',
            onClick: () => setInviteOpen(true),
          }}
        />
      </section>

      {/* Teams Section */}
      <section className="space-y-4 border-t border-secondary-200 pt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-secondary-900 dark:text-white">
              Teams
            </h2>
            <p className="text-sm text-secondary-500">
              Group members into departments, squads, or cross-functional pods.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => setCreateTeamOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Create Team
          </Button>
        </div>

        {teamsLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Skeleton key={idx} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        ) : teams.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No teams created yet"
            description="Organize your workspace members into dedicated teams."
            action={{
              label: 'Create Team',
              onClick: () => setCreateTeamOpen(true),
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {teams.map((team) => (
              <Card key={team.id}>
                <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                  <div className="min-w-0 pr-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Users className="h-4 w-4 shrink-0 text-primary-600" />
                      <span className="truncate">{team.name}</span>
                    </CardTitle>
                    <CardDescription className="mt-1 line-clamp-2">
                      {team.description || 'Functional team'}
                    </CardDescription>
                  </div>
                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete team ${team.name}`}
                      onClick={() => setTeamToDelete(team)}
                    >
                      <Trash2 className="h-4 w-4 text-danger-600" />
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="flex items-center justify-between pt-2 text-xs text-secondary-500">
                  <span>
                    {team.memberCount ?? team._count?.members ?? team.members?.length ?? 0}{' '}
                    members
                  </span>
                  {team.lead ? (
                    <span className="inline-flex items-center gap-1">
                      <Shield className="h-3.5 w-3.5 text-primary-500" />
                      {team.lead.firstName} {team.lead.lastName}
                    </span>
                  ) : (
                    <span>Created {formatDate(team.createdAt)}</span>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Invite Member Modal */}
      <Modal
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        title="Invite Member"
        description="Send an invitation email to join your workspace."
        footer={
          <>
            <Button variant="outline" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="team-invite-form"
              isLoading={inviteMember.isPending}
            >
              Send Invitation
            </Button>
          </>
        }
      >
        <form
          id="team-invite-form"
          onSubmit={inviteForm.handleSubmit(async (vals) => {
            await inviteMember.mutateAsync(vals);
            inviteForm.reset();
            setInviteOpen(false);
          })}
          className="space-y-4"
        >
          <Input
            label="Work Email"
            type="email"
            placeholder="colleague@company.com"
            error={inviteForm.formState.errors.email?.message}
            required
            {...inviteForm.register('email')}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-secondary-700">
              Role
            </label>
            <select
              className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm"
              {...inviteForm.register('role')}
            >
              <option value={OrgRole.ADMIN}>Admin</option>
              <option value={OrgRole.MEMBER}>Member</option>
              <option value={OrgRole.AUDITOR}>Auditor</option>
            </select>
          </div>
        </form>
      </Modal>

      {/* Create Team Modal */}
      <Modal
        open={createTeamOpen}
        onOpenChange={setCreateTeamOpen}
        title="Create New Team"
        description="Set up a team within your organization."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateTeamOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-team-form"
              isLoading={createTeam.isPending}
            >
              Create Team
            </Button>
          </>
        }
      >
        <form
          id="create-team-form"
          onSubmit={teamForm.handleSubmit(async (vals) => {
            await createTeam.mutateAsync({
              name: vals.name,
              description: vals.description || undefined,
            });
            teamForm.reset();
            setCreateTeamOpen(false);
          })}
          className="space-y-4"
        >
          <Input
            label="Team Name"
            placeholder="Platform Engineering"
            error={teamForm.formState.errors.name?.message}
            required
            {...teamForm.register('name')}
          />
          <div className="space-y-1.5">
            <label
              htmlFor="team-description"
              className="block text-sm font-medium text-secondary-700"
            >
              Description
            </label>
            <textarea
              id="team-description"
              rows={3}
              placeholder="Core backend, infrastructure, and reliability..."
              className="w-full rounded-lg border border-secondary-300 px-3 py-2 text-sm text-secondary-900"
              {...teamForm.register('description')}
            />
          </div>
        </form>
      </Modal>

      {/* Remove Member Confirmation Modal */}
      <Modal
        open={Boolean(memberToRemove)}
        onOpenChange={(open) => {
          if (!open) setMemberToRemove(null);
        }}
        title="Remove Team Member"
        description={
          memberToRemove
            ? `Remove ${memberToRemove.user.firstName} ${memberToRemove.user.lastName} (${memberToRemove.user.email}) from the organization?`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setMemberToRemove(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={removeMember.isPending}
              onClick={async () => {
                if (!memberToRemove) return;
                await removeMember.mutateAsync(memberToRemove.userId);
                setMemberToRemove(null);
              }}
            >
              Remove Member
            </Button>
          </>
        }
      >
        <p className="text-sm text-secondary-600">
          They will immediately lose access to all projects and tasks in this workspace.
        </p>
      </Modal>

      {/* Delete Team Confirmation Modal */}
      <Modal
        open={Boolean(teamToDelete)}
        onOpenChange={(open) => {
          if (!open) setTeamToDelete(null);
        }}
        title="Delete Team"
        description={`Delete team "${teamToDelete?.name}"?`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setTeamToDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={deleteTeam.isPending}
              onClick={async () => {
                if (!teamToDelete) return;
                await deleteTeam.mutateAsync(teamToDelete.id);
                setTeamToDelete(null);
              }}
            >
              Delete Team
            </Button>
          </>
        }
      >
        <p className="text-sm text-secondary-600">
          Organization members will remain in the workspace, only the team grouping will be removed.
        </p>
      </Modal>
    </div>
  );
}
