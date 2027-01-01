import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ThemeProvider } from './theme/ThemeProvider.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FirebaseAuthProvider } from './firebase/AuthContext.tsx';
import './index.css';

// Unregister any stale service workers during dev mode so module requests are never intercepted
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const registration of registrations) {
        if (import.meta.env.DEV || registration.active?.scriptURL.includes('dev-sw')) {
          registration.unregister().catch(() => {});
        }
      }
    })
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <FirebaseAuthProvider>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </FirebaseAuthProvider>
  </ErrorBoundary>
);

