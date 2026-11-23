import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

export interface Credentials {
  username: string;
  password: string;
  name?: string;
  remember: boolean;
}

@Injectable()
export class AuthValidationPipe implements PipeTransform<unknown, Credentials> {
  transform(body: unknown): Credentials {
    if (!body || typeof body !== 'object') throw new BadRequestException('Données invalides.');
    const input = body as Record<string, unknown>;
    if (typeof input.username !== 'string' || !/^[a-zA-Z0-9_.-]{3,32}$/.test(input.username.trim())) {
      throw new BadRequestException('Le nom d’utilisateur doit contenir 3 à 32 caractères : lettres, chiffres, points, tirets ou underscores.');
    }
    if (typeof input.password !== 'string' || input.password.length < 1 || input.password.length > 128) {
      throw new BadRequestException('Le mot de passe doit contenir entre 1 et 128 caractères.');
    }
    if (input.remember !== undefined && typeof input.remember !== 'boolean') throw new BadRequestException('Option de session invalide.');
    return {
      username: input.username.trim().toLowerCase(), password: input.password,
      name: typeof input.name === 'string' ? input.name.trim() : undefined,
      remember: input.remember === true,
    };
  }
}
