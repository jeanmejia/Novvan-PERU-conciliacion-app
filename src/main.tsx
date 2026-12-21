import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ToastProvider } from './components/Toast';
import { Login } from './views/Login';
import { EnConstruccion, SeleccionModulo, type Modulo } from './views/SeleccionModulo';
import './index.css';

/** The chosen module lasts for the browser session, so a reload keeps the user where they were. */
const MODULO_KEY = 'app:modulo';

function leerModulo(): Modulo | null {
  const m = sessionStorage.getItem(MODULO_KEY);
  return m === 'cosac' || m === 'complementarios' ? m : null;
}

function Root() {
  const { session } = useAuth();
  const [modulo, setModuloState] = useState<Modulo | null>(leerModulo);
  const setModulo = (m: Modulo | null) => {
    if (m) sessionStorage.setItem(MODULO_KEY, m);
    else sessionStorage.removeItem(MODULO_KEY);
    setModuloState(m);
  };
  // Signing out forgets the choice: the next login starts at the selection
  useEffect(() => {
    if (!session) setModulo(null);
  }, [session]);

  if (!session) return <Login />;
  if (!modulo) return <SeleccionModulo onElegir={setModulo} />;
  if (modulo === 'cosac') return <EnConstruccion titulo="Abonos COSAC" onVolver={() => setModulo(null)} />;
  return (
    <ToastProvider>
      <App onCambiarModulo={() => setModulo(null)} />
    </ToastProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <Root />
    </AuthProvider>
  </StrictMode>,
);
