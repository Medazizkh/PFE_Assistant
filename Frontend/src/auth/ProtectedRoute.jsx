import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './useAuth';

export default function ProtectedRoute() {
  const { user, loading, error } = useAuth();
  const location = useLocation();
  if (loading) return <p role="status" className="p-8">Vérification de la session…</p>;
  if (error) return (
    <div className="p-8">
      <p role="alert">{error}</p>
      <button onClick={() => window.location.reload()} className="mt-4 text-olive-600">Réessayer</button>
      <Link to="/login" className="ml-4 text-olive-600">Se connecter</Link>
    </div>
  );
  if (user?.mustChangePassword && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}
