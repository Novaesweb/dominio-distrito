import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const Notifications: React.FC = () => {
  const notifications = useGameStore((s) => s.notifications);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const dismiss = useGameStore((s) => s.dismissNotification);

  if (uiHidden || notifications.length === 0) return null;

  return (
    <div
      data-testid="toast-notifications"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{
        top: 'calc(var(--topbar-h, 56px) + 10px)',
        right: 'calc(max(10px, var(--safe-right, 0px)) + 68px)',
      }}
      className="fixed z-35 flex flex-col gap-1.5 w-64 sm:w-72 max-w-[calc(100vw-6rem)] pointer-events-none"
    >
      {notifications.slice(0, 2).map((n) => {
        const meta =
          n.type === 'success'
            ? {
                styles: 'border-emerald-400/45 bg-[#081326]/92 text-emerald-300',
                badge: 'Conquista',
                badgeClass: 'bg-emerald-500/20 text-emerald-200',
                Icon: CheckCircle2,
              }
            : n.type === 'warning'
            ? {
                styles: 'border-amber-400/45 bg-[#081326]/92 text-amber-300',
                badge: 'Atenção',
                badgeClass: 'bg-amber-500/20 text-amber-200',
                Icon: AlertTriangle,
              }
            : n.type === 'danger'
            ? {
                styles: 'border-rose-400/50 bg-[#1a0b14]/94 text-rose-300',
                badge: 'Emergência',
                badgeClass: 'bg-rose-500/25 text-rose-200',
                Icon: XCircle,
              }
            : {
                styles: 'border-sky-400/35 bg-[#081326]/92 text-sky-300',
                badge: 'Informação',
                badgeClass: 'bg-sky-500/20 text-sky-200',
                Icon: Info,
              };

        const { Icon } = meta;

        return (
          <div
            key={n.id}
            className={`pointer-events-auto hud-pop-in rounded-xl border backdrop-blur-md px-2.5 py-2 shadow-xl flex items-start gap-2 ${meta.styles}`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className={`text-[8.5px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded-full ${meta.badgeClass}`}>
                  {meta.badge}
                </span>
                <span className="text-[11px] font-bold text-white leading-tight truncate">
                  {n.title}
                </span>
              </div>
              <div className="text-[10.5px] text-slate-300 leading-snug mt-0.5 line-clamp-2">
                {n.message}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismiss(n.id)}
              className="text-slate-400 hover:text-white p-0.5 cursor-pointer shrink-0"
              aria-label="Fechar notificação"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
