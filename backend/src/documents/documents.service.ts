import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { mkdirSync, writeFileSync, renameSync, unlinkSync, rmdirSync } from 'node:fs';
import { DatabaseService } from '../database/database.service';

type Category = { id: string; name: string; createdAt: string; parentId: string | null };
type Document = { id: string; categoryId: string; name: string; size: number; createdAt: string };

@Injectable()
export class DocumentsService {
  private readonly root: string;
  constructor(private readonly database: DatabaseService, config: ConfigService) {
    const databasePath = config.get<string>('DATABASE_PATH') || './data/pfe.sqlite';
    this.root = resolve(config.get<string>('DOCUMENTS_PATH') || join(databasePath === ':memory:' ? './data' : dirname(databasePath), 'documents'));
    mkdirSync(this.root, { recursive: true });
  }

  categories() {
    return this.database.db.prepare(`SELECT c.id, c.name, c.parent_id AS parentId, c.created_at AS createdAt,
      (SELECT COUNT(*) FROM document_categories children WHERE children.parent_id = c.id) AS folderCount,
      COUNT(d.id) AS count, COALESCE(SUM(d.size), 0) AS size FROM document_categories c
      LEFT JOIN documents d ON d.category_id = c.id GROUP BY c.id ORDER BY c.name COLLATE NOCASE`).all();
  }

  private category(id: string) {
    const row = this.database.db.prepare('SELECT id, name, parent_id AS parentId, created_at AS createdAt FROM document_categories WHERE id = ?').get(id) as Category | undefined;
    if (!row) throw new NotFoundException('Catégorie introuvable.');
    return row;
  }

  private name(body: unknown) {
    const name = body && typeof body === 'object' ? (body as { name?: unknown }).name : undefined;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 || /[\x00-\x1f\x7f]/.test(name)) {
      throw new BadRequestException('Le nom de catégorie doit contenir entre 1 et 80 caractères.');
    }
    return name.trim().normalize('NFC');
  }

  createCategory(body: unknown) {
    const name = this.name(body);
    const parentId = (body as { parentId?: unknown }).parentId ?? null;
    if (parentId !== null && typeof parentId !== 'string') throw new BadRequestException('Dossier parent invalide.');
    if (parentId !== null) this.category(parentId);
    if (this.database.db.prepare('SELECT id FROM document_categories WHERE name = ?').get(name)) throw new ConflictException('Cette catégorie existe déjà.');
    const category = { id: randomUUID(), name, parentId, createdAt: new Date().toISOString() };
    const directory = join(parentId ? this.categoryPath(parentId) : this.root, category.id);
    mkdirSync(directory);
    try {
      this.database.db.prepare('INSERT INTO document_categories (id, name, created_at, parent_id) VALUES (?, ?, ?, ?)').run(category.id, name, category.createdAt, parentId);
    } catch (error) { rmdirSync(directory); throw error; }
    return { ...category, count: 0, size: 0, folderCount: 0 };
  }

  private categoryPath(id: string) {
    const parts: string[] = [];
    const seen = new Set<string>();
    let current: string | null = id;
    while (current) {
      if (seen.has(current)) throw new ConflictException('Hiérarchie de dossiers invalide.');
      seen.add(current);
      const category = this.category(current);
      parts.unshift(category.id);
      current = category.parentId;
    }
    return join(this.root, ...parts);
  }

  renameCategory(id: string, body: unknown) {
    this.category(id);
    const name = this.name(body);
    if (this.database.db.prepare('SELECT id FROM document_categories WHERE name = ? AND id != ?').get(name, id)) throw new ConflictException('Cette catégorie existe déjà.');
    // Stable IDs keep the folder and its files intact when the label changes.
    this.database.db.prepare('UPDATE document_categories SET name = ? WHERE id = ?').run(name, id);
    return { success: true };
  }

  removeCategory(id: string) {
    const category = this.category(id);
    if (this.database.db.prepare('SELECT id FROM document_categories WHERE parent_id = ? LIMIT 1').get(id)) throw new ConflictException('Ce dossier contient des sous-dossiers. Supprimez-les avant de continuer.');
    if (this.database.db.prepare('SELECT id FROM documents WHERE category_id = ? LIMIT 1').get(id)) {
      throw new ConflictException('Ce dossier contient des PDF. Supprimez ses documents avant de supprimer la catégorie.');
    }
    const directory = this.categoryPath(category.id);
    try { rmdirSync(directory); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    try { this.database.db.prepare('DELETE FROM document_categories WHERE id = ?').run(id); }
    catch (error) { mkdirSync(directory, { recursive: true }); throw error; }
    return { success: true };
  }

  list(categoryId: string) {
    this.category(categoryId);
    return this.database.db.prepare('SELECT id, category_id AS categoryId, name, size, created_at AS createdAt FROM documents WHERE category_id = ? ORDER BY created_at DESC, name').all(categoryId);
  }

  upload(categoryId: string, file?: Express.Multer.File) {
    const category = this.category(categoryId);
    if (!file || !file.originalname.toLowerCase().endsWith('.pdf') || !file.size || file.size > 20 * 1024 * 1024 ||
      !/^%PDF-(1\.[0-9]|2\.0)/.test(file.buffer.subarray(0, 8).toString('ascii')) ||
      !file.buffer.subarray(-1024).includes(Buffer.from('%%EOF'))) {
      throw new BadRequestException('Sélectionnez un PDF valide de 20 Mo maximum.');
    }
    const decoded = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const name = basename((decoded.includes('\uFFFD') ? file.originalname : decoded).replace(/\\/g, '/'))
      .replace(/[\x00-\x1f\x7f]/g, '').slice(0, 200);
    const document = { id: randomUUID(), categoryId, name, size: file.size, createdAt: new Date().toISOString() };
    const directory = this.categoryPath(category.id);
    mkdirSync(directory, { recursive: true });
    const path = join(directory, `${document.id}.pdf`);
    writeFileSync(path, file.buffer, { flag: 'wx' });
    try {
      this.database.db.prepare('INSERT INTO documents (id, category_id, name, size, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(document.id, categoryId, name, document.size, document.createdAt);
    } catch (error) { unlinkSync(path); throw error; }
    return document;
  }

  document(id: string) {
    const row = this.database.db.prepare('SELECT id, category_id AS categoryId, name, size, created_at AS createdAt FROM documents WHERE id = ?').get(id) as Document | undefined;
    if (!row) throw new NotFoundException('Document introuvable.');
    return { ...row, path: join(this.categoryPath(row.categoryId), `${row.id}.pdf`) };
  }

  removeDocument(id: string) {
    const document = this.document(id);
    const tombstone = `${document.path}.deleting`;
    let moved = false;
    try { renameSync(document.path, tombstone); moved = true; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new ServiceUnavailableException('Le fichier est occupé. Réessayez.'); }
    try { this.database.db.prepare('DELETE FROM documents WHERE id = ?').run(id); }
    catch (error) { if (moved) renameSync(tombstone, document.path); throw error; }
    if (moved) unlinkSync(tombstone);
    return { success: true };
  }
}
