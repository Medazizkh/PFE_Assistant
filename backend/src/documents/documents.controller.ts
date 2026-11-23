import { Body, Controller, Delete, Get, Header, Param, Patch, Post, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { SessionGuard } from '../auth/session.guard';
import { AdminGuard } from '../users/admin.guard';
import { DocumentsService } from './documents.service';

@Controller('documents')
@UseGuards(SessionGuard)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}
  @Get('categories') @Header('Cache-Control', 'no-store') categories() { return { categories: this.documents.categories() }; }
  @Post('categories') @UseGuards(AdminGuard) create(@Body() body: unknown) { return this.documents.createCategory(body); }
  @Patch('categories/:id') @UseGuards(AdminGuard) rename(@Param('id') id: string, @Body() body: unknown) { return this.documents.renameCategory(id, body); }
  @Delete('categories/:id') @UseGuards(AdminGuard) removeCategory(@Param('id') id: string) { return this.documents.removeCategory(id); }
  @Get('categories/:id/files') @Header('Cache-Control', 'no-store') list(@Param('id') id: string) { return { documents: this.documents.list(id) }; }
  @Post('categories/:id/files')
  @UseGuards(AdminGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { files: 1, fileSize: 20 * 1024 * 1024, fields: 0 } }))
  upload(@Param('id') id: string, @UploadedFile() file?: Express.Multer.File) { return this.documents.upload(id, file); }
  @Get(':id/download')
  download(@Param('id') id: string, @Res() response: Response) {
    const document = this.documents.document(id);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'no-store');
    response.download(document.path, document.name);
  }
  @Get(':id/view')
  view(@Param('id') id: string, @Res() response: Response) {
    const document = this.documents.document(id);
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'SAMEORIGIN');
    response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'");
    response.setHeader('Cache-Control', 'no-store');
    response.sendFile(document.path);
  }
  @Delete(':id') @UseGuards(AdminGuard) remove(@Param('id') id: string) { return this.documents.removeDocument(id); }
}
