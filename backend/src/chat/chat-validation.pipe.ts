import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
export interface ChatRequest { conversationId: string; requestId: string; message: string }

@Injectable()
export class ChatValidationPipe implements PipeTransform<unknown, ChatRequest> {
  transform(body: unknown): ChatRequest {
    if (!body || typeof body !== 'object') throw new BadRequestException('Requête de chat invalide.');
    const input = body as Record<string, unknown>;
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (typeof input.conversationId !== 'string' || !uuid.test(input.conversationId) || typeof input.requestId !== 'string' || !uuid.test(input.requestId)) throw new BadRequestException('Identifiants de conversation et de requête invalides.');
    if (typeof input.message !== 'string' || !input.message.trim() || input.message.length > 10000) throw new BadRequestException('Le message doit contenir entre 1 et 10 000 caractères.');
    if ('messages' in input) throw new BadRequestException('L’historique est chargé par le serveur.');
    return { conversationId: input.conversationId, requestId: input.requestId, message: input.message.trim() };
  }
}
