import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const Notifications: React.FC = () => {
  const notifications = useGameStore((s) => s.notifications);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const toolMode = useGameStore((s) => s.toolMode);
  const showCoverageOverlay = useGameStore((s) => s.showCoverageOverlay);
  const dismiss = useGameStore((s) => s.dismissNotification);

  if (uiHidden || notifications.length === 0) return null;

  const hasTopCenterBanner = toolMode !== 'select' || showCoverageOverlay;
  const topClass = hasTopCenterBanner
    ? 'top-[calc(var(--topbar-h,56px)+98px)] xl:top-[calc(var(--topbar-h,56px)+58px)]'
    : 'top-[calc(var(--topbar-h,56px)+10px)]';

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 ${topClass} z-35 flex flex-col gap-1.5 w-80 max-w-[calc(100vw-8rem)] pointer-events-none transition-[top] duration-150`}
    >
      {notifications.slice(0, 2).map((n) => {
        const styles =
          n.type === 'success'
            ? 'border-emerald-400/40 bg-[#081326]/94 text-emerald-300'
            : n.type === 'warning'
            ? 'border-amber-400/45 bg-[#081326]/94 text-amber-300'
            : n.type === 'danger'
            ? 'border-rose-400/45 bg-[#081326]/94 text-rose-300'
            : 'border-sky-400/35 bg-[#081326]/94 text-sky-300';

        const Icon =
          n.type === 'success'
            ? CheckCircle2
            : n.type === 'warning'
            ? AlertTriangle
            : n.type === 'danger'
            ? XCircle
            : Info;

        return (
          <div
            key={n.id}
            className={`pointer-events-auto rounded-xl border backdrop-blur-md p-2.5 shadow-xl flex items-start gap-2 ${styles}`}
          >
            <Icon className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white leading-tight">{n.title}</div>
              <div className="text-[11px] text-slate-300 leading-snug mt-0.5">
                {n.message}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismiss(n.id)}
              className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
              aria-label="Fechar notificação"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
