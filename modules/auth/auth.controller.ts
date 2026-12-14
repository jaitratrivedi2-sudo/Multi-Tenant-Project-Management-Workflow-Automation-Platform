import { Request, Response } from 'express';
import { authService } from './auth.service';
import {
  ForgotPasswordSchema,
  LoginSchema,
  RefreshTokenSchema,
  RegisterSchema,
  ResetPasswordSchema,
  UpdateProfileSchema,
} from './auth.types';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { logger } from '../../utils/logger';

export class AuthController {
  public register = asyncHandler(async (req: Request, res: Response) => {
    const input = RegisterSchema.parse(req.body);
    const result = await authService.register(input, req.ip);
    logger.info(`[AUTH] User '${input.email}' registered successfully for org '${input.organizationName}'`);
    res
      .status(201)
      .json(ApiResponse.success(result, 'Account registered successfully'));
  });

  public login = asyncHandler(async (req: Request, res: Response) => {
    const input = LoginSchema.parse(req.body);
    const result = await authService.login(input.email, input.password, req.ip);
    logger.info(`[AUTH] User '${input.email}' logged in successfully (Org: ${result.organization?.name || 'N/A'}, ID: ${result.organization?.id || 'N/A'})`);
    res.status(200).json(ApiResponse.success(result, 'Login successful'));
  });

  public refreshToken = asyncHandler(async (req: Request, res: Response) => {
    const input = RefreshTokenSchema.parse(req.body);
    const tokens = await authService.refreshTokens(input.refreshToken);
    res
      .status(200)
      .json(ApiResponse.success(tokens, 'Tokens refreshed successfully'));
  });

  public logout = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }
    const input = RefreshTokenSchema.parse(req.body);
    await authService.logout(req.user.userId, input.refreshToken);
    res.status(200).json(ApiResponse.success(null, 'Logged out successfully'));
  });

  public me = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }
    const user = await authService.getMe(req.user.userId);
    res
      .status(200)
      .json(ApiResponse.success(user, 'User profile retrieved successfully'));
  });

  public updateProfile = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }
    const input = UpdateProfileSchema.parse(req.body);
    const updatedUser = await authService.updateProfile(req.user.userId, input);
    res
      .status(200)
      .json(ApiResponse.success(updatedUser, 'Profile updated successfully'));
  });

  public forgotPassword = asyncHandler(async (req: Request, res: Response) => {
    const input = ForgotPasswordSchema.parse(req.body);
    await authService.forgotPassword(input.email);
    res
      .status(200)
      .json(
        ApiResponse.success(
          null,
          'If an account exists with that email, password reset instructions have been sent',
        ),
      );
  });

  public resetPassword = asyncHandler(async (req: Request, res: Response) => {
    const input = ResetPasswordSchema.parse(req.body);
    await authService.resetPassword(input.token, input.newPassword);
    res
      .status(200)
      .json(ApiResponse.success(null, 'Password has been reset successfully'));
  });
}

export const authController = new AuthController();
export default authController;
