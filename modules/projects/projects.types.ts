import {
  MilestoneStatus,
  Priority,
  ProjectMemberRole,
  ProjectStatus,
} from '@prisma/client';
import { z } from 'zod';

const BaseCreateProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Project name must be at least 2 characters')
    .max(150, 'Project name must not exceed 150 characters'),
  description: z.string().trim().max(5000).nullable().optional(),
  status: z.nativeEnum(ProjectStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  startDate: z.coerce.date().nullable().optional(),
  endDate: z.coerce.date().nullable().optional(),
  managerId: z.string().uuid('Invalid managerId UUID format').optional(),
});

export const CreateProjectSchema = BaseCreateProjectSchema.refine(
  (data) =>
    !data.startDate || !data.endDate || data.endDate >= data.startDate,
  {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  },
);

export const UpdateProjectSchema = BaseCreateProjectSchema.partial()
  .extend({
    isArchived: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one project field must be provided',
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'endDate must be on or after startDate',
      path: ['endDate'],
    },
  );

export const AddProjectMemberSchema = z.object({
  userId: z.string().uuid('Invalid userId UUID format'),
  role: z.nativeEnum(ProjectMemberRole).default(ProjectMemberRole.MEMBER),
});

const BaseCreateMilestoneSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Milestone name must be at least 2 characters')
    .max(150, 'Milestone name must not exceed 150 characters'),
  description: z.string().trim().max(2000).nullable().optional(),
  dueDate: z.coerce.date(),
  status: z.nativeEnum(MilestoneStatus).optional(),
});

export const CreateMilestoneSchema = BaseCreateMilestoneSchema;

export const UpdateMilestoneSchema = BaseCreateMilestoneSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  {
    message: 'At least one milestone field must be provided',
  },
);

const booleanQueryParam = z.preprocess((val) => {
  if (val === 'true' || val === true) return true;
  if (val === 'false' || val === false) return false;
  return val;
}, z.boolean());

export const ProjectFilterSchema = z.object({
  status: z.nativeEnum(ProjectStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  search: z.string().trim().max(100).optional(),
  isArchived: booleanQueryParam.optional(),
});

export type CreateProjectInput = z.infer<typeof CreateProjectSchema>;
export type UpdateProjectInput = z.infer<typeof UpdateProjectSchema>;
export type AddProjectMemberInput = z.infer<typeof AddProjectMemberSchema>;
export type CreateMilestoneInput = z.infer<typeof CreateMilestoneSchema>;
export type UpdateMilestoneInput = z.infer<typeof UpdateMilestoneSchema>;
export type ProjectFilterInput = z.infer<typeof ProjectFilterSchema>;
