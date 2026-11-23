import { Body, Controller, Get, Header, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { AuthValidationPipe, Credentials } from './auth-validation.pipe';
import { AuthenticatedRequest, SessionGuard } from './session.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('password')
  @Header('Cache-Control', 'no-store')
  @UseGuards(SessionGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async changePassword(@Body() input: unknown, @Req() request: AuthenticatedRequest, @Res({ passthrough: true }) response: Response) {
    await this.auth.changePassword(request.user.id, input);
    this.auth.logout(request, response);
    return { message: 'Mot de passe modifié. Reconnectez-vous.' };
  }

  @Post('login')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(@Body(AuthValidationPipe) input: Credentials, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const user = await this.auth.login(input);
    this.auth.startSession(user.id, input.remember, request, response);
    return { user };
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @UseGuards(SessionGuard)
  me(@Req() request: AuthenticatedRequest) { return { user: request.user }; }

  @Post('logout')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    this.auth.logout(request, response);
    return { message: 'Déconnexion réussie.' };
  }
}
