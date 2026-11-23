import { useState } from 'react';
import { Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, LockKeyhole, User, ArrowRight, BookOpen, MessageSquare, LoaderCircle, AlertCircle } from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import LibraryBrand from '../components/LibraryBrand';
import LibraryLogo from '../components/LibraryLogo';

export default function Login() {
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [remember, setRemember] = useState(false);
  const [pending, setPending] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const { login, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending || !username.trim() || !password) return;
    setPending(true);
    setMessage('');
    try {
      const currentUser = await login({ username, password, remember });
      setPassword('');
      navigate(currentUser.role === 'admin' ? '/dashboard' : '/chat', { replace: true });
    } catch (error) {
      setMessage(error.response?.data?.error || 'Connexion impossible. Vérifiez le backend.');
    } finally { setPending(false); }
  }

  if (!loading && user) return <Navigate to={user.role === 'admin' ? '/dashboard' : '/chat'} replace />;

  return (
    <main className="login-page">
      <section className="login-story" aria-label="Bibliothèque numérique de l’Académie militaire">
        <LibraryBrand dark />
        <div className="login-story-content">
          <div className="login-seal-frame"><LibraryLogo className="login-seal" /></div>
          <p className="login-kicker">Savoir · Histoire · Transmission</p>
          <h2>Le savoir éclaire<br /><em>votre mission.</em></h2>
          <p className="login-story-description">Votre espace de recherche et de dialogue au sein de la bibliothèque numérique de l’Académie militaire.</p>
          <div className="login-features">
            <span><BookOpen size={17} />Accompagnez vos recherches</span>
            <span><MessageSquare size={17} />Retrouvez vos conversations</span>
          </div>
        </div>
        <p className="login-story-footer"><span />Académie militaire<span lang="ar" dir="rtl">الأكاديمية العسكرية</span></p>
      </section>
      <section className="login-form-panel" aria-labelledby="login-title">
        <div className="login-mobile-brand"><LibraryBrand /></div>
        <div className="login-form-card">
          <p className="login-form-eyebrow"><span />Espace personnel</p>
          <div className="mb-8">
            <h1 id="login-title" className="login-title">Heureux de vous<br />retrouver.</h1>
            <p className="mt-4 text-sm leading-6 text-slate-500">Connectez-vous pour poursuivre vos recherches<br className="hidden sm:block" /> et accéder à vos échanges enregistrés.</p>
          </div>
          <form onSubmit={handleSubmit} className="space-y-5" aria-busy={pending || loading}>
            {location.state?.passwordChanged && <p role="status" className="rounded-lg border border-olive-200 bg-olive-50 p-3 text-sm text-olive-800">Votre mot de passe a été modifié. Connectez-vous avec votre nouveau mot de passe.</p>}
            <fieldset disabled={pending || loading} className="min-w-0 space-y-5 disabled:opacity-70">
            <legend className="sr-only">Identifiants de connexion</legend>
            <div>
              <label htmlFor="username" className="mb-2 block text-sm font-semibold text-gray-700">Nom d’utilisateur</label>
              <div className="login-input-group">
                <User size={19} className="shrink-0 text-gray-400" />
                <input id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={32} value={username} onChange={event => setUsername(event.target.value)} placeholder="Votre identifiant" className="min-w-0 w-full bg-transparent p-3 text-gray-800 outline-none" />
              </div>
            </div>
            <div>
              <label htmlFor="password" className="mb-2 block text-sm font-semibold text-gray-700">Mot de passe</label>
              <div className="login-input-group">
                <LockKeyhole size={19} className="shrink-0 text-gray-400" />
                <input type={showPassword ? 'text' : 'password'} id="password" name="password" autoComplete="current-password" required maxLength={128} value={password} onKeyDown={event => setCapsLock(event.getModifierState('CapsLock'))} onKeyUp={event => setCapsLock(event.getModifierState('CapsLock'))} onBlur={() => setCapsLock(false)} aria-describedby={capsLock ? 'caps-lock-warning' : undefined} onChange={event => setPassword(event.target.value)} placeholder="Votre mot de passe" className="min-w-0 w-full bg-transparent p-3 text-gray-800 outline-none" />
                <button type="button" aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)} className="shrink-0 text-gray-400 hover:text-gray-700">{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button>
              </div>
              {capsLock && <p id="caps-lock-warning" role="status" className="mt-2 text-xs text-amber-800">Le verrouillage des majuscules est activé.</p>}
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-600"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} className="accent-olive-600" />Se souvenir de moi</label>
            {message && <p role="alert" className="login-error"><AlertCircle size={18} className="shrink-0" />{message}</p>}
            <button type="submit" className="login-submit" disabled={pending || loading}>{pending ? <><LoaderCircle size={18} className="animate-spin" />Connexion en cours…</> : loading ? 'Vérification de la session…' : <>Se connecter<ArrowRight size={18} /></>}</button>
            </fieldset>
          </form>
          <div className="login-register"><p>Besoin d’un compte ? Contactez l’administrateur de la bibliothèque.</p></div>
        </div>
        <p className="login-form-footer"><LockKeyhole size={13} />Bibliothèque numérique de l’Académie militaire</p>
      </section>
    </main>
  );
}
