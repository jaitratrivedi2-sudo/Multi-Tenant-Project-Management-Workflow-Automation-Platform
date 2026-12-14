import crypto from 'crypto';
import {
  Invitation,
  InvitationStatus,
  OrgMember,
  OrgRole,
  Organization,
  Prisma,
} from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../../config/env';
import { prisma } from '../../config/database';
import { enqueueEmail } from '../../jobs/queues';
import { ApiError } from '../../utils/ApiError';
import {
  PaginationMeta,
  PaginationParams,
  formatPagination,
} from '../../utils/pagination';
import { CreateOrgInput, UpdateOrgInput } from './organizations.types';

const INVITATION_EXPIRY_DAYS = 7;

export interface OrgMemberWithUser extends OrgMember {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    isActive: boolean;
  };
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'organization';
}

export class OrgService {
  private async generateUniqueSlug(
    name: string,
    excludeOrgId?: string,
  ): Promise<string> {
    const baseSlug = slugify(name);
    const existing = await prisma.organization.findFirst({
      where: {
        slug: baseSlug,
        ...(excludeOrgId ? { id: { not: excludeOrgId } } : {}),
      },
      select: { id: true },
    });

    if (!existing) {
      return baseSlug;
    }

    const suffix = crypto.randomBytes(3).toString('hex');
    return `${baseSlug}-${suffix}`;
  }

  private async enqueueInvitationEmail(payload: {
    invitationId: string;
    email: string;
    organizationName: string;
    inviterName: string;
    role: OrgRole;
    token: string;
  }): Promise<void> {
    if (config.isTest) {
      return;
    }

    await enqueueEmail({
      to: payload.email,
      subject: `You're invited to join ${payload.organizationName} on WorkSphere`,
      template: 'invitation',
      variables: {
        orgName: payload.organizationName,
        inviterName: payload.inviterName,
        role: payload.role,
        inviteUrl: `${config.frontendUrl}/invitations/${payload.token}/accept`,
      },
      idempotencyKey: `org-invite:${payload.invitationId}`,
    });
  }

  public async createOrganization(
    data: CreateOrgInput,
    ownerId: string,
  ): Promise<Organization> {
    const slug = await this.generateUniqueSlug(data.name);

    return prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: data.name,
          slug,
          description: data.description ?? null,
          logoUrl: data.logoUrl ?? null,
          ownerId,
        },
      });

      await tx.orgMember.create({
        data: {
          orgId: org.id,
          userId: ownerId,
          role: OrgRole.OWNER,
        },
      });

      return org;
    });
  }

  public async getPrimaryOrganizationForUser(
    userId: string,
    preferredOrgId?: string,
  ): Promise<Organization & { currentUserRole: OrgRole }> {
    const membership = await prisma.orgMember.findFirst({
      where: {
        userId,
        ...(preferredOrgId ? { orgId: preferredOrgId } : {}),
      },
      orderBy: { joinedAt: 'asc' },
      include: { organization: true },
    });

    if (!membership) {
      throw ApiError.notFound('No organization membership found for this user');
    }

    return {
      ...membership.organization,
      currentUserRole: membership.role,
    };
  }

  public async getOrganization(orgId: string): Promise<Organization> {
    const organization = await prisma.organization.findUnique({
      where: { id: orgId },
    });

    if (!organization) {
      throw ApiError.notFound('Organization not found');
    }

    return organization;
  }

  public async updateOrganization(
    orgId: string,
    data: UpdateOrgInput,
    requesterId: string,
  ): Promise<Organization> {
    const membership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId: requesterId } },
    });

    if (
      !membership ||
      (membership.role !== OrgRole.OWNER && membership.role !== OrgRole.ADMIN)
    ) {
      throw ApiError.forbidden(
        'Only organization owners or admins can update organization settings',
      );
    }

    const existing = await prisma.organization.findUnique({
      where: { id: orgId },
    });

    if (!existing) {
      throw ApiError.notFound('Organization not found');
    }

    let nextSlug: string | undefined;
    if (data.slug !== undefined) {
      const slugConflict = await prisma.organization.findFirst({
        where: { slug: data.slug, id: { not: orgId } },
        select: { id: true },
      });
      if (slugConflict) {
        throw ApiError.conflict('Organization slug is already in use');
      }
      nextSlug = data.slug;
    } else if (data.name !== undefined && data.name !== existing.name) {
      nextSlug = await this.generateUniqueSlug(data.name, orgId);
    }

    const updateData: Prisma.OrganizationUpdateInput = {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
      ...(data.description !== undefined
        ? { description: data.description }
        : {}),
      ...(data.logoUrl !== undefined ? { logoUrl: data.logoUrl } : {}),
    };

    return prisma.organization.update({
      where: { id: orgId },
      data: updateData,
    });
  }

  public async getMembers(
    orgId: string,
    pagination: PaginationParams,
  ): Promise<PaginatedResult<OrgMemberWithUser>> {
    const where: Prisma.OrgMemberWhereInput = { orgId };

    const [total, members] = await Promise.all([
      prisma.orgMember.count({ where }),
      prisma.orgMember.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { joinedAt: 'asc' },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              avatarUrl: true,
              isActive: true,
            },
          },
        },
      }),
    ]);

    return {
      items: members,
      pagination: formatPagination(total, pagination.page, pagination.limit),
    };
  }

  public async inviteUser(
    orgId: string,
    email: string,
    role: OrgRole,
    invitedById: string,
  ): Promise<Invitation> {
    if (role === OrgRole.OWNER) {
      throw ApiError.badRequest(
        'Cannot invite a user directly with OWNER role',
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    const organization = await prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, name: true },
    });

    if (!organization) {
      throw ApiError.notFound('Organization not found');
    }

    const existingMember = await prisma.orgMember.findFirst({
      where: {
        orgId,
        user: { email: normalizedEmail },
      },
      select: { id: true },
    });

    if (existingMember) {
      throw ApiError.conflict('User is already a member of this organization');
    }

    const existingPendingInvite = await prisma.invitation.findFirst({
      where: {
        orgId,
        email: normalizedEmail,
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });

    if (existingPendingInvite) {
      throw ApiError.conflict(
        'A pending invitation already exists for this email address',
      );
    }

    const expiresAt = new Date(
      Date.now() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    );

    const [invitation, inviter] = await Promise.all([
      prisma.invitation.create({
        data: {
          orgId,
          email: normalizedEmail,
          role,
          token: uuidv4(),
          status: InvitationStatus.PENDING,
          invitedById,
          expiresAt,
        },
      }),
      prisma.user.findUnique({
        where: { id: invitedById },
        select: { firstName: true, lastName: true },
      }),
    ]);

    const inviterName = inviter
      ? `${inviter.firstName} ${inviter.lastName}`.trim()
      : 'A WorkSphere administrator';

    await this.enqueueInvitationEmail({
      invitationId: invitation.id,
      email: invitation.email,
      organizationName: organization.name,
      inviterName,
      role: invitation.role,
      token: invitation.token,
    });

    return invitation;
  }

  public async acceptInvitation(
    token: string,
    userId: string,
  ): Promise<OrgMember> {
    const invitation = await prisma.invitation.findUnique({
      where: { token },
    });

    if (!invitation) {
      throw ApiError.notFound('Invitation not found');
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw ApiError.badRequest(
        `Invitation has already been ${invitation.status.toLowerCase()}`,
      );
    }

    if (invitation.expiresAt <= new Date()) {
      await prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw ApiError.badRequest('Invitation has expired');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw ApiError.forbidden(
        'This invitation was issued to a different email address',
      );
    }

    const existingMembership = await prisma.orgMember.findUnique({
      where: {
        orgId_userId: {
          orgId: invitation.orgId,
          userId,
        },
      },
    });

    if (existingMembership) {
      throw ApiError.conflict('You are already a member of this organization');
    }

    const [member] = await prisma.$transaction([
      prisma.orgMember.create({
        data: {
          orgId: invitation.orgId,
          userId,
          role: invitation.role,
        },
      }),
      prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.ACCEPTED },
      }),
    ]);

    return member;
  }

  public async removeMember(
    orgId: string,
    targetUserId: string,
    requesterId: string,
  ): Promise<void> {
    const requesterMembership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId: requesterId } },
    });

    if (
      !requesterMembership ||
      (requesterMembership.role !== OrgRole.OWNER &&
        requesterMembership.role !== OrgRole.ADMIN)
    ) {
      throw ApiError.forbidden(
        'Only organization owners or admins can remove members',
      );
    }

    const targetMembership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId: targetUserId } },
    });

    if (!targetMembership) {
      throw ApiError.notFound('Organization member not found');
    }

    if (targetMembership.role === OrgRole.OWNER) {
      throw ApiError.forbidden('Cannot remove the organization owner');
    }

    if (
      requesterMembership.role === OrgRole.ADMIN &&
      targetMembership.role === OrgRole.ADMIN &&
      targetUserId !== requesterId
    ) {
      throw ApiError.forbidden(
        'Only the organization owner can remove another admin',
      );
    }

    await prisma.orgMember.delete({
      where: { orgId_userId: { orgId, userId: targetUserId } },
    });
  }

  public async updateMemberRole(
    orgId: string,
    targetUserId: string,
    role: OrgRole,
    requesterId: string,
  ): Promise<OrgMember> {
    const requesterMembership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId: requesterId } },
    });

    if (!requesterMembership || requesterMembership.role !== OrgRole.OWNER) {
      throw ApiError.forbidden(
        'Only the organization owner can change member roles',
      );
    }

    const targetMembership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId: targetUserId } },
    });

    if (!targetMembership) {
      throw ApiError.notFound('Organization member not found');
    }

    if (targetMembership.role === OrgRole.OWNER || role === OrgRole.OWNER) {
      throw ApiError.forbidden('Cannot change the organization owner role');
    }

    return prisma.orgMember.update({
      where: { orgId_userId: { orgId, userId: targetUserId } },
      data: { role },
    });
  }

  public async leaveOrganization(
    orgId: string,
    userId: string,
  ): Promise<void> {
    const membership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId } },
    });

    if (!membership) {
      throw ApiError.notFound('You are not a member of this organization');
    }

    if (membership.role === OrgRole.OWNER) {
      throw ApiError.forbidden(
        'Organization owner cannot leave the organization',
      );
    }

    await prisma.orgMember.delete({
      where: { orgId_userId: { orgId, userId } },
    });
  }
}

export const orgService = new OrgService();
export default orgService;
