import PasswordLink from '../auth/PasswordLink';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import LibraryBrand from '../components/LibraryBrand';
import DocumentsPanel from '../components/DocumentsPanel';
import LogoutButton from '../auth/LogoutButton';
import { useAuth } from '../auth/useAuth';

export default function Documents() {
  const { user } = useAuth();
  return <div className="reader-page min-h-svh bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 border-t-4 border-t-amber-600 bg-white px-5 py-5"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4"><LibraryBrand /><div className="flex flex-wrap items-center gap-5 text-sm"><Link to="/chat" className="inline-flex items-center gap-2 font-medium text-olive-700"><ArrowLeft size={16} />Retour au chat</Link>{user.role === 'admin' && <Link to="/dashboard" className="inline-flex items-center gap-2 text-olive-700"><ShieldCheck size={16} />Administration</Link>}<PasswordLink /><LogoutButton /></div></div></header>
    <main className="mx-auto max-w-6xl px-5 py-8 md:px-8"><DocumentsPanel readOnly /></main>
  </div>;
}
