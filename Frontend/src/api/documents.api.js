import client from './client';

export async function listCategories() { return (await client.get('/documents/categories')).data.categories; }
export async function createCategory(name, parentId = null) { return (await client.post('/documents/categories', { name, parentId })).data; }
export async function renameCategory(id, name) { return client.patch(`/documents/categories/${id}`, { name }); }
export async function deleteCategory(id) { return client.delete(`/documents/categories/${id}`); }
export async function listDocuments(id) { return (await client.get(`/documents/categories/${id}/files`)).data.documents; }
export async function uploadDocument(id, file) {
  const data = new FormData();
  data.append('file', file);
  return (await client.post(`/documents/categories/${id}/files`, data)).data;
}
export async function deleteDocument(id) { return client.delete(`/documents/${id}`); }
export async function downloadDocument(document) {
  const { data } = await client.get(`/documents/${document.id}/download`, { responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const link = window.document.createElement('a');
  link.href = url; link.download = document.name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
