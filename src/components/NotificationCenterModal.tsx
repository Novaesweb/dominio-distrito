import React from 'react';
import { AlertTriangle, Bell, CheckCircle2, Info, Trash2, X, XCircle } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const NotificationCenterModal: React.FC = () => {
  const open = useGameStore((s) => s.showNotificationsCenter);
  const history = useGameStore((s) => s.notificationHistory);
  const toggle = useGameStore((s) => s.toggleNotificationsCenter);
  const clearAll = useGameStore((s) => s.clearNotificationHistory);

  if (!open) return null;

  return (
    <div
      data-testid="notifications-center-modal"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={toggle}
    >
      <div
        className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-2xl bg-[#081326] border border-sky-400/30 shadow-2xl text-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-sky-400/20 bg-[#0c1c38]">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-extrabold text-white">Central de Notificações</h2>
              <p className="text-[11px] text-slate-400">
                Histórico de obras, evoluções, salvamentos e avisos da cidade
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {history.length > 0 && (
              <button
                type="button"
                onClick={clearAll}
                data-testid="btn-clear-notifications"
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-[11px] font-semibold transition cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Limpar
              </button>
            )}
            <button
              type="button"
              onClick={toggle}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-sky-500/15 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-3 space-y-2">
          {history.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Nenhuma notificação registrada no histórico.
            </div>
          ) : (
            history.map((n) => {
              const Icon =
                n.type === 'success'
                  ? CheckCircle2
                  : n.type === 'warning'
                  ? AlertTriangle
                  : n.type === 'danger'
                  ? XCircle
                  : Info;
              const iconColor =
                n.type === 'success'
                  ? 'text-emerald-400'
                  : n.type === 'warning'
                  ? 'text-amber-400'
                  : n.type === 'danger'
                  ? 'text-rose-400'
                  : 'text-sky-400';

              return (
                <div
                  key={n.id}
                  className="rounded-xl bg-[#0c1c38]/85 border border-sky-400/15 p-2.5 flex items-start gap-2.5"
                >
                  <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{n.title}</span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {formatTime(n.timestamp)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug mt-0.5">{n.message}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
