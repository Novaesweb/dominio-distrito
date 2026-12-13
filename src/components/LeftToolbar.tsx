import React, { useEffect, useState } from 'react';
import {
  Axe,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Grid3X3,
  Layers,
  MoreHorizontal,
  Mountain,
  MousePointer2,
  Radar,
  Redo2,
  RotateCw,
  Trees,
  Undo2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import {
  IconDemolishHammer,
  IconLayersEye,
  IconMapFold,
  IconMoveCross,
  IconTerrainShovel,
} from './GameHudIcons';

type RightSubMenu = 'layers' | 'terrain' | 'more' | null;

export const LeftToolbar: React.FC = () => {
  const toolMode = useGameStore((s) => s.toolMode);
  const showOccupancyOverlay = useGameStore((s) => s.showOccupancyOverlay);
  const showCoverageOverlay = useGameStore((s) => s.showCoverageOverlay);
  const showMinimap = useGameStore((s) => s.showMinimap);
  const showInfraCenter = useGameStore((s) => s.showBuildMenu && s.activeCategory === 'infrastructure');
  const showBuildMenu = useGameStore((s) => s.showBuildMenu);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const undoCount = useGameStore((s) => s.undoStack.length);
  const redoCount = useGameStore((s) => s.redoStack.length);

  const setToolMode = useGameStore((s) => s.setToolMode);
  const clearSelection = useGameStore((s) => s.clearSelection);
  const toggleMinimap = useGameStore((s) => s.toggleMinimap);
  const toggleOccupancyOverlay = useGameStore((s) => s.toggleOccupancyOverlay);
  const toggleCoverageOverlay = useGameStore((s) => s.toggleCoverageOverlay);
  const toggleUiHidden = useGameStore((s) => s.toggleUiHidden);
  const undoLastAction = useGameStore((s) => s.undoLastAction);
  const redoLastAction = useGameStore((s) => s.redoLastAction);

  const [collapsed, setCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [subMenu, setSubMenu] = useState<RightSubMenu>(null);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 768) {
        setCollapsed(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (uiHidden) return null;

  const isTerrainActive =
    toolMode === 'edit_terrain' || toolMode === 'plant_trees' || toolMode === 'clear_trees';
  const isLayersActive =
    showCoverageOverlay || showOccupancyOverlay || toolMode === 'district' || showInfraCenter;

  const toggleSub = (menu: Exclude<RightSubMenu, null>) => {
    setSubMenu((cur) => (cur === menu ? null : menu));
  };

  return (
    <aside
      data-testid="left-toolbar"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{
        top: 'calc(var(--topbar-h, 56px) + 10px)',
        right: 'max(10px, var(--safe-right, 0px))',
      }}
      className={`fixed z-25 items-start justify-end gap-2 pointer-events-none ${
        showBuildMenu ? 'hidden md:flex' : 'flex'
      }`}
    >
      {/* Submenus flutuantes à esquerda da barra direita */}
      {subMenu && !collapsed && (
        <div className="pointer-events-auto game-panel-gold hud-pop-in w-56 max-w-[calc(100vw-5.5rem)] rounded-2xl p-2.5 text-xs text-slate-100 space-y-1.5">
          {subMenu === 'layers' && (
            <>
              <div className="flex items-center justify-between border-b border-sky-400/20 pb-1.5 mb-1">
                <span className="font-black text-sky-200 flex items-center gap-1.5">
                  <IconLayersEye className="w-4 h-4" />
                  Camadas do Mapa
                </span>
                <button type="button" onClick={() => setSubMenu(null)} className="p-0.5 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                data-testid="tool-coverage"
                onClick={() => toggleCoverageOverlay()}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
                  showCoverageOverlay ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
                }`}
              >
                <Radar className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Cobertura de Serviços</span>
              </button>
              <button
                type="button"
                data-testid="tool-occupancy"
                onClick={() => toggleOccupancyOverlay()}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
                  showOccupancyOverlay ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
                }`}
              >
                <Grid3X3 className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Lotes Livres / Ocupados</span>
              </button>
              <button
                type="button"
                data-testid="tool-district"
                onClick={() => {
                  setToolMode(toolMode === 'district' ? 'select' : 'district');
                  setSubMenu(null);
                }}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
                  toolMode === 'district' ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
                }`}
              >
                <Layers className="w-4 h-4 text-purple-300 shrink-0" />
                <span>Pintar Distritos (D)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const state = useGameStore.getState();
                  state.setActiveCategory('infrastructure');
                  state.setShowBuildMenu(true);
                  setSubMenu(null);
                }}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
                  showInfraCenter ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
                }`}
              >
                <Zap className="w-4 h-4 text-yellow-300 shrink-0" />
                <span>Redes de Infraestrutura</span>
              </button>
            </>
          )}

          {subMenu === 'terrain' && (
            <>
              <div className="flex items-center justify-between border-b border-sky-400/20 pb-1.5 mb-1">
                <span className="font-black text-emerald-300 flex items-center gap-1.5">
                  <IconTerrainShovel className="w-4 h-4" />
                  Edição de Terreno
                </span>
                <button type="button" onClick={() => setSubMenu(null)} className="p-0.5 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                data-testid="tool-edit-terrain"
                onClick={() => {
                  setToolMode(toolMode === 'edit_terrain' ? 'select' : 'edit_terrain');
                  setSubMenu(null);
                }}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
                  toolMode === 'edit_terrain' ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
                }`}
              >
                <Mountain className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Modelar Terreno</span>
              </button>
              <button
                type="button"
                data-testid="tool-plant-trees"
                onClick={() => {
                  setToolMode(toolMode === 'plant_trees' ? 'select' : 'plant_trees');
                  setSubMenu(null);
                }}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
                  toolMode === 'plant_trees' ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
                }`}
              >
                <Trees className="w-4 h-4 text-lime-300 shrink-0" />
                <span>Plantar Árvores</span>
              </button>
              <button
                type="button"
                data-testid="tool-clear-trees"
                onClick={() => {
                  setToolMode(toolMode === 'clear_trees' ? 'select' : 'clear_trees');
                  setSubMenu(null);
                }}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
                  toolMode === 'clear_trees' ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
                }`}
              >
                <Axe className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Limpar Árvores</span>
              </button>
            </>
          )}

          {subMenu === 'more' && (
            <>
              <div className="flex items-center justify-between border-b border-sky-400/20 pb-1.5 mb-1">
                <span className="font-black text-amber-200">Mais Ferramentas</span>
                <button type="button" onClick={() => setSubMenu(null)} className="p-0.5 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                data-testid="tool-select"
                onClick={() => {
                  clearSelection();
                  setSubMenu(null);
                }}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
                  toolMode === 'select' ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
                }`}
              >
                <MousePointer2 className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Selecionar (ESC)</span>
              </button>
              <button
                type="button"
                data-testid="tool-rotate"
                onClick={() => {
                  setToolMode(toolMode === 'rotate' ? 'select' : 'rotate');
                  setSubMenu(null);
                }}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
                  toolMode === 'rotate' ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
                }`}
              >
                <RotateCw className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Girar Prédio (R)</span>
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="tool-undo"
                  disabled={undoCount === 0}
                  onClick={() => undoLastAction()}
                  className="game-btn-3d disabled:opacity-35 py-2 px-2 rounded-xl font-bold flex items-center justify-center gap-1 min-h-[40px] cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5 text-sky-300" />
                  <span>Desfazer</span>
                </button>
                <button
                  type="button"
                  data-testid="tool-redo"
                  disabled={redoCount === 0}
                  onClick={() => redoLastAction()}
                  className="game-btn-3d disabled:opacity-35 py-2 px-2 rounded-xl font-bold flex items-center justify-center gap-1 min-h-[40px] cursor-pointer"
                >
                  <Redo2 className="w-3.5 h-3.5 text-sky-300" />
                  <span>Refazer</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSubMenu(null);
                  toggleUiHidden();
                }}
                className="w-full game-btn-3d px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold text-teal-200 min-h-[40px] cursor-pointer"
              >
                <EyeOff className="w-4 h-4 shrink-0" />
                <span>Visualização Limpa (H)</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Barra Vertical Direita de Ferramentas do Mapa */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5">
        {collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            data-testid="btn-expand-tools"
            title="Abrir Ferramentas do Mapa (Mapa, Camadas, Terreno, Mover, Demolir)"
            className={`relative game-btn-3d w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer ${
              toolMode === 'demolish'
                ? 'game-btn-danger'
                : toolMode !== 'select'
                ? 'game-btn-active'
                : ''
            }`}
          >
            <Wrench className="w-5 h-5 text-amber-300" />
            <ChevronLeft className="w-3 h-3 text-sky-300 absolute -left-1 bottom-0.5 bg-[#081326] rounded-full" />
          </button>
        ) : (
          <div className="game-panel rounded-2xl p-1.5 flex flex-col gap-1.5 hud-pop-in max-h-[calc(100dvh-var(--topbar-h,56px)-var(--dock-h,0px)-70px)] overflow-y-auto no-scrollbar">
            {/* 1. Mapa / Minimapa */}
            <button
              type="button"
              onClick={toggleMinimap}
              data-testid="tool-minimap"
              title="Abrir ou fechar Minimapa"
              className={`w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[44px] ${
                showMinimap ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <IconMapFold className="w-5 h-5 sm:w-6 sm:h-6" />
              <span className="text-[9px] font-extrabold text-slate-100 leading-none">Mapa</span>
            </button>

            <button type="button" data-testid="tool-expansion" title="Expansão territorial"
              onClick={() => setToolMode(toolMode === 'expansion' ? 'select' : 'expansion')}
              className={`w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[44px] ${toolMode === 'expansion' ? 'game-btn-active' : 'game-btn-3d'}`}>
              <Grid3X3 className="w-5 h-5 text-amber-300" />
              <span className="text-[9px] font-extrabold text-slate-100 leading-none">Expansão</span>
            </button>

            {/* 2. Camadas */}
            <button
              type="button"
              onClick={() => toggleSub('layers')}
              data-testid="tool-layers-menu"
              title="Camadas de visualização (Cobertura, Lotes, Distritos, Redes)"
              className={`w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[44px] ${
                subMenu === 'layers' || isLayersActive ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <IconLayersEye className="w-5 h-5 sm:w-6 sm:h-6" />
              <span className="text-[9px] font-extrabold text-slate-100 leading-none">Camadas</span>
            </button>

            {/* 3. Edição de Terreno */}
            <button
              type="button"
              onClick={() => toggleSub('terrain')}
              data-testid="tool-terrain-menu"
              title="Edição de terreno, plantar e limpar árvores"
              className={`w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[44px] ${
                subMenu === 'terrain' || isTerrainActive ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <IconTerrainShovel className="w-5 h-5 sm:w-6 sm:h-6" />
              <span className="text-[9px] font-extrabold text-slate-100 leading-none">Terreno</span>
            </button>

            {/* 4. Mover */}
            <button
              type="button"
              onClick={() => {
                setSubMenu(null);
                setToolMode(toolMode === 'move' ? 'select' : 'move');
              }}
              data-testid="tool-move"
              title="Mover construções para outro lote livre (M)"
              className={`w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[44px] ${
                toolMode === 'move' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <IconMoveCross className="w-5 h-5 sm:w-6 sm:h-6" />
              <span className="text-[9px] font-extrabold text-slate-100 leading-none">Mover</span>
            </button>

            {/* 5. Demolir */}
            <button
              type="button"
              onClick={() => {
                setSubMenu(null);
                setToolMode(toolMode === 'demolish' ? 'select' : 'demolish');
              }}
              data-testid="tool-demolish"
              title="Demolir ruas, obras ou árvores (B)"
              className={`w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[44px] ${
                toolMode === 'demolish' ? 'game-btn-danger' : 'game-btn-3d'
              }`}
            >
              <IconDemolishHammer className="w-5 h-5 sm:w-6 sm:h-6" />
              <span className="text-[9px] font-extrabold text-slate-100 leading-none">Demolir</span>
            </button>

            {/* 6. Mais ferramentas (Girar, Selecionar, Desfazer, Refazer, Modo Limpo) */}
            <button
              type="button"
              onClick={() => toggleSub('more')}
              data-testid="tool-more-menu"
              title="Selecionar, Girar (R), Desfazer/Refazer e Modo Limpo (H)"
              className={`w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[40px] ${
                subMenu === 'more' || toolMode === 'rotate' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <MoreHorizontal className="w-5 h-5 text-amber-300" />
              <span className="text-[9px] font-extrabold text-slate-200 leading-none">Mais</span>
            </button>

            {/* Recolher barra direita */}
            <button
              type="button"
              onClick={() => {
                setSubMenu(null);
                setCollapsed(true);
              }}
              title="Recolher ferramentas"
              className="game-pill w-12 sm:w-14 py-1 rounded-xl flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
