import { BadGatewayException, GatewayTimeoutException, HttpException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatMessageDto } from './dto/chat-message.dto';
import { ConversationsService } from '../conversations/conversations.service';
import { ChatRequest } from './chat-validation.pipe';

@Injectable()
export class ChatService {
  constructor(private readonly config: ConfigService, private readonly conversations: ConversationsService) {}

  async sendMessage(userId: string, input: ChatRequest, signal: AbortSignal) {
    const { conversationId, requestId, message } = input;
    const completed = this.conversations.completedTurn(userId, conversationId, requestId, message);
    if (completed) return completed;
    const lease = this.conversations.acquire(userId, conversationId);
    try {
      const existing = this.conversations.completedTurn(userId, conversationId, requestId, message);
      if (existing) return existing;
      const history = this.conversations.context(userId, conversationId, message);
      const result = await this.generateReply(history, signal);
      if (signal.aborted) throw new HttpException('Demande annulée.', 499);
      return this.conversations.saveTurn(userId, conversationId, lease, requestId, message, result);
    } finally { this.conversations.release(conversationId, lease); }
  }

  async generateReply(messages: ChatMessageDto[], signal?: AbortSignal) {
    const model = this.config.get<string>('LLM_MODEL')?.trim();
    if (!model) throw new ServiceUnavailableException('Configurez LLM_MODEL dans backend/.env.local, puis redémarrez le backend.');
    const baseUrl = (this.config.get<string>('LLM_BASE_URL') || 'http://127.0.0.1:8080').replace(/\/+$/, '');
    const timeout = AbortSignal.timeout(120000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      const response = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          max_tokens: 512,
          messages: [
            { role: 'system', content: 'Tu es PFE Assistant. Réponds en français, clairement. Ne prétends pas avoir lu des documents qui ne sont pas fournis.' },
            ...messages,
          ],
        }),
        signal: requestSignal,
      });
      if (!response.ok) {
        throw new BadGatewayException(response.status === 404
          ? 'Modèle ou endpoint llama.cpp introuvable. Vérifiez LLM_MODEL et LLM_BASE_URL.'
          : 'llama.cpp ne peut pas traiter la demande. Si la conversation est trop longue, commencez une nouvelle conversation.');
      }
      let data: { choices?: { message?: { content?: unknown } }[] };
      try { data = await response.json(); }
      catch { throw new BadGatewayException('llama.cpp a renvoyé un JSON invalide.'); }
      const reply = data?.choices?.[0]?.message?.content;
      if (typeof reply !== 'string' || !reply.trim()) {
        throw new BadGatewayException('llama.cpp a renvoyé une réponse vide ou invalide.');
      }
      return { reply, model };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (timeout.aborted) throw new GatewayTimeoutException('llama.cpp a dépassé le délai de 120 secondes.');
      if (signal?.aborted) throw new HttpException('Demande annulée.', 499);
      throw new ServiceUnavailableException('Impossible de joindre llama.cpp. Vérifiez son démarrage et LLM_BASE_URL.');
    }
  }
}
