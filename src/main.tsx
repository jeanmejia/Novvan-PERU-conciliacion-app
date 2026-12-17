import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ToastProvider } from './components/Toast';
import { Login } from './views/Login';
import './index.css';

function Root() {
  const { session } = useAuth();
  return session ? (
    <ToastProvider>
      <App />
    </ToastProvider>
  ) : (
    <Login />
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <Root />
    </AuthProvider>
  </StrictMode>,
);