import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';

export interface Conversation { id: string; title: string; created_at: string; updated_at: string }
export interface StoredMessage { id: string; role: 'user' | 'assistant'; content: string; model: string | null; created_at: string }

@Injectable()
export class ConversationsService {
  constructor(private readonly database: DatabaseService) {}

  list(userId: string): Conversation[] {
    return this.database.db.prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC, id').all(userId) as unknown as Conversation[];
  }

  create(userId: string): Conversation {
    const id = randomUUID();
    const now = new Date().toISOString();
    this.database.db.prepare('INSERT INTO conversations (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)').run(id, userId, now, now);
    return this.get(userId, id);
  }

  get(userId: string, id: string): Conversation {
    const row = this.database.db.prepare('SELECT id, title, created_at, updated_at FROM conversations WHERE id = ? AND user_id = ?').get(id, userId) as unknown as Conversation | undefined;
    if (!row) throw new NotFoundException('Conversation introuvable.');
    return row;
  }

  messages(userId: string, id: string): StoredMessage[] {
    this.get(userId, id);
    return this.database.db.prepare('SELECT id, role, content, model, created_at FROM messages WHERE conversation_id = ? ORDER BY sequence').all(id) as unknown as StoredMessage[];
  }

  delete(userId: string, id: string) {
    this.get(userId, id);
    const result = this.database.db.prepare('DELETE FROM conversations WHERE id = ? AND user_id = ? AND (generation_id IS NULL OR generation_expires_at <= ?)').run(id, userId, Date.now());
    if (!result.changes) throw new ConflictException('Une réponse est en cours. Réessayez après sa fin.');
  }

  completedTurn(userId: string, id: string, requestId: string, content: string) {
    this.get(userId, id);
    const rows = this.database.db.prepare('SELECT id, role, content, model, created_at FROM messages WHERE conversation_id = ? AND request_id = ? ORDER BY sequence').all(id, requestId) as unknown as StoredMessage[];
    if (!rows.length) return null;
    if (rows[0].content !== content) throw new ConflictException('Cet identifiant de requête a déjà été utilisé pour un autre message.');
    return { reply: rows[1].content, model: rows[1].model, conversation: this.get(userId, id), messages: rows };
  }

  acquire(userId: string, id: string) {
    this.get(userId, id);
    const lease = randomUUID();
    const result = this.database.db.prepare('UPDATE conversations SET generation_id = ?, generation_expires_at = ? WHERE id = ? AND user_id = ? AND (generation_id IS NULL OR generation_expires_at <= ?)').run(lease, Date.now() + 150000, id, userId, Date.now());
    if (!result.changes) throw new ConflictException('Une réponse est déjà en cours pour cette conversation.');
    return lease;
  }

  release(id: string, lease: string) {
    this.database.db.prepare('UPDATE conversations SET generation_id = NULL, generation_expires_at = NULL WHERE id = ? AND generation_id = ?').run(id, lease);
  }

  context(userId: string, id: string, content: string) {
    // Conservative byte budget for Qwen's current 4096-token context; full history remains stored.
    let bytes = Buffer.byteLength(content, 'utf8');
    if (bytes > 2600) throw new BadRequestException('Le message est trop long pour le modèle actuel. Limitez-le à 2 600 octets UTF-8.');
    const recent = this.database.db.prepare('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY sequence DESC LIMIT 12').all(this.get(userId, id).id) as unknown as StoredMessage[];
    const history: { role: 'user' | 'assistant'; content: string }[] = [];
    for (let i = 0; i + 1 < recent.length; i += 2) {
      const assistant = recent[i];
      const user = recent[i + 1];
      const pairBytes = Buffer.byteLength(assistant.content, 'utf8') + Buffer.byteLength(user.content, 'utf8');
      if (bytes + pairBytes > 2800) break;
      history.unshift({ role: 'user', content: user.content }, { role: 'assistant', content: assistant.content });
      bytes += pairBytes;
    }
    return [...history, { role: 'user' as const, content }];
  }

  saveTurn(userId: string, id: string, lease: string, requestId: string, content: string, result: { reply: string; model: string }) {
    const db = this.database.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!db.prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ? AND generation_id = ?').get(id, userId, lease)) throw new ConflictException('La conversation a changé. Rechargez-la.');
      const now = new Date().toISOString();
      const insert = db.prepare('INSERT INTO messages (id, conversation_id, request_id, role, content, model, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
      insert.run(randomUUID(), id, requestId, 'user', content, null, now);
      insert.run(randomUUID(), id, requestId, 'assistant', result.reply, result.model, now);
      db.prepare(`UPDATE conversations SET updated_at = ?, title = CASE WHEN (SELECT COUNT(*) FROM messages WHERE conversation_id = ?) = 2 THEN ? ELSE title END, generation_id = NULL, generation_expires_at = NULL WHERE id = ?`).run(now, id, content.replace(/\s+/g, ' ').slice(0, 80), id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    return this.completedTurn(userId, id, requestId, content)!;
  }
}
