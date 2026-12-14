import jwt from 'jsonwebtoken';
import { NextFunction, Request, Response } from 'express';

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

import { authenticate } from '../middleware/authenticate';
import { requirePlatformAdmin, requireRole } from '../middleware/rbac';
import { OrgRole } from '@prisma/client';
import { ApiError } from '../utils/ApiError';
import { config } from '../config/env';

describe('Authentication & RBAC Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let nextFunction: NextFunction;

  beforeEach(() => {
    mockRequest = {
      headers: {},
    };
    mockResponse = {};
    nextFunction = jest.fn();
  });

  describe('authenticate middleware', () => {
    it('fails when Authorization header is missing', () => {
      authenticate(mockRequest as Request, mockResponse as Response, nextFunction);
      expect(nextFunction).toHaveBeenCalledWith(expect.any(ApiError));
      const error = (nextFunction as jest.Mock).mock.calls[0][0] as ApiError;
      expect(error.statusCode).toBe(401);
      expect(error.message).toContain('Missing or malformed Authorization header');
    });

    it('fails when Bearer token is malformed', () => {
      mockRequest.headers = { authorization: 'Basic 123456' };
      authenticate(mockRequest as Request, mockResponse as Response, nextFunction);
      const error = (nextFunction as jest.Mock).mock.calls[0][0] as ApiError;
      expect(error.statusCode).toBe(401);
    });

    it('successfully validates a valid JWT and attaches user payload', () => {
      const payload = {
        userId: '11111111-1111-1111-1111-111111111111',
        email: 'tester@worksphere.dev',
        isPlatformAdmin: false,
      };
      const token = jwt.sign(payload, config.jwt.accessSecret, { expiresIn: '15m' });
      mockRequest.headers = { authorization: `Bearer ${token}` };

      authenticate(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledWith();
      expect(mockRequest.user).toBeDefined();
      expect(mockRequest.user?.userId).toBe(payload.userId);
      expect(mockRequest.user?.email).toBe(payload.email);
    });
  });

  describe('requireRole middleware', () => {
    it('rejects unauthenticated requests', () => {
      const middleware = requireRole(OrgRole.ADMIN, OrgRole.OWNER);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      const error = (nextFunction as jest.Mock).mock.calls[0][0] as ApiError;
      expect(error.statusCode).toBe(401);
    });

    it('rejects requests with insufficient org role', () => {
      mockRequest.user = {
        userId: 'user-1',
        email: 'user@worksphere.dev',
        isPlatformAdmin: false,
      };
      mockRequest.orgRole = OrgRole.MEMBER;

      const middleware = requireRole(OrgRole.ADMIN, OrgRole.OWNER);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      const error = (nextFunction as jest.Mock).mock.calls[0][0] as ApiError;
      expect(error.statusCode).toBe(403);
      expect(error.message).toContain('Insufficient organization permissions');
    });

    it('allows requests when user possesses the required org role', () => {
      mockRequest.user = {
        userId: 'user-1',
        email: 'admin@worksphere.dev',
        isPlatformAdmin: false,
      };
      mockRequest.orgRole = OrgRole.ADMIN;

      const middleware = requireRole(OrgRole.ADMIN, OrgRole.OWNER);
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      expect(nextFunction).toHaveBeenCalledWith();
    });
  });

  describe('requirePlatformAdmin middleware', () => {
    it('denies non-platform admins', () => {
      mockRequest.user = {
        userId: 'user-1',
        email: 'member@worksphere.dev',
        isPlatformAdmin: false,
      };
      const middleware = requirePlatformAdmin();
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      const error = (nextFunction as jest.Mock).mock.calls[0][0] as ApiError;
      expect(error.statusCode).toBe(403);
    });

    it('allows platform admins', () => {
      mockRequest.user = {
        userId: 'admin-1',
        email: 'superadmin@worksphere.dev',
        isPlatformAdmin: true,
      };
      const middleware = requirePlatformAdmin();
      middleware(mockRequest as Request, mockResponse as Response, nextFunction);
      expect(nextFunction).toHaveBeenCalledWith();
    });
  });
});
