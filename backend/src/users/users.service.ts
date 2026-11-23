import { ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';

export interface UserRecord {
  id: string;
  name: string;
  username: string;
  password_hash: string;
  created_at: string;
  role: 'user' | 'admin';
  is_active: number;
  must_change_password: number;
}

export type PublicUser = Pick<UserRecord, 'id' | 'name' | 'username' | 'role'> & { mustChangePassword: boolean };

@Injectable()
export class UsersService {
  constructor(private readonly database: DatabaseService) {}

  findByUsername(username: string): UserRecord | undefined {
    return this.database.db.prepare('SELECT * FROM users WHERE username = ?').get(username) as unknown as UserRecord | undefined;
  }

  create(name: string, username: string, passwordHash: string, role: 'user' | 'admin' = 'user'): PublicUser {
    const user = { id: randomUUID(), name, username, role, mustChangePassword: true };
    try {
      this.database.db.prepare('INSERT INTO users (id, name, username, password_hash, created_at, role, must_change_password) VALUES (?, ?, ?, ?, ?, ?, 1)')
        .run(user.id, name, username, passwordHash, new Date().toISOString(), role);
    } catch (error) {
      if (this.findByUsername(username)) throw new ConflictException('Ce nom d’utilisateur est déjà utilisé.');
      throw error;
    }
    return user;
  }
}
