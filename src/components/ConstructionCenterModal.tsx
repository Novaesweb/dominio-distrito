import React, { useEffect, useState } from 'react';
import { Building2, Clock, Crosshair, Hammer, Pause, X } from 'lucide-react';
import { BUILDING_MAP } from '../data/buildings';
import {
  formatWorkRemaining,
  getBuildingWorkStatus,
} from '../engine/constructionStages';
import { useGameStore } from '../store/useGameStore';

export const ConstructionCenterModal: React.FC = () => {
  const open = useGameStore((s) => s.showConstructionCenter);
  const buildings = useGameStore((s) => s.buildings);
  const speed = useGameStore((s) => s.speed);
  const toggle = useGameStore((s) => s.toggleConstructionCenter);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);
  const selectTile = useGameStore((s) => s.selectTile);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!open) return;
    const immediate = window.setTimeout(() => setNowMs(Date.now()), 0);
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(timer);
    };
  }, [open]);

  if (!open) return null;

  const activeWorks = Object.values(buildings)
    .map((b) => {
      const def = BUILDING_MAP[b.defId];
      const status = def ? getBuildingWorkStatus(b, def, nowMs) : null;
      return def && status ? { b, def, status } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.status.percent - a.status.percent);

  const handleLocate = (x: number, y: number) => {
    requestCameraFocus(x, y);
    selectTile(x, y);
    toggle();
  };

  return (
    <div
      data-testid="construction-center-modal"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={toggle}
    >
      <div
        className="w-full max-w-xl max-h-[82vh] flex flex-col rounded-2xl bg-[#081326] border border-sky-400/30 shadow-2xl text-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-sky-400/20 bg-[#0c1c38]">
          <div className="flex items-center gap-2">
            <Hammer className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-extrabold text-white">
                Painel de Acompanhamento de Obras ({activeWorks.length})
              </h2>
              <p className="text-[11px] text-slate-400">
                {speed === 0
                  ? 'Simulação pausada — obras aguardando retomada'
                  : `Velocidade ${speed}x • Acompanhe etapas de construção e evolução`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggle}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-sky-500/15 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-3 space-y-2.5">
          {activeWorks.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <Hammer className="w-7 h-7 text-slate-600 mx-auto" />
              <div className="text-xs font-bold text-slate-300">
                Nenhuma obra ou evolução em andamento
              </div>
              <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                Construa um novo edifício no mapa ou clique em um imóvel existente e aperte{' '}
                <b className="text-emerald-300">Evoluir</b> para acompanhar todas as 4 etapas aqui.
              </p>
            </div>
          ) : (
            activeWorks.map(({ b, def, status }) => {
              const sprite =
                def.levelSprites?.[Math.min(def.levelSprites.length - 1, status.targetLevel - 1)] ??
                def.spritePath;
              const barColor =
                status.stage === 1
                  ? 'from-amber-500 to-yellow-400'
                  : status.stage === 2
                  ? 'from-sky-500 to-cyan-400'
                  : 'from-emerald-500 to-teal-300';
              const stageBadge =
                status.stage === 1
                  ? 'text-amber-300 bg-amber-500/15 border-amber-400/35'
                  : status.stage === 2
                  ? 'text-sky-300 bg-sky-500/15 border-sky-400/35'
                  : 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35';

              return (
                <div
                  key={b.uid}
                  className="rounded-xl bg-[#0c1c38]/90 border border-sky-400/20 p-3 flex items-center gap-3"
                >
                  <div className="w-14 h-14 rounded-lg bg-[#071021] border border-sky-400/20 flex items-center justify-center p-1 shrink-0">
                    {sprite ? (
                      <img
                        src={`${sprite}?v=hd17`}
                        alt={def.name}
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <Building2 className="w-6 h-6 text-slate-500" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{def.name}</span>
                      <span className="text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                        {status.mode === 'new'
                          ? `Obra Nova • Nív. ${status.targetLevel}`
                          : `Nív. ${b.level} → Nív. ${status.targetLevel}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${stageBadge}`}>
                        {status.stageLabel}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                        {status.stageDescription}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-sky-400/20 relative">
                      <div
                        className={`h-full bg-gradient-to-r ${barColor} transition-all duration-300`}
                        style={{ width: `${Math.max(3, status.percent)}%` }}
                      />
                      <span className="absolute left-1/4 top-0 bottom-0 w-px bg-[#081326]/70" />
                      <span className="absolute left-[60%] top-0 bottom-0 w-px bg-[#081326]/70" />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-300">
                      <span className="flex items-center gap-1 font-mono">
                        {speed === 0 ? (
                          <>
                            <Pause className="w-3 h-3 text-amber-400" /> Pausado
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3 text-amber-400" />
                            {formatWorkRemaining(status.remainingMs / Math.max(1, speed))} restantes
                          </>
                        )}
                      </span>
                      <span className="font-bold text-white tabular-nums">{status.percent}%</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleLocate(b.x, b.y)}
                    data-testid={`locate-upgrade-${b.uid}`}
                    className="px-2.5 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 text-sky-200 text-[11px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    Localizar
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
