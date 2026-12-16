import React, { useEffect, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Grid3X3,
  Layers,
  MapPin,
  Radar,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { IconLayersEye, IconMapFold } from './GameHudIcons';

export const LeftToolbar: React.FC = () => {
  const toolMode = useGameStore((s) => s.toolMode);
  const showOccupancyOverlay = useGameStore((s) => s.showOccupancyOverlay);
  const showCoverageOverlay = useGameStore((s) => s.showCoverageOverlay);
  const showMinimap = useGameStore((s) => s.showMinimap);
  const showBuildMenu = useGameStore((s) => s.showBuildMenu);
  const uiHidden = useGameStore((s) => s.uiHidden);

  const setToolMode = useGameStore((s) => s.setToolMode);
  const toggleMinimap = useGameStore((s) => s.toggleMinimap);
  const toggleOccupancyOverlay = useGameStore((s) => s.toggleOccupancyOverlay);
  const toggleCoverageOverlay = useGameStore((s) => s.toggleCoverageOverlay);
  const toggleUiHidden = useGameStore((s) => s.toggleUiHidden);

  const [collapsed, setCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [layersOpen, setLayersOpen] = useState<boolean>(false);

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

  const isLayersActive =
    showCoverageOverlay || showOccupancyOverlay || toolMode === 'district';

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
      {/* Popover de Camadas */}
      {layersOpen && !collapsed && (
        <div className="pointer-events-auto game-panel-gold hud-pop-in w-56 max-w-[calc(100vw-5.5rem)] rounded-2xl p-2.5 text-xs text-slate-100 space-y-1.5">
          <div className="flex items-center justify-between border-b border-sky-400/20 pb-1.5 mb-1">
            <span className="font-black text-sky-200 flex items-center gap-1.5">
              <IconLayersEye className="w-4 h-4" />
              Camadas do Mapa
            </span>
            <button
              type="button"
              onClick={() => setLayersOpen(false)}
              aria-label="Fechar Camadas"
              className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            data-testid="tool-xray"
            onClick={() => {
              setLayersOpen(false);
              window.dispatchEvent(new CustomEvent('dd:open-xray'));
            }}
            className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer game-btn-gold text-slate-950"
          >
            <Radar className="w-4 h-4 shrink-0" />
            <span>Raio-X Urbano</span>
          </button>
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
              setLayersOpen(false);
            }}
            className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-left font-bold min-h-[40px] cursor-pointer ${
              toolMode === 'district' ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
            }`}
          >
            <Layers className="w-4 h-4 text-purple-300 shrink-0" />
            <span>Pintar Distritos (D)</span>
          </button>
        </div>
      )}

      {/* Barra Vertical Direita Enxuta: apenas 4 controles rápidos */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5">
        {collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            data-testid="btn-expand-tools"
            title="Abrir controles rápidos (Mapa, Camadas, Expansão, Cinema)"
            className={`relative game-btn-3d w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer ${
              isLayersActive || toolMode === 'expansion' ? 'game-btn-active' : ''
            }`}
          >
            <IconLayersEye className="w-5 h-5" />
            <ChevronLeft className="w-3 h-3 text-sky-300 absolute -left-1 bottom-0.5 bg-[#081326] rounded-full" />
          </button>
        ) : (
          <div className="game-panel rounded-2xl p-1.5 flex flex-col gap-1.5 hud-pop-in">
            {/* 1. Mapa */}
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

            {/* 2. Camadas */}
            <button
              type="button"
              onClick={() => setLayersOpen((v) => !v)}
              data-testid="tool-layers-menu"
              title="Camadas de visualização (Cobertura, Lotes, Distritos)"
              className={`w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[44px] ${
                layersOpen || isLayersActive ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <IconLayersEye className="w-5 h-5 sm:w-6 sm:h-6" />
              <span className="text-[9px] font-extrabold text-slate-100 leading-none">Camadas</span>
            </button>

            {/* 3. Expansão Territorial */}
            <button
              type="button"
              data-testid="tool-expansion"
              title="Expansão territorial"
              onClick={() => {
                setLayersOpen(false);
                setToolMode(toolMode === 'expansion' ? 'select' : 'expansion');
              }}
              className={`w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[44px] ${
                toolMode === 'expansion' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <MapPin className="w-5 h-5 text-amber-300" />
              <span className="text-[9px] font-extrabold text-slate-100 leading-none">Expansão</span>
            </button>

            {/* 4. Modo Cinematográfico */}
            <button
              type="button"
              data-testid="tool-cinematic"
              title="Modo Cinematográfico — ocultar toda a interface (H)"
              onClick={() => {
                setLayersOpen(false);
                toggleUiHidden();
              }}
              className="game-btn-3d w-12 sm:w-14 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[44px]"
            >
              <Camera className="w-5 h-5 text-teal-300" />
              <span className="text-[9px] font-extrabold text-slate-100 leading-none">Cinema</span>
            </button>

            {/* Recolher barra direita */}
            <button
              type="button"
              onClick={() => {
                setLayersOpen(false);
                setCollapsed(true);
              }}
              title="Recolher atalhos laterais"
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
