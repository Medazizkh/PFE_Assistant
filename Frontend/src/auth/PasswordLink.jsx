import { Link } from 'react-router-dom';
import { KeyRound } from 'lucide-react';

export default function PasswordLink() {
  return <Link to="/change-password" className="password-link"><KeyRound size={17} aria-hidden="true" /><span>Modifier mon mot de passe</span></Link>;
}
