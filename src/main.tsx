import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthProvider } from './contexts/AuthContext';
import { ErpDataProvider } from './contexts/ErpDataContext';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AuthProvider>
      <ErpDataProvider>
        <App />
      </ErpDataProvider>
    </AuthProvider>
  </ErrorBoundary>
);
