import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { AuthModule } from '../auth/auth.module';
import { ConversationsModule } from '../conversations/conversations.module';

@Module({ imports: [AuthModule, ConversationsModule], controllers: [ChatController], providers: [ChatService] })
export class ChatModule {}
