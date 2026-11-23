import { useEffect, useRef, useState } from 'react';
import { Folder, FolderPlus, FileText, Upload, Download, Trash2, Pencil, ChevronRight, Search, RefreshCw, X, ArrowLeft, Eye } from 'lucide-react';
import * as api from '../api/documents.api';

const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50';
const primary = `${button} !border-olive-800 !bg-olive-800 !text-white hover:!bg-olive-700`;
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-olive-600 focus:ring-2 focus:ring-olive-100';
const failure = err => err.response?.data?.error || 'Opération impossible. Vérifiez la connexion au serveur.';
function sizeLabel(size) { return size < 1024 * 1024 ? `${Math.ceil(size / 1024)} Ko` : `${(size / 1024 / 1024).toFixed(1)} Mo`; }
const searchable = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();

export default function DocumentsPanel({ readOnly = false }) {
  const [categories, setCategories] = useState([]);
  const [selected, setSelected] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [files, setFiles] = useState([]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('name');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState('');
  const [operation, setOperation] = useState(null);
  const dialog = useRef(null);
  const previewDialog = useRef(null);
  const [previewDocument, setPreviewDocument] = useState(null);
  const fileInput = useRef(null);

  useEffect(() => {
    let active = true;
    api.listCategories().then(data => { if (active) setCategories(data); })
      .catch(err => { if (active) setError(failure(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function run(action) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { await action(); } catch (err) { setError(failure(err)); }
    finally { setBusy(false); }
  }
  async function refresh(id = selected?.id) {
    const [folders, items] = await Promise.all([api.listCategories(), id ? api.listDocuments(id) : Promise.resolve([])]);
    setCategories(folders); setDocuments(items);
  }
  async function open(category) {
    await run(async () => {
      const items = await api.listDocuments(category.id);
      setSelected(category); setDocuments(items); setFiles([]); setQuery('');
    });
  }
  function ask(type, target = null) {
    setError(''); setOperation({ type, target }); dialog.current.showModal();
  }
  async function confirm(event) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('name');
    await run(async () => {
      const { type, target } = operation;
      if (type === 'create') await api.createCategory(name, selected?.id || null);
      if (type === 'rename') {
        await api.renameCategory(target.id, name);
        if (selected?.id === target.id) setSelected({ ...selected, name });
      }
      if (type === 'deleteCategory') await api.deleteCategory(target.id);
      if (type === 'deleteDocument') await api.deleteDocument(target.id);
      dialog.current.close();
      await refresh();
      setNotice(type.startsWith('delete') ? 'Suppression effectuée.' : 'Catégorie enregistrée.');
    });
  }
  function chooseFiles(event) {
    const candidates = [...event.target.files];
    if (candidates.length > 20 || candidates.some(file => !file.name.toLowerCase().endsWith('.pdf') || !file.size || file.size > 20 * 1024 * 1024)) {
      setError('Sélectionnez au maximum 20 PDF, chacun de 20 Mo maximum.'); setFiles([]); event.target.value = ''; return;
    }
    setFiles(candidates); setError('');
  }
  async function upload() {
    if (!selected || !files.length) return;
    await run(async () => {
      const failed = []; let count = 0;
      for (let index = 0; index < files.length; index++) {
        setProgress(`Importation ${index + 1} / ${files.length} : ${files[index].name}`);
        try { await api.uploadDocument(selected.id, files[index]); count++; }
        catch (err) { failed.push({ file: files[index], reason: failure(err) }); }
      }
      setProgress(''); setFiles(failed.map(item => item.file)); fileInput.current.value = '';
      await refresh();
      if (count) setNotice(`${count} PDF enregistré${count > 1 ? 's' : ''} dans « ${selected.name} ».`);
      if (failed.length) setError(failed.map(item => `${item.file.name} : ${item.reason}`).join(' · '));
    });
  }

  const compare = (a, b) => sort === 'recent' ? b.createdAt.localeCompare(a.createdAt) : a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' });
  const shownFolders = categories.filter(item => (item.parentId || null) === (selected?.id || null) && searchable(item.name).includes(searchable(query))).sort(compare);
  const shown = (selected ? documents : shownFolders).filter(item => searchable(item.name).includes(searchable(query))).sort(compare);
  function preview(document) {
    setPreviewLoading(true);
    setPreviewDocument(document);
    previewDialog.current.showModal();
  }
  const stats = [
    [Folder, categories.length, 'Catégories'],
    [FileText, categories.reduce((sum, item) => sum + item.count, 0), 'Documents PDF'],
    [Upload, sizeLabel(categories.reduce((sum, item) => sum + item.size, 0)), 'Volume enregistré'],
  ];
  const ancestors = [];
  let current = selected;
  const visited = new Set();
  while (current && !visited.has(current.id)) {
    visited.add(current.id); ancestors.unshift(current);
    current = categories.find(item => item.id === current.parentId);
  }
  function goBack() {
    const parent = categories.find(item => item.id === selected?.parentId);
    if (parent) open(parent);
    else { setSelected(null); setDocuments([]); setFiles([]); setQuery(''); }
  }
  const folderCards = <div className="reader-folders grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shownFolders.map(category => <article key={category.id} className="rounded-xl border border-slate-200 p-4 transition hover:border-olive-400 hover:shadow-sm"><button className="w-full text-left disabled:opacity-50" disabled={busy} onClick={() => open(category)}><Folder size={35} strokeWidth={1.4} className="mb-4 text-amber-600" /><h2 className="break-words font-semibold">{category.name}</h2><p className="mt-2 text-xs text-slate-500">{category.folderCount || 0} sous-dossier(s) · {category.count} PDF · {sizeLabel(category.size)}</p></button>{!readOnly && <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3"><button className={button} disabled={busy} onClick={() => ask('rename', category)} aria-label={`Renommer ${category.name}`}><Pencil size={14} />Renommer</button><button className={`${button} text-red-700`} disabled={busy || (category.count > 0 || category.folderCount > 0)} title={(category.count || category.folderCount) ? 'Videz le dossier avant de le supprimer.' : 'Supprimer la catégorie'} onClick={() => ask('deleteCategory', category)} aria-label={`Supprimer la catégorie ${category.name}`}><Trash2 size={15} /></button></div>}</article>)}</div>;
  return <div className={readOnly ? 'reader-browser' : undefined}>
    <header className="admin-page-header mb-8 flex flex-wrap items-start justify-between gap-5">
      <div><p className="admin-eyebrow mb-2 text-xs font-semibold uppercase tracking-[.18em]">Académie militaire · Fonds documentaire</p><h1 className="library-dashboard-title text-3xl">{readOnly ? 'Documents de la bibliothèque' : 'Gestion des documents'}</h1><p className="mt-3 text-sm leading-6 text-slate-500">{readOnly ? 'Parcourez les dossiers, consultez les PDF et téléchargez les ouvrages disponibles.' : 'Classez vos PDF par catégorie et retrouvez les documents de la bibliothèque.'}</p></div>
      {!readOnly && <button className={primary} disabled={busy || loading} onClick={() => ask('create')}><FolderPlus size={17} />{selected ? 'Nouveau sous-dossier' : 'Nouvelle catégorie'}</button>}
    </header>
    {error && <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    {notice && <div role="status" className="mb-5 rounded-lg border border-olive-200 bg-olive-50 p-4 text-sm text-olive-800">{notice}</div>}
    <section aria-label="Statistiques des documents" className="reader-stats mb-7 grid grid-cols-3 gap-3">{stats.map(([Icon, value, label]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-5"><span className="admin-stat-icon"><Icon size={19} /></span><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold">{loading ? '—' : value}</p></div>)}</section>
    <section className="reader-catalogue rounded-2xl border border-slate-200 bg-white p-5 md:p-6" aria-busy={busy || loading}>
      <div className="reader-folder-heading"><div><p className="reader-section-label">{selected ? 'Dossier ouvert' : 'Explorer la bibliothèque'}</p><h2>{selected?.name || 'Toutes les catégories'}</h2></div>{busy && <span role="status" className="text-xs text-olive-700">Chargement…</span>}</div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="Dossier courant" className="flex min-w-0 flex-wrap items-center gap-2 text-sm"><button disabled={busy || !selected} onClick={() => { setSelected(null); setDocuments([]); setFiles([]); setQuery(''); }} className="inline-flex shrink-0 items-center gap-2 font-medium text-olive-700 disabled:text-slate-500"><Folder size={17} />Tous les dossiers</button>{ancestors.map((item, index) => <span key={item.id} className="inline-flex min-w-0 items-center gap-2"><ChevronRight size={15} className="shrink-0" /><button disabled={busy || item.id === selected.id} aria-current={index === ancestors.length - 1 ? "page" : undefined} className="wrap-anywhere text-left font-medium text-olive-700 disabled:text-slate-700" onClick={() => open(item)}>{item.name}</button></span>)}</nav>
        <div className="flex w-full gap-2 sm:w-auto"><label className="relative min-w-0 flex-1"><Search size={15} className="absolute left-3 top-3 text-slate-400" /><input value={query} onChange={event => setQuery(event.target.value)} className={`${field} pl-9`} placeholder="Rechercher dans ce dossier..." aria-label={selected ? 'Rechercher un document' : 'Rechercher une catégorie'} /></label><button className={button} disabled={busy || loading} onClick={() => run(() => refresh())} aria-label="Actualiser les documents"><RefreshCw size={16} /></button></div>
      </div>
      <div className="reader-results-toolbar">
        <p role="status">{shownFolders.length} dossier{shownFolders.length > 1 ? 's' : ''}{selected ? ` · ${shown.length} PDF` : ''}{query ? ' trouvés' : ''}</p>
        <div className="flex flex-wrap items-center gap-3">
          {query && <button type="button" onClick={() => setQuery('')} className="inline-flex items-center gap-1 text-xs font-medium text-olive-700"><X size={14} />Effacer la recherche</button>}
          <label className="flex items-center gap-2 text-xs text-slate-500">Trier par<select value={sort} onChange={event => setSort(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm text-slate-700"><option value="name">Nom A–Z</option><option value="recent">Plus récents</option></select></label>
        </div>
      </div>
      {selected && !readOnly && <div className="mb-6 rounded-xl border border-dashed border-olive-300 bg-olive-50/40 p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Upload size={17} />Importer dans « {selected.name} »</h2>
        <p className="my-3 text-xs leading-5 text-slate-500">PDF uniquement · 20 Mo par fichier · 20 fichiers par sélection.</p>
        <input ref={fileInput} aria-label="Choisir les PDF à importer" type="file" accept=".pdf,application/pdf" multiple onChange={chooseFiles} disabled={busy} className="block max-w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-olive-700 file:px-3 file:py-2 file:text-white" />
        {files.length > 0 && <><ul className="my-3 max-h-32 overflow-auto text-xs text-slate-600">{files.map((file, index) => <li key={index} className="break-all py-1">{file.name} · {sizeLabel(file.size)}</li>)}</ul><button className={primary} disabled={busy} onClick={upload}><Upload size={16} />{busy ? 'Importation…' : `Importer ${files.length} PDF`}</button></>}
        {progress && <p role="status" className="mt-3 break-all text-sm text-olive-700">{progress}</p>}
      </div>}
      {selected && shownFolders.length > 0 && <div className="mb-6">{folderCards}</div>}
      {loading ? <p role="status" className="py-12 text-center text-sm text-slate-500">Chargement des dossiers…</p> : !shown.length && !shownFolders.length ? <div className="py-12 text-center"><Folder size={36} className="mx-auto mb-4 text-olive-400" /><h2 className="font-medium">{query ? 'Aucun résultat' : selected ? 'Ce dossier est vide' : 'Votre bibliothèque commence ici'}</h2><p className="mt-2 text-sm text-slate-500">{query ? 'Essayez un autre nom.' : readOnly ? 'Les documents disponibles apparaîtront ici.' : selected ? 'Sélectionnez vos premiers PDF ci-dessus.' : 'Créez une catégorie, puis ajoutez vos documents PDF.'}</p></div> : selected ?
        <ul className="reader-document-list divide-y divide-slate-100">{shown.map(document => <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="flex min-w-0 flex-1 items-start gap-3"><span className="shrink-0 rounded-lg bg-red-50 p-2.5 text-red-700"><FileText size={22} /></span><div className="min-w-0"><button type="button" disabled={busy} onClick={() => preview(document)} className="reader-document-title wrap-anywhere text-left text-sm font-medium hover:text-olive-700 hover:underline">{document.name}</button><p className="mt-1 text-xs text-slate-500">{sizeLabel(document.size)} · {new Date(document.createdAt).toLocaleDateString('fr-TN')}</p></div></div><div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={() => preview(document)}><Eye size={16} />Consulter</button><button className={button} disabled={busy} onClick={() => run(() => api.downloadDocument(document))} aria-label={`Télécharger ${document.name}`}><Download size={16} /><span className="reader-action-label hidden sm:inline">Télécharger</span></button>{!readOnly && <button className={`${button} text-red-700`} disabled={busy} onClick={() => ask('deleteDocument', document)} aria-label={`Supprimer ${document.name}`}><Trash2 size={16} /></button>}</div></li>)}</ul> :
        folderCards}
      {selected && <button className={`${button} mt-5`} disabled={busy} onClick={goBack}><ArrowLeft size={15} />Dossier parent</button>}
    </section>
    <dialog ref={dialog} aria-labelledby="document-dialog-title" onClose={() => setOperation(null)} onCancel={event => { if (busy) event.preventDefault(); }} className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl bg-white p-6 shadow-xl backdrop:bg-slate-950/50">
      <div className="mb-5 flex justify-between gap-3"><h2 id="document-dialog-title" className="text-xl font-semibold">{operation?.type === 'create' ? (selected ? 'Nouveau sous-dossier' : 'Nouvelle catégorie') : operation?.type === 'rename' ? 'Renommer le dossier' : 'Confirmer la suppression'}</h2><button aria-label="Fermer" disabled={busy} onClick={() => dialog.current.close()}><X size={20} /></button></div>
      <form key={`${operation?.type}-${operation?.target?.id}`} onSubmit={confirm} className="space-y-5">
        {['create', 'rename'].includes(operation?.type) ? <label className="block text-sm font-medium">Nom du dossier<input name="name" required maxLength={80} defaultValue={operation?.target?.name || ''} className={`${field} mt-2`} placeholder="Ex. Histoire militaire" /></label> : <p className="break-words text-sm leading-6 text-slate-600">Supprimer définitivement {operation?.type === 'deleteDocument' ? 'le PDF' : 'la catégorie'} « {operation?.target?.name} » ?</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-3"><button type="button" className={button} disabled={busy} onClick={() => dialog.current.close()}>Annuler</button><button disabled={busy} className={operation?.type.startsWith('delete') ? `${button} !bg-red-700 !text-white` : primary}>{busy ? 'Traitement…' : operation?.type.startsWith('delete') ? 'Supprimer' : 'Enregistrer'}</button></div>
      </form>
    </dialog>
    <dialog ref={previewDialog} aria-labelledby="pdf-preview-title" onClose={() => setPreviewDocument(null)} className="reader-preview fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-5xl rounded-xl bg-white p-4 shadow-xl backdrop:bg-slate-950/50">
      <div className="mb-3 flex items-center justify-between gap-4"><h2 id="pdf-preview-title" className="min-w-0 truncate text-sm font-semibold">{previewDocument?.name}</h2><button type="button" onClick={() => previewDialog.current.close()} aria-label="Fermer le document" className="rounded-lg p-2 hover:bg-slate-100"><X size={20} /></button></div>
      {previewDocument && <>
        {previewLoading && <p role="status" className="mb-2 text-sm text-slate-500">Ouverture du PDF…</p>}
        <iframe onLoad={() => setPreviewLoading(false)} src={`/api/documents/${previewDocument.id}/view`} title={`Lecture de ${previewDocument.name}`} className="h-[65dvh] w-full rounded-lg border border-slate-200" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm"><a href={`/api/documents/${previewDocument.id}/view`} target="_blank" rel="noopener noreferrer" className="text-olive-700 underline">Ouvrir dans un nouvel onglet</a><a className={button} href={`/api/documents/${previewDocument.id}/download`}><Download size={16} />Télécharger le PDF</a></div>
        <p className="mt-2 text-xs text-slate-500">Si votre navigateur ne propose pas la lecture intégrée, ouvrez ou téléchargez le document.</p>
      </>}
    </dialog>
  </div>;
}
