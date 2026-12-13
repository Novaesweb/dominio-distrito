import React from 'react';
import { BookOpen, CheckCircle2, Clock, Keyboard, X } from 'lucide-react';
import { URBAN_RULES_DOCS } from '../engine/urbanRules';
import { useGameStore } from '../store/useGameStore';

export const RulesModal: React.FC = () => {
  const showRulesModal = useGameStore((s) => s.showRulesModal);
  const toggleRulesModal = useGameStore((s) => s.toggleRulesModal);

  if (!showRulesModal) return null;

  return (
    <div
      data-testid="rules-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={toggleRulesModal}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto custom-scroll bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-5 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Regras Urbanas — Domínio dos Distritos
              </h2>
              <p className="text-xs text-slate-400">
                Regras ativas de zoneamento, vias, lazer e evolução da cidade
              </p>
            </div>
          </div>
          <button
            onClick={toggleRulesModal}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {URBAN_RULES_DOCS.map((rule) => (
            <div
              key={rule.id}
              className={`rounded-xl p-3 border ${
                rule.active
                  ? 'bg-slate-950/70 border-slate-800'
                  : 'bg-slate-950/40 border-slate-800/60 opacity-80'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                  {rule.category}
                </span>
                {rule.active ? (
                  <span className="text-[10px] font-semibold text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Ativa
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-amber-300 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Próxima Etapa
                  </span>
                )}
              </div>
              <div className="text-xs font-bold text-white">{rule.title}</div>
              <p className="text-[11px] text-slate-300 leading-relaxed mt-1">
                {rule.summary}
              </p>
            </div>
          ))}
        </div>

        {/* Atalhos rápidos */}
        <div className="pt-3 border-t border-slate-800">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200 mb-2">
            <Keyboard className="w-3.5 h-3.5 text-sky-400" />
            Atalhos de Teclado
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>ESC</b> Cancelar / Selecionar
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>R</b> Girar construção
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>M</b> Mover
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>B</b> Demolir
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>N</b> Dia / Noite
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>D</b> Distritos
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>Ctrl+Z</b> Desfazer
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>O</b> Prefeitura / Orçamento
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>P</b> Salas Online
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>Setas</b> Mover câmera
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>+ / - / 0</b> Zoom suave / Padrão
            </span>
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              <b>Clique + Arrastar</b> Traçar vias com prévia
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
