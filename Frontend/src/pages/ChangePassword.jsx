import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import LibraryBrand from '../components/LibraryBrand';
import LogoutButton from '../auth/LogoutButton';

export default function ChangePassword() {
  const { user, changePassword } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const input = Object.fromEntries(new FormData(event.currentTarget));
    if (input.password !== input.confirmation) { setError('Les mots de passe ne correspondent pas.'); return; }
    if (input.password === input.currentPassword) { setError('Choisissez un mot de passe différent du mot de passe actuel.'); return; }
    setError(''); setPending(true);
    try {
      await changePassword({ currentPassword: input.currentPassword, password: input.password });
      navigate('/login', { replace: true, state: { passwordChanged: true } });
    } catch (err) { setError(err.response?.data?.error || 'Modification impossible. Réessayez.'); }
    finally { setPending(false); }
  }
  return <main className="flex min-h-svh items-center justify-center bg-slate-50 p-5"><section className="library-auth-card w-full max-w-lg">
    <LibraryBrand /><h1 className="mt-8 text-3xl text-slate-900">{user.mustChangePassword ? 'Choisissez votre mot de passe' : 'Modifier mon mot de passe'}</h1>
    <p className="my-5 text-sm leading-6 text-slate-500">{user.mustChangePassword ? `Bienvenue, ${user.name}. Remplacez le mot de passe initial par un mot de passe personnel.` : 'Saisissez votre mot de passe actuel et choisissez un nouveau mot de passe personnel.'} Après le changement, toutes vos sessions seront fermées et vous devrez vous reconnecter.</p>
    <form onSubmit={submit} className="space-y-5"><fieldset disabled={pending} className="space-y-5">
      <legend className="sr-only">Définir un mot de passe personnel</legend>
      {[["currentPassword", 'Mot de passe actuel', 'current-password'], ['password', 'Nouveau mot de passe', 'new-password'], ['confirmation', 'Confirmer le nouveau mot de passe', 'new-password']].map(([name, label, autocomplete]) => <label key={name} className="block text-sm font-medium">{label}<input name={name} type={showPasswords ? 'text' : 'password'} autoComplete={autocomplete} required minLength={name === 'currentPassword' ? 1 : 12} maxLength={128} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 text-base" /></label>)}
      <p className="text-xs text-slate-500">12 à 128 caractères, différent du mot de passe actuel.</p>
      <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={showPasswords} onChange={event => setShowPasswords(event.target.checked)} className="accent-olive-700" />Afficher les mots de passe</label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className="login-submit" disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer mon mot de passe'}</button>
    </fieldset></form>{!user.mustChangePassword && <Link to={user.role === 'admin' ? '/dashboard' : '/chat'} className="mt-4 flex min-h-11 items-center justify-center text-sm font-medium text-olive-700 hover:underline">Annuler et revenir à mon espace</Link>}<LogoutButton />
  </section></main>;
}
