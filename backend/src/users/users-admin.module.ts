import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from './users.module';
import { UsersController } from './users.controller';
import { UsersAdminService } from './users-admin.service';
import { AdminGuard } from './admin.guard';

@Module({ imports: [AuthModule, UsersModule], controllers: [UsersController], providers: [UsersAdminService, AdminGuard] })
export class UsersAdminModule {}
