import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { PublicUser } from '../users/users.service';
import { AuthService } from './auth.service';

export type AuthenticatedRequest = Request & { user: PublicUser };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = this.auth.currentUser(request);
    if (!user) throw new UnauthorizedException('Veuillez vous connecter.');
    if (user.mustChangePassword && !['/api/auth/me', '/api/auth/password', '/api/auth/logout'].includes(request.path)) {
      throw new ForbiddenException('Vous devez changer votre mot de passe avant de continuer.');
    }
    request.user = user;
    return true;
  }
}
