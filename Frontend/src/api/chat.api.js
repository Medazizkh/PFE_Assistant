import client from './client.js';

export async function sendChatMessage({ conversationId, requestId, message }, { signal } = {}) {
  const { data } = await client.post('/chat', { conversationId, requestId, message }, { signal });

  if (typeof data?.reply !== 'string') {
    throw new Error('Réponse du serveur invalide.');
  }
  return data;
}
