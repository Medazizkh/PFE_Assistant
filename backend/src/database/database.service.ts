import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly db: DatabaseSync;

  constructor(config: ConfigService) {
    const path = config.get<string>('DATABASE_PATH') || './data/pfe.sqlite';
    if (path !== ':memory:') mkdirSync(dirname(resolve(path)), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL DEFAULT 'Nouvelle conversation',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        generation_id TEXT,
        generation_expires_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS conversations_owner ON conversations(user_id, updated_at);
      CREATE TABLE IF NOT EXISTS messages (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        request_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        model TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(conversation_id, request_id, role)
      );
      CREATE INDEX IF NOT EXISTS messages_conversation ON messages(conversation_id, sequence);
      CREATE TABLE IF NOT EXISTS document_categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        category_id TEXT NOT NULL REFERENCES document_categories(id) ON DELETE RESTRICT,
        name TEXT NOT NULL,
        size INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS documents_category ON documents(category_id, created_at);
    `);
    this.migrateEmailAccounts();
    const categoryColumns = this.db.prepare('PRAGMA table_info(document_categories)').all();
    if (!categoryColumns.some((column) => column.name === 'parent_id')) this.db.exec('ALTER TABLE document_categories ADD COLUMN parent_id TEXT REFERENCES document_categories(id) ON DELETE RESTRICT');
    const passwordColumns = this.db.prepare('PRAGMA table_info(users)').all();
    if (!passwordColumns.some((column) => column.name === 'must_change_password')) this.db.exec('ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0');
    const columns = this.db.prepare('PRAGMA table_info(users)').all();
    if (!columns.some((column) => column.name === 'role')) this.db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'admin'))");
    if (!columns.some((column) => column.name === 'is_active')) this.db.exec('ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1))');
  }

  private migrateEmailAccounts() {
    const columns = this.db.prepare('PRAGMA table_info(users)').all();
    if (!columns.some((column) => column.name === 'email')) return;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      // Rename the existing column instead of rebuilding users and breaking foreign keys.
      this.db.exec('ALTER TABLE users RENAME COLUMN email TO username');
      const users = this.db.prepare('SELECT id, username FROM users ORDER BY created_at, id').all() as { id: string; username: string }[];
      const update = this.db.prepare('UPDATE users SET username = ? WHERE id = ?');
      const used = new Set<string>();
      const migrated = users.map((user) => {
        const base = user.username.split('@')[0].normalize('NFKD').toLowerCase()
          .replace(/[^a-z0-9_.-]/g, '').slice(0, 32).padEnd(3, 'x');
        let username = base;
        let suffix = 2;
        while (used.has(username)) {
          const ending = `-${suffix++}`;
          username = base.slice(0, 32 - ending.length) + ending;
        }
        used.add(username);
        return { id: user.id, username };
      });
      for (const user of users) update.run(`migration:${user.id}`, user.id);
      for (const user of migrated) update.run(user.username, user.id);
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }

  onModuleDestroy() { this.db.close(); }
}
