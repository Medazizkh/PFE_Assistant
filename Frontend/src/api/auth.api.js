import client from './client';

export async function changePassword(input) {
  await client.post('/auth/password', input);
}

export async function login(credentials) {
  const { data } = await client.post('/auth/login', credentials);
  return data.user;
}

export async function getCurrentUser() {
  const { data } = await client.get('/auth/me');
  return data.user;
}

export async function logout() {
  await client.post('/auth/logout');
}
