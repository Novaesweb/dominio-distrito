import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  Coins,
  Download,
  Droplets,
  GraduationCap,
  HeartPulse,
  Info,
  Landmark,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { CITY_POLICIES, computeCityPolicyModifiers } from '../data/cityPolicies';
import {
  MUNICIPAL_DEPARTMENTS,
  computeDepartmentImpact,
  computePopularApproval,
} from '../data/municipalDepartments';
import { useGameStore } from '../store/useGameStore';
import type { CityHallTab } from '../store/useGameStore';
import type { TaxRates } from '../types/game';

function DemandBar({
  label,
  short,
  value,
  colorClass,
  tipHigh,
  tipLow,
}: {
  label: string;
  short: string;
  value: number;
  colorClass: string;
  tipHigh: string;
  tipLow: string;
}) {
  const pct = Math.round(((value + 100) / 200) * 100);
  const status =
    value >= 30 ? 'Alta' : value >= 0 ? 'Estável' : value >= -30 ? 'Baixa' : 'Negativa';
  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2">
          <span
            className={`w-6 h-6 rounded-md text-xs font-black flex items-center justify-center text-slate-950 ${colorClass}`}
          >
            {short}
          </span>
          <span className="text-xs font-bold text-slate-100">{label}</span>
        </div>
        <span
          className={`text-xs font-bold tabular-nums ${
            value >= 25
              ? 'text-emerald-400'
              : value >= 0
              ? 'text-sky-300'
              : 'text-rose-400'
          }`}
        >
          {value > 0 ? `+${value}` : value} ({status})
        </span>
      </div>
      <div className="relative h-2.5 bg-slate-800 rounded-full overflow-hidden">
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-500/70 z-10" />
        <div
          className={`h-full transition-all duration-300 ${colorClass}`}
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>
      <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
        {value >= 15 ? tipHigh : tipLow}
      </p>
    </div>
  );
}

export const CityHallModal: React.FC = () => {
  const cityMode = useGameStore((s) => s.cityMode);
  const show = useGameStore((s) => s.showCityHallModal);
  const tab = useGameStore((s) => s.cityHallTab);
  const openCityHall = useGameStore((s) => s.openCityHall);
  const closeCityHall = useGameStore((s) => s.closeCityHall);

  const cityName = useGameStore((s) => s.cityName);
  const day = useGameStore((s) => s.day);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const taxRates = useGameStore((s) => s.taxRates);
  const economy = useGameStore((s) => s.economy);
  const activePolicyIds = useGameStore((s) => s.activePolicyIds);
  const departmentBudgets = useGameStore((s) => s.departmentBudgets);
  const setDepartmentBudget = useGameStore((s) => s.setDepartmentBudget);
  const popSim = useGameStore((s) => s.popSim);
  const buildings = useGameStore((s) => s.buildings);
  const activeDisastersCount = useGameStore((s) => s.activeDisasters.length);
  const toggleCityPolicy = useGameStore((s) => s.toggleCityPolicy);
  const buildingsCount = useGameStore((s) => Object.keys(s.buildings).length);

  const setSandboxMode = useGameStore((s) => s.setSandboxMode);
  const setTaxRate = useGameStore((s) => s.setTaxRate);
  const takeEmergencyGrant = useGameStore((s) => s.takeEmergencyGrant);
  const renameCity = useGameStore((s) => s.renameCity);
  const exportCityJson = useGameStore((s) => s.exportCityJson);
  const importCityJson = useGameStore((s) => s.importCityJson);

  const [draftName, setDraftName] = useState(cityName);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!show) return null;

  const tabs: Array<{ id: CityHallTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Demanda & Cidade', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'budget', label: 'Orçamento & Impostos', icon: <Coins className="w-3.5 h-3.5" /> },
    {
      id: 'alerts',
      label: 'Alertas',
      icon: <Bell className="w-3.5 h-3.5" />,
      badge: economy.activeAlerts.length,
    },
    { id: 'departments', label: 'Secretarias', icon: <Landmark className="w-3.5 h-3.5" /> },
    { id: 'policies', label: 'Leis & Decretos', icon: <Shield className="w-3.5 h-3.5" />, badge: activePolicyIds.length || undefined },
    { id: 'city', label: 'Cidade & Exportar', icon: <Building2 className="w-3.5 h-3.5" /> },
  ];

  const handleExport = () => {
    const json = exportCityJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'cidade'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importCityJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const taxRows: Array<{ key: keyof TaxRates; label: string; color: string; income: number }> = [
    {
      key: 'residential',
      label: 'Imposto Residencial (IPTU)',
      color: 'accent-emerald-400',
      income: economy.taxIncomeBreakdown.residential,
    },
    {
      key: 'commercial',
      label: 'Imposto Comercial (ISS)',
      color: 'accent-sky-400',
      income: economy.taxIncomeBreakdown.commercial,
    },
    {
      key: 'industrial',
      label: 'Imposto Industrial (ICMS)',
      color: 'accent-amber-400',
      income: economy.taxIncomeBreakdown.industrial,
    },
  ];

  const taxMoodLabel = (rate: number) => {
    if (rate <= 7) return { text: 'Incentivo (+Demanda)', cls: 'text-emerald-400' };
    if (rate <= 11) return { text: 'Equilibrado', cls: 'text-sky-300' };
    if (rate <= 14) return { text: 'Elevado (-Felicidade)', cls: 'text-amber-300' };
    return { text: 'Pesado (Risco de êxodo)', cls: 'text-rose-400' };
  };

  const tierProgress =
    economy.nextTierPop && economy.nextTierPop > 0
      ? Math.min(100, Math.round((economy.population / economy.nextTierPop) * 100))
      : 100;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={closeCityHall}
      data-testid="cityhall-modal"
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] bg-slate-950 border border-slate-700/90 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white leading-tight">
                Prefeitura — {cityName}
              </h2>
              <p className="text-[11px] text-slate-400">
                {economy.cityTier} • Dia {day} • {buildingsCount} construções
              </p>
            </div>
          </div>

          {/* Botão rápido de alternar Modo Livre ↔ Modo Prefeitura */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-slate-900 border border-slate-700 rounded-xl p-0.5">
              <button
                disabled={Boolean(cityMode)} title={cityMode ? 'Regra definida ao criar a partida' : undefined}
                  onClick={() => setSandboxMode(true)}
                data-testid="btn-mode-sandbox"
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                  sandboxMode
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Modo Livre
              </button>
              <button
                disabled={Boolean(cityMode)} title={cityMode ? 'Regra definida ao criar a partida' : undefined}
                  onClick={() => setSandboxMode(false)}
                data-testid="btn-mode-simulation"
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                  !sandboxMode
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                Modo Prefeitura
              </button>
            </div>

            <button
              onClick={closeCityHall}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
              aria-label="Fechar Prefeitura"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Abas */}
        <div className="flex items-center gap-1 px-4 pt-2.5 border-b border-slate-800 bg-slate-950 overflow-x-auto">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => openCityHall(t.id)}
                data-testid={`cityhall-tab-${t.id}`}
                className={`px-3 py-2 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-sky-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.badge !== undefined && t.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500/90 text-white text-[10px] font-bold">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Conteúdo */}
        <div className="p-4 overflow-y-auto space-y-4">
          {tab === 'overview' && (
            <>
              {/* Banner de modo atual */}
              <div
                className={`rounded-xl p-3 border text-xs flex items-center justify-between gap-3 ${
                  sandboxMode
                    ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                }`}
              >
                <div>
                  <div className="font-bold">
                    {sandboxMode
                      ? 'Modo Livre ativo (Construções ilimitadas)'
                      : 'Modo Prefeitura ativo (Economia & Gestão Real)'}
                  </div>
                  <div className="text-[11px] opacity-85 mt-0.5">
                    {sandboxMode
                      ? 'Você ainda pode acompanhar a demanda R/C/I e alertas aqui, ou ativar o Modo Prefeitura quando quiser gerenciar dinheiro e impostos.'
                      : 'Construções consomem caixa, impostos arrecadam por ciclo e a população cresce conforme energia, água, ruas e serviços.'}
                  </div>
                </div>
                <button
                  disabled={Boolean(cityMode)} title={cityMode ? 'Regra definida ao criar a partida' : undefined}
                  onClick={() => setSandboxMode(!sandboxMode)}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {sandboxMode ? 'Ativar Economia' : 'Voltar p/ Livre'}
                </button>
              </div>

              {/* Porte da cidade */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-400" />
                    Porte da Cidade: <span className="text-sky-300">{economy.cityTier}</span>
                  </span>
                  <span className="text-slate-300 tabular-nums">
                    {economy.population.toLocaleString('pt-BR')}
                    {economy.nextTierPop
                      ? ` / ${economy.nextTierPop.toLocaleString('pt-BR')} hab. para o próximo nível`
                      : ' hab. (Nível máximo!)'}
                  </span>
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all duration-300"
                    style={{ width: `${tierProgress}%` }}
                  />
                </div>
              </div>

              {/* Barras de Demanda R/C/I */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Demanda Urbana em Tempo Real (R / C / I)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <DemandBar
                    short="R"
                    label="Residencial"
                    value={economy.demand.residential}
                    colorClass="bg-emerald-400"
                    tipHigh="Alta procura por moradia! Construa casas ou prédios perto de ruas."
                    tipLow="Moradias suficientes. Crie empregos ou reduza o IPTU para atrair moradores."
                  />
                  <DemandBar
                    short="C"
                    label="Comercial"
                    value={economy.demand.commercial}
                    colorClass="bg-sky-400"
                    tipHigh="Consumidores procuram lojas! Construa Padarias, Mercados ou Escritórios."
                    tipLow="Comércio abastecido. Aumente a população ou adicione parques para aquecer o varejo."
                  />
                  <DemandBar
                    short="I"
                    label="Industrial"
                    value={economy.demand.industrial}
                    colorClass="bg-amber-400"
                    tipHigh="Mão de obra disponível! Construa Fábricas ou Galpões (longe de escolas/hospitais)."
                    tipLow="Produção industrial estável no momento."
                  />
                </div>
              </div>

              {/* Indicadores de infraestrutura e cobertura */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2.5">
                  <Zap className="w-4 h-4 text-yellow-400 shrink-0" />
                  <div>
                    <div className="text-slate-400 text-[10px]">Energia</div>
                    <div className="font-bold text-white tabular-nums">
                      {economy.powerProduced} / {economy.powerConsumed} MW
                    </div>
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2.5">
                  <Droplets className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-slate-400 text-[10px]">Água</div>
                    <div className="font-bold text-white tabular-nums">
                      {economy.waterProduced} / {economy.waterConsumed} m³
                    </div>
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-slate-400 text-[10px]">Empregos / Desemp.</div>
                    <div className="font-bold text-white tabular-nums">
                      {economy.jobs} / <span className={economy.unemployed > 8 ? 'text-amber-400' : 'text-emerald-400'}>{economy.unemployed}</span>
                    </div>
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2.5">
                  <HeartPulse className="w-4 h-4 text-rose-400 shrink-0" />
                  <div>
                    <div className="text-slate-400 text-[10px]">Cobertura Saúde</div>
                    <div className="font-bold text-white tabular-nums">{economy.healthCoverage}%</div>
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2.5">
                  <GraduationCap className="w-4 h-4 text-indigo-400 shrink-0" />
                  <div>
                    <div className="text-slate-400 text-[10px]">Educação</div>
                    <div className="font-bold text-white tabular-nums">{economy.educationCoverage}%</div>
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2.5">
                  <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-slate-400 text-[10px]">Segurança</div>
                    <div className="font-bold text-white tabular-nums">{economy.safetyCoverage}%</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'budget' && (
            <>
              {/* Resumo do caixa */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">Caixa Municipal</div>
                  <div className="text-lg font-black text-amber-300 tabular-nums">
                    ${economy.money.toLocaleString('pt-BR')}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {sandboxMode ? 'Modo Livre (não debita)' : 'Ativo no Modo Prefeitura'}
                  </div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">Arrecadação / Ciclo</div>
                  <div className="text-lg font-black text-emerald-400 tabular-nums">
                    +${economy.incomePerTick.toLocaleString('pt-BR')}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Despesas: -${economy.expensesPerTick.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-col justify-between">
                  <div>
                    <div className="text-[11px] text-slate-400">Saldo Líquido / Ciclo</div>
                    <div
                      className={`text-lg font-black tabular-nums ${
                        economy.netPerTick >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {economy.netPerTick >= 0 ? '+' : ''}
                      ${economy.netPerTick.toLocaleString('pt-BR')}
                    </div>
                  </div>
                  {!sandboxMode && (
                    <button
                      onClick={takeEmergencyGrant}
                      className="mt-2 px-2.5 py-1 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      + Verba Estadual ($10.000)
                    </button>
                  )}
                </div>
              </div>

              {/* Controle de Impostos */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                    Alíquotas de Impostos (5% a 20%)
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Felicidade atual: <strong className="text-white">{economy.happiness}%</strong>
                  </span>
                </div>

                {taxRows.map((row) => {
                  const rate = taxRates[row.key];
                  const mood = taxMoodLabel(rate);
                  return (
                    <div key={row.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200">{row.label}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[11px] font-semibold ${mood.cls}`}>{mood.text}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-800 font-bold text-white tabular-nums">
                            {rate}%
                          </span>
                          <span className="text-[11px] text-emerald-400 tabular-nums w-20 text-right">
                            +${row.income}/ciclo
                          </span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={20}
                        step={1}
                        value={rate}
                        onChange={(e) => setTaxRate(row.key, Number(e.target.value))}
                        data-testid={`tax-slider-${row.key}`}
                        className={`w-full cursor-pointer ${row.color}`}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Detalhamento de despesas */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Despesas de Manutenção por Setor
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                  {[
                    { label: 'Vias/Ruas', val: economy.expenseBreakdown.roads },
                    { label: 'Energia/Água', val: economy.expenseBreakdown.utilities },
                    { label: 'Serviços', val: economy.expenseBreakdown.services },
                    { label: 'Parques/Lazer', val: economy.expenseBreakdown.leisure },
                    { label: 'Militar', val: economy.expenseBreakdown.military },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="bg-slate-950/80 border border-slate-800 rounded-lg p-2 text-center"
                    >
                      <div className="text-[10px] text-slate-400">{item.label}</div>
                      <div className="font-bold text-rose-300 tabular-nums mt-0.5">
                        -${item.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'alerts' && (
            <div className="space-y-2.5">
              {economy.activeAlerts.length === 0 ? (
                <div className="bg-emerald-950/35 border border-emerald-500/40 rounded-xl p-6 text-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
                  <div className="text-sm font-bold text-emerald-200">
                    Nenhum problema crítico detectado!
                  </div>
                  <p className="text-xs text-emerald-200/75 mt-1">
                    Energia, água, acessos viários e serviços públicos estão equilibrados na sua cidade.
                  </p>
                </div>
              ) : (
                economy.activeAlerts.map((alert) => {
                  const isDanger = alert.severity === 'danger';
                  const isWarn = alert.severity === 'warning';
                  return (
                    <div
                      key={alert.key}
                      className={`rounded-xl border p-3 flex items-start gap-2.5 ${
                        isDanger
                          ? 'bg-rose-950/40 border-rose-500/50 text-rose-100'
                          : isWarn
                          ? 'bg-amber-950/35 border-amber-500/45 text-amber-100'
                          : 'bg-sky-950/35 border-sky-500/40 text-sky-100'
                      }`}
                    >
                      {isDanger || isWarn ? (
                        <AlertTriangle
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isDanger ? 'text-rose-400' : 'text-amber-400'
                          }`}
                        />
                      ) : (
                        <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
                      )}
                      <div>
                        <div className="text-xs font-bold">{alert.title}</div>
                        <div className="text-[11px] opacity-85 mt-0.5">{alert.message}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'departments' && (() => {
            const nonRoadCount = Object.keys(buildings).length;
            const impact = computeDepartmentImpact(departmentBudgets, Math.max(1, Math.round(nonRoadCount * 0.6)));
            const avgTax = (taxRates.residential + taxRates.commercial + taxRates.industrial) / 3;
            const approvalPct = computePopularApproval({
              happiness: economy.happiness,
              unemploymentRate: popSim.unemploymentRatePct,
              avgTaxRate: avgTax,
              activeDisastersCount,
              averageFundingPct: impact.averageFundingPct,
            });
            return (
              <div className="space-y-3" data-testid="cityhall-departments-panel">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-slate-900/90 border border-amber-400/30 p-3">
                    <div className="text-[11px] text-slate-400">Aprovação Popular</div>
                    <div className={`text-xl font-black mt-0.5 ${approvalPct >= 70 ? 'text-emerald-400' : approvalPct >= 45 ? 'text-amber-300' : 'text-rose-400'}`}>
                      {approvalPct}%
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Baseada em satisfação, impostos, empregos e serviços
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/90 border border-slate-700 p-3">
                    <div className="text-[11px] text-slate-400">Financiamento Médio</div>
                    <div className="text-xl font-black text-sky-300 mt-0.5">{impact.averageFundingPct}%</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Impacto na felicidade: {impact.happinessDelta >= 0 ? '+' : ''}{impact.happinessDelta} pts
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/90 border border-slate-700 p-3">
                    <div className="text-[11px] text-slate-400">Impacto na Folha Diária</div>
                    <div className={`text-xl font-black mt-0.5 ${impact.dailyBudgetDelta <= 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {impact.dailyBudgetDelta > 0 ? '-' : '+'}₡ {Math.abs(impact.dailyBudgetDelta).toLocaleString('pt-BR')}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {sandboxMode ? 'Modo Livre (sem débito real)' : 'Aplicado no fechamento diário'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {MUNICIPAL_DEPARTMENTS.map((dept) => {
                    const val = departmentBudgets[dept.id] ?? 100;
                    return (
                      <div key={dept.id} className="rounded-xl bg-slate-900/85 border border-slate-800 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-white">{dept.name}</div>
                            <div className="text-[11px] text-slate-400">{dept.description}</div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-lg text-xs font-black tabular-nums ${val >= 115 ? 'bg-emerald-500/20 text-emerald-300' : val <= 85 ? 'bg-rose-500/20 text-rose-300' : 'bg-sky-500/20 text-sky-300'}`}>
                            {val}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={150}
                          step={5}
                          value={val}
                          onChange={(e) => setDepartmentBudget(dept.id, Number(e.target.value))}
                          className="w-full mt-2 accent-amber-400 cursor-pointer"
                          aria-label={`Orçamento de ${dept.name}`}
                        />
                        <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                          <span>50% (Corte)</span>
                          <span>100% (Padrão)</span>
                          <span>150% (Investimento)</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {tab === 'policies' && (() => {
            const mods = computeCityPolicyModifiers(activePolicyIds);
            const taxPct = Math.round((mods.taxMultiplier - 1) * 100);
            const maintPct = Math.round((mods.maintenanceMultiplier - 1) * 100);
            return (
              <div className="space-y-3" data-testid="cityhall-policies-panel">
                <div className="rounded-xl bg-slate-900/90 border border-amber-400/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-amber-300">
                      Leis & Decretos Municipais ({mods.activeCount} ativo{mods.activeCount === 1 ? '' : 's'})
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Sancione políticas públicas com impacto direto em felicidade, arrecadação e manutenção.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-emerald-300">
                      Felicidade: {mods.happinessDelta >= 0 ? '+' : ''}{mods.happinessDelta}%
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-sky-300">
                      Impostos: {taxPct >= 0 ? '+' : ''}{taxPct}%
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-amber-300">
                      Custo: ₡ {mods.dailyCost}/dia{maintPct !== 0 ? ` (${maintPct}% manut.)` : ''}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CITY_POLICIES.map((policy) => {
                    const active = activePolicyIds.includes(policy.id);
                    return (
                      <div
                        key={policy.id}
                        className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition ${
                          active
                            ? 'bg-emerald-950/35 border-emerald-400/55 shadow-lg'
                            : 'bg-slate-900/85 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300/90">
                                {policy.category}
                              </span>
                              <h3 className="text-xs font-bold text-white leading-tight mt-0.5">
                                {policy.name}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleCityPolicy(policy.id)}
                              data-testid={`policy-toggle-${policy.id}`}
                              className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                active
                                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                              }`}
                            >
                              {active ? 'Ativa' : 'Ativar'}
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                            {policy.summary}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/80">
                          {policy.effectsLabel.map((eff) => (
                            <span
                              key={eff}
                              className="px-2 py-0.5 rounded-md bg-slate-950/90 border border-slate-700/80 text-[10px] font-semibold text-slate-200"
                            >
                              {eff}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {tab === 'city' && (
            <div className="space-y-4">
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 space-y-2">
                <label className="text-xs font-bold text-slate-200 block">
                  Nome da Cidade
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    maxLength={32}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
                    placeholder="Ex: Nova Curitiba"
                  />
                  <button
                    onClick={() => renameCity(draftName)}
                    className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Renomear
                  </button>
                </div>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-slate-200">
                  Backup & Compartilhar Mapa (.json)
                </div>
                <p className="text-[11px] text-slate-400">
                  Exporte sua cidade para enviar a amigos ou fazer backup no computador, e importe qualquer arquivo salvo a qualquer momento.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleExport}
                    className="px-3 py-2 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar Cidade (.json)
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Importar Cidade (.json)
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
