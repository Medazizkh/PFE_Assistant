import { Body, Controller, Delete, Get, Param, Patch, Post, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { SessionGuard, type AuthenticatedRequest } from '../auth/session.guard';
import { AdminGuard } from './admin.guard';
import { UsersAdminService } from './users-admin.service';

@Controller('users')
@UseGuards(SessionGuard, AdminGuard)
export class UsersController {
  constructor(private readonly users: UsersAdminService) {}
  @Get() list() { return { users: this.users.list() }; }
  @Post() create(@Body() body: unknown) { return this.users.create(body); }
  @Patch(':id/status') status(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    return this.users.changeStatus(id, body, request.user.id);
  }
  @Delete(':id') remove(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.users.remove(id, request.user.id); }
  @Get('import/template') async template(@Res() response: Response) {
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader('Content-Disposition', 'attachment; filename="modele-utilisateurs.xlsx"');
    response.send(Buffer.from(await this.users.template()));
  }
  @Post('import/preview')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } }))
  preview(@UploadedFile() file?: Express.Multer.File) { return this.users.preview(file); }
  @Post('import') import(@Body() body: unknown) { return this.users.import(body); }
}
