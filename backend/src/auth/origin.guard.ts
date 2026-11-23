import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
    const allowed = this.config.get<string>('FRONTEND_ORIGIN') || 'http://localhost:5173';
    // Browser mutations require the configured frontend origin (also prevents login CSRF).
    if (request.headers.origin !== allowed) throw new ForbiddenException('Origine de la requête non autorisée.');
    return true;
  }
}
