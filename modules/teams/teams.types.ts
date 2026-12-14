import { TeamRole } from '@prisma/client';
import { z } from 'zod';

export const CreateTeamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Team name must be at least 2 characters')
    .max(100, 'Team name must not exceed 100 characters'),
  description: z.string().trim().max(1000).nullable().optional(),
});

export const UpdateTeamSchema = CreateTeamSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  {
    message: 'At least one field must be provided to update the team',
  },
);

export const AddTeamMemberSchema = z.object({
  userId: z.string().uuid('Invalid userId format'),
  role: z.nativeEnum(TeamRole).default(TeamRole.MEMBER),
});

export type CreateTeamInput = z.infer<typeof CreateTeamSchema>;
export type UpdateTeamInput = z.infer<typeof UpdateTeamSchema>;
export type AddTeamMemberInput = z.infer<typeof AddTeamMemberSchema>;
