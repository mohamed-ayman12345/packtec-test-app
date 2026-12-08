import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthProvider } from './contexts/AuthContext';
import { ErpDataProvider } from './contexts/ErpDataContext';
import { LanguageProvider } from './i18n/LanguageContext';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <LanguageProvider>
      <AuthProvider>
        <ErpDataProvider>
          <App />
        </ErpDataProvider>
      </AuthProvider>
    </LanguageProvider>
  </ErrorBoundary>
);
