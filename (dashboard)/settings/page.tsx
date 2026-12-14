'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import * as Avatar from '@radix-ui/react-avatar';
import * as Switch from '@radix-ui/react-switch';
import * as Tabs from '@radix-ui/react-tabs';
import {
  Bell,
  Building2,
  KeyRound,
  Trash2,
  Upload,
  User as UserIcon,
  UserPlus,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import {
  useInviteMember,
  useNotificationPreferences,
  useOrganization,
  useRemoveMember,
  useTeamMembers,
  useUpdateMemberRole,
  useUpdateNotificationPreferences,
  useUpdateOrganization,
  useUpdateProfile,
} from '@/hooks/useApi';
import { useAuth } from '@/hooks/useAuth';
import { authApi, getApiErrorMessage } from '@/lib/api';
import { OrgRole } from '@/types';

const profileSchema = z.object({
  firstName: z.string().trim().min(2, 'First name is required'),
  lastName: z.string().trim().min(2, 'Last name is required'),
  email: z.string().email('Valid email is required'),
  avatarUrl: z.string().optional(),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(8, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Please confirm new password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const orgSchema = z.object({
  name: z.string().trim().min(2, 'Organization name is required'),
  slug: z.string().trim().min(2, 'Slug is required'),
  logoUrl: z.string().optional(),
  description: z.string().optional(),
});

const inviteSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  role: z.nativeEnum(OrgRole),
});

function SettingsPageContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'profile';

  const { user, fullName, initials, isAdmin } = useAuth();
  const { data: organization } = useOrganization();
  const { data: members = [], isLoading: membersLoading } = useTeamMembers();
  const { data: preferences } = useNotificationPreferences();

  const updateProfile = useUpdateProfile();
  const updateOrg = useUpdateOrganization();
  const inviteMember = useInviteMember();
  const updateMemberRole = useUpdateMemberRole();
  const removeMember = useRemoveMember();
  const updatePrefs = useUpdateNotificationPreferences();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [inviteOpen, setInviteOpen] = useState(false);

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      email: user?.email ?? '',
      avatarUrl: user?.avatarUrl ?? '',
    },
  });

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const orgForm = useForm<z.infer<typeof orgSchema>>({
    resolver: zodResolver(orgSchema),
    defaultValues: {
      name: organization?.name ?? '',
      slug: organization?.slug ?? '',
      logoUrl: organization?.logoUrl ?? '',
      description: organization?.description ?? '',
    },
  });

  const inviteForm = useForm<z.infer<typeof inviteSchema>>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      email: '',
      role: OrgRole.MEMBER,
    },
  });

  useEffect(() => {
    if (user) {
      profileForm.reset({
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        avatarUrl: user.avatarUrl ?? '',
      });
    }
  }, [user, profileForm]);

  useEffect(() => {
    if (organization) {
      orgForm.reset({
        name: organization.name,
        slug: organization.slug,
        logoUrl: organization.logoUrl ?? '',
        description: organization.description ?? '',
      });
    }
  }, [organization, orgForm]);

  const changePasswordMutation = useMutation({
    mutationFn: (data: { currentPassword: string; newPassword: string }) =>
      authApi.changePassword(data),
    onSuccess: () => {
      toast.success('Password updated successfully');
      passwordForm.reset();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to change password'));
    },
  });

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        profileForm.setValue('avatarUrl', reader.result, { shouldDirty: true });
      }
    };
    reader.readAsDataURL(file);
  };

  const avatarPreview = profileForm.watch('avatarUrl');

  const prefItems: Array<{
    key: keyof NonNullable<typeof preferences>;
    label: string;
    description: string;
  }> = [
    {
      key: 'emailEnabled',
      label: 'Email Notifications',
      description: 'Receive email summaries for important workspace events.',
    },
    {
      key: 'taskAssigned',
      label: 'Task Assignments',
      description: 'Notify when a task is assigned to you.',
    },
    {
      key: 'taskUpdated',
      label: 'Task Status Updates',
      description: 'Notify when watched or assigned tasks change status.',
    },
    {
      key: 'taskCommented',
      label: 'Comments & Mentions',
      description: 'Notify when someone comments on your tasks.',
    },
    {
      key: 'deadlineReminders',
      label: 'Deadline Reminders',
      description: 'Send alerts 24 hours before task due dates.',
    },
    {
      key: 'desktopPush',
      label: 'Real-Time Live Alerts',
      description: 'Show live SSE toast notifications while using WorkSphere.',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
          Settings
        </h1>
        <p className="text-sm text-secondary-500">
          Manage your account profile, organization details, team members, and alerts.
        </p>
      </div>

      <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
        <Tabs.List className="flex flex-wrap gap-1 border-b border-secondary-200 pb-px">
          {[
            { value: 'profile', label: 'Profile', icon: UserIcon },
            { value: 'organization', label: 'Organization', icon: Building2 },
            { value: 'team', label: 'Team Management', icon: Users },
            { value: 'notifications', label: 'Notifications', icon: Bell },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Tabs.Trigger
                key={item.value}
                value={item.value}
                className="inline-flex items-center gap-2 border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-secondary-500 hover:text-secondary-900 data-[state=active]:border-primary-600 data-[state=active]:text-primary-600"
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Tabs.Trigger>
            );
          })}
        </Tabs.List>

        {/* Profile Tab */}
        <Tabs.Content value="profile" className="mt-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>Update your avatar, name, and email address</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={profileForm.handleSubmit((vals) =>
                  updateProfile.mutate({
                    firstName: vals.firstName,
                    lastName: vals.lastName,
                    email: vals.email,
                    avatarUrl: vals.avatarUrl || undefined,
                  })
                )}
                className="space-y-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <Avatar.Root className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-lg font-bold text-white">
                    <Avatar.Image
                      src={avatarPreview || user?.avatarUrl || undefined}
                      alt={fullName || 'Avatar'}
                      className="h-full w-full object-cover"
                    />
                    <Avatar.Fallback>{initials}</Avatar.Fallback>
                  </Avatar.Root>
                  <div className="space-y-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-secondary-300 px-3 py-1.5 text-xs font-medium text-secondary-700 hover:bg-secondary-50">
                      <Upload className="h-3.5 w-3.5" />
                      Upload Avatar
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleAvatarFileChange}
                      />
                    </label>
                    <p className="text-xs text-secondary-500">
                      PNG, JPG or GIF up to 2MB, or paste an image URL below.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="First Name"
                    error={profileForm.formState.errors.firstName?.message}
                    required
                    {...profileForm.register('firstName')}
                  />
                  <Input
                    label="Last Name"
                    error={profileForm.formState.errors.lastName?.message}
                    required
                    {...profileForm.register('lastName')}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Email Address"
                    type="email"
                    error={profileForm.formState.errors.email?.message}
                    required
                    {...profileForm.register('email')}
                  />
                  <Input
                    label="Avatar URL"
                    placeholder="https://example.com/avatar.png"
                    {...profileForm.register('avatarUrl')}
                  />
                </div>

                <Button type="submit" isLoading={updateProfile.isPending}>
                  Save Profile
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary-600" />
                Change Password
              </CardTitle>
              <CardDescription>Ensure your account uses a strong password</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={passwordForm.handleSubmit((vals) =>
                  changePasswordMutation.mutate({
                    currentPassword: vals.currentPassword,
                    newPassword: vals.newPassword,
                  })
                )}
                className="max-w-md space-y-4"
              >
                <Input
                  label="Current Password"
                  type="password"
                  error={passwordForm.formState.errors.currentPassword?.message}
                  required
                  {...passwordForm.register('currentPassword')}
                />
                <Input
                  label="New Password"
                  type="password"
                  error={passwordForm.formState.errors.newPassword?.message}
                  required
                  {...passwordForm.register('newPassword')}
                />
                <Input
                  label="Confirm New Password"
                  type="password"
                  error={passwordForm.formState.errors.confirmPassword?.message}
                  required
                  {...passwordForm.register('confirmPassword')}
                />
                <Button type="submit" isLoading={changePasswordMutation.isPending}>
                  Update Password
                </Button>
              </form>
            </CardContent>
          </Card>
        </Tabs.Content>

        {/* Organization Tab */}
        <Tabs.Content value="organization" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Organization Profile</CardTitle>
              <CardDescription>
                Configure your tenant workspace identity and branding
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={orgForm.handleSubmit((vals) =>
                  updateOrg.mutate({
                    name: vals.name,
                    slug: vals.slug,
                    logoUrl: vals.logoUrl || undefined,
                    description: vals.description || undefined,
                  })
                )}
                className="max-w-2xl space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Organization Name"
                    error={orgForm.formState.errors.name?.message}
                    required
                    {...orgForm.register('name')}
                  />
                  <Input
                    label="Workspace Slug"
                    error={orgForm.formState.errors.slug?.message}
                    required
                    {...orgForm.register('slug')}
                  />
                </div>
                <Input
                  label="Logo URL"
                  placeholder="https://example.com/logo.svg"
                  {...orgForm.register('logoUrl')}
                />
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-secondary-700">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    className="w-full rounded-lg border border-secondary-300 px-3 py-2 text-sm text-secondary-900"
                    {...orgForm.register('description')}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={!isAdmin}
                  isLoading={updateOrg.isPending}
                >
                  Save Organization
                </Button>
                {!isAdmin && (
                  <p className="text-xs text-secondary-500">
                    Only organization admins or owners can modify workspace settings.
                  </p>
                )}
              </form>
            </CardContent>
          </Card>
        </Tabs.Content>

        {/* Team Management Tab */}
        <Tabs.Content value="team" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Team Members</CardTitle>
                <CardDescription>
                  Invite collaborators and manage organization roles
                </CardDescription>
              </div>
              <Button
                size="sm"
                onClick={() => setInviteOpen(true)}
                leftIcon={<UserPlus className="h-4 w-4" />}
              >
                Invite Member
              </Button>
            </CardHeader>
            <CardContent>
              {membersLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : members.length === 0 ? (
                <p className="text-sm text-secondary-500">No members found.</p>
              ) : (
                <div className="divide-y divide-secondary-100">
                  {members.map((member) => (
                    <div
                      key={member.id}
                      className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar.Root className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-primary-600 text-xs font-semibold text-white">
                          <Avatar.Image
                            src={member.user.avatarUrl ?? undefined}
                            alt={`${member.user.firstName} ${member.user.lastName}`}
                            className="h-full w-full object-cover"
                          />
                          <Avatar.Fallback>
                            {member.user.firstName[0]}
                            {member.user.lastName[0]}
                          </Avatar.Fallback>
                        </Avatar.Root>
                        <div>
                          <p className="text-sm font-semibold text-secondary-900">
                            {member.user.firstName} {member.user.lastName}
                          </p>
                          <p className="text-xs text-secondary-500">
                            {member.user.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">{member.status ?? 'ACTIVE'}</Badge>
                        <select
                          aria-label={`Role for ${member.user.email}`}
                          value={member.role}
                          disabled={member.userId === user?.id}
                          onChange={(e) =>
                            updateMemberRole.mutate({
                              userId: member.userId,
                              role: e.target.value as OrgRole,
                            })
                          }
                          className="h-8 rounded-md border border-secondary-300 bg-white px-2 text-xs font-medium text-secondary-800"
                        >
                          <option value={OrgRole.OWNER}>Owner</option>
                          <option value={OrgRole.ADMIN}>Admin</option>
                          <option value={OrgRole.MANAGER}>Manager</option>
                          <option value={OrgRole.MEMBER}>Member</option>
                          <option value={OrgRole.AUDITOR}>Auditor</option>
                          <option value={OrgRole.GUEST}>Guest</option>
                        </select>
                        {member.userId !== user?.id && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Remove ${member.user.email}`}
                            onClick={() => removeMember.mutate(member.userId)}
                          >
                            <Trash2 className="h-4 w-4 text-danger-600" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </Tabs.Content>

        {/* Notification Preferences Tab */}
        <Tabs.Content value="notifications" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>
                Choose which workspace events trigger email and real-time alerts
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-secondary-100">
              {prefItems.map((item) => {
                const checked = preferences ? preferences[item.key] : true;
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-secondary-900">
                        {item.label}
                      </p>
                      <p className="text-xs text-secondary-500">{item.description}</p>
                    </div>
                    <Switch.Root
                      checked={checked}
                      onCheckedChange={(next) =>
                        updatePrefs.mutate({ [item.key]: next })
                      }
                      aria-label={item.label}
                      className="relative h-6 w-11 shrink-0 cursor-pointer rounded-full bg-secondary-300 transition-colors data-[state=checked]:bg-primary-600"
                    >
                      <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5" />
                    </Switch.Root>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </Tabs.Content>
      </Tabs.Root>

      {/* Invite Member Modal */}
      <Modal
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        title="Invite Team Member"
        description="Send an organization invite to a teammate."
        footer={
          <>
            <Button variant="outline" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="invite-member-form"
              isLoading={inviteMember.isPending}
            >
              Send Invite
            </Button>
          </>
        }
      >
        <form
          id="invite-member-form"
          onSubmit={inviteForm.handleSubmit(async (vals) => {
            await inviteMember.mutateAsync(vals);
            inviteForm.reset();
            setInviteOpen(false);
          })}
          className="space-y-4"
        >
          <Input
            label="Email Address"
            type="email"
            placeholder="teammate@company.com"
            error={inviteForm.formState.errors.email?.message}
            required
            {...inviteForm.register('email')}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-secondary-700">Role</label>
            <select
              className="h-10 w-full rounded-lg border border-secondary-300 bg-white px-3 text-sm"
              {...inviteForm.register('role')}
            >
              <option value={OrgRole.ADMIN}>Admin</option>
              <option value={OrgRole.MANAGER}>Manager</option>
              <option value={OrgRole.MEMBER}>Member</option>
              <option value={OrgRole.AUDITOR}>Auditor</option>
              <option value={OrgRole.GUEST}>Guest</option>
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <SettingsPageContent />
    </Suspense>
  );
}
