import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Coins,
  Gavel,
  ScrollText,
  Sparkles,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { formatUrbanCredits } from '../data/economyCatalog';
import {
  CITY_DECREES,
  MAX_ACTIVE_DECREES,
  computeDecreeSummary,
  loadActiveDecrees,
  saveActiveDecrees,
} from '../data/cityDecrees';
import {
  REGIONAL_CONTRACTS,
  loadClaimedContracts,
  markContractClaimed,
} from '../data/regionalContracts';
import { playSound } from '../engine/soundEngine';

type GovernanceTab = 'decrees' | 'contracts';

export const CityGovernanceModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<GovernanceTab>('decrees');
  const cityName = useGameStore((s) => s.cityName);
  const economy = useGameStore((s) => s.economy);
  const infraSim = useGameStore((s) => s.infraSim);
  const buildings = useGameStore((s) => s.buildings);
  const sandboxMode = useGameStore((s) => s.sandboxMode);

  const [activeDecrees, setActiveDecrees] = useState<string[]>([]);
  const [claimedContracts, setClaimedContracts] = useState<string[]>([]);

  useEffect(() => {
    const onOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab?: GovernanceTab }>).detail;
      const currentName = useGameStore.getState().cityName;
      setActiveDecrees(loadActiveDecrees(currentName));
      setClaimedContracts(loadClaimedContracts(currentName));
      setTab(detail?.tab === 'contracts' ? 'contracts' : 'decrees');
      setOpen(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('dd:open-governance', onOpen);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('dd:open-governance', onOpen);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!open) return null;

  const summary = computeDecreeSummary(activeDecrees);

  const handleToggleDecree = (id: string) => {
    const exists = activeDecrees.includes(id);
    if (!exists && activeDecrees.length >= MAX_ACTIVE_DECREES) {
      playSound('error');
      useGameStore
        .getState()
        .pushNotification('warning', 'Limite de decretos', `Você pode manter até ${MAX_ACTIVE_DECREES} decretos ativos ao mesmo tempo.`);
      return;
    }
    const next = exists ? activeDecrees.filter((d) => d !== id) : [...activeDecrees, id];
    const saved = saveActiveDecrees(cityName, next);
    setActiveDecrees(saved);
    playSound('click');
  };

  const handleClaimContract = (contractId: string, rewardCredits: number, rewardXp: number, title: string) => {
    if (claimedContracts.includes(contractId)) return;
    const nextClaimed = markContractClaimed(cityName, contractId);
    setClaimedContracts(nextClaimed);

    // Credita recompensa real no cofre e XP da cidade
    useGameStore.setState((st) => ({
      economy: {
        ...st.economy,
        money: st.economy.money + rewardCredits,
      },
      cityXp: st.cityXp + rewardXp,
    }));
    playSound('coin');
    useGameStore
      .getState()
      .pushNotification(
        'success',
        `Contrato concluído: ${title}`,
        `+${formatUrbanCredits(rewardCredits)} e +${rewardXp} XP adicionados à cidade!`
      );
  };

  return (
    <div
      data-testid="city-governance-modal"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
    >
      <div className="game-panel-gold hud-pop-in w-full max-w-3xl max-h-[88dvh] rounded-2xl overflow-hidden flex flex-col text-slate-100">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-amber-400/20 bg-[#0b1a33]/92">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl game-btn-gold flex items-center justify-center shrink-0">
              <Gavel className="w-5 h-5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white leading-tight">
                Gabinete Tático — Decretos & Contratos
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Defina políticas estratégicas para {cityName} e cumpra contratos regionais com cidades vizinhas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fechar Gabinete Tático"
            className="game-btn-3d w-9 h-9 rounded-xl flex items-center justify-center text-slate-200 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Abas */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-sky-400/15 bg-[#08152b]/90">
          <button
            type="button"
            onClick={() => setTab('decrees')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
              tab === 'decrees' ? 'game-btn-gold text-slate-950' : 'game-pill text-slate-200'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>Decretos ({activeDecrees.length}/{MAX_ACTIVE_DECREES})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('contracts')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
              tab === 'contracts' ? 'game-btn-gold text-slate-950' : 'game-pill text-slate-200'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Contratos Regionais ({claimedContracts.length}/{REGIONAL_CONTRACTS.length})</span>
          </button>
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto custom-scroll p-3.5 sm:p-4 space-y-3">
          {tab === 'decrees' && (
            <>
              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="rounded-xl bg-[#071326] border border-sky-400/20 p-2">
                  <div className="text-slate-400">Decretos ativos</div>
                  <div className="text-sm font-black text-amber-300">{summary.count}/{MAX_ACTIVE_DECREES}</div>
                </div>
                <div className="rounded-xl bg-[#071326] border border-sky-400/20 p-2">
                  <div className="text-slate-400">Bônus Felicidade / Impostos</div>
                  <div className="text-sm font-black text-emerald-300">
                    {summary.totalHappinessDelta >= 0 ? '+' : ''}{summary.totalHappinessDelta}% / +{summary.totalTaxBonusPct}%
                  </div>
                </div>
                <div className="rounded-xl bg-[#071326] border border-sky-400/20 p-2">
                  <div className="text-slate-400">Custo Diário</div>
                  <div className="text-sm font-black text-rose-300">
                    {sandboxMode ? 'Grátis' : `${formatUrbanCredits(summary.totalDailyCost)}/dia`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CITY_DECREES.map((d) => {
                  const active = activeDecrees.includes(d.id);
                  return (
                    <div
                      key={d.id}
                      className={`rounded-2xl p-3 border flex flex-col justify-between gap-2 transition ${
                        active
                          ? 'bg-amber-950/30 border-amber-400/55'
                          : 'bg-[#08152b]/90 border-sky-400/20'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs sm:text-sm font-black text-white">{d.title}</h3>
                          <span className="text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-200 border border-sky-400/30">
                            {d.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 mt-1">{d.description}</p>
                        <div className="mt-2 space-y-0.5 text-[10.5px]">
                          <div className="text-emerald-300 font-semibold">✓ {d.pros}</div>
                          <div className="text-amber-300/90">• {d.cons}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleDecree(d.id)}
                        className={`w-full py-1.5 rounded-xl text-xs font-black cursor-pointer transition ${
                          active ? 'game-btn-gold text-slate-950' : 'game-btn-3d text-slate-100'
                        }`}
                      >
                        {active ? 'Ativo — Clique para revogar' : 'Promulgar Decreto'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'contracts' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {REGIONAL_CONTRACTS.map((c) => {
                const claimed = claimedContracts.includes(c.id);
                const status = c.evaluate(economy, infraSim, buildings);
                const pct = Math.min(100, Math.round((status.current / Math.max(1, status.target)) * 100));
                return (
                  <div
                    key={c.id}
                    className={`rounded-2xl p-3 border flex flex-col justify-between gap-2.5 ${
                      claimed
                        ? 'bg-emerald-950/25 border-emerald-400/40'
                        : status.completed
                        ? 'bg-amber-950/30 border-amber-400/55'
                        : 'bg-[#08152b]/90 border-sky-400/20'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                          Parceira: {c.partnerCity}
                        </span>
                        <span className="text-[10.5px] font-black text-amber-300 inline-flex items-center gap-1">
                          <Coins className="w-3 h-3" /> +{formatUrbanCredits(c.rewardCredits)}
                        </span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-black text-white mt-0.5">{c.title}</h3>
                      <p className="text-[11px] text-slate-300 mt-1">{c.description}</p>
                      <div className="mt-2">
                        <div className="flex justify-between text-[10px] text-slate-300 mb-1">
                          <span>Progresso real</span>
                          <span className="font-bold text-white tabular-nums">
                            {status.current} / {status.target} {status.unit}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              claimed || status.completed ? 'bg-emerald-400' : 'bg-sky-400'
                            }`}
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {claimed ? (
                      <div className="py-1.5 text-center text-xs font-extrabold text-emerald-300 flex items-center justify-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> Recompensa resgatada
                      </div>
                    ) : status.completed ? (
                      <button
                        type="button"
                        onClick={() => handleClaimContract(c.id, c.rewardCredits, c.rewardXp, c.title)}
                        className="game-btn-gold w-full py-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Resgatar Recompensa</span>
                      </button>
                    ) : (
                      <div className="py-1.5 text-center text-[11px] font-bold text-slate-400 bg-slate-900/60 rounded-xl">
                        Em andamento (+{c.rewardXp} XP ao concluir)
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
