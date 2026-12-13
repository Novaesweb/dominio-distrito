import React, { useEffect, useRef, useState } from 'react';
import { Box, Moon, Pause, Play, RotateCcw, Sun, X } from 'lucide-react';
import type { BuildingDefinition } from '../types/game';
import { getBuildingPrice, getBuildingRequiredLevel } from '../data/economyCatalog';

interface Props {
  building: BuildingDefinition;
  onClose: () => void;
}

/**
 * Palco 3D Interativo 360° (lazy-loaded):
 * Permite girar a câmera em 360° (arraste horizontal/vertical) e dar zoom
 * em torno de uma maquete 3D com iluminação dia/noite em tempo real.
 */
export const Model3DViewerModal: React.FC<Props> = ({ building, onClose }) => {
  const [yaw, setYaw] = useState(28);
  const [pitch, setPitch] = useState(22);
  const [zoom, setZoom] = useState(1);
  const [autoSpin, setAutoSpin] = useState(true);
  const [nightPreview, setNightPreview] = useState(false);

  const dragging = useRef(false);
  const lastPos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!autoSpin) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!dragging.current) {
        setYaw((y) => (y + dt * 22) % 360);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [autoSpin]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    lastPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const dx = e.clientX - lastPos.current.x;
    const dy = e.clientY - lastPos.current.y;
    lastPos.current = { x: e.clientX, y: e.clientY };
    setYaw((y) => (y + dx * 0.55) % 360);
    setPitch((p) => Math.max(8, Math.min(48, p - dy * 0.35)));
  };

  const onPointerUp = () => {
    dragging.current = false;
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    setZoom((z) => Math.max(0.7, Math.min(1.65, z + (e.deltaY < 0 ? 0.08 : -0.08))));
  };

  const price = getBuildingPrice(building);
  const reqLevel = getBuildingRequiredLevel(building);
  const rad = (yaw * Math.PI) / 180;
  const lightX = Math.cos(rad) * 42;
  const shadowSkew = Math.sin(rad) * 18;

  return (
    <div
      data-testid="model-3d-viewer-modal"
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[#081326] border border-amber-400/40 shadow-2xl overflow-hidden text-slate-100 flex flex-col"
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-sky-400/20 bg-[#0c1c38]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/45 flex items-center justify-center text-amber-300 shrink-0">
              <Box className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider font-extrabold text-amber-300">
                Visualizador 3D Interativo 360°
              </div>
              <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                {building.name}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar visualizador 3D"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Palco 3D interativo */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          className="relative h-80 sm:h-96 select-none cursor-grab active:cursor-grabbing overflow-hidden flex items-center justify-center"
          style={{
            background: nightPreview
              ? 'radial-gradient(circle at 50% 35%, #162b4d 0%, #071122 65%, #030812 100%)'
              : 'radial-gradient(circle at 50% 30%, #244a70 0%, #0d2238 62%, #071322 100%)',
            perspective: '900px',
          }}
        >
          {/* Halo solar/lunar dinâmico */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-72 h-72 rounded-full blur-3xl transition-opacity duration-300"
            style={{
              transform: `translate(${lightX}px, -45px)`,
              background: nightPreview
                ? 'radial-gradient(circle, rgba(56,189,248,0.24), transparent 70%)'
                : 'radial-gradient(circle, rgba(251,191,36,0.28), transparent 70%)',
            }}
          />

          {/* Base / Maquete 3D giratória */}
          <div
            className="relative flex items-center justify-center"
            style={{
              transform: `scale(${zoom})`,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Plinto isométrico 3D */}
            <div
              aria-hidden="true"
              style={{
                width: '220px',
                height: '220px',
                transform: `translateY(72px) rotateX(${56 + (pitch - 22) * 0.45}deg) rotateZ(${yaw}deg)`,
                transformStyle: 'preserve-3d',
                background: nightPreview
                  ? 'linear-gradient(135deg, #16304c 0%, #0b1b30 100%)'
                  : 'linear-gradient(135deg, #4b7a44 0%, #2d5530 100%)',
                boxShadow: nightPreview
                  ? '0 22px 44px rgba(0,0,0,0.75), inset 0 0 0 2px rgba(56,189,248,0.35)'
                  : '0 22px 44px rgba(0,0,0,0.6), inset 0 0 0 2px rgba(251,191,36,0.4)',
                borderRadius: '18px',
              }}
            />

            {/* Sombra projetada dinâmica */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute w-40 h-14 rounded-full blur-md"
              style={{
                bottom: '18px',
                background: 'rgba(2, 6, 23, 0.52)',
                transform: `translateX(${shadowSkew}px) scaleX(${1.1 + Math.abs(Math.sin(rad)) * 0.2})`,
              }}
            />

            {/* Sprite HD em projeção 3D billboard + paralaxe */}
            {building.spritePath ? (
              <img
                src={`${building.spritePath}?v=hd17`}
                alt={building.name}
                draggable={false}
                className="relative z-10 max-h-56 max-w-[260px] object-contain pointer-events-none"
                style={{
                  transform: `translateY(-14px) rotateY(${Math.sin(rad) * 18}deg) rotateX(${(22 - pitch) * 0.35}deg)`,
                  filter: nightPreview
                    ? 'brightness(0.84) contrast(1.12) drop-shadow(0 0 18px rgba(251,191,36,0.35))'
                    : 'contrast(1.04) saturate(1.06) drop-shadow(0 14px 20px rgba(0,0,0,0.45))',
                }}
              />
            ) : (
              <Box className="relative z-10 w-24 h-24 text-amber-300" />
            )}
          </div>

          {/* Controles flutuantes do palco */}
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-[11px]">
            <span className="px-2.5 py-1 rounded-full bg-slate-950/80 border border-sky-400/25 text-slate-300">
              Arraste para girar 360° • Roda do mouse para zoom
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoSpin((s) => !s)}
                title={autoSpin ? 'Pausar rotação' : 'Girar automaticamente'}
                className="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-sky-400/30 text-slate-200 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{autoSpin ? 'Pausar' : 'Girar'}</span>
              </button>
              <button
                type="button"
                onClick={() => setNightPreview((n) => !n)}
                title="Alternar iluminação Dia / Noite"
                className="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-sky-400/30 text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
              >
                {nightPreview ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{nightPreview ? 'Dia' : 'Noite'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setYaw(28);
                  setPitch(22);
                  setZoom(1);
                }}
                title="Resetar câmera"
                className="p-1.5 rounded-lg bg-slate-950/85 border border-sky-400/30 text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Ficha técnica compacta */}
        <div className="px-4 py-3 bg-[#09172e] border-t border-sky-400/15 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-slate-300 text-[11px] flex-1 min-w-[200px]">{building.description}</p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-amber-300">
              ₡ {price.toLocaleString('pt-BR')}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-sky-300">
              Nível {reqLevel}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200">
              {building.footprintW ?? 1}×{building.footprintH ?? 1} lotes
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
