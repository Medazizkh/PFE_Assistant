import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminGuard } from '../users/admin.guard';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({ imports: [AuthModule], providers: [DocumentsService, AdminGuard], controllers: [DocumentsController] })
export class DocumentsModule {}
