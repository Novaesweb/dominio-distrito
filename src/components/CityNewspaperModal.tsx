import React from 'react';
import {
  AlertTriangle,
  MapPin,
  Newspaper,
  Radio,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { DISASTER_META, type CityNewsArticle } from '../data/cityNews';
import { useGameStore } from '../store/useGameStore';

const CATEGORY_STYLE: Record<CityNewsArticle['category'], { label: string; cls: string }> = {
  plantao: { label: 'Plantão', cls: 'bg-red-500/20 text-red-200 border-red-400/40' },
  economia: { label: 'Economia', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40' },
  distritos: { label: 'Distritos', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/40' },
  clima: { label: 'Clima', cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40' },
  cultura: { label: 'Cultura', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
};

const WEATHER_LABEL: Record<string, string> = {
  sunny: 'Céu Aberto',
  partly_cloudy: 'Parcialmente Nublado',
  rain: 'Chuva na Região',
};

export const CityNewspaperModal: React.FC = () => {
  const showNewspaperModal = useGameStore((s) => s.showNewspaperModal);
  const toggleNewspaperModal = useGameStore((s) => s.toggleNewspaperModal);
  const cityName = useGameStore((s) => s.cityName);
  const day = useGameStore((s) => s.day);
  const weather = useGameStore((s) => s.weather);
  const newsFeed = useGameStore((s) => s.newsFeed);
  const activeDisasters = useGameStore((s) => s.activeDisasters);
  const pendingDisasters = useGameStore((s) => s.pendingDisasters);
  const disastersEnabled = useGameStore((s) => s.disastersEnabled);
  const setDisastersEnabled = useGameStore((s) => s.setDisastersEnabled);
  const resolveCityDisaster = useGameStore((s) => s.resolveCityDisaster);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);

  if (!showNewspaperModal) return null;

  const [leadStory, ...otherStories] = newsFeed;

  const handleGoToMap = (x: number, y: number) => {
    requestCameraFocus(x, y);
    toggleNewspaperModal();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Jornal Diário dos Distritos"
      onClick={(e) => {
        if (e.target === e.currentTarget) toggleNewspaperModal();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-amber-300/25 bg-[#0f172a] text-slate-100 shadow-2xl overflow-hidden">
        {/* Cabeçalho editorial do jornal */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-[#1b2438] to-slate-900 border-b border-amber-300/25">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300/90">
                <Newspaper size={14} />
                <span>Edição Nº {Math.max(1, day)} • {cityName}</span>
                <span className="hidden sm:inline text-slate-400">•</span>
                <span className="hidden sm:inline text-sky-300">{WEATHER_LABEL[weather] ?? 'Céu Aberto'}</span>
              </div>
              <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-black tracking-tight text-amber-50">
                DIÁRIO DOS DISTRITOS
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Cobertura ao vivo do clima, dos bairros e das emergências que acontecem naturalmente na cidade.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleNewspaperModal}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer transition"
              aria-label="Fechar jornal"
            >
              <X size={18} />
            </button>
          </div>

          {/* Controle de eventos naturais em tempo real */}
          <div className="mt-3 pt-3 border-t border-slate-700/70 flex flex-wrap items-center justify-between gap-2.5">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={disastersEnabled}
                onChange={(e) => setDisastersEnabled(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-500 cursor-pointer"
              />
              <span>Eventos e desastres naturais ativos em tempo real</span>
            </label>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300/90">
              <Radio size={12} className="animate-pulse" />
              <span>Transmissão contínua ativa</span>
            </span>
          </div>
        </div>

        {/* Corpo com scroll */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Alerta de radar de meteoro iminente */}
          {pendingDisasters.length > 0 && (
            <section className="rounded-xl border border-amber-400/50 bg-amber-950/35 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-200">
                <Radio size={15} className="text-amber-400 animate-pulse" />
                <span>Alerta de Radar — Impacto Iminente</span>
              </div>
              {pendingDisasters.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/75 border border-amber-400/30 p-2.5"
                >
                  <div className="text-xs text-amber-100">
                    ☄️ <strong>Meteoro em rota de colisão</strong> com <strong>{p.targetLabel}</strong> em{' '}
                    <strong>{p.districtName}</strong> ({p.x}, {p.y}).
                  </div>
                  <button
                    type="button"
                    onClick={() => handleGoToMap(p.x, p.y)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/40 text-amber-100 text-xs font-bold cursor-pointer transition"
                  >
                    <MapPin size={12} />
                    <span>Acompanhar no mapa</span>
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* Ocorrências ativas e áreas com escombros */}
          {activeDisasters.length > 0 && (
            <section className="rounded-xl border border-red-400/40 bg-red-950/30 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-red-200">
                <ShieldAlert size={15} className="text-red-400" />
                <span>Ocorrências & Áreas Interditadas ({activeDisasters.length})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeDisasters.map((d) => {
                  const meta = DISASTER_META[d.kind];
                  const isRubble = Boolean(d.isRubble || d.kind === 'meteor');
                  return (
                    <div
                      key={d.id}
                      className="rounded-xl border border-red-400/30 bg-slate-900/80 p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-red-100">
                            {meta.emoji} {d.title}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/20 text-red-200 border border-red-400/30">
                            {d.districtName}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1">
                          {d.destroyedSummary ??
                            `Localização no mapa: (${d.x}, ${d.y}). Acione as equipes de emergência antes que os danos piorem.`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleGoToMap(d.x, d.y)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-100 text-xs font-bold cursor-pointer transition"
                        >
                          <MapPin size={13} />
                          <span>Ver no mapa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveCityDisaster(d.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-100 text-xs font-bold cursor-pointer transition"
                        >
                          <Wrench size={13} />
                          <span>{isRubble ? 'Limpar Escombros' : meta.actionLabel}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Manchete de capa */}
          {leadStory ? (
            <article className="rounded-2xl border border-amber-300/25 bg-gradient-to-br from-slate-900 to-slate-800/70 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-wider ${
                    CATEGORY_STYLE[leadStory.category].cls
                  }`}
                >
                  {leadStory.urgent && <AlertTriangle size={11} />}
                  {CATEGORY_STYLE[leadStory.category].label}
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  Dia {leadStory.day} • Capa do Diário
                </span>
              </div>
              <h3 className="mt-2 font-serif text-xl sm:text-2xl font-black text-amber-50 leading-snug">
                {leadStory.headline}
              </h3>
              <p className="mt-2 text-sm text-slate-200 leading-relaxed">{leadStory.summary}</p>
              {leadStory.coords && (
                <button
                  type="button"
                  onClick={() => handleGoToMap(leadStory.coords!.x, leadStory.coords!.y)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-xs font-bold cursor-pointer transition"
                >
                  <MapPin size={13} />
                  <span>Ir para o local no mapa</span>
                </button>
              )}
            </article>
          ) : (
            <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-6 text-center text-sm text-slate-400">
              Aguardando a primeira edição do dia...
            </div>
          )}

          {/* Colunas de notícias anteriores */}
          {otherStories.length > 0 && (
            <section className="space-y-2.5">
              <h4 className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
                Últimas dos Distritos
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {otherStories.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-3.5 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${
                            CATEGORY_STYLE[item.category].cls
                          }`}
                        >
                          {CATEGORY_STYLE[item.category].label}
                        </span>
                        <span className="text-[11px] text-slate-400">Dia {item.day}</span>
                      </div>
                      <h5 className="mt-1.5 font-serif text-base font-bold text-slate-100 leading-snug">
                        {item.headline}
                      </h5>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">{item.summary}</p>
                    </div>
                    {item.coords && (
                      <div>
                        <button
                          type="button"
                          onClick={() => handleGoToMap(item.coords!.x, item.coords!.y)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:text-sky-200 cursor-pointer transition"
                        >
                          <MapPin size={12} />
                          <span>Ver no mapa</span>
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
