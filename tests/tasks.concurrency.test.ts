import { TasksService } from '../modules/tasks/tasks.service';
import { prisma } from '../config/database';
import { ApiError } from '../utils/ApiError';
import { Priority, TaskStatus } from '@prisma/client';

// Mock redis
jest.mock('../config/redis', () => ({
  redis: {
    status: 'ready',
    ping: jest.fn().mockResolvedValue('PONG'),
    quit: jest.fn().mockResolvedValue('OK'),
    disconnect: jest.fn(),
    on: jest.fn(),
  },
}));

// Mock dependencies
jest.mock('../config/database', () => ({
  prisma: {
    task: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    orgMember: {
      findUnique: jest.fn(),
    },
    milestone: {
      findFirst: jest.fn(),
    },
    project: {
      findFirst: jest.fn(),
    },
    notification: {
      create: jest.fn(),
    },
    activityLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => {
      return cb(prisma);
    }),
  },
}));

jest.mock('../jobs/queues', () => ({
  enqueueNotification: jest.fn(),
  enqueueWorkflowCheck: jest.fn(),
}));

jest.mock('../modules/projects/projects.service', () => ({
  projectsService: {
    calculateProgress: jest.fn().mockResolvedValue(50),
  },
}));

describe('TasksService – Multi-Tenant & Concurrency (Assessment 15 Capstone)', () => {
  let tasksService: TasksService;
  const mockOrgId = '00000000-0000-0000-0000-000000000001';
  const otherOrgId = '00000000-0000-0000-0000-000000000002';
  const mockProjectId = '11111111-1111-1111-1111-111111111111';
  const mockTaskId = '22222222-2222-2222-2222-222222222222';
  const mockUserA = '33333333-3333-3333-3333-333333333333';
  const mockUserB = '44444444-4444-4444-4444-444444444444';

  beforeEach(() => {
    jest.clearAllMocks();
    tasksService = new TasksService();
  });

  describe('Tenant Isolation on Tasks', () => {
    it('prevents cross-tenant access when a task belongs to another organization', async () => {
      // Prisma returns null when queried with project: { orgId }
      (prisma.task.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        tasksService.getTask(otherOrgId, mockTaskId),
      ).rejects.toThrow(ApiError);

      await expect(
        tasksService.getTask(otherOrgId, mockTaskId),
      ).rejects.toMatchObject({
        statusCode: 404,
        message: 'Task not found in this organization',
      });
    });
  });

  describe('Capstone Scenario: Concurrent Updates to Same Task', () => {
    const existingTask = {
      id: mockTaskId,
      projectId: mockProjectId,
      title: 'Original Task Title',
      status: TaskStatus.TODO,
      priority: Priority.MEDIUM,
      version: 1,
      isOverdue: false,
      dueDate: null,
      assigneeId: null,
      milestoneId: null,
      parentId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      project: {
        id: mockProjectId,
        orgId: mockOrgId,
        name: 'Alpha Project',
      },
    };

    it('prevents silent overwrite and detects conflict when two users update the task simultaneously', async () => {
      // Both users fetch task at version 1
      (prisma.task.findFirst as jest.Mock).mockResolvedValue(existingTask);

      // User A updates first: updateMany finds match at version 1 and increments to 2
      (prisma.task.updateMany as jest.Mock).mockResolvedValueOnce({ count: 1 });
      (prisma.task.findUniqueOrThrow as jest.Mock).mockResolvedValueOnce({
        ...existingTask,
        title: 'User A Title Update',
        version: 2,
      });

      const userAResult = await tasksService.updateTask(
        mockOrgId,
        mockTaskId,
        {
          title: 'User A Title Update',
          version: 1, // User A submitted with version 1
        },
        mockUserA,
      );

      expect(userAResult.version).toBe(2);
      expect(prisma.task.updateMany).toHaveBeenCalledWith({
        where: { id: mockTaskId, version: 1 },
        data: expect.objectContaining({
          title: 'User A Title Update',
          version: { increment: 1 },
        }),
      });

      // User B attempts update with stale version 1:
      // updateMany returns count: 0 because version in DB is now 2
      (prisma.task.updateMany as jest.Mock).mockResolvedValueOnce({ count: 0 });
      (prisma.task.findUnique as jest.Mock).mockResolvedValueOnce({
        ...existingTask,
        version: 2,
      });

      await expect(
        tasksService.updateTask(
          mockOrgId,
          mockTaskId,
          {
            title: 'User B Overwrite Attempt',
            version: 1, // Stale version
          },
          mockUserB,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
        message: expect.stringContaining('Task has been modified by another user'),
      });
    });

    it('rejects update immediately if incoming version does not match loaded version', async () => {
      (prisma.task.findFirst as jest.Mock).mockResolvedValue({
        ...existingTask,
        version: 3,
      });

      await expect(
        tasksService.updateTask(
          mockOrgId,
          mockTaskId,
          {
            status: TaskStatus.IN_PROGRESS,
            version: 1, // Outdated
          },
          mockUserB,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
        message: expect.stringContaining('Task has been modified by another user'),
      });

      expect(prisma.task.updateMany).not.toHaveBeenCalled();
    });
  });
});
