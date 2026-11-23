import PasswordLink from '../auth/PasswordLink';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, UserPlus, Search, Upload, Download, Trash2, ShieldCheck, MessageSquare, RefreshCw, X, CheckCircle2, Folder } from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import LogoutButton from '../auth/LogoutButton';
import LibraryBrand from '../components/LibraryBrand';
import DocumentsPanel from '../components/DocumentsPanel';
import * as api from '../api/users.api';

const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
const primary = 'inline-flex items-center justify-center gap-2 rounded-lg bg-olive-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-olive-800 disabled:cursor-not-allowed disabled:opacity-50';
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-olive-600 focus:ring-2 focus:ring-olive-100';
const errorText = (error) => error.response?.data?.error || 'Opération impossible. Vérifiez la connexion au serveur.';

export default function Dashboard() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [section, setSection] = useState('users');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [preview, setPreview] = useState(null);
  const [filename, setFilename] = useState('');
  const [target, setTarget] = useState(null);
  const createDialog = useRef(null);
  const deleteDialog = useRef(null);
  const fileInput = useRef(null);

  useEffect(() => {
    if (user?.role !== 'admin') return;
    let active = true;
    api.listUsers().then(data => { if (active) setUsers(data); })
      .catch(err => { if (active) setError(errorText(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.role]);

  async function run(action, success) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await action();
      if (success) setNotice(success);
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  async function refresh() { setUsers(await api.listUsers()); }
  async function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = Object.fromEntries(new FormData(form));
    await run(async () => {
      await api.createUser(input);
      form.reset(); createDialog.current.close();
      await refresh();
    }, 'Le compte a été créé.');
  }
  async function chooseFile(event) {
    const file = event.target.files?.[0];
    setPreview(null); setFilename(file?.name || '');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 2 * 1024 * 1024) {
      setError('Choisissez un fichier .xlsx de 2 Mo maximum.'); return;
    }
    await run(async () => setPreview(await api.previewUsers(file)));
  }

  if (user?.role !== 'admin') return (
    <main className="mx-auto max-w-xl p-10"><LibraryBrand /><h1 className="mt-10 text-2xl font-semibold">Espace réservé à l’administration</h1>
      <p className="my-5 text-slate-600">Votre compte permet d’accéder à l’assistant documentaire.</p><Link to="/chat" className={primary}>Ouvrir le chat</Link></main>
  );

  const counts = { all: users.length, active: users.filter(account => account.isActive).length, inactive: users.filter(account => !account.isActive).length, sessions: users.filter(account => account.hasSession).length };
  const shown = users.filter(account =>
    `${account.name} ${account.username}`.toLowerCase().includes(query.toLowerCase()) &&
    (filter === 'all' || (filter === 'active' && account.isActive) || (filter === 'inactive' && !account.isActive) || (filter === 'sessions' && account.hasSession)));

  return (
    <div className="admin-page min-h-screen bg-slate-50 text-slate-900 lg:flex">
      <aside className="admin-sidebar library-sidebar flex flex-col gap-6 px-6 py-6 text-white lg:fixed lg:inset-y-0 lg:w-64">
        <LibraryBrand dark />
        <div className="admin-navigation border-t border-white/15 pt-5"><p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-olive-200">Administration</p>
          <button type="button" disabled={busy} aria-pressed={section === 'users'} onClick={() => setSection('users')} className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm ${section === 'users' ? 'bg-white/10' : 'hover:bg-white/5'}`}><Users size={18} /> Gestion des comptes</button>
          <button type="button" disabled={busy} aria-pressed={section === 'documents'} onClick={() => setSection('documents')} className={`mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm ${section === 'documents' ? 'bg-white/10' : 'hover:bg-white/5'}`}><Folder size={18} /> Documents PDF</button>
          <Link to="/chat" className="mt-2 flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-olive-100 hover:bg-white/10"><MessageSquare size={18} /> Assistant documentaire</Link>
        </div>
        <div className="admin-account mt-auto border-t border-white/15 pt-5"><p className="text-sm font-semibold">{user.name}</p><p className="mb-4 mt-1 text-xs text-olive-200">@{user.username} · Administrateur</p><PasswordLink /><LogoutButton /></div>
      </aside>

      <main className="min-w-0 flex-1 p-5 md:p-9 lg:ml-64">
        {section === 'documents' ? <DocumentsPanel /> : <>
        <header className="admin-page-header mb-8 flex flex-wrap items-start justify-between gap-5">
          <div><p className="admin-eyebrow mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-olive-700">Académie militaire · Administration</p><h1 className="library-dashboard-title text-3xl md:text-4xl">Gestion des utilisateurs</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-500">Gérez les accès à l’assistant et préparez les comptes de vos lecteurs.</p></div>
          <button className={`${primary} admin-create-button`} onClick={() => { setError(''); createDialog.current.showModal(); }} disabled={busy}><UserPlus size={17} />Créer un compte</button>
        </header>

        {error && <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
        {notice && <div role="status" className="mb-5 flex items-center gap-2 rounded-lg border border-olive-200 bg-olive-50 p-4 text-sm text-olive-800"><CheckCircle2 size={18} />{notice}</div>}

        <section aria-label="Statistiques des comptes" className="admin-stats mb-7 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[['all', 'Tous les comptes'], ['active', 'Comptes activés'], ['inactive', 'Comptes désactivés'], ['sessions', 'Sessions ouvertes']].map(([key, label]) => (
            <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key} className={`rounded-xl border bg-white p-5 text-left transition ${filter === key ? 'border-olive-600 ring-1 ring-olive-600' : 'border-slate-200 hover:border-olive-300'}`}>
              <span className="admin-stat-icon" aria-hidden="true">{key === 'all' ? <Users size={19} /> : key === 'active' ? <CheckCircle2 size={19} /> : key === 'inactive' ? <ShieldCheck size={19} /> : <MessageSquare size={19} />}</span>
              <p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-3 text-3xl font-semibold tabular-nums">{loading ? '—' : counts[key]}</p>
            </button>
          ))}
        </section>

        <section className="admin-directory overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5">
            <div><h2 className="font-semibold">Annuaire des utilisateurs</h2><p className="mt-1 text-xs text-slate-500">Une session ouverte indique une connexion non expirée.</p></div>
            <div className="flex w-full gap-2 sm:w-auto"><label className="relative min-w-0 flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input className={`${field} pl-9`} value={query} onChange={event => setQuery(event.target.value)} placeholder="Nom ou identifiant…" aria-label="Rechercher un utilisateur" /></label><button className={button} disabled={busy || loading} title="Actualiser les comptes" aria-label="Actualiser les comptes" onClick={() => run(refresh)}><RefreshCw size={16} /></button></div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500"><tr>{['Utilisateur', 'Rôle', 'État du compte', 'Session', 'Création', 'Actions'].map(label => <th key={label} className="px-5 py-3 font-medium">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{shown.map(account => (
                <tr key={account.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-4"><p className="font-medium">{account.name}{account.id === user.id && <span className="ml-2 text-xs text-olive-700">(vous)</span>}</p><p className="mt-1 text-xs text-slate-500">@{account.username}</p>{account.mustChangePassword && <p className="mt-1 text-[11px] text-amber-800">Mot de passe initial à changer</p>}</td>
                  <td className="px-5 py-4"><span className="inline-flex items-center gap-1.5">{account.role === 'admin' && <ShieldCheck size={15} className="text-olive-700" />}{account.role === 'admin' ? 'Administrateur' : 'Lecteur'}</span></td>
                  <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${account.isActive ? 'bg-olive-50 text-olive-800' : 'bg-slate-100 text-slate-500'}`}>{account.isActive ? 'Activé' : 'Désactivé'}</span></td>
                  <td className="px-5 py-4 text-xs text-slate-500">{account.hasSession ? 'Ouverte' : 'Aucune'}</td>
                  <td className="px-5 py-4 text-xs text-slate-500">{new Date(account.createdAt).toLocaleDateString('fr-FR')}</td>
                  <td className="px-5 py-4"><div className="flex items-center gap-2"><button className={button} disabled={busy || account.id === user.id} onClick={() => run(async () => { await api.changeUserStatus(account.id, !account.isActive); await refresh(); }, account.isActive ? 'Compte désactivé et sessions fermées.' : 'Compte réactivé.')}>{account.isActive ? 'Désactiver' : 'Activer'}</button>
                    <button className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-30" disabled={busy || account.id === user.id} aria-label={`Supprimer le compte ${account.username}`} onClick={() => { setTarget(account); deleteDialog.current.showModal(); }}><Trash2 size={17} /></button></div></td>
                </tr>
              ))}</tbody>
            </table>
            {!shown.length && <p className="p-10 text-center text-sm text-slate-500">{loading ? 'Chargement des comptes…' : 'Aucun compte à afficher.'}</p>}
          </div>
        </section>

        <section className="admin-import mt-7 rounded-xl border border-slate-200 bg-white p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="flex items-center gap-2 font-semibold"><Upload size={18} className="text-olive-700" />Créer plusieurs comptes avec Excel</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Téléchargez le modèle, remplissez les colonnes puis importez le fichier. Les comptes seront créés avec le rôle Lecteur.</p></div>
            <button className={button} disabled={busy} onClick={() => run(api.downloadTemplate)}><Download size={16} />Modèle Excel</button></div>
          <div className="mt-5 rounded-lg border border-dashed border-olive-300 bg-olive-50/40 p-5"><label className="block text-sm font-medium" htmlFor="users-file">Sélectionner le fichier .xlsx</label>
            <input ref={fileInput} id="users-file" type="file" accept=".xlsx" disabled={busy} onChange={chooseFile} className="mt-3 block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-olive-700 file:px-4 file:py-2 file:text-white" />
            <p className="mt-3 text-xs leading-5 text-slate-500">100 comptes et 2 Mo maximum · Colonnes : nom, nom_utilisateur, mot_de_passe · Mot de passe initial obligatoire, sans minimum de longueur (128 caractères maximum).</p></div>
          {preview && <div className="mt-5"><p className="text-sm font-medium">{filename} — {preview.valid} / {preview.total} lignes valides</p>
            <div className="mt-3 max-h-72 overflow-auto rounded-lg border border-slate-200"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-slate-50"><tr>{['Ligne', 'Nom', 'Identifiant', 'Vérification'].map(label => <th className="px-3 py-2 font-medium" key={label}>{label}</th>)}</tr></thead><tbody>{preview.rows.map(row => <tr key={row.line} className="border-t border-slate-100"><td className="px-3 py-2">{row.line}</td><td className="px-3 py-2">{row.name}</td><td className="px-3 py-2">{row.username}</td><td className={`px-3 py-2 text-xs ${row.error ? 'text-red-700' : 'text-olive-700'}`}>{row.error || 'Prêt à créer'}</td></tr>)}</tbody></table></div>
            {preview.valid !== preview.total && <p className="mt-3 text-sm text-red-700">Corrigez le fichier et sélectionnez-le à nouveau. Aucun compte n’a été créé.</p>}
            <div className="mt-4 flex flex-wrap gap-3"><button className={primary} disabled={busy || !preview.total || preview.valid !== preview.total} onClick={() => run(async () => {
              const result = await api.importUsers(preview.rows);
              setPreview(null); setFilename(''); fileInput.current.value = ''; await refresh(); setNotice(`${result.created} comptes créés.`);
            })}>{busy ? 'Traitement…' : `Confirmer la création de ${preview.total} comptes`}</button>
              <button className={button} disabled={busy} onClick={() => { setPreview(null); setFilename(''); fileInput.current.value = ''; }}>Annuler</button></div>
          </div>}
          <p className="mt-4 text-xs text-slate-500">Le fichier contient des mots de passe : conservez-le dans un emplacement protégé et transmettez chaque accès individuellement.</p>
        </section>
        </>}
      </main>

      <dialog aria-labelledby="create-account-title" onClose={event => event.currentTarget.querySelector('form')?.reset()} ref={createDialog} className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/50" onCancel={event => { if (busy) event.preventDefault(); }}>
        <div className="mb-5 flex items-center justify-between"><h2 id="create-account-title" className="text-xl font-semibold">Créer un compte</h2><button aria-label="Fermer" disabled={busy} onClick={() => createDialog.current.close()}><X size={20} /></button></div>
        <form onSubmit={create} className="space-y-4">
          <label className="block text-sm font-medium">Nom complet<input name="name" required maxLength={100} className={`${field} mt-1.5`} autoComplete="off" /></label>
          <label className="block text-sm font-medium">Nom d’utilisateur<input name="username" required minLength={3} maxLength={32} pattern="[a-zA-Z0-9_.-]{3,32}" className={`${field} mt-1.5`} autoComplete="off" /><span className="mt-1 block text-xs font-normal text-slate-500">3 à 32 caractères, sans espace.</span></label>
          <label className="block text-sm font-medium">Mot de passe initial<input name="password" type="password" required maxLength={128} autoComplete="new-password" className={`${field} mt-1.5`} /><span className="mt-1 block text-xs font-normal text-slate-500">Sans minimum de longueur. L’utilisateur devra le changer à sa première connexion.</span></label>
          <label className="block text-sm font-medium">Rôle<select name="role" className={`${field} mt-1.5`} defaultValue="user"><option value="user">Lecteur</option><option value="admin">Administrateur</option></select></label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-3 pt-2"><button type="button" className={button} disabled={busy} onClick={() => createDialog.current.close()}>Annuler</button><button className={primary} disabled={busy}>{busy ? 'Création…' : 'Créer le compte'}</button></div>
        </form>
      </dialog>
      <dialog aria-labelledby="delete-account-title" ref={deleteDialog} className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/50" onCancel={event => { if (busy) event.preventDefault(); }}>
        <h2 id="delete-account-title" className="text-xl font-semibold">Supprimer ce compte ?</h2><p className="mt-4 text-sm leading-6 text-slate-600">Le compte <strong>@{target?.username}</strong>, ses sessions et tout son historique de conversations seront supprimés définitivement.</p>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="mt-6 flex justify-end gap-3"><button className={button} disabled={busy} onClick={() => deleteDialog.current.close()}>Annuler</button><button disabled={busy} className="rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" onClick={() => run(async () => { await api.deleteUser(target.id); deleteDialog.current.close(); setTarget(null); await refresh(); }, 'Le compte a été supprimé.')}>{busy ? 'Suppression…' : 'Supprimer définitivement'}</button></div>
      </dialog>
    </div>
  );
}


