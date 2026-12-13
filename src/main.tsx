import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './central/Portal.tsx';
import { AppUpdateBanner } from './components/AppUpdateBanner.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <AppUpdateBanner />
  </StrictMode>
);
