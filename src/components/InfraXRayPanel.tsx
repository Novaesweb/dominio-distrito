import React, { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Droplets,
  Hammer,
  Radar,
  Recycle,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import type { InfrastructureSubcategory } from '../types/game';

interface UtilityRowSpec {
  id: 'power' | 'water' | 'sewage' | 'waste';
  label: string;
  unit: string;
  subcat: InfrastructureSubcategory;
  producerIds: string[];
  accentText: string;
  barColor: string;
  Icon: typeof Zap;
}

const ROWS: UtilityRowSpec[] = [
  {
    id: 'power',
    label: 'Energia Elétrica',
    unit: 'MW',
    subcat: 'energy',
    producerIds: ['infra_power', 'infra_solar', 'infra_wind', 'infra_substation'],
    accentText: 'text-amber-300',
    barColor: 'from-amber-400 to-yellow-300',
    Icon: Zap,
  },
  {
    id: 'water',
    label: 'Abastecimento de Água',
    unit: 'm³',
    subcat: 'water',
    producerIds: ['infra_water'],
    accentText: 'text-cyan-300',
    barColor: 'from-cyan-400 to-sky-300',
    Icon: Droplets,
  },
  {
    id: 'sewage',
    label: 'Tratamento de Esgoto',
    unit: 'm³',
    subcat: 'sewage',
    producerIds: ['infra_sanitation', 'infra_landfill'],
    accentText: 'text-emerald-300',
    barColor: 'from-emerald-400 to-teal-300',
    Icon: Waves,
  },
  {
    id: 'waste',
    label: 'Coleta & Reciclagem',
    unit: 't',
    subcat: 'waste',
    producerIds: ['infra_waste_company', 'infra_recycling', 'infra_ecoponto', 'infra_landfill'],
    accentText: 'text-lime-300',
    barColor: 'from-lime-400 to-emerald-300',
    Icon: Recycle,
  },
];

export const InfraXRayPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const infraSim = useGameStore((s) => s.infraSim);
  const buildings = useGameStore((s) => s.buildings);
  const showCoverageOverlay = useGameStore((s) => s.showCoverageOverlay);
  const toggleCoverageOverlay = useGameStore((s) => s.toggleCoverageOverlay);

  useEffect(() => {
    const onToggle = () => setOpen((v) => !v);
    const onOpen = () => setOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('dd:toggle-xray', onToggle);
    window.addEventListener('dd:open-xray', onOpen);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('dd:toggle-xray', onToggle);
      window.removeEventListener('dd:open-xray', onOpen);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!open || uiHidden) return null;

  const buildingList = Object.values(buildings);

  const handleOpenBuildSubcat = (subcat: InfrastructureSubcategory) => {
    const st = useGameStore.getState();
    st.setActiveCategory('infrastructure');
    st.setActiveInfraSubcategory(subcat);
    st.setShowBuildMenu(true);
    setOpen(false);
  };

  const handleFocusUpgradeable = (producerIds: string[]) => {
    const target = buildingList
      .filter((b) => producerIds.includes(b.defId) && b.level < 5)
      .sort((a, b) => a.level - b.level)[0];
    if (!target) return;
    const st = useGameStore.getState();
    st.selectTile(target.x, target.y);
    st.requestCameraFocus(target.x, target.y);
    setOpen(false);
  };

  return (
    <div
      data-testid="infra-xray-panel"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/70 backdrop-blur-sm"
    >
      <div className="game-panel-gold hud-pop-in w-full max-w-2xl max-h-[88dvh] rounded-2xl overflow-hidden flex flex-col text-slate-100">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-amber-400/20 bg-[#0b1a33]/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl game-btn-gold flex items-center justify-center shrink-0">
              <Radar className="w-5 h-5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white leading-tight">
                Raio-X Urbano — Infraestrutura Tática
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Evolua suas usinas (Nível 1→5) para multiplicar capacidade ou construa com raio visual no mapa.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fechar Raio-X Urbano"
            className="game-btn-3d w-9 h-9 rounded-xl flex items-center justify-center text-slate-200 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Conteúdo */}
        <div className="p-3.5 sm:p-4 space-y-2.5 overflow-y-auto custom-scroll">
          {ROWS.map((row) => {
            const summary = infraSim[row.id];
            const produced = Math.round(summary.produced);
            const consumed = Math.round(summary.consumed);
            const pct = produced > 0 ? Math.min(100, Math.round((consumed / produced) * 100)) : consumed > 0 ? 100 : 0;
            const deficit = summary.overloaded || consumed > produced || summary.unsuppliedBuildings > 0;
            const nearLimit = !deficit && pct >= 82;
            const upgradeable = buildingList.find((b) => row.producerIds.includes(b.defId) && b.level < 5);
            const Icon = row.Icon;

            return (
              <div
                key={row.id}
                className={`rounded-2xl p-3 border transition ${
                  deficit
                    ? 'bg-rose-950/35 border-rose-400/45'
                    : nearLimit
                    ? 'bg-amber-950/30 border-amber-400/40'
                    : 'bg-[#08152b]/90 border-sky-400/20'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${row.accentText}`} />
                    <span className="text-xs sm:text-sm font-black text-white">{row.label}</span>
                    <span
                      className={`text-[9.5px] font-black uppercase px-2 py-0.5 rounded-full ${
                        deficit
                          ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                          : nearLimit
                          ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                      }`}
                    >
                      {deficit ? 'Déficit' : nearLimit ? 'No limite' : 'Estável'}
                    </span>
                  </div>
                  <div className="text-xs font-extrabold tabular-nums text-slate-200">
                    Uso <span className={deficit ? 'text-rose-300' : 'text-white'}>{consumed}</span> / {produced} {row.unit}
                  </div>
                </div>

                <div className="w-full h-2.5 rounded-full bg-slate-900/90 overflow-hidden mb-2.5 border border-slate-700/50">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r transition-all ${
                      deficit ? 'from-rose-500 to-orange-400' : row.barColor
                    }`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">
                    {summary.unsuppliedBuildings > 0
                      ? `${summary.unsuppliedBuildings} construção(ões) sem cobertura — aproxime ou evolua a estação.`
                      : `Atendendo ${summary.suppliedBuildings} construção(ões) • Sobra: ${Math.max(0, produced - consumed)} ${row.unit}`}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {upgradeable && (
                      <button
                        type="button"
                        onClick={() => handleFocusUpgradeable(row.producerIds)}
                        className="game-btn-gold px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        <span>Evoluir (Nv.{upgradeable.level}→{upgradeable.level + 1})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenBuildSubcat(row.subcat)}
                      className="game-btn-3d px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 text-slate-100 cursor-pointer"
                    >
                      <Hammer className="w-3.5 h-3.5 text-amber-300" />
                      <span>Construir</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Rodapé do Raio-X: ativar/desativar camada visual no mapa */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-sky-400/20">
            <span className="text-[11px] text-slate-300">
              Dica: ruas conduzem energia, água e esgoto automaticamente — basta posicionar ou evoluir a usina!
            </span>
            <button
              type="button"
              onClick={() => {
                toggleCoverageOverlay();
                setOpen(false);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                showCoverageOverlay ? 'game-btn-active text-white' : 'game-btn-3d text-emerald-200'
              }`}
            >
              <Radar className="w-4 h-4" />
              <span>{showCoverageOverlay ? 'Ocultar Raios no Mapa' : 'Ver Raios no Mapa'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
