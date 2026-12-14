import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OrgRole, User } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../../config/env';
import { prisma } from '../../config/database';
import { redis } from '../../config/redis';
import { enqueueEmail } from '../../jobs/queues';
import { ApiError } from '../../utils/ApiError';
import { logger } from '../../utils/logger';
import {
  AuthResponse,
  AuthTokenPayload,
  RegisterInput,
  SafeUser,
  TokenPair,
  UpdateProfileInput,
} from './auth.types';

const BCRYPT_ROUNDS = 12;
const PASSWORD_RESET_TTL_SECONDS = 3600;
const DEFAULT_REFRESH_FALLBACK_MS = 7 * 24 * 60 * 60 * 1000;

export function sanitizeUser(user: User): SafeUser {
  const { passwordHash: _removed, ...safeUser } = user;
  return safeUser;
}

function slugifyOrgName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'workspace';
}

function computeRefreshExpiryDate(refreshToken: string): Date {
  const decoded = jwt.decode(refreshToken) as { exp?: number } | null;
  if (decoded && typeof decoded.exp === 'number') {
    return new Date(decoded.exp * 1000);
  }
  return new Date(Date.now() + DEFAULT_REFRESH_FALLBACK_MS);
}

interface GenerateTokenOptions {
  orgId?: string;
  role?: OrgRole;
  isPlatformAdmin?: boolean;
  sessionId?: string;
}

export class AuthService {
  private async generateUniqueSlug(organizationName: string): Promise<string> {
    const baseSlug = slugifyOrgName(organizationName);
    const existing = await prisma.organization.findUnique({
      where: { slug: baseSlug },
      select: { id: true },
    });

    if (!existing) {
      return baseSlug;
    }

    const suffix = crypto.randomBytes(3).toString('hex');
    return `${baseSlug}-${suffix}`;
  }

  public generateTokens(
    userId: string,
    email: string,
    options: GenerateTokenOptions = {},
  ): TokenPair {
    const sessionId = options.sessionId ?? uuidv4();
    const basePayload: AuthTokenPayload = {
      userId,
      email,
      sessionId,
      ...(options.orgId ? { orgId: options.orgId } : {}),
      ...(options.role ? { role: options.role } : {}),
      ...(options.isPlatformAdmin ? { isPlatformAdmin: true } : {}),
    };

    const accessToken = jwt.sign(
      { ...basePayload, jti: uuidv4() },
      config.jwt.accessSecret,
      {
        expiresIn: config.jwt.accessExpiry as jwt.SignOptions['expiresIn'],
      },
    );

    const refreshToken = jwt.sign(
      { ...basePayload, jti: uuidv4() },
      config.jwt.refreshSecret,
      {
        expiresIn: config.jwt.refreshExpiry as jwt.SignOptions['expiresIn'],
      },
    );

    return { accessToken, refreshToken };
  }

  public verifyAccessToken(token: string): AuthTokenPayload {
    try {
      const payload = jwt.verify(token, config.jwt.accessSecret);
      if (typeof payload === 'string' || !payload || !('userId' in payload)) {
        throw ApiError.unauthorized('Invalid access token payload');
      }
      return payload as AuthTokenPayload;
    } catch (err) {
      if (err instanceof ApiError) {
        throw err;
      }
      if (err instanceof jwt.TokenExpiredError) {
        throw ApiError.unauthorized('Access token has expired');
      }
      throw ApiError.unauthorized('Invalid access token');
    }
  }

  public verifyRefreshToken(token: string): AuthTokenPayload {
    try {
      const payload = jwt.verify(token, config.jwt.refreshSecret);
      if (typeof payload === 'string' || !payload || !('userId' in payload)) {
        throw ApiError.unauthorized('Invalid refresh token payload');
      }
      return payload as AuthTokenPayload;
    } catch (err) {
      if (err instanceof ApiError) {
        throw err;
      }
      if (err instanceof jwt.TokenExpiredError) {
        throw ApiError.unauthorized('Refresh token has expired');
      }
      throw ApiError.unauthorized('Invalid refresh token');
    }
  }

  public async register(
    data: RegisterInput,
    ipAddress?: string,
  ): Promise<AuthResponse> {
    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });

    if (existingUser) {
      throw ApiError.conflict('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const slug = await this.generateUniqueSlug(data.organizationName);

    const { user, organization } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: data.email,
          passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
          isActive: true,
          emailVerified: false,
        },
      });

      const createdOrg = await tx.organization.create({
        data: {
          name: data.organizationName,
          slug,
          ownerId: createdUser.id,
          plan: 'free',
        },
      });

      await tx.orgMember.create({
        data: {
          orgId: createdOrg.id,
          userId: createdUser.id,
          role: OrgRole.OWNER,
        },
      });

      await tx.auditLog.create({
        data: {
          orgId: createdOrg.id,
          userId: createdUser.id,
          action: 'AUTH_REGISTER',
          resourceType: 'User',
          resourceId: createdUser.id,
          metadata: {
            email: createdUser.email,
            organizationId: createdOrg.id,
            organizationSlug: createdOrg.slug,
          },
          ipAddress: ipAddress ?? null,
        },
      });

      return { user: createdUser, organization: createdOrg };
    });

    const tokens = this.generateTokens(user.id, user.email, {
      orgId: organization.id,
      role: OrgRole.OWNER,
      isPlatformAdmin: user.isPlatformAdmin,
    });

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: tokens.refreshToken,
        expiresAt: computeRefreshExpiryDate(tokens.refreshToken),
      },
    });

    return {
      user: sanitizeUser(user),
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        role: OrgRole.OWNER,
      },
      ...tokens,
    };
  }

  public async login(
    email: string,
    password: string,
    ipAddress?: string,
  ): Promise<AuthResponse> {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        orgMemberships: {
          orderBy: { joinedAt: 'asc' },
          take: 1,
          include: {
            organization: {
              select: { id: true, name: true, slug: true, isActive: true },
            },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    const primaryMembership = user.orgMemberships[0];

    const tokens = this.generateTokens(user.id, user.email, {
      orgId: primaryMembership?.orgId,
      role: primaryMembership?.role,
      isPlatformAdmin: user.isPlatformAdmin,
    });

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: tokens.refreshToken,
        expiresAt: computeRefreshExpiryDate(tokens.refreshToken),
      },
    });

    if (primaryMembership) {
      await prisma.auditLog.create({
        data: {
          orgId: primaryMembership.orgId,
          userId: user.id,
          action: 'AUTH_LOGIN',
          resourceType: 'User',
          resourceId: user.id,
          metadata: { email: user.email },
          ipAddress: ipAddress ?? null,
        },
      });
    }

    const { orgMemberships: _memberships, ...userRecord } = user;

    return {
      user: sanitizeUser(userRecord),
      ...(primaryMembership
        ? {
            organization: {
              id: primaryMembership.organization.id,
              name: primaryMembership.organization.name,
              slug: primaryMembership.organization.slug,
              role: primaryMembership.role,
            },
          }
        : {}),
      ...tokens,
    };
  }

  public async refreshTokens(token: string): Promise<TokenPair> {
    const payload = this.verifyRefreshToken(token);

    const storedToken = await prisma.refreshToken.findUnique({
      where: { token },
    });

    if (!storedToken) {
      throw ApiError.unauthorized('Refresh token not recognized');
    }

    // Reuse detection: revoke all active sessions for the user if a revoked token is replayed
    if (storedToken.isRevoked) {
      await this.revokeAllTokens(storedToken.userId);
      throw ApiError.unauthorized(
        'Refresh token has already been revoked; all sessions terminated',
      );
    }

    if (storedToken.expiresAt <= new Date()) {
      throw ApiError.unauthorized('Refresh token has expired');
    }

    const user = await prisma.user.findUnique({
      where: { id: storedToken.userId },
      include: {
        orgMemberships: {
          orderBy: { joinedAt: 'asc' },
          take: 1,
        },
      },
    });

    if (!user || !user.isActive) {
      throw ApiError.unauthorized('User account is inactive or unavailable');
    }

    const primaryMembership = user.orgMemberships[0];
    const newTokens = this.generateTokens(user.id, user.email, {
      orgId: payload.orgId ?? primaryMembership?.orgId,
      role: payload.role ?? primaryMembership?.role,
      isPlatformAdmin: user.isPlatformAdmin,
      sessionId: payload.sessionId,
    });

    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: { isRevoked: true },
      }),
      prisma.refreshToken.create({
        data: {
          userId: user.id,
          token: newTokens.refreshToken,
          expiresAt: computeRefreshExpiryDate(newTokens.refreshToken),
        },
      }),
    ]);

    return newTokens;
  }

  public async logout(userId: string, refreshToken: string): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: {
        userId,
        token: refreshToken,
        isRevoked: false,
      },
      data: { isRevoked: true },
    });
  }

  public async revokeAllTokens(userId: string): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true },
    });
  }

  public async getMe(userId: string): Promise<
    SafeUser & {
      organizations: Array<{
        id: string;
        name: string;
        slug: string;
        logoUrl: string | null;
        plan: string;
        role: OrgRole;
        joinedAt: Date;
      }>;
    }
  > {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        orgMemberships: {
          orderBy: { joinedAt: 'asc' },
          include: {
            organization: {
              select: {
                id: true,
                name: true,
                slug: true,
                logoUrl: true,
                plan: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    const { orgMemberships, ...userRecord } = user;

    return {
      ...sanitizeUser(userRecord),
      organizations: orgMemberships.map((m) => ({
        id: m.organization.id,
        name: m.organization.name,
        slug: m.organization.slug,
        logoUrl: m.organization.logoUrl,
        plan: m.organization.plan,
        role: m.role,
        joinedAt: m.joinedAt,
      })),
    };
  }

  public async updateProfile(
    userId: string,
    data: UpdateProfileInput,
  ): Promise<SafeUser> {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.firstName !== undefined ? { firstName: data.firstName } : {}),
        ...(data.lastName !== undefined ? { lastName: data.lastName } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
      },
    });

    return sanitizeUser(updated);
  }

  public async forgotPassword(email: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, email: true, isActive: true },
    });

    // Always return quietly to avoid email enumeration
    if (!user || !user.isActive) {
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const cacheKey = `password_reset:${resetToken}`;

    try {
      await redis.set(cacheKey, user.id, 'EX', PASSWORD_RESET_TTL_SECONDS);
    } catch (err) {
      logger.error('Failed to store password reset token in Redis', err);
      throw ApiError.internal('Unable to initiate password reset at this time');
    }

    if (!config.isTest) {
      await enqueueEmail({
        to: user.email,
        subject: 'Reset your WorkSphere password',
        template: 'password-reset',
        variables: {
          resetUrl: `${config.frontendUrl}/reset-password?token=${resetToken}`,
        },
        idempotencyKey: `pw-reset:${user.id}:${resetToken.slice(0, 12)}`,
      });
    }
  }

  public async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<void> {
    const cacheKey = `password_reset:${token}`;
    const userId = await redis.get(cacheKey);

    if (!userId) {
      throw ApiError.badRequest('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      }),
      prisma.refreshToken.updateMany({
        where: { userId, isRevoked: false },
        data: { isRevoked: true },
      }),
    ]);

    await redis.del(cacheKey);
  }
}

export const authService = new AuthService();
export default authService;
