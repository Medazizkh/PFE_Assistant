import { useEffect, useState } from 'react';
import * as authApi from '../api/auth.api';
import { AuthContext } from './auth-context';

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authApi.getCurrentUser()
      .then((currentUser) => { if (active) setUser(currentUser); })
      .catch((err) => {
        if (active && err.response?.status !== 401) setError('Impossible de vérifier votre session. Vérifiez le backend.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function login(credentials) {
    const currentUser = await authApi.login(credentials);
    setUser(currentUser);
    setError('');
    return currentUser;
  }

  async function logout() {
    await authApi.logout();
    setUser(null);
    setError('');
  }

  async function changePassword(input) {
    await authApi.changePassword(input);
    setUser(null);
    setError('');
  }

  return <AuthContext.Provider value={{ user, loading, error, login, logout, changePassword }}>{children}</AuthContext.Provider>;
}
