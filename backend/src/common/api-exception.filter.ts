import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    let status = exception instanceof HttpException ? exception.getStatus() : 500;
    let message = 'Erreur interne du serveur.';
    // Express JSON parser errors are not Nest HttpException instances.
    if (exception && typeof exception === 'object' && 'type' in exception) {
      if (exception.type === 'entity.parse.failed') { status = 400; message = 'JSON invalide.'; }
      if (exception.type === 'entity.too.large') { status = 413; message = 'La requête est trop volumineuse.'; }
    }
    if (exception instanceof HttpException) {
      const payload = exception.getResponse();
      if (typeof payload === 'string') message = payload;
      else if (payload && typeof payload === 'object' && 'message' in payload) {
        message = Array.isArray(payload.message) ? payload.message.join(', ') : String(payload.message);
      }
    }
    if (status === 500) this.logger.error(exception);
    if (!response.destroyed && !response.headersSent) response.status(status).json({ error: message });
  }
}
