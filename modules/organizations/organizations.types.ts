import { OrgRole } from '@prisma/client';
import { z } from 'zod';

export const CreateOrgSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Organization name must be at least 2 characters')
    .max(100, 'Organization name must not exceed 100 characters'),
  description: z.string().trim().max(1000).nullable().optional(),
  logoUrl: z.string().trim().url('Invalid logo URL').nullable().optional(),
});

export const UpdateOrgSchema = CreateOrgSchema.partial().extend({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Slug must contain lowercase alphanumeric characters and hyphens only',
    )
    .optional(),
});

export const InviteUserSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .transform((val) => val.toLowerCase()),
  role: z.nativeEnum(OrgRole).default(OrgRole.MEMBER),
});

export const UpdateMemberRoleSchema = z.object({
  role: z.nativeEnum(OrgRole),
});

export type CreateOrgInput = z.infer<typeof CreateOrgSchema>;
export type UpdateOrgInput = z.infer<typeof UpdateOrgSchema>;
export type InviteUserInput = z.infer<typeof InviteUserSchema>;
export type UpdateMemberRoleInput = z.infer<typeof UpdateMemberRoleSchema>;
