import React, { useMemo } from 'react';
import {
  Award,
  Axe,
  BarChart3,
  Building2,
  CheckCircle2,
  Coins,
  Droplets,
  Eye,
  Flame,
  Grid3X3,
  Hammer,
  History,
  Landmark,
  Layers,
  MapPin,
  MousePointer2,
  Mountain,
  Move,
  Newspaper,
  Redo2,
  RotateCw,
  Route,
  Smile,
  Sparkles,
  TrainTrack,
  Trash2,
  Trees,
  Undo2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { evaluateCityMissions } from '../engine/missions';
import { formatUrbanCredits } from '../data/economyCatalog';

export type HubMenuId = 'gestao' | 'ferramentas' | 'progressao' | null;

interface BottomHubPopoversProps {
  activeHub: HubMenuId;
  onClose: () => void;
  onOpenRoads: () => void;
  onOpenRailways: () => void;
}

export const BottomHubPopovers: React.FC<BottomHubPopoversProps> = ({
  activeHub,
  onClose,
  onOpenRoads,
  onOpenRailways,
}) => {
  const economy = useGameStore((s) => s.economy);
  const cityLevel = useGameStore((s) => s.cityLevel);
  const cityXp = useGameStore((s) => s.cityXp);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const survival = useGameStore((s) => s.cityMode === 'survival');
  const reports = useGameStore((s) => (survival ? s.infraSim.reports : undefined));
  const buildings = useGameStore((s) => s.buildings);
  const claimedMissionIds = useGameStore((s) => s.claimedMissionIds);
  const claimedPopulationMilestones = useGameStore((s) => s.claimedPopulationMilestones);
  const claimMissionReward = useGameStore((s) => s.claimMissionReward);

  const toolMode = useGameStore((s) => s.toolMode);
  const setToolMode = useGameStore((s) => s.setToolMode);
  const clearSelection = useGameStore((s) => s.clearSelection);
  const showCoverageOverlay = useGameStore((s) => s.showCoverageOverlay);
  const toggleCoverageOverlay = useGameStore((s) => s.toggleCoverageOverlay);
  const showOccupancyOverlay = useGameStore((s) => s.showOccupancyOverlay);
  const toggleOccupancyOverlay = useGameStore((s) => s.toggleOccupancyOverlay);
  const undoCount = useGameStore((s) => s.undoStack.length);
  const redoCount = useGameStore((s) => s.redoStack.length);
  const undoLastAction = useGameStore((s) => s.undoLastAction);
  const redoLastAction = useGameStore((s) => s.redoLastAction);

  const openCityHall = useGameStore((s) => s.openCityHall);
  const toggleEconomyLedgerModal = useGameStore((s) => s.toggleEconomyLedgerModal);
  const toggleCityPanel = useGameStore((s) => s.toggleCityPanel);
  const toggleConstructionCenter = useGameStore((s) => s.toggleConstructionCenter);
  const toggleNewspaperModal = useGameStore((s) => s.toggleNewspaperModal);
  const toggleHistoryModal = useGameStore((s) => s.toggleHistoryModal);

  const missions = useMemo(
    () => evaluateCityMissions(buildings, economy, claimedMissionIds, survival, reports),
    [buildings, economy, claimedMissionIds, survival, reports]
  );

  if (!activeHub) return null;

  const netIncome = economy.netPerTick;
  const powerOk = economy.powerProduced >= economy.powerConsumed;
  const waterOk = economy.waterProduced >= economy.waterConsumed;
  const xpForNext = Math.max(100, cityLevel * 250);
  const xpPercent = Math.min(100, Math.round((cityXp % xpForNext) / xpForNext * 100));
  const readyMissions = missions.filter((m) => m.completed && !m.claimed);
  const activeMissions = missions.filter((m) => !m.claimed).slice(0, 4);

  return (
    <div
      data-testid={`hub-popover-${activeHub}`}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="pointer-events-auto game-panel-gold hud-sheet-up w-full max-w-3xl rounded-2xl overflow-hidden text-slate-100"
    >
      {/* ===== GESTÃO ===== */}
      {activeHub === 'gestao' && (
        <div className="p-3 sm:p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-amber-400/20 pb-2">
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-amber-300" />
              <span className="text-xs sm:text-sm font-black text-amber-200 tracking-wide">
                Gestão Municipal & Estatísticas
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Gestão"
              className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Resumo real ao vivo — clique para abrir o Raio-X Urbano ou Decretos */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-bold text-slate-300">Infraestrutura & Governança</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.dispatchEvent(new CustomEvent('dd:open-governance', { detail: { tab: 'decrees' } }));
                }}
                className="game-btn-3d px-2.5 py-1 rounded-lg text-[10px] font-black text-amber-200 flex items-center gap-1 cursor-pointer"
              >
                <Landmark className="w-3 h-3" /> Decretos
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.dispatchEvent(new CustomEvent('dd:open-xray'));
                }}
                className="game-btn-gold px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer"
              >
                <Zap className="w-3 h-3" /> Raio-X Urbano
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-[10px]">
            <div className="rounded-xl bg-[#071326]/90 border border-sky-400/20 px-2 py-1.5">
              <div className="text-slate-400 flex items-center gap-1"><Users className="w-3 h-3 text-sky-300" /> Pop.</div>
              <div className="font-black text-white text-xs tabular-nums">{economy.population.toLocaleString('pt-BR')}</div>
            </div>
            <div className="rounded-xl bg-[#071326]/90 border border-sky-400/20 px-2 py-1.5">
              <div className="text-slate-400 flex items-center gap-1"><Coins className="w-3 h-3 text-amber-300" /> Saldo/dia</div>
              <div className={`font-black text-xs tabular-nums ${netIncome >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                {netIncome >= 0 ? '+' : ''}{formatUrbanCredits(netIncome)}
              </div>
            </div>
            <div className="rounded-xl bg-[#071326]/90 border border-sky-400/20 px-2 py-1.5">
              <div className="text-slate-400 flex items-center gap-1"><Smile className="w-3 h-3 text-emerald-300" /> Felic.</div>
              <div className="font-black text-white text-xs tabular-nums">{Math.round(economy.happiness)}%</div>
            </div>
            <div className="rounded-xl bg-[#071326]/90 border border-sky-400/20 px-2 py-1.5">
              <div className="text-slate-400 flex items-center gap-1"><Zap className="w-3 h-3 text-yellow-300" /> Energia</div>
              <div className={`font-black text-xs tabular-nums ${powerOk ? 'text-emerald-300' : 'text-rose-300'}`}>
                {economy.powerProduced}/{economy.powerConsumed}
              </div>
            </div>
            <div className="rounded-xl bg-[#071326]/90 border border-sky-400/20 px-2 py-1.5">
              <div className="text-slate-400 flex items-center gap-1"><Droplets className="w-3 h-3 text-cyan-300" /> Água</div>
              <div className={`font-black text-xs tabular-nums ${waterOk ? 'text-emerald-300' : 'text-rose-300'}`}>
                {economy.waterProduced}/{economy.waterConsumed}
              </div>
            </div>
            <div className="rounded-xl bg-[#071326]/90 border border-sky-400/20 px-2 py-1.5">
              <div className="text-slate-400 flex items-center gap-1"><Building2 className="w-3 h-3 text-indigo-300" /> Empregos</div>
              <div className="font-black text-white text-xs tabular-nums">{economy.jobs.toLocaleString('pt-BR')}</div>
            </div>
          </div>

          {/* Atalhos reais dos sistemas administrativos */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => { openCityHall('departments'); onClose(); }}
              className="game-btn-3d px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left cursor-pointer min-h-[48px]"
            >
              <Landmark className="w-5 h-5 text-amber-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate">Prefeitura & Secretarias</div>
                <div className="text-[10px] text-slate-300 truncate">Impostos, aprovação e verbas</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => { toggleEconomyLedgerModal(); onClose(); }}
              className="game-btn-3d px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left cursor-pointer min-h-[48px]"
            >
              <Coins className="w-5 h-5 text-emerald-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate">Economia & Finanças</div>
                <div className="text-[10px] text-slate-300 truncate">Receitas, despesas e empréstimos</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => { toggleCityPanel(); onClose(); }}
              className="game-btn-3d px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left cursor-pointer min-h-[48px]"
            >
              <BarChart3 className="w-5 h-5 text-sky-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate">Painel da Cidade</div>
                <div className="text-[10px] text-slate-300 truncate">Saúde, educação, lixo e segurança</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => { toggleConstructionCenter(); onClose(); }}
              className="game-btn-3d px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left cursor-pointer min-h-[48px]"
            >
              <Hammer className="w-5 h-5 text-orange-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate">Central de Obras</div>
                <div className="text-[10px] text-slate-300 truncate">Acompanhar construções ativas</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => { toggleNewspaperModal(); onClose(); }}
              className="game-btn-3d px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left cursor-pointer min-h-[48px]"
            >
              <Newspaper className="w-5 h-5 text-yellow-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate">Distrito News</div>
                <div className="text-[10px] text-slate-300 truncate">Jornal e acontecimentos reais</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => { toggleHistoryModal(); onClose(); }}
              className="game-btn-3d px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left cursor-pointer min-h-[48px]"
            >
              <History className="w-5 h-5 text-purple-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate">Histórico & Relatórios</div>
                <div className="text-[10px] text-slate-300 truncate">Evolução e gráficos da cidade</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* ===== FERRAMENTAS ===== */}
      {activeHub === 'ferramentas' && (
        <div className="p-3 sm:p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-amber-400/20 pb-2">
            <div className="flex items-center gap-2">
              <Hammer className="w-4 h-4 text-amber-300" />
              <span className="text-xs sm:text-sm font-black text-amber-200 tracking-wide">
                Ferramentas de Edição & Terreno
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={undoCount === 0}
                onClick={() => undoLastAction()}
                data-testid="tool-undo"
                className="game-btn-3d disabled:opacity-35 px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5 text-sky-300" /> Desfazer
              </button>
              <button
                type="button"
                disabled={redoCount === 0}
                onClick={() => redoLastAction()}
                data-testid="tool-redo"
                className="game-btn-3d disabled:opacity-35 px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5 text-sky-300" /> Refazer
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar Ferramentas"
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            <button
              type="button"
              onClick={() => { onOpenRoads(); }}
              className="game-btn-3d py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer"
            >
              <Route className="w-4 h-4 text-amber-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Ruas</span>
            </button>
            <button
              type="button"
              onClick={() => { onOpenRailways(); }}
              className="game-btn-3d py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer"
            >
              <TrainTrack className="w-4 h-4 text-orange-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Ferrovias</span>
            </button>
            <button
              type="button"
              data-testid="tool-move"
              onClick={() => { setToolMode(toolMode === 'move' ? 'select' : 'move'); onClose(); }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                toolMode === 'move' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <Move className="w-4 h-4 text-sky-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Mover</span>
            </button>
            <button
              type="button"
              data-testid="tool-rotate"
              onClick={() => { setToolMode(toolMode === 'rotate' ? 'select' : 'rotate'); onClose(); }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                toolMode === 'rotate' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <RotateCw className="w-4 h-4 text-amber-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Girar</span>
            </button>
            <button
              type="button"
              data-testid="tool-demolish"
              onClick={() => { setToolMode(toolMode === 'demolish' ? 'select' : 'demolish'); onClose(); }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                toolMode === 'demolish' ? 'game-btn-danger' : 'game-btn-3d'
              }`}
            >
              <Trash2 className="w-4 h-4 text-rose-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Demolir</span>
            </button>
            <button
              type="button"
              data-testid="tool-select"
              onClick={() => { clearSelection(); onClose(); }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                toolMode === 'select' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <MousePointer2 className="w-4 h-4 text-cyan-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Selecionar</span>
            </button>

            <button
              type="button"
              data-testid="tool-edit-terrain"
              onClick={() => { setToolMode(toolMode === 'edit_terrain' ? 'select' : 'edit_terrain'); onClose(); }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                toolMode === 'edit_terrain' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <Mountain className="w-4 h-4 text-emerald-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Terreno</span>
            </button>
            <button
              type="button"
              data-testid="tool-plant-trees"
              onClick={() => { setToolMode(toolMode === 'plant_trees' ? 'select' : 'plant_trees'); onClose(); }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                toolMode === 'plant_trees' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <Trees className="w-4 h-4 text-lime-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Plantar</span>
            </button>
            <button
              type="button"
              data-testid="tool-clear-trees"
              onClick={() => { setToolMode(toolMode === 'clear_trees' ? 'select' : 'clear_trees'); onClose(); }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                toolMode === 'clear_trees' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <Axe className="w-4 h-4 text-amber-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Limpar</span>
            </button>
            <button
              type="button"
              onClick={() => { setToolMode(toolMode === 'expansion' ? 'select' : 'expansion'); onClose(); }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                toolMode === 'expansion' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <MapPin className="w-4 h-4 text-amber-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Expandir</span>
            </button>
            <button
              type="button"
              data-testid="tool-district"
              onClick={() => { setToolMode(toolMode === 'district' ? 'select' : 'district'); onClose(); }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                toolMode === 'district' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <Layers className="w-4 h-4 text-purple-300" />
              <span className="text-[10px] font-extrabold text-slate-100">Distritos</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!showCoverageOverlay && !showOccupancyOverlay) toggleCoverageOverlay();
                else if (showCoverageOverlay) { toggleCoverageOverlay(); toggleOccupancyOverlay(); }
                else toggleOccupancyOverlay();
              }}
              className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 min-h-[54px] cursor-pointer ${
                showCoverageOverlay || showOccupancyOverlay ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              {showOccupancyOverlay ? (
                <Grid3X3 className="w-4 h-4 text-amber-300" />
              ) : (
                <Eye className="w-4 h-4 text-sky-300" />
              )}
              <span className="text-[10px] font-extrabold text-slate-100">
                {showCoverageOverlay ? 'Cobertura' : showOccupancyOverlay ? 'Lotes' : 'Camadas'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ===== PROGRESSÃO ===== */}
      {activeHub === 'progressao' && (
        <div className="p-3 sm:p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-amber-400/20 pb-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-300" />
              <span className="text-xs sm:text-sm font-black text-amber-200 tracking-wide">
                Progressão, Missões & Conquistas
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Progressão"
              className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Barra de nível & XP */}
          <div className="rounded-xl bg-[#071326]/90 border border-amber-400/25 p-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl game-btn-gold flex items-center justify-center text-slate-950 font-black text-sm">
                Nv.{cityLevel}
              </div>
              <div>
                <div className="text-xs font-black text-white flex items-center gap-1.5">
                  <span>Nível {cityLevel}</span>
                  <span className="text-[10px] font-bold text-amber-300">• {claimedPopulationMilestones.length} marcos</span>
                </div>
                <div className="w-40 sm:w-56 h-2 rounded-full bg-slate-800 overflow-hidden mt-1">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 rounded-full transition-all"
                    style={{ width: `${xpPercent}%` }}
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.dispatchEvent(new CustomEvent('dd:open-governance', { detail: { tab: 'contracts' } }));
                }}
                className="game-btn-gold px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" /> Contratos
              </button>
              <button
                type="button"
                onClick={() => { openCityHall('overview'); onClose(); }}
                className="game-btn-3d px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Evolução
              </button>
              <button
                type="button"
                onClick={() => { toggleNewspaperModal(); onClose(); }}
                className="game-btn-3d px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 text-orange-300" /> Eventos
              </button>
            </div>
          </div>

          {/* Missões ativas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto custom-scroll">
            {activeMissions.length === 0 ? (
              <div className="col-span-full py-4 text-center text-xs text-emerald-300 font-bold">
                Todas as missões atuais concluídas! Continue expandindo sua metrópole.
              </div>
            ) : (
              activeMissions.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-2 border flex items-center justify-between gap-2 ${
                    m.completed
                      ? 'bg-emerald-950/40 border-emerald-400/50'
                      : 'bg-[#08152b]/85 border-sky-400/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black text-white truncate flex items-center gap-1">
                      {m.completed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      <span className="truncate">{m.title}</span>
                    </div>
                    <div className="text-[10px] text-slate-300 truncate">{m.description}</div>
                  </div>
                  {m.completed && !sandboxMode ? (
                    <button
                      type="button"
                      onClick={() => claimMissionReward(m.id)}
                      className="game-btn-gold px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 cursor-pointer"
                    >
                      Resgatar
                    </button>
                  ) : (
                    <span className="text-[10px] font-extrabold text-amber-300 shrink-0">
                      +{formatUrbanCredits(m.rewardMoney)}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
          {readyMissions.length > 0 && !sandboxMode && (
            <div className="text-[10px] text-emerald-300 font-bold text-right">
              {readyMissions.length} recompensa(s) pronta(s) para resgate!
            </div>
          )}
        </div>
      )}
    </div>
  );
};
