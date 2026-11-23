import { Body, Controller, Header, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import type { Response } from 'express';
import { ChatService } from './chat.service';
import { ChatRequest, ChatValidationPipe } from './chat-validation.pipe';

@Controller('chat')
@UseGuards(SessionGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async sendMessage(
    @Body(ChatValidationPipe) input: ChatRequest,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const controller = new AbortController();
    const abort = () => { if (!response.writableEnded) controller.abort(); };
    request.once('aborted', abort);
    response.once('close', abort);
    try {
      return await this.chatService.sendMessage(request.user.id, input, controller.signal);
    } finally {
      request.off('aborted', abort);
      response.off('close', abort);
    }
  }
}
