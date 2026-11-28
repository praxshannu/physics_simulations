import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// handy for debugging in the browser console during development
import { useLab } from './store/lab';
if (import.meta.env.DEV) (window as unknown as { __lab: typeof useLab }).__lab = useLab;
