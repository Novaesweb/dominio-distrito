import React, { useMemo, useState } from 'react';
import {
  Award,
  Building2,
  CheckCircle2,
  Coins,
  History,
  Landmark,
  Lock,
  Map,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  CURRENCY_METADATA,
  LEVEL_MILESTONES,
  LEVEL_REWARD_TABLE,
  MAX_CITY_LEVEL,
  PROPERTY_STATUS_LABELS,
  formatUrbanCredits,
  getTitleForLevel,
  getXpRequiredForNextLevel,
  loadGlobalAccountProgression,
} from '../data/economyCatalog';
import { useGameStore } from '../store/useGameStore';
import type { FinancialTxCategory } from '../types/game';

type LedgerTab = 'overview' | 'assets' | 'history' | 'levels';

const TX_CATEGORY_META: Record<FinancialTxCategory, { label: string; color: string }> = {
  municipal_cycle: { label: 'Fechamento diário', color: 'text-cyan-200 bg-cyan-500/15 border-cyan-400/35' },
  initial_balance: { label: 'Saldo inicial', color: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35' },
  building_purchase: { label: 'Construção', color: 'text-amber-300 bg-amber-500/15 border-amber-400/35' },
  land_purchase: { label: 'Terreno', color: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/35' },
  infra_purchase: { label: 'Infraestrutura', color: 'text-sky-300 bg-sky-500/15 border-sky-400/35' },
  upgrade: { label: 'Evolução', color: 'text-purple-300 bg-purple-500/15 border-purple-400/35' },
  level_reward: { label: 'Recompensa Nível', color: 'text-emerald-200 bg-emerald-500/20 border-emerald-400/45' },
  work_cancel: { label: 'Cancelamento', color: 'text-sky-200 bg-sky-500/20 border-sky-400/40' },
  demolish_refund: { label: 'Reembolso (25%)', color: 'text-lime-200 bg-lime-500/15 border-lime-400/35' },
  municipal_loan: { label: 'Crédito Municipal', color: 'text-amber-200 bg-amber-500/20 border-amber-400/45' },
};

export const EconomyLedgerModal: React.FC = () => {
  const cityMode = useGameStore((s) => s.cityMode);
  const show = useGameStore((s) => s.showEconomyLedgerModal);
  const toggle = useGameStore((s) => s.toggleEconomyLedgerModal);
  const cityName = useGameStore((s) => s.cityName);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const economicTestMode = useGameStore((s) => s.economicTestMode);
  const setEconomicTestMode = useGameStore((s) => s.setEconomicTestMode);
  const money = useGameStore((s) => s.economy.money);
  const cityLevel = useGameStore((s) => s.cityLevel);
  const cityXp = useGameStore((s) => s.cityXp);
  const claimedLevelRewards = useGameStore((s) => s.claimedLevelRewards);
  const propertyAssets = useGameStore((s) => s.propertyAssets);
  const financialHistory = useGameStore((s) => s.financialHistory);
  const municipalLoanDebt = useGameStore((s) => s.municipalLoanDebt);
  const takeMunicipalLoan = useGameStore((s) => s.takeMunicipalLoan);
  const repayMunicipalLoan = useGameStore((s) => s.repayMunicipalLoan);

  const [tab, setTab] = useState<LedgerTab>('overview');

  const assetsList = useMemo(() => Object.values(propertyAssets), [propertyAssets]);
  const totalPatrimony = useMemo(
    () => assetsList.reduce((sum, a) => sum + (a.estimatedValue || 0), 0),
    [assetsList]
  );
  const totalInvested = useMemo(
    () => assetsList.reduce((sum, a) => sum + (a.originalPrice || 0) + (a.upgradesInvested || 0), 0),
    [assetsList]
  );

  if (!show) return null;

  const xpNeeded = getXpRequiredForNextLevel(cityLevel);
  const xpPct = xpNeeded > 0 ? Math.min(100, Math.round((cityXp / xpNeeded) * 100)) : 100;
  const currentTitle = getTitleForLevel(cityLevel);
  const globalAcc = loadGlobalAccountProgression();
  const rewardLevels = Object.keys(LEVEL_REWARD_TABLE)
    .map(Number)
    .sort((a, b) => a - b);

  return (
    <div
      data-testid="economy-ledger-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={toggle}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-[#081326] border border-amber-400/35 shadow-2xl text-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-sky-400/20 bg-[#0c1c38]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/45 flex items-center justify-center text-amber-300 shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider font-bold text-amber-300">
                Base Monetária, Patrimônio & Progressão (Parte 01)
              </div>
              <h2 className="text-base font-extrabold text-white">
                {cityName} — Nível {cityLevel} ({currentTitle})
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={toggle}
            data-testid="btn-close-economy-ledger"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Abas */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-sky-400/15 bg-[#09172e]">
          {(
            [
              ['overview', 'Resumo & Moedas', <Coins key="o" className="w-3.5 h-3.5" />],
              ['assets', `Patrimônio (${assetsList.length})`, <Landmark key="a" className="w-3.5 h-3.5" />],
              ['history', `Histórico (${financialHistory.length})`, <History key="h" className="w-3.5 h-3.5" />],
              ['levels', 'Níveis 1–50', <Trophy key="l" className="w-3.5 h-3.5" />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              data-testid={`ledger-tab-${id}`}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                tab === id
                  ? 'bg-amber-500/20 border border-amber-400/50 text-amber-200'
                  : 'bg-[#0c1c38] border border-sky-400/15 text-slate-300 hover:text-white'
              }`}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
          {tab === 'overview' && (
            <>
              {/* Modo Livre vs Modo Econômico (Teste Interno) */}
              <div className="rounded-xl bg-[#0c1c38] border border-sky-400/25 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 max-w-md">
                  <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    {sandboxMode ? 'Modo Livre Ativo (Padrão)' : 'Modo Econômico — Teste Interno (Parte 01)'}
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    {cityMode === 'survival'
                      ? 'O saldo recebe um fechamento de impostos e manutenção a cada 24 horas simuladas.'
                      : cityMode === 'free'
                      ? 'Construções comuns e expansões gratuitas. Os créditos urbanos não limitam a partida.'
                      : sandboxMode
                      ? 'Construções, expansões e evoluções gratuitas sem bloqueios de nível e sem ganho de XP econômica. Ative o teste interno para experimentar preços, saldo de $ 150.000, níveis e patrimônio.'
                      : 'Preços individuais, bloqueios por nível, XP, recompensas, patrimônio e reembolso de 25% ativos. Impostos e receitas recorrentes entram na Parte 02.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(cityMode)} title={cityMode ? 'Regra definida ao criar a partida' : undefined}
                  onClick={() => setEconomicTestMode(!economicTestMode)}
                  data-testid="btn-toggle-economic-test-mode"
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition border ${
                    economicTestMode
                      ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                      : 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-[#081326]'
                  }`}
                >
                  {economicTestMode ? 'Voltar ao Modo Livre' : 'Ativar Teste Econômico'}
                </button>
              </div>

              {/* 3 Sistemas de Moedas Independentes (Seção 3) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#0c1c38] border border-amber-400/40 p-3 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-amber-300">
                    {CURRENCY_METADATA.urban_credits.name}
                  </div>
                  <div className="text-lg font-black text-white tabular-nums">
                    {sandboxMode ? 'Ilimitado' : formatUrbanCredits(money)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Dinheiro virtual desta cidade • Dívidas: {formatUrbanCredits(municipalLoanDebt)}
                  </div>
                </div>

                <div className="rounded-xl bg-[#0c1c38]/70 border border-sky-400/15 p-3 space-y-1 opacity-80">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-purple-300 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> {CURRENCY_METADATA.dominium.name}
                  </div>
                  <div className="text-lg font-black text-slate-400">0 DM</div>
                  <div className="text-[10px] text-slate-400">
                    Moeda premium futura (sem conversão)
                  </div>
                </div>

                <div className="rounded-xl bg-[#0c1c38]/70 border border-sky-400/15 p-3 space-y-1 opacity-80">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-sky-300 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> {CURRENCY_METADATA.brl.name}
                  </div>
                  <div className="text-lg font-black text-slate-400">Loja Oficial</div>
                  <div className="text-[10px] text-slate-400">
                    Pagamentos reais não ativos nesta etapa
                  </div>
                </div>
              </div>

              {/* Gráfico de Evolução do Caixa + Empréstimo Municipal de Emergência */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#0c1c38] border border-sky-400/25 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">Evolução do Caixa</span>
                    <span className="text-[10px] font-bold text-sky-300 tabular-nums">
                      {financialHistory.length} mov.
                    </span>
                  </div>
                  {(() => {
                    const pts = financialHistory.slice(-24).map((t) => t.balanceAfter);
                    const series = pts.length >= 2 ? pts : [money, money];
                    const minV = Math.min(...series);
                    const maxV = Math.max(minV + 100, ...series);
                    const w = 260;
                    const h = 62;
                    const coords = series
                      .map((v, i) => {
                        const x = (i / Math.max(1, series.length - 1)) * (w - 8) + 4;
                        const y = h - 6 - ((v - minV) / (maxV - minV)) * (h - 12);
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ');
                    return (
                      <>
                        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-16 overflow-visible">
                          <polyline
                            fill="none"
                            stroke="#38bdf8"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={coords}
                          />
                        </svg>
                        <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
                          <span>Mín: {formatUrbanCredits(minV)}</span>
                          <span>Máx: {formatUrbanCredits(maxV)}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div className="rounded-xl bg-[#0c1c38] border border-amber-400/25 p-3 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-amber-300">Crédito Municipal</span>
                      <span className="text-[10px] font-bold text-slate-300 tabular-nums">
                        Dívida: {formatUrbanCredits(municipalLoanDebt)}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                      {sandboxMode
                        ? 'No Modo Livre os créditos já são ilimitados.'
                        : 'Linha emergencial (juros de 12%, teto ₡ 15.000) com amortização automática diária.'}
                    </p>
                  </div>
                  {!sandboxMode && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => takeMunicipalLoan(2500)}
                        disabled={municipalLoanDebt + 2800 > 15000}
                        data-testid="btn-take-loan"
                        className="flex-1 py-1.5 px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                      >
                        + Pedir ₡ 2.500
                      </button>
                      {municipalLoanDebt > 0 && (
                        <button
                          type="button"
                          onClick={() => repayMunicipalLoan()}
                          data-testid="btn-repay-loan"
                          className="py-1.5 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold cursor-pointer"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Progresso da Cidade + Experiência Global da Conta */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#0c1c38] border border-sky-400/25 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-amber-400" />
                      Progresso da Cidade
                    </span>
                    <span className="font-extrabold text-amber-300">
                      Nível {cityLevel}/{MAX_CITY_LEVEL}
                    </span>
                  </div>
                  <div className="text-[11px] text-sky-200 font-semibold">{currentTitle}</div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                      style={{ width: `${xpPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
                    <span>{cityXp.toLocaleString('pt-BR')} XP acumulados</span>
                    <span>
                      {xpNeeded > 0
                        ? `Próximo nível: ${xpNeeded.toLocaleString('pt-BR')} XP`
                        : 'Nível máximo atingido'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#0c1c38] border border-sky-400/25 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      Patrimônio & Conta Global
                    </span>
                    <span className="text-[10px] font-bold text-emerald-300">
                      Conta Nv. {globalAcc.accountLevel}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Valor patrimonial estimado</span>
                    <span className="font-extrabold text-emerald-300 tabular-nums">
                      {formatUrbanCredits(totalPatrimony)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Total efetivamente investido</span>
                    <span className="font-bold text-white tabular-nums">
                      {formatUrbanCredits(totalInvested)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>XP global da conta (todas as cidades)</span>
                    <span className="font-bold text-sky-300 tabular-nums">
                      {globalAcc.totalAccountXp.toLocaleString('pt-BR')} XP
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'assets' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300 pb-1">
                <span>
                  Registro individual de construções e terrenos ({assetsList.length} bens)
                </span>
                <span className="font-extrabold text-emerald-300 tabular-nums">
                  Patrimônio: {formatUrbanCredits(totalPatrimony)}
                </span>
              </div>
              {assetsList.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  Nenhuma propriedade registrada ainda.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {assetsList.map((asset) => (
                    <div
                      key={asset.id}
                      className="rounded-xl bg-[#0c1c38] border border-sky-400/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {asset.assetKind === 'land' ? (
                          <Map className="w-4 h-4 text-cyan-400 shrink-0" />
                        ) : (
                          <Building2 className="w-4 h-4 text-amber-300 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {asset.label}{' '}
                            {asset.assetKind === 'building' && (
                              <span className="text-amber-300 text-[10px]">Nv.{asset.currentLevel}</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            ID: {asset.id} • Dia {asset.virtualDay} •{' '}
                            <span className="text-emerald-300 font-semibold">
                              {PROPERTY_STATUS_LABELS[asset.status]}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-extrabold text-white">
                          Est.: {formatUrbanCredits(asset.estimatedValue)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {asset.wasFreeInSandbox
                            ? 'Gratuito (Modo Livre)'
                            : `Pago: ${formatUrbanCredits(asset.originalPrice)} • Evol.: ${formatUrbanCredits(asset.upgradesInvested)}`}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-1.5">
              {financialHistory.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  Nenhuma movimentação financeira registrada.
                </p>
              ) : (
                [...financialHistory].reverse().map((tx) => {
                  const meta = TX_CATEGORY_META[tx.category];
                  return (
                    <div
                      key={tx.id}
                      className="rounded-xl bg-[#0c1c38] border border-sky-400/15 px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${meta.color}`}>
                            {meta.label}
                          </span>
                          <span className="text-[10px] text-slate-400">Dia {tx.virtualDay}</span>
                        </div>
                        <div className="text-slate-100 font-semibold truncate mt-0.5">
                          {tx.description}
                        </div>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <div
                          className={`font-extrabold ${
                            tx.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {tx.amount >= 0 ? '+' : ''}
                          {formatUrbanCredits(tx.amount)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Saldo: {formatUrbanCredits(tx.balanceAfter)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'levels' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {LEVEL_MILESTONES.map((m) => {
                  const reached = cityLevel >= m.level;
                  return (
                    <div
                      key={m.level}
                      className={`rounded-xl border p-2.5 text-xs ${
                        reached
                          ? 'bg-emerald-950/40 border-emerald-400/45 text-emerald-100'
                          : 'bg-[#0c1c38]/75 border-sky-400/15 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold">Nível {m.level}</span>
                        {reached ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </div>
                      <div className="font-bold text-white mt-0.5">{m.title}</div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-[#0c1c38] border border-sky-400/20 p-3 space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  Recompensas Únicas por Nível (1x por cidade)
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  {rewardLevels.map((lvl) => {
                    const claimed = claimedLevelRewards.includes(lvl);
                    return (
                      <div
                        key={lvl}
                        className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between ${
                          claimed
                            ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                            : 'bg-[#081326] border-sky-400/15 text-slate-300'
                        }`}
                      >
                        <span className="font-bold">Nv. {lvl}</span>
                        <span className="font-extrabold tabular-nums">
                          {formatUrbanCredits(LEVEL_REWARD_TABLE[lvl])}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
