import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionGuard } from './session.guard';
import { OriginGuard } from './origin.guard';

@Module({
  imports: [UsersModule, ThrottlerModule.forRoot({ throttlers: [{ ttl: 60000, limit: 10 }] })],
  controllers: [AuthController],
  providers: [AuthService, SessionGuard, { provide: APP_GUARD, useClass: OriginGuard }],
  exports: [AuthService, SessionGuard],
})
export class AuthModule {}
