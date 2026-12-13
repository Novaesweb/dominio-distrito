import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Crosshair, Hammer, Pause, X } from 'lucide-react';
import { BUILDING_MAP } from '../data/buildings';
import {
  formatWorkRemaining,
  getBuildingWorkStatus,
} from '../engine/constructionStages';
import { useGameStore } from '../store/useGameStore';

export const ActiveWorksPanel: React.FC = () => {
  const showActiveWorksPanel = useGameStore((s) => s.showActiveWorksPanel);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const buildings = useGameStore((s) => s.buildings);
  const speed = useGameStore((s) => s.speed);

  const toggleActiveWorksPanel = useGameStore((s) => s.toggleActiveWorksPanel);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);
  const selectTile = useGameStore((s) => s.selectTile);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const panelVisible = !uiHidden && showActiveWorksPanel;

  useEffect(() => {
    if (!panelVisible) return;
    const immediate = window.setTimeout(() => setNowMs(Date.now()), 0);
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(timer);
    };
  }, [panelVisible]);

  const activeWorks = useMemo(() => {
    const list: Array<{
      uid: string;
      x: number;
      y: number;
      name: string;
      level: number;
      status: NonNullable<ReturnType<typeof getBuildingWorkStatus>>;
    }> = [];
    for (const b of Object.values(buildings)) {
      const def = BUILDING_MAP[b.defId];
      if (!def) continue;
      const status = getBuildingWorkStatus(b, def, nowMs);
      if (!status) continue;
      list.push({
        uid: b.uid,
        x: b.x,
        y: b.y,
        name: def.name,
        level: b.level,
        status,
      });
    }
    return list.sort((a, b) => b.status.percent - a.status.percent);
  }, [buildings, nowMs]);

  if (uiHidden || !showActiveWorksPanel) return null;

  return (
    <aside
      data-testid="active-works-panel"
      className="fixed left-14 top-[calc(var(--topbar-h,56px)+48px)] z-26 w-80 max-w-[calc(100vw-4.5rem)] max-h-[60vh] overflow-y-auto custom-scroll rounded-2xl bg-[#081326]/96 border border-amber-400/35 shadow-2xl backdrop-blur-md p-3.5 text-slate-100 space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-sky-400/15">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
            <Hammer className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs font-extrabold text-white">
              Obras em Andamento ({activeWorks.length})
            </h2>
            <p className="text-[10px] text-slate-400">
              {speed === 0
                ? 'Simulação pausada — obras aguardando retomada'
                : `Velocidade ${speed}x • Progresso salvo automaticamente`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleActiveWorksPanel}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          title="Fechar painel de obras"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {activeWorks.length === 0 ? (
        <div className="rounded-xl bg-[#0c1c38]/80 border border-sky-400/15 p-3 text-xs text-slate-300 text-center">
          Nenhuma construção ou evolução em andamento no momento.
        </div>
      ) : (
        <div className="space-y-2">
          {activeWorks.map(({ uid, x, y, name, level, status }) => {
            const barCol =
              status.stage === 1
                ? 'bg-amber-400'
                : status.stage === 2
                ? 'bg-sky-400'
                : 'bg-emerald-400';
            const badgeCol =
              status.stage === 1
                ? 'text-amber-300 bg-amber-500/15 border-amber-400/30'
                : status.stage === 2
                ? 'text-sky-300 bg-sky-500/15 border-sky-400/30'
                : 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30';

            return (
              <div
                key={uid}
                className="rounded-xl bg-[#0c1c38]/90 border border-sky-400/20 p-2.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">{name}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {status.mode === 'new'
                        ? `Construção inicial → Nível ${status.targetLevel}`
                        : `Nível ${level} → Próximo: Nível ${status.targetLevel}`}
                    </div>
                  </div>
                  <span className="text-xs font-black tabular-nums text-white shrink-0">
                    {status.percent}%
                  </span>
                </div>

                <div className="h-2 rounded-full bg-slate-800 overflow-hidden relative">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barCol}`}
                    style={{ width: `${Math.max(3, status.percent)}%` }}
                  />
                  <span className="absolute left-1/4 top-0 bottom-0 w-px bg-[#081326]/70" />
                  <span className="absolute left-[60%] top-0 bottom-0 w-px bg-[#081326]/70" />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${badgeCol}`}>
                    {status.stageLabel}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-300 flex items-center gap-1 tabular-nums">
                    {speed === 0 ? (
                      <>
                        <Pause className="w-3 h-3 text-amber-300" /> Pausado
                      </>
                    ) : (
                      <>
                        <Clock className="w-3 h-3 text-sky-400" />
                        {formatWorkRemaining(status.remainingMs / Math.max(1, speed))}
                      </>
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    requestCameraFocus(x, y);
                    selectTile(x, y);
                  }}
                  data-testid={`locate-work-${uid}`}
                  className="w-full py-1 px-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  Localizar no mapa
                </button>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
