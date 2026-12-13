import React, { useMemo } from 'react';
import { CheckCircle2, Compass, Lock, Map, Trees, Unlock, Waves, X } from 'lucide-react';
import { formatUrbanCredits } from '../data/economyCatalog';
import {
  analyzeSectorCharacteristics,
  getExpansionSectors,
} from '../engine/territorialExpansion';
import { useGameStore } from '../store/useGameStore';

export const ExpansionPanel: React.FC = () => {
  const uiHidden = useGameStore((s) => s.uiHidden);
  const toolMode = useGameStore((s) => s.toolMode);
  const selectedLockedSectorId = useGameStore((s) => s.selectedLockedSectorId);
  const unlockedSectorIds = useGameStore((s) => s.unlockedSectorIds);
  const tiles = useGameStore((s) => s.tiles);
  const mapSize = useGameStore((s) => s.mapSize);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const cityLevel = useGameStore((s) => s.cityLevel);
  const money = useGameStore((s) => s.economy.money);

  const selectLockedSector = useGameStore((s) => s.selectLockedSector);
  const unlockSector = useGameStore((s) => s.unlockSector);
  const unlockAllSectors = useGameStore((s) => s.unlockAllSectors);
  const sectors = useMemo(() => getExpansionSectors(mapSize), [mapSize]);

  const info = useMemo(() => {
    if (!selectedLockedSectorId) return null;
    const sec = sectors.find((s) => s.id === selectedLockedSectorId);
    if (!sec) return null;
    return analyzeSectorCharacteristics(sec, tiles, mapSize, unlockedSectorIds);
  }, [selectedLockedSectorId, tiles, mapSize, unlockedSectorIds, sectors]);

  if (uiHidden || toolMode !== 'expansion') return null;
  if (!info) {
    return (
      <aside data-testid="expansion-overview" className="fixed right-3 top-[calc(var(--topbar-h,56px)+8px)] z-26 w-72 max-w-[calc(100vw-4rem)] rounded-2xl bg-[#081326]/96 border border-amber-400/45 shadow-2xl p-4 text-slate-100 space-y-2">
        <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
          <Map className="w-4 h-4" /> Expansão territorial
        </div>
        <div className="text-base font-extrabold">{unlockedSectorIds.length} de {sectors.length} regiões liberadas</div>
        <p className="text-xs text-slate-300">Selecione um terreno dourado no mapa para abrir a oferta de expansão{sandboxMode ? ' gratuita.' : ' e o preço de compra.'}</p>
      </aside>
    );
  }

  const { sector } = info;
  const alreadyUnlocked = unlockedSectorIds.includes(sector.id);

  return (
    <aside
      data-testid="expansion-panel"
      className="fixed right-3 top-[calc(var(--topbar-h,56px)+8px)] z-26 w-80 max-w-[calc(100vw-4rem)] rounded-2xl bg-[#081326]/96 border border-amber-400/45 shadow-2xl backdrop-blur-md p-4 text-slate-100 space-y-3"
    >
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-sky-400/15">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/45 flex items-center justify-center text-amber-300 shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-amber-300">
              Expansão Territorial
            </div>
            <h2 className="text-sm font-extrabold text-white leading-tight">{sector.name}</h2>
          </div>
        </div>
        <button
          type="button"
          onClick={() => selectLockedSector(null)}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          title="Fechar painel de expansão"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">
        Esta região faz parte do mesmo mapa contínuo da sua cidade. Ao desbloquear, você pode expandir estradas, bairros e construções diretamente para cá preservando todo o progresso.
      </p>

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2.5">
          <div className="text-[9px] text-slate-400 flex items-center gap-1">
            <Map className="w-3 h-3 text-sky-400" /> Tamanho
          </div>
          <div className="text-sm font-extrabold text-white mt-0.5">
            {sector.width}×{sector.height}
          </div>
          <div className="text-[10px] text-slate-400">{info.totalTiles} terrenos</div>
        </div>

        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2.5">
          <div className="text-[9px] text-slate-400 flex items-center gap-1">
            <Compass className="w-3 h-3 text-emerald-400" /> Área construtível
          </div>
          <div className="text-sm font-extrabold text-emerald-300 mt-0.5">
            {info.buildableTiles} lotes
          </div>
          <div className="text-[10px] text-slate-400">Livres para obra</div>
        </div>

        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2.5">
          <div className="text-[9px] text-slate-400 flex items-center gap-1">
            <Waves className="w-3 h-3 text-cyan-400" /> Rios / Água
          </div>
          <div className="text-xs font-bold text-white mt-0.5">
            {info.hasRiverOrWater ? `Sim (${info.waterTiles} lotes)` : 'Sem água'}
          </div>
        </div>

        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2.5">
          <div className="text-[9px] text-slate-400 flex items-center gap-1">
            <Trees className="w-3 h-3 text-lime-400" /> Vegetação
          </div>
          <div className="text-xs font-bold text-white mt-0.5">{info.vegetationLabel}</div>
        </div>
      </div>

      <div className="rounded-xl bg-[#0c1c38]/90 border border-sky-400/20 p-2.5 space-y-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
          Características do terreno
        </div>
        <p className="text-xs text-slate-200">{info.terrainSummary}</p>
      </div>

      <div className="rounded-xl bg-emerald-950/45 border border-emerald-400/35 px-3 py-2 space-y-1 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-emerald-200 font-semibold">Categoria</span>
          <span className="font-bold text-white">{sector.tierLabel}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-emerald-200 font-semibold">Nível necessário</span>
          <span
            className={`font-extrabold ${
              sandboxMode || cityLevel >= sector.futureRequirements.minLevel
                ? 'text-emerald-300'
                : 'text-rose-300'
            }`}
          >
            {sandboxMode ? `Nv. ${sector.futureRequirements.minLevel} (Livre)` : `Nível ${sector.futureRequirements.minLevel}`}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-emerald-200 font-semibold">Custo de expansão</span>
          <span
            className={`font-extrabold ${
              sandboxMode || money >= sector.futureRequirements.moneyCost
                ? 'text-emerald-300'
                : 'text-rose-300'
            }`}
          >
            {sandboxMode
              ? `Gratuito (Ref. ${formatUrbanCredits(sector.futureRequirements.moneyCost)})`
              : formatUrbanCredits(sector.futureRequirements.moneyCost)}
          </span>
        </div>
      </div>

      {alreadyUnlocked ? (
        <div className="w-full py-2.5 px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> Região já desbloqueada
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => unlockSector(sector.id)}
            disabled={
              !sandboxMode &&
              (cityLevel < sector.futureRequirements.minLevel ||
                money < sector.futureRequirements.moneyCost)
            }
            data-testid="btn-unlock-sector"
            className="w-full py-2.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#081326] text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg cursor-pointer transition"
          >
            <Unlock className="w-4 h-4" />
            {!sandboxMode && cityLevel < sector.futureRequirements.minLevel
              ? `Bloqueado — Requer Nível ${sector.futureRequirements.minLevel}`
              : !sandboxMode && money < sector.futureRequirements.moneyCost
              ? `Saldo insuficiente (${formatUrbanCredits(sector.futureRequirements.moneyCost)})`
              : sandboxMode ? `Liberar ${sector.name} grátis` : `Comprar ${sector.name}`}
          </button>
          {sandboxMode && (
            <button
              type="button"
              onClick={() => unlockAllSectors()}
              data-testid="btn-unlock-all-sectors"
              className="w-full py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Unlock className="w-3.5 h-3.5" />
              Liberar Todo o Mapa (Todos os Setores)
            </button>
          )}
        </div>
      )}
    </aside>
  );
};
