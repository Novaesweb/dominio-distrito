import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const CityEventModal: React.FC = () => {
  const activeEvent = useGameStore((s) => s.activeCityEvent);
  const resolveCityEvent = useGameStore((s) => s.resolveCityEvent);
  const dismissCityEvent = useGameStore((s) => s.dismissCityEvent);

  if (!activeEvent) return null;

  return (
    <div
      data-testid="city-event-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={dismissCityEvent}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-[#081326] border border-amber-400/45 shadow-2xl overflow-hidden text-slate-100"
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-sky-400/20 bg-gradient-to-r from-[#0c1c38] to-[#13294d]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                {activeEvent.badge}
              </span>
              <h2 className="text-base font-extrabold text-white leading-tight">
                {activeEvent.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissCityEvent}
            aria-label="Fechar evento"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            {activeEvent.description}
          </p>

          <div className="space-y-2.5">
            {activeEvent.choices.map((choice, idx) => (
              <button
                key={choice.id}
                type="button"
                data-testid={`event-choice-${choice.id}`}
                onClick={() => resolveCityEvent(choice.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer ${
                  idx === 0
                    ? 'bg-amber-500/12 hover:bg-amber-500/20 border-amber-400/45'
                    : 'bg-[#0c1c38]/90 hover:bg-[#13294d] border-sky-400/25'
                }`}
              >
                <div className="text-xs sm:text-sm font-extrabold text-white">{choice.label}</div>
                <div className="text-[11px] text-slate-300 mt-1 leading-snug">
                  {choice.description}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
