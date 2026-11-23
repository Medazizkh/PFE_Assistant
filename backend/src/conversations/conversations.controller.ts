import { Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { ConversationsService } from './conversations.service';

@Controller('conversations')
@UseGuards(SessionGuard)
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() request: AuthenticatedRequest) { return { conversations: this.conversations.list(request.user.id) }; }

  @Post()
  create(@Req() request: AuthenticatedRequest) { return { conversation: this.conversations.create(request.user.id) }; }

  @Get(':id/messages')
  @Header('Cache-Control', 'no-store')
  messages(@Req() request: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return { conversation: this.conversations.get(request.user.id, id), messages: this.conversations.messages(request.user.id, id) };
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@Req() request: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) { this.conversations.delete(request.user.id, id); }
}
