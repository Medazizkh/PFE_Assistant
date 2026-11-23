import client from './client';

export async function listConversations({ signal } = {}) {
  const { data } = await client.get('/conversations', { signal });
  return data.conversations;
}

export async function createConversation() {
  const { data } = await client.post('/conversations');
  return data.conversation;
}

export async function getConversationMessages(id, { signal } = {}) {
  const { data } = await client.get(`/conversations/${id}/messages`, { signal });
  return data;
}

export async function deleteConversation(id) {
  await client.delete(`/conversations/${id}`);
}
