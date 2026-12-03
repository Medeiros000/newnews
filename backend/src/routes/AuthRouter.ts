import { Router } from 'express';
import { AuthController } from '../controllers/AuthController.js';
import { ensureAuthenticated } from '../middlewares/authMiddleware.js';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';

function requireTrustedOrigin(request: Request, response: Response, next: NextFunction): void {
  const origin = request.get('origin');
  const allowed = env.CORS_ORIGINS.split(',').map((value) => value.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) {
    response.status(403).json({ success: false, error: 'Origem não autorizada.' });
    return;
  }
  next();
}

export class AuthRouter {
  public readonly router: Router;
  private readonly controller: AuthController;

  public constructor(controller: AuthController = new AuthController()) {
    this.router = Router();
    this.controller = controller;
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.router.post('/register', requireTrustedOrigin, this.controller.register.bind(this.controller));
    this.router.post('/login', requireTrustedOrigin, this.controller.login.bind(this.controller));
    this.router.post('/refresh', requireTrustedOrigin, this.controller.refresh.bind(this.controller));
    this.router.post('/logout', requireTrustedOrigin, this.controller.logout.bind(this.controller));
    this.router.get('/me', ensureAuthenticated, this.controller.me.bind(this.controller));
  }
}
