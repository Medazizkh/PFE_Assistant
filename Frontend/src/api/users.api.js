import client from './client';

export async function listUsers() { return (await client.get('/users')).data.users; }
export async function createUser(input) { return (await client.post('/users', input)).data; }
export async function changeUserStatus(id, isActive) { return client.patch(`/users/${id}/status`, { isActive }); }
export async function deleteUser(id) { return client.delete(`/users/${id}`); }
export async function previewUsers(file) {
  const body = new FormData();
  body.append('file', file);
  return (await client.post('/users/import/preview', body)).data;
}
export async function importUsers(rows) { return (await client.post('/users/import', { rows })).data; }
export async function downloadTemplate() {
  const { data } = await client.get('/users/import/template', { responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'modele-utilisateurs.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
