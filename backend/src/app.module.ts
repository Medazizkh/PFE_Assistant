import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ChatModule } from './chat/chat.module';
import { UsersModule } from './users/users.module';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { UsersAdminModule } from './users/users-admin.module';
import { DocumentsModule } from './documents/documents.module';

@Controller('health')
class HealthController {
  @Get()
  check() {
    return { status: 'ok', application: 'pfe-assistant-backend', framework: 'NestJS' };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    DatabaseModule,
    AuthModule,
    ChatModule,
    UsersModule,
    UsersAdminModule,
    DocumentsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
