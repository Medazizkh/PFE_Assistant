import { useId, useRef, useState } from 'react';
import { LoaderCircle, LogOut, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './useAuth';

export default function LogoutButton() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const errorId = useId();

  async function handleLogout() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError('');
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      setError('Déconnexion impossible. Réessayez.');
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className="logout-control">
      <button type="button" onClick={handleLogout} disabled={pending} aria-busy={pending} aria-describedby={error ? errorId : undefined} className="logout-button">
        {pending ? <LoaderCircle size={17} className="motion-safe:animate-spin" aria-hidden="true" /> : <LogOut size={17} aria-hidden="true" />}
        {pending ? 'Déconnexion…' : 'Se déconnecter'}
      </button>
      {error && <p id={errorId} role="alert" className="logout-error"><AlertCircle size={15} aria-hidden="true" />{error}</p>}
    </div>
  );
}
