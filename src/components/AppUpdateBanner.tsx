import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import {
  APP_VERSION,
  checkForAppUpdate,
  type AppUpdateInfo,
} from '../data/appVersion';

export const AppUpdateBanner: React.FC = () => {
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    const run = async () => {
      const info = await checkForAppUpdate();
      if (active && info?.hasUpdate) {
        setUpdateInfo(info);
      }
    };
    // Verifica na abertura, ao voltar para o app (Android/aba) e a cada 30 minutos
    void run();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      void run();
    }, 30 * 60 * 1000);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, []);

  if (!updateInfo || !updateInfo.hasUpdate || dismissed) return null;

  return (
    <div
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[min(94vw,480px)] pointer-events-auto"
      role="status"
      aria-live="polite"
    >
      <div className="rounded-2xl border border-emerald-400/50 bg-slate-950/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md flex items-center gap-3 text-slate-100">
        <div className="shrink-0 w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
          <RefreshCw size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-black text-emerald-200">
            Nova versão disponível: v{updateInfo.latestVersion}
          </div>
          <div className="text-[11px] text-slate-300 truncate">
            Você está na v{APP_VERSION}. Baixe o APK atualizado direto do jogo.
          </div>
        </div>
        <a
          href={updateInfo.downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition cursor-pointer"
        >
          <Download size={13} />
          <span>Atualizar</span>
        </a>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition"
          aria-label="Fechar aviso de atualização"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
};
