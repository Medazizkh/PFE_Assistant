import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { Workbook } from 'exceljs';
import { DatabaseService } from '../database/database.service';
import { AuthValidationPipe } from '../auth/auth-validation.pipe';
import { UsersService } from './users.service';

@Injectable()
export class UsersAdminService {
  constructor(private readonly database: DatabaseService, private readonly users: UsersService) {}

  list() {
    return this.database.db.prepare(`SELECT id, name, username, role, created_at AS createdAt,
      is_active AS isActive, must_change_password AS mustChangePassword, EXISTS(SELECT 1 FROM sessions WHERE user_id = users.id AND expires_at > ?) AS hasSession
      FROM users ORDER BY created_at DESC, username`).all(Date.now()).map(row => ({
        ...row, isActive: Boolean(row.isActive), hasSession: Boolean(row.hasSession), mustChangePassword: Boolean(row.mustChangePassword),
      }));
  }

  private validate(body: unknown, allowAdmin = true) {
    const input = new AuthValidationPipe().transform(body);
    if (!input.name || input.name.length > 100) throw new BadRequestException('Nom requis (100 caractères maximum).');
    const role = (body as Record<string, unknown>).role ?? 'user';
    if (role !== 'user' && role !== 'admin') throw new BadRequestException('Rôle invalide.');
    return { name: input.name, username: input.username, password: input.password, role: (allowAdmin ? role : 'user') as 'admin' | 'user' };
  }

  async create(body: unknown) {
    const input = this.validate(body);
    return this.users.create(input.name, input.username, await argon2.hash(input.password, { type: argon2.argon2id }), input.role);
  }

  private checkTarget(id: string, actor: string) {
    if (id === actor) throw new ConflictException('Vous ne pouvez pas supprimer ou désactiver votre propre compte.');
    if (!this.database.db.prepare('SELECT id FROM users WHERE id = ?').get(id)) throw new NotFoundException('Compte introuvable.');
  }

  changeStatus(id: string, body: unknown, actor: string) {
    if (!body || typeof (body as Record<string, unknown>).isActive !== 'boolean') throw new BadRequestException('Statut invalide.');
    this.checkTarget(id, actor);
    const active = (body as { isActive: boolean }).isActive;
    this.database.db.exec('BEGIN IMMEDIATE');
    try {
      this.database.db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(active ? 1 : 0, id);
      if (!active) this.database.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      this.database.db.exec('COMMIT');
    } catch (error) { this.database.db.exec('ROLLBACK'); throw error; }
    return { success: true };
  }

  remove(id: string, actor: string) {
    this.checkTarget(id, actor);
    this.database.db.prepare('DELETE FROM users WHERE id = ?').run(id);
    return { success: true };
  }

  async template() {
    const workbook = new Workbook();
    const sheet = workbook.addWorksheet('Utilisateurs');
    sheet.addRow(['nom', 'nom_utilisateur', 'mot_de_passe']);
    sheet.columns.forEach(column => { column.width = 28; });
    sheet.getRow(1).font = { bold: true };
    return workbook.xlsx.writeBuffer();
  }

  async preview(file?: Express.Multer.File) {
    if (!file || !file.originalname.toLowerCase().endsWith('.xlsx')) throw new BadRequestException('Sélectionnez un fichier Excel .xlsx.');
    const workbook = new Workbook();
    try { await workbook.xlsx.load(file.buffer as never); }
    catch { throw new BadRequestException('Fichier Excel illisible.'); }
    const sheet = workbook.worksheets[0];
    if (!sheet || sheet.rowCount > 101) throw new BadRequestException('Maximum 100 utilisateurs par fichier.');
    if (['nom', 'nom_utilisateur', 'mot_de_passe'].some((header, index) => sheet.getRow(1).getCell(index + 1).text.trim() !== header)) {
      throw new BadRequestException('Colonnes attendues : nom, nom_utilisateur, mot_de_passe. Téléchargez le modèle.');
    }
    const inputs: unknown[] = [];
    const lines: number[] = [];
    sheet.eachRow((row, number) => {
      if (number === 1 || ![1, 2, 3].some(column => row.getCell(column).text.trim())) return;
      // Literal text only: spreadsheet formulas are never evaluated.
      const values = [1, 2, 3].map(column => typeof row.getCell(column).value === 'string' ? row.getCell(column).text : '');
      inputs.push({ name: values[0], username: values[1], password: values[2] });
      lines.push(number);
    });
    const rows = this.inspect(inputs).map((row, index) => ({ ...row, line: lines[index] }));
    return { rows, total: rows.length, valid: rows.filter(row => !row.error).length };
  }

  private inspect(rows: unknown[]) {
    if (!rows.length || rows.length > 100) throw new BadRequestException('Importez entre 1 et 100 comptes.');
    const seen = new Set<string>();
    return rows.map((row, index) => {
      try {
        const input = this.validate(row, false);
        if (seen.has(input.username) || this.users.findByUsername(input.username)) throw new ConflictException('Identifiant déjà utilisé ou répété dans le fichier.');
        seen.add(input.username);
        return { ...input, line: index + 2, error: '' };
      } catch (error) {
        const input = row && typeof row === 'object' ? row as Record<string, unknown> : {};
        return { name: typeof input.name === 'string' ? input.name.slice(0, 100) : '', username: typeof input.username === 'string' ? input.username.slice(0, 32) : '', password: '', role: 'user' as const, line: index + 2,
          error: error instanceof Error ? error.message : 'Ligne invalide.' };
      }
    });
  }

  async import(body: unknown) {
    const rows = body && typeof body === 'object' ? (body as { rows?: unknown }).rows : undefined;
    if (!Array.isArray(rows)) throw new BadRequestException('Liste de comptes invalide.');
    const inputs = this.inspect(rows);
    if (inputs.some(row => row.error)) throw new BadRequestException('Import annulé : corrigez les lignes invalides ou les doublons.');
    const hashes: string[] = [];
    for (const input of inputs) hashes.push(await argon2.hash(input.password, { type: argon2.argon2id }));
    // Hash before starting the transaction. All inserts then commit together.
    this.database.db.exec('BEGIN IMMEDIATE');
    try {
      inputs.forEach((input, index) => this.users.create(input.name, input.username, hashes[index], 'user'));
      this.database.db.exec('COMMIT');
    } catch (error) { this.database.db.exec('ROLLBACK'); throw error; }
    return { created: inputs.length };
  }
}
