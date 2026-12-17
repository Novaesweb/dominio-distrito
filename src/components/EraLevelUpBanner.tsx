import React, { useEffect, useRef, useState } from 'react';
import { Award, Sparkles } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { getTitleForLevel } from '../data/economyCatalog';
import { playSound } from '../engine/soundEngine';

export const EraLevelUpBanner: React.FC = () => {
  const cityLevel = useGameStore((s) => s.cityLevel);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const prevLevelRef = useRef<number>(cityLevel);
  const [banner, setBanner] = useState<{ level: number; title: string } | null>(null);

  useEffect(() => {
    const prev = prevLevelRef.current;
    prevLevelRef.current = cityLevel;
    if (cityLevel > prev) {
      const title = getTitleForLevel(cityLevel);
      const showTimer = window.setTimeout(() => {
        setBanner({ level: cityLevel, title });
        playSound('coin');
      }, 0);
      const hideTimer = window.setTimeout(() => {
        setBanner(null);
      }, 4200);
      return () => {
        window.clearTimeout(showTimer);
        window.clearTimeout(hideTimer);
      };
    }
    return undefined;
  }, [cityLevel]);

  if (!banner || uiHidden) return null;

  return (
    <div
      data-testid="era-levelup-banner"
      role="status"
      aria-live="polite"
      style={{ top: 'calc(var(--topbar-h, 56px) + 14px)' }}
      className="fixed left-1/2 -translate-x-1/2 z-40 pointer-events-none w-[min(92vw,390px)]"
    >
      <div className="game-panel-gold hud-pop-in rounded-2xl px-4 py-3 flex items-center gap-3 shadow-2xl border border-amber-300/60">
        <div className="w-10 h-10 rounded-xl game-btn-gold flex items-center justify-center shrink-0">
          <Award className="w-5 h-5 text-slate-950" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Nova Era Alcançada!
          </div>
          <div className="text-sm font-black text-white truncate">
            Nível {banner.level} — {banner.title}
          </div>
          <div className="text-[11px] text-slate-300 truncate">
            Novas construções e possibilidades liberadas no catálogo.
          </div>
        </div>
      </div>
    </div>
  );
};
