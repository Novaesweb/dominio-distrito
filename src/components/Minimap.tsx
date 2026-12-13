import React, { useEffect, useRef } from 'react';
import { Compass, Map as MapIcon, Maximize2, Minimize2, X } from 'lucide-react';
import { BUILDING_MAP } from '../data/buildings';
import { DISTRICT_TEMPLATES } from '../data/districts';
import { HALF_H, HALF_W } from '../engine/isoMath';
import { useGameStore } from '../store/useGameStore';

export const Minimap: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLCanvasElement | null>(null);
  const tiles = useGameStore((s) => s.tiles);
  const buildings = useGameStore((s) => s.buildings);
  const mapSize = useGameStore((s) => s.mapSize);
  const camera = useGameStore((s) => s.camera);
  const showDistrictsOverlay = useGameStore((s) => s.showDistrictsOverlay);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const showBuildMenu = useGameStore((s) => s.showBuildMenu);
  const showMinimap = useGameStore((s) => s.showMinimap);
  const minimapExpanded = useGameStore((s) => s.minimapExpanded);

  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);
  const toggleMinimap = useGameStore((s) => s.toggleMinimap);
  const toggleMinimapExpanded = useGameStore((s) => s.toggleMinimapExpanded);

  const canvasPx = minimapExpanded ? 216 : 176;

  useEffect(() => {
    if (uiHidden || !showMinimap) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cell = canvasPx / mapSize;
    ctx.clearRect(0, 0, canvasPx, canvasPx);

    // 1. Terreno, rios, florestas, ruas e construções
    for (const tile of tiles) {
      let color = '#4c8240';
      if (tile.terrain === 'water') color = '#176996';
      else if (tile.terrain === 'sand') color = '#d6be8a';
      else if (tile.hasNaturalTree) color = '#2c5a29';
      else if (tile.terrain === 'fertile') color = '#3f7637';

      if (tile.buildingUid) {
        const b = buildings[tile.buildingUid];
        const def = b ? BUILDING_MAP[b.defId] : null;
        if (def) {
          if (def.isRoad) {
            color =
              def.roadVariant === 'dirt' || def.roadVariant === 'rural'
                ? '#b89468'
                : def.roadVariant === 'highway'
                ? '#e2e8f0'
                : '#94a3b8';
          } else if (def.category === 'residential') color = '#34d399';
          else if (def.category === 'megastructures') color = '#facc15';
          else if (def.category === 'commercial') color = '#60a5fa';
          else if (def.category === 'industrial') color = '#f59e0b';
          else if (def.category === 'services') color = '#22d3ee';
          else if (def.category === 'leisure' || def.category === 'decoration') color = '#ec4899';
          else if (def.category === 'military') color = '#f87171';
          else color = '#c084fc';
        }
      }

      ctx.fillStyle = color;
      const left = Math.round(tile.x * cell);
      const top = Math.round(tile.y * cell);
      ctx.fillRect(left, top, Math.round((tile.x + 1) * cell) - left, Math.round((tile.y + 1) * cell) - top);
    }

    // 2. Fronteiras sutis dos distritos (quando ativado)
    if (showDistrictsOverlay) {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      const scaleRatio = mapSize / 36;
      for (const d of DISTRICT_TEMPLATES) {
        ctx.strokeRect(
          d.minX * scaleRatio * cell,
          d.minY * scaleRatio * cell,
          (d.maxX - d.minX + 1) * scaleRatio * cell,
          (d.maxY - d.minY + 1) * scaleRatio * cell
        );
      }
    }

  }, [tiles, buildings, mapSize, showDistrictsOverlay, canvasPx, uiHidden, showMinimap]);

  useEffect(() => {
    if (uiHidden || !showMinimap) return;
    const ctx = viewportRef.current?.getContext('2d');
    if (!ctx) return;

    const cell = canvasPx / mapSize;
    const corners = [
      [0, 0],
      [camera.viewWidth, 0],
      [camera.viewWidth, camera.viewHeight],
      [0, camera.viewHeight],
    ];
    ctx.clearRect(0, 0, canvasPx, canvasPx);
    ctx.beginPath();
    corners.forEach(([x, y], index) => {
      const wx = (x - camera.x) / (camera.zoom * HALF_W);
      const wy = (y - camera.y) / (camera.zoom * HALF_H);
      const gx = ((wx + wy) / 2 + 0.5) * cell;
      const gy = ((wy - wx) / 2 + 0.5) * cell;
      if (index === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fill();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [mapSize, camera, canvasPx, uiHidden, showMinimap]);

  if (uiHidden) return null;

  void showBuildMenu;
  const bottomStyle = {
    bottom: 'calc(var(--dock-h, 0px) + var(--safe-bottom, 0px) + 10px)',
    right: 'max(10px, var(--safe-right, 0px))',
  };

  if (!showMinimap) {
    return null;
  }

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const gx = Math.floor(((e.clientX - rect.left) / rect.width) * mapSize);
    const gy = Math.floor(((e.clientY - rect.top) / rect.height) * mapSize);
    requestCameraFocus(
      Math.max(0, Math.min(mapSize - 1, gx)),
      Math.max(0, Math.min(mapSize - 1, gy))
    );
  };

  return (
    <div
      data-testid="minimap-panel"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={bottomStyle}
      className="game-minimap game-panel-gold hud-pop-in flex fixed z-25 flex-col rounded-2xl p-2 transition-all duration-200"
    >
      <div className="flex items-center justify-between gap-2 px-0.5 pb-1.5">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
          <MapIcon className="w-3 h-3 text-sky-400" />
          <span>Minimapa</span>
          <span className="text-sky-300 font-mono">
            {mapSize}×{mapSize}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => requestCameraFocus(Math.floor(mapSize / 2), Math.floor(mapSize / 2))}
            title="Centralizar câmera no território"
            data-testid="minimap-center-btn"
            className="p-1 rounded hover:bg-sky-500/20 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <Compass className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={toggleMinimapExpanded}
            title={minimapExpanded ? 'Reduzir minimapa' : 'Expandir minimapa'}
            data-testid="minimap-expand-btn"
            className="p-1 rounded hover:bg-sky-500/20 text-slate-300 hover:text-white transition cursor-pointer"
          >
            {minimapExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={toggleMinimap}
            title="Recolher minimapa"
            data-testid="minimap-collapse-btn"
            className="p-1 rounded hover:bg-sky-500/20 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="relative self-end overflow-hidden rounded-lg border border-sky-400/20">
        <canvas
          ref={canvasRef}
          width={canvasPx}
          height={canvasPx}
          onClick={handleClick}
          title="Clique para movimentar a câmera"
          className="block cursor-crosshair"
        />
        <canvas
          ref={viewportRef}
          width={canvasPx}
          height={canvasPx}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        />
      </div>
    </div>
  );
};
