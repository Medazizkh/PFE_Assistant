import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthenticatedRequest } from '../auth/session.guard';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (context.switchToHttp().getRequest<AuthenticatedRequest>().user?.role !== 'admin') {
      throw new ForbiddenException('Accès réservé aux administrateurs.');
    }
    return true;
  }
}
