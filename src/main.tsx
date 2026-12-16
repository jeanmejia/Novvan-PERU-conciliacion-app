import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { Login } from './views/Login';
import './index.css';

function Root() {
  const { session } = useAuth();
  return session ? <App /> : <Login />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <Root />
    </AuthProvider>
  </StrictMode>,
);