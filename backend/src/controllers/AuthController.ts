import type { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/AuthService.js';
import {
  registerSchema,
  loginSchema,
} from '../schemas/userValidation.js';
import { env } from '../config/env.js';

const refreshCookieName = 'nn_refresh';
const refreshCookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.NODE_ENV === 'production' ? 'none' as const : 'lax' as const,
  path: '/api/auth',
};

function readRefreshCookie(request: Request): string | undefined {
  const raw = request.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${refreshCookieName}=`));
  return raw ? decodeURIComponent(raw.slice(refreshCookieName.length + 1)) : undefined;
}

export class AuthController {
  public constructor(private readonly authService: AuthService = new AuthService()) {}

  public async register(request: Request, response: Response, next: NextFunction): Promise<void> {
    try {
      const data = registerSchema.parse(request.body);
      const result = await this.authService.register(data);
      response.cookie(refreshCookieName, result.refreshToken, { ...refreshCookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
      response.status(201).json({
        success: true,
        data: { user: result.user, accessToken: result.accessToken },
      });
    } catch (error: any) {
      if (error.message === 'E-mail já cadastrado no sistema.') {
        response.status(409).json({ success: false, error: error.message });
        return;
      }
      next(error);
    }
  }

  public async login(request: Request, response: Response, next: NextFunction): Promise<void> {
    try {
      const data = loginSchema.parse(request.body);
      const result = await this.authService.login(data);
      response.cookie(refreshCookieName, result.refreshToken, { ...refreshCookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
      response.status(200).json({
        success: true,
        data: { user: result.user, accessToken: result.accessToken },
      });
    } catch (error: any) {
      if (
        error.message === 'Credenciais inválidas.' ||
        error.message === 'Credenciais inválidas ou conta inativa.'
      ) {
        response.status(401).json({ success: false, error: error.message });
        return;
      }
      next(error);
    }
  }

  public async refresh(request: Request, response: Response, next: NextFunction): Promise<void> {
    try {
      const refreshToken = readRefreshCookie(request);
      if (!refreshToken) {
        response.status(401).json({ success: false, error: 'Sessão expirada. Entre novamente.' });
        return;
      }
      const result = await this.authService.refresh(refreshToken);
      response.cookie(refreshCookieName, result.refreshToken, { ...refreshCookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
      response.status(200).json({
        success: true,
        data: { accessToken: result.accessToken },
      });
    } catch (error: any) {
      response.status(401).json({ success: false, error: error.message || 'Token inválido' });
    }
  }

  public async logout(request: Request, response: Response, next: NextFunction): Promise<void> {
    try {
      response.clearCookie(refreshCookieName, refreshCookieOptions);
      if (request.user?.userId) {
        await this.authService.logout(request.user.userId);
      } else {
        await this.authService.logoutWithRefreshToken(readRefreshCookie(request));
      }
      response.status(200).json({
        success: true,
        message: 'Logout realizado com sucesso.',
      });
    } catch (error) {
      next(error);
    }
  }

  public async me(request: Request, response: Response, next: NextFunction): Promise<void> {
    try {
      if (!request.user?.userId) {
        response.status(401).json({ success: false, error: 'Não autenticado' });
        return;
      }

      const me = await this.authService.getMe(request.user.userId);
      if (!me) {
        response.status(404).json({ success: false, error: 'Usuário não encontrado' });
        return;
      }

      response.status(200).json({
        success: true,
        data: me,
      });
    } catch (error) {
      next(error);
    }
  }
}
