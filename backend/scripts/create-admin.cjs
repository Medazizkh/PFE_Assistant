const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');
const { UsersService } = require('../dist/users/users.service');
const { randomBytes } = require('node:crypto');
const argon2 = require('argon2');

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  try {
    const users = app.get(UsersService);
    const username = 'admin';
    if (users.findByUsername(username)) throw new Error('Le compte admin existe déjà. Aucun mot de passe modifié.');
    const password = randomBytes(18).toString('base64url');
    await users.create('Administrateur', username, await argon2.hash(password, { type: argon2.argon2id }), 'admin');
    console.log(JSON.stringify({ username, password }));
  } finally { await app.close(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
