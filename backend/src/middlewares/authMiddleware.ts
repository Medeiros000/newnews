import type { Request, Response, NextFunction } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { verifyAccessToken, type TokenPayload } from '../utils/jwt.js';
import { PrismaService } from '../services/PrismaService.js';
import { env } from '../config/env.js';

export interface AuthenticatedUser extends TokenPayload {}

/** Allows trusted ingestion clients without requiring an interactive user session. */
export function ensureNewsIngestionKey(request: Request, response: Response, next: NextFunction): void {
  const configuredKey = env.NEWS_INGESTION_API_KEY;
  const providedKey = request.get('x-news-ingestion-key');

  if (!configuredKey) {
    response.status(503).json({ success: false, error: 'Ingestão via API não está configurada.' });
    return;
  }

  if (!providedKey) {
    response.status(401).json({ success: false, error: 'Chave de ingestão não fornecida.' });
    return;
  }

  const expected = Buffer.from(configuredKey);
  const received = Buffer.from(providedKey);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    response.status(401).json({ success: false, error: 'Chave de ingestão inválida.' });
    return;
  }

  next();
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function ensureAuthenticated(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = request.headers.authorization;

  if (!authHeader) {
    response.status(401).json({
      success: false,
      error: 'Token de autenticação não fornecido.',
    });
    return;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    response.status(401).json({
      success: false,
      error: 'Formato do cabeçalho de autorização inválido. Use "Bearer <token>".',
    });
    return;
  }

  const token = parts[1];
  const payload = verifyAccessToken(token);

  if (!payload) {
    response.status(401).json({
      success: false,
      error: 'Token inválido ou expirado.',
    });
    return;
  }

  try {
    const user = await PrismaService.getInstance().user.findUnique({
      where: { id: payload.userId },
      select: { id: true, role: true, isActive: true },
    });
    if (!user?.isActive) {
      response.status(401).json({ success: false, error: 'Sessão inválida ou conta inativa.' });
      return;
    }
    request.user = { userId: user.id, role: user.role };
    next();
  } catch (error) {
    next(error);
  }
}

export async function attachOptionalUser(request: Request, response: Response, next: NextFunction): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) { next(); return; }
  const payload = verifyAccessToken(authHeader.slice(7));
  if (!payload) { next(); return; }
  try {
    const user = await PrismaService.getInstance().user.findUnique({
      where: { id: payload.userId },
      select: { id: true, role: true, isActive: true },
    });
    if (user?.isActive) request.user = { userId: user.id, role: user.role };
    next();
  } catch (error) {
    next(error);
  }
}

export async function ensureAdmin(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  if (!request.user) {
    response.status(401).json({
      success: false,
      error: 'Autenticação necessária para prosseguir.',
    });
    return;
  }

	try {
		const user = await PrismaService.getInstance().user.findUnique({
			where: { id: request.user.userId },
			select: { role: true, isActive: true },
		});
		if (!user?.isActive) {
			response.status(401).json({ success: false, error: 'Sessão inválida ou conta inativa.' });
			return;
		}
		if (user.role !== 'ADMIN') {
    response.status(403).json({
      success: false,
      error: 'Acesso negado: permissão de Administrador necessária.',
    });
    return;
  }
	} catch (error) {
		next(error);
		return;
	}

  next();
}
