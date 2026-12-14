import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, MapPin, Newspaper, Radio } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const DistritoNewsTicker: React.FC = () => {
  const newsFeed = useGameStore((s) => s.newsFeed);
  const activeDisasters = useGameStore((s) => s.activeDisasters);
  const pendingDisasters = useGameStore((s) => s.pendingDisasters);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const showBuildMenu = useGameStore((s) => s.showBuildMenu);
  const toggleNewspaperModal = useGameStore((s) => s.toggleNewspaperModal);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);

  const [tickerState, setTickerState] = useState<{ headId: string; step: number }>({
    headId: '',
    step: 0,
  });
  const [minimized, setMinimized] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const latestHeadlines = newsFeed.slice(0, 6);
  const latestId = latestHeadlines[0]?.id ?? '';
  const index = tickerState.headId === latestId ? tickerState.step : 0;

  useEffect(() => {
    if (latestHeadlines.length <= 1 || minimized) return;
    const timer = window.setInterval(() => {
      setTickerState((prev) => ({
        headId: latestId,
        step:
          prev.headId === latestId
            ? (prev.step + 1) % latestHeadlines.length
            : 1 % latestHeadlines.length,
      }));
    }, 10000);
    return () => window.clearInterval(timer);
  }, [latestHeadlines.length, latestId, minimized]);

  // Atualiza contagem regressiva ao vivo quando houver alerta de radar de meteoro
  useEffect(() => {
    if (pendingDisasters.length === 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [pendingDisasters.length]);

  if (uiHidden || latestHeadlines.length === 0) return null;

  const incomingMeteor = pendingDisasters[0] ?? null;
  const meteorSecondsLeft = incomingMeteor
    ? Math.max(0, Math.ceil((incomingMeteor.impactAt - nowMs) / 1000))
    : 0;

  const hasEmergency = Boolean(incomingMeteor) || activeDisasters.length > 0;
  const current = latestHeadlines[index % latestHeadlines.length] ?? latestHeadlines[0];
  const focusCoords = incomingMeteor
    ? { x: incomingMeteor.x, y: incomingMeteor.y }
    : current.coords;

  const badgeLabel = incomingMeteor
    ? `RADAR ${meteorSecondsLeft}s`
    : activeDisasters.length > 0
      ? 'PLANTÃO'
      : 'DISTRITO NEWS';

  const displayHeadline = incomingMeteor
    ? `☄️ ALERTA: Meteoro em rota de colisão com ${incomingMeteor.districtName} (${incomingMeteor.targetLabel}) — impacto em ${meteorSecondsLeft}s!`
    : current.headline;

  if (minimized && !hasEmergency) {
    return (
      <div
        className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-auto ${showBuildMenu ? 'hidden md:flex' : 'flex'}`}
        style={{ bottom: 'calc(var(--dock-h, 0px) + var(--safe-bottom, 0px) + 8px)' }}
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold shadow-lg border backdrop-blur-md transition cursor-pointer ${
            hasEmergency
              ? 'bg-red-950/90 border-red-400/50 text-red-100 animate-pulse'
              : 'bg-slate-950/85 border-slate-600/50 text-slate-200 hover:border-amber-400/50'
          }`}
          title="Expandir Distrito News"
        >
          <Radio size={12} className={hasEmergency ? 'text-red-400' : 'text-amber-400'} />
          <span>{badgeLabel}</span>
          <ChevronUp size={12} />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-auto w-[min(92vw,560px)] ${
        showBuildMenu ? 'hidden lg:flex' : 'flex'
      }`}
      style={{ bottom: 'calc(var(--dock-h, 0px) + var(--safe-bottom, 0px) + 10px)' }}
    >
      <div
        className={`w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 shadow-xl border backdrop-blur-md transition ${
          hasEmergency
            ? 'bg-slate-950/92 border-red-500/60 shadow-red-950/40'
            : 'bg-slate-950/85 border-slate-700/70'
        }`}
      >
        <button
          type="button"
          onClick={toggleNewspaperModal}
          className={`shrink-0 flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-black tracking-wider uppercase cursor-pointer transition ${
            hasEmergency
              ? 'bg-red-600 text-white animate-pulse hover:bg-red-500'
              : 'bg-amber-500/20 text-amber-300 border border-amber-400/30 hover:bg-amber-500/30'
          }`}
          title="Abrir Jornal Diário dos Distritos"
        >
          {hasEmergency ? <Radio size={11} /> : <Newspaper size={11} />}
          <span>{badgeLabel}</span>
        </button>

        <button
          type="button"
          onClick={toggleNewspaperModal}
          className="min-w-0 flex-1 text-left cursor-pointer group"
          title="Ler edição completa no Jornal Diário dos Distritos"
        >
          <div className="truncate text-[12px] font-semibold text-slate-100 group-hover:text-amber-200 transition">
            {displayHeadline}
          </div>
        </button>

        {focusCoords && (
          <button
            type="button"
            onClick={() => requestCameraFocus(focusCoords.x, focusCoords.y)}
            className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-[10px] font-bold cursor-pointer transition"
            title="Ir para o local da notícia no mapa"
          >
            <MapPin size={11} />
            <span>Ir</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setMinimized(true)}
          className="shrink-0 p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-white/10 cursor-pointer transition"
          title="Recolher barra de notícias"
          aria-label="Recolher barra de notícias"
        >
          <ChevronDown size={13} />
        </button>
      </div>
    </div>
  );
};
