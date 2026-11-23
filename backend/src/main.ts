import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT invalide.');
  await app.listen(port);
}

bootstrap().catch((error) => {
  console.error('Impossible de démarrer le backend NestJS :', error);
  process.exitCode = 1;
});
