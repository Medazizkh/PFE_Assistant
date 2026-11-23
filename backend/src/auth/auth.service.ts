import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import type { CookieOptions, Request, Response } from 'express';
import { DatabaseService } from '../database/database.service';
import { PublicUser, UsersService } from '../users/users.service';
import { Credentials } from './auth-validation.pipe';

@Injectable()
export class AuthService {
  private readonly cookieName: string;
  private readonly cookieOptions: CookieOptions;
  // Verify an actual hash for unknown accounts to avoid a fast account-existence check.
  private readonly dummyHash = argon2.hash(randomBytes(32), { type: argon2.argon2id });

  constructor(
    private readonly users: UsersService,
    private readonly database: DatabaseService,
    config: ConfigService,
  ) {
    const secure = config.get<string>('NODE_ENV') === 'production';
    this.cookieName = secure ? '__Host-pfe_session' : 'pfe_session';
    this.cookieOptions = { httpOnly: true, sameSite: 'lax', secure, path: '/' };
  }

  async register(input: Credentials): Promise<PublicUser> {
    if (!input.name || input.name.length > 100) throw new BadRequestException('Le nom doit contenir entre 1 et 100 caractères.');
    if (input.password.length < 12) throw new BadRequestException('Le mot de passe doit contenir au moins 12 caractères.');
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    return this.users.create(input.name, input.username, passwordHash);
  }

  async login(input: Credentials): Promise<PublicUser> {
    const user = this.users.findByUsername(input.username);
    const valid = await argon2.verify(user?.password_hash || await this.dummyHash, input.password);
    if (!user || !valid || !user.is_active) throw new UnauthorizedException('Nom d’utilisateur ou mot de passe incorrect.');
    return { id: user.id, name: user.name, username: user.username, role: user.role, mustChangePassword: Boolean(user.must_change_password) };
  }

  startSession(userId: string, remember: boolean, request: Request, response: Response) {
    this.revoke(request);
    const token = randomBytes(32).toString('hex');
    const maxAge = (remember ? 30 * 24 : 8) * 60 * 60 * 1000;
    this.database.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    this.database.db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(this.hash(token), userId, Date.now() + maxAge);
    response.cookie(this.cookieName, token, { ...this.cookieOptions, ...(remember ? { maxAge } : {}) });
  }

  currentUser(request: Request): PublicUser | undefined {
    const token = this.readToken(request);
    if (!token) return undefined;
    const user = this.database.db.prepare(`SELECT users.id, users.name, users.username, users.role, users.must_change_password FROM sessions
      JOIN users ON sessions.user_id = users.id WHERE token_hash = ? AND expires_at > ? AND users.is_active = 1`)
      .get(this.hash(token), Date.now());
    if (!user) return undefined;
    return { id: String(user.id), name: String(user.name), username: String(user.username), role: user.role as PublicUser['role'], mustChangePassword: Boolean(user.must_change_password) };
  }

  async changePassword(userId: string, body: unknown) {
    const input = body as { currentPassword?: unknown; password?: unknown } | null;
    if (!input || typeof input.currentPassword !== 'string' || input.currentPassword.length > 128 || typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 128) {
      throw new BadRequestException('Saisissez votre mot de passe actuel et un nouveau mot de passe de 12 à 128 caractères.');
    }
    if (input.password === input.currentPassword) throw new BadRequestException('Choisissez un mot de passe différent du mot de passe initial.');
    const row = this.database.db.prepare('SELECT password_hash FROM users WHERE id = ? AND is_active = 1').get(userId);
    if (!row || !await argon2.verify(String(row.password_hash), input.currentPassword)) throw new UnauthorizedException('Mot de passe actuel incorrect.');
    const hash = await argon2.hash(input.password, { type: argon2.argon2id });
    this.database.db.exec('BEGIN IMMEDIATE');
    try {
      const result = this.database.db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ? AND password_hash = ? AND is_active = 1').run(hash, userId, String(row.password_hash));
      if (!result.changes) throw new UnauthorizedException('Le compte a changé. Reconnectez-vous.');
      this.database.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
      this.database.db.exec('COMMIT');
    } catch (error) { this.database.db.exec('ROLLBACK'); throw error; }
  }

  logout(request: Request, response: Response) {
    this.revoke(request);
    response.clearCookie(this.cookieName, this.cookieOptions);
  }

  private revoke(request: Request) {
    const token = this.readToken(request);
    if (token) this.database.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(this.hash(token));
  }

  private readToken(request: Request): string | undefined {
    const cookie = request.headers.cookie?.split(';').map((entry) => entry.trim())
      .find((entry) => entry.startsWith(`${this.cookieName}=`));
    const token = cookie?.slice(this.cookieName.length + 1);
    return token && /^[a-f0-9]{64}$/.test(token) ? token : undefined;
  }

  private hash(token: string) { return createHash('sha256').update(token).digest('hex'); }
}
