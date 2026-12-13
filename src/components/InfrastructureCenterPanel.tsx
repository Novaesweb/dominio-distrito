import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpCircle,
  BarChart3,
  Bus,
  CloudSun,
  Droplets,
  Eraser,
  Eye,
  EyeOff,
  Factory,
  GraduationCap,
  HeartPulse,
  Layers,
  Plus,
  Radio,
  Recycle,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import type { InfraBuildTool, InfraLayerView, InfrastructureSubcategory } from '../types/game';

interface TabDef {
  id: Exclude<InfraLayerView, null>;
  label: string;
  color: string;
  badgeBg: string;
  icon: React.ReactNode;
}

const TABS: TabDef[] = [
  { id: 'power', label: 'Energia', color: 'text-yellow-300', badgeBg: 'bg-yellow-500/20 border-yellow-400/50', icon: <Zap className="w-3.5 h-3.5" /> },
  { id: 'water', label: 'Água', color: 'text-sky-300', badgeBg: 'bg-sky-500/20 border-sky-400/50', icon: <Droplets className="w-3.5 h-3.5" /> },
  { id: 'sewage', label: 'Esgoto', color: 'text-purple-300', badgeBg: 'bg-purple-500/20 border-purple-400/50', icon: <Wrench className="w-3.5 h-3.5" /> },
  { id: 'waste', label: 'Lixo', color: 'text-emerald-300', badgeBg: 'bg-emerald-500/20 border-emerald-400/50', icon: <Recycle className="w-3.5 h-3.5" /> },
  { id: 'internet', label: 'Internet', color: 'text-orange-300', badgeBg: 'bg-orange-500/20 border-orange-400/50', icon: <Wifi className="w-3.5 h-3.5" /> },
  { id: 'security', label: 'Segurança', color: 'text-blue-300', badgeBg: 'bg-blue-500/20 border-blue-400/50', icon: <Shield className="w-3.5 h-3.5" /> },
  { id: 'health', label: 'Saúde', color: 'text-rose-300', badgeBg: 'bg-rose-500/20 border-rose-400/50', icon: <HeartPulse className="w-3.5 h-3.5" /> },
  { id: 'education', label: 'Educação', color: 'text-indigo-300', badgeBg: 'bg-indigo-500/20 border-indigo-400/50', icon: <GraduationCap className="w-3.5 h-3.5" /> },
  { id: 'transit', label: 'Transporte', color: 'text-cyan-300', badgeBg: 'bg-cyan-500/20 border-cyan-400/50', icon: <Bus className="w-3.5 h-3.5" /> },
  { id: 'traffic', label: 'Tráfego', color: 'text-amber-300', badgeBg: 'bg-amber-500/20 border-amber-400/50', icon: <Activity className="w-3.5 h-3.5" /> },
  { id: 'pollution', label: 'Poluição', color: 'text-red-300', badgeBg: 'bg-red-500/20 border-red-400/50', icon: <Factory className="w-3.5 h-3.5" /> },
  { id: 'land_value', label: 'Valor Solo', color: 'text-lime-300', badgeBg: 'bg-lime-500/20 border-lime-400/50', icon: <Sparkles className="w-3.5 h-3.5" /> },
];

const BUS_LINE_COLORS = ['#38bdf8', '#22c55e', '#f59e0b', '#ec4899', '#a855f7', '#ef4444'];

export const InfrastructureCenterPanel: React.FC = () => {
  const cityMode = useGameStore((s) => s.cityMode);
  const showInfraCenter = useGameStore((s) => s.showInfraCenter);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const activeLayer = useGameStore((s) => s.activeInfraLayer) ?? 'power';
  const activeTool = useGameStore((s) => s.activeInfraTool);
  const urbanNeedsEnabled = useGameStore((s) => s.urbanNeedsEnabled);
  const showBuildingAlerts = useGameStore((s) => s.showBuildingAlerts);
  const sim = useGameStore((s) => s.infraSim);
  const buildings = useGameStore((s) => s.buildings);
  const busLines = useGameStore((s) => s.busLines);
  const inspectedNetwork = useGameStore((s) => s.inspectedNetwork);

  const setShowInfraCenter = useGameStore((s) => s.setShowInfraCenter);
  const setActiveInfraLayer = useGameStore((s) => s.setActiveInfraLayer);
  const setActiveInfraTool = useGameStore((s) => s.setActiveInfraTool);
  const setUrbanNeedsEnabled = useGameStore((s) => s.setUrbanNeedsEnabled);
  const toggleBuildingAlerts = useGameStore((s) => s.toggleBuildingAlerts);
  const setActiveCategory = useGameStore((s) => s.setActiveCategory);
  const setActiveInfraSubcategory = useGameStore((s) => s.setActiveInfraSubcategory);
  const selectBuildingToBuild = useGameStore((s) => s.selectBuildingToBuild);
  const setShowBuildMenu = useGameStore((s) => s.setShowBuildMenu);
  const createBusLine = useGameStore((s) => s.createBusLine);
  const deleteBusLine = useGameStore((s) => s.deleteBusLine);
  const clearInspectedNetwork = useGameStore((s) => s.clearInspectedNetwork);
  const toggleHistoryModal = useGameStore((s) => s.toggleHistoryModal);

  const [lineName, setLineName] = useState('');
  const [lineColor, setLineColor] = useState(BUS_LINE_COLORS[0]);
  const [selectedStopUids, setSelectedStopUids] = useState<string[]>([]);

  const busStops = useMemo(
    () =>
      Object.values(buildings)
        .filter((b) => b.defId === 'infra_bus_stop')
        .sort((a, b) => a.x + a.y - (b.x + b.y)),
    [buildings]
  );

  const trafficMetrics = useMemo(() => {
    const entries = Object.values(sim.roadCongestionByKey);
    const total = entries.length;
    let fluid = 0;
    let moderate = 0;
    let congested = 0;
    for (const e of entries) {
      if (e.ratio >= 0.8) congested++;
      else if (e.ratio >= 0.45) moderate++;
      else fluid++;
    }
    return { total, fluid, moderate, congested };
  }, [sim.roadCongestionByKey]);

  if (uiHidden || !showInfraCenter) return null;

  const openFacilityBuilder = (
    cat: 'infrastructure' | 'services' | 'leisure',
    defId: string,
    infraSub?: InfrastructureSubcategory
  ) => {
    setActiveInfraTool(null);
    setActiveCategory(cat);
    if (infraSub) setActiveInfraSubcategory(infraSub);
    selectBuildingToBuild(defId);
    setShowBuildMenu(true);
  };

  const renderToolBtn = (tool: Exclude<InfraBuildTool, null>, label: string, hint: string, accent: string) => (
    <button
      key={tool}
      type="button"
      onClick={() => setActiveInfraTool(activeTool === tool ? null : tool)}
      data-testid={`infra-tool-${tool}`}
      className={`p-2 rounded-lg border text-left transition cursor-pointer ${
        activeTool === tool
          ? `${accent} text-white shadow`
          : 'bg-[#0b1830] hover:bg-[#13294d] border-sky-400/20 text-slate-200'
      }`}
    >
      <div className="text-[11px] font-bold leading-tight">{label}</div>
      <div className="text-[9px] text-slate-400 mt-0.5 leading-tight">{hint}</div>
    </button>
  );

  const renderUtilityStats = (
    unit: string,
    stats: {
      produced: number;
      consumed: number;
      available: number;
      utilizationPct: number;
      suppliedBuildings: number;
      unsuppliedBuildings: number;
      connectedSegments: number;
      disconnectedNetworks: number;
      overloaded: boolean;
    },
    segLabel: string
  ) => (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2">
          <div className="text-[9px] text-slate-400">Produzido</div>
          <div className="text-xs font-extrabold text-emerald-300 tabular-nums">
            {stats.produced} {unit}
          </div>
        </div>
        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2">
          <div className="text-[9px] text-slate-400">Consumido</div>
          <div className="text-xs font-extrabold text-amber-300 tabular-nums">
            {stats.consumed} {unit}
          </div>
        </div>
        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2">
          <div className="text-[9px] text-slate-400">Disponível</div>
          <div className="text-xs font-extrabold text-sky-300 tabular-nums">
            {stats.available} {unit}
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2 space-y-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-slate-300">Utilização da capacidade</span>
          <span className={`font-bold tabular-nums ${stats.overloaded ? 'text-rose-400' : 'text-emerald-300'}`}>
            {stats.utilizationPct}%
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full ${stats.overloaded ? 'bg-rose-500' : stats.utilizationPct > 80 ? 'bg-amber-400' : 'bg-emerald-400'}`}
            style={{ width: `${Math.min(100, stats.utilizationPct)}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="rounded-lg bg-[#0c1c38]/80 border border-sky-400/15 px-2 py-1.5 flex justify-between">
          <span className="text-slate-400">Abastecidas</span>
          <span className="font-bold text-emerald-300">{stats.suppliedBuildings}</span>
        </div>
        <div className="rounded-lg bg-[#0c1c38]/80 border border-sky-400/15 px-2 py-1.5 flex justify-between">
          <span className="text-slate-400">Sem cobertura</span>
          <span className={`font-bold ${stats.unsuppliedBuildings > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
            {stats.unsuppliedBuildings}
          </span>
        </div>
        <div className="rounded-lg bg-[#0c1c38]/80 border border-sky-400/15 px-2 py-1.5 flex justify-between">
          <span className="text-slate-400">{segLabel}</span>
          <span className="font-bold text-sky-300">{stats.connectedSegments}</span>
        </div>
        <div className="rounded-lg bg-[#0c1c38]/80 border border-sky-400/15 px-2 py-1.5 flex justify-between">
          <span className="text-slate-400">Redes isoladas</span>
          <span className={`font-bold ${stats.disconnectedNetworks > 0 ? 'text-amber-300' : 'text-slate-300'}`}>
            {stats.disconnectedNetworks}
          </span>
        </div>
      </div>

      {(stats.overloaded || stats.disconnectedNetworks > 0) && (
        <div className="rounded-lg bg-rose-950/60 border border-rose-400/40 px-2.5 py-2 text-[10px] text-rose-100 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
          <span>
            {stats.overloaded
              ? 'Alerta de sobrecarga! Construa novas instalações ou evolua as existentes.'
              : 'Existem redes desconectadas de uma fonte ativa (destacadas em cinza no mapa).'}
          </span>
        </div>
      )}
    </div>
  );

  const renderServiceStats = (
    title: string,
    srv: {
      capacity: number;
      demand: number;
      coveredBuildings: number;
      uncoveredBuildings: number;
      facilities: number;
      utilizationPct: number;
      overloaded: boolean;
    },
    buttons: Array<{ label: string; cat: 'infrastructure' | 'services' | 'leisure'; defId: string; sub?: InfrastructureSubcategory }>
  ) => (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2">
          <div className="text-[9px] text-slate-400">Unidades</div>
          <div className="text-xs font-extrabold text-white">{srv.facilities}</div>
        </div>
        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2">
          <div className="text-[9px] text-slate-400">Capacidade</div>
          <div className="text-xs font-extrabold text-emerald-300">{srv.capacity}</div>
        </div>
        <div className="rounded-lg bg-[#0c1c38] border border-sky-400/20 p-2">
          <div className="text-[9px] text-slate-400">Uso</div>
          <div className="text-xs font-extrabold text-sky-300">{srv.utilizationPct}%</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="rounded-lg bg-[#0c1c38]/80 border border-sky-400/15 px-2 py-1.5 flex justify-between">
          <span className="text-slate-400">Atendidas ({title})</span>
          <span className="font-bold text-emerald-300">{srv.coveredBuildings}</span>
        </div>
        <div className="rounded-lg bg-[#0c1c38]/80 border border-sky-400/15 px-2 py-1.5 flex justify-between">
          <span className="text-slate-400">Sem atendimento</span>
          <span className={`font-bold ${srv.uncoveredBuildings > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
            {srv.uncoveredBuildings}
          </span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {buttons.map((btn) => (
          <button
            key={btn.defId}
            type="button"
            onClick={() => openFacilityBuilder(btn.cat, btn.defId, btn.sub)}
            className="py-2 px-2.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-100 text-[11px] font-bold cursor-pointer transition"
          >
            + {btn.label}
          </button>
        ))}
      </div>
    </div>
  );

  const toggleStopSelection = (uid: string) => {
    setSelectedStopUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreateBusLine = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = createBusLine(
      lineName || `Linha ${busLines.length + 1}`,
      lineColor,
      selectedStopUids
    );
    if (ok) {
      setLineName('');
      setSelectedStopUids([]);
      setLineColor(BUS_LINE_COLORS[(busLines.length + 1) % BUS_LINE_COLORS.length]);
    }
  };

  return (
    <aside
      data-testid="infra-center-panel"
      className="fixed left-14 top-[calc(var(--topbar-h,56px)+8px)] z-26 w-96 max-w-[calc(100vw-4.5rem)] max-h-[calc(100vh-var(--topbar-h,56px)-190px)] overflow-y-auto custom-scroll rounded-2xl bg-[#081326]/96 border border-sky-400/35 shadow-2xl backdrop-blur-md p-3.5 text-slate-100 space-y-3"
    >
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-sky-400/15">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
            <Sliders className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-white leading-tight">
              Central de Infraestrutura
            </h2>
            <p className="text-[10px] text-slate-400">
              Redes, tráfego, ônibus, poluição e valorização do solo
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowInfraCenter(false)}
          data-testid="btn-close-infra-center"
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          title="Fechar e voltar à visualização normal"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Clima & Eficiência + Botão de Gráficos Históricos */}
      <div className="flex items-center gap-1.5">
        <div className="flex-1 rounded-lg bg-[#0c1c38] border border-sky-400/20 px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] text-sky-200 min-w-0">
          <CloudSun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="truncate font-semibold">{sim.weatherModifiers.label}</span>
        </div>
        <button
          type="button"
          onClick={toggleHistoryModal}
          data-testid="btn-open-history-modal"
          className="py-1.5 px-2.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-100 text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition"
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Gráficos</span>
        </button>
      </div>

      {/* Controles rápidos: Ativar necessidades urbanas + Ocultar/exibir avisos */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={cityMode === 'survival'} title={cityMode === 'survival' ? 'Regra definida ao criar a partida' : undefined}
                  onClick={() => setUrbanNeedsEnabled(!urbanNeedsEnabled)}
          data-testid="btn-toggle-urban-needs"
          className={`flex-1 py-1.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-between cursor-pointer transition ${
            urbanNeedsEnabled
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-[#0c1c38] border-sky-400/20 text-slate-300'
          }`}
        >
          <span>Necessidades urbanas</span>
          <span className="text-[10px] uppercase">{urbanNeedsEnabled ? 'Ativo' : 'Modo Livre'}</span>
        </button>
        <button
          type="button"
          onClick={toggleBuildingAlerts}
          data-testid="btn-toggle-building-alerts"
          title="Exibir ou ocultar avisos flutuantes acima das construções"
          className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition ${
            showBuildingAlerts
              ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
              : 'bg-[#0c1c38] border-sky-400/20 text-slate-400'
          }`}
        >
          {showBuildingAlerts ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>Avisos</span>
        </button>
      </div>

      {/* Inspetor de Segmento ao vivo (clique em qualquer cano/poste/cabo no mapa) */}
      {inspectedNetwork && (
        <div
          data-testid="network-inspector-card"
          className="rounded-xl bg-[#0d2240] border border-cyan-400/45 p-2.5 space-y-1.5 text-[10px]"
        >
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-cyan-200 uppercase tracking-wider">
              Inspetor ({inspectedNetwork.x}, {inspectedNetwork.y}) —{' '}
              {inspectedNetwork.kind === 'power'
                ? 'Energia'
                : inspectedNetwork.kind === 'water'
                ? 'Água'
                : inspectedNetwork.kind === 'sewage'
                ? 'Esgoto'
                : 'Internet'}
            </span>
            <button
              type="button"
              onClick={clearInspectedNetwork}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Status do ramal</span>
            <span className={`font-bold ${inspectedNetwork.energized ? 'text-emerald-300' : 'text-rose-400'}`}>
              {inspectedNetwork.energized ? 'Ativo / Pressurizado' : 'Desconectado'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Carga da sub-rede</span>
            <span className="font-bold text-white tabular-nums">
              {inspectedNetwork.demand} / {inspectedNetwork.capacity} ({inspectedNetwork.utilizationPct}%)
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Construções atendidas</span>
            <span className="font-bold text-sky-300">{inspectedNetwork.connectedBuildings}</span>
          </div>
          {inspectedNetwork.producerNames.length > 0 && (
            <div className="text-slate-300 pt-1 border-t border-sky-400/15">
              <span className="text-slate-400">Fontes: </span>
              {inspectedNetwork.producerNames.join(', ')}
            </div>
          )}
        </div>
      )}

      {/* Abas das 12 camadas */}
      <div className="grid grid-cols-3 gap-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveInfraLayer(t.id)}
            data-testid={`infra-tab-${t.id}`}
            className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
              activeLayer === t.id
                ? `${t.badgeBg} ${t.color}`
                : 'bg-[#0c1c38]/70 border-sky-400/15 text-slate-300 hover:bg-[#13294d]'
            }`}
          >
            {t.icon}
            <span className="truncate">{t.label}</span>
          </button>
        ))}
      </div>

      {/* Conteúdo específico de cada camada */}
      {activeLayer === 'power' && (
        <div className="space-y-2.5">
          {renderUtilityStats('MW', sim.power, 'Nós energizados')}
          <div className="text-[10px] font-bold uppercase tracking-wider text-yellow-300">
            Rede Elétrica (Arraste ou clique em um nó para inspecionar)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {renderToolBtn('power_pole', 'Poste Elétrico', 'Distribuição urbana contínua', 'bg-yellow-500/25 border-yellow-400')}
            {renderToolBtn('power_tower', 'Torre Transmissão', 'Alcance ampliado (5 lotes)', 'bg-yellow-500/25 border-yellow-400')}
            {renderToolBtn('power_cable', 'Cabo Aéreo', 'Liga trechos entre postes', 'bg-yellow-500/25 border-yellow-400')}
            {renderToolBtn('power_underground', 'Cabo Subterrâneo', 'Invisível no modo normal', 'bg-yellow-500/25 border-yellow-400')}
            {renderToolBtn('power_substation', 'Subestação Compacta', 'Expande raio de distribuição', 'bg-yellow-500/25 border-yellow-400')}
            {renderToolBtn('infra_erase', 'Remover segmento', 'Apagar rede elétrica', 'bg-rose-500/25 border-rose-400')}
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button type="button" onClick={() => openFacilityBuilder('infrastructure', 'infra_solar', 'energy')} className="py-1.5 px-2 rounded-lg bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-400/35 text-yellow-200 text-[10px] font-bold cursor-pointer">+ Usina Solar</button>
            <button type="button" onClick={() => openFacilityBuilder('infrastructure', 'infra_wind', 'energy')} className="py-1.5 px-2 rounded-lg bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-400/35 text-yellow-200 text-[10px] font-bold cursor-pointer">+ Torre Eólica</button>
            <button type="button" onClick={() => openFacilityBuilder('infrastructure', 'infra_power', 'energy')} className="py-1.5 px-2 rounded-lg bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-400/35 text-yellow-200 text-[10px] font-bold cursor-pointer">+ Usina Energia</button>
            <button type="button" onClick={() => openFacilityBuilder('infrastructure', 'infra_substation', 'energy')} className="py-1.5 px-2 rounded-lg bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-400/35 text-yellow-200 text-[10px] font-bold cursor-pointer">+ Subestação</button>
          </div>
        </div>
      )}

      {activeLayer === 'water' && (
        <div className="space-y-2.5">
          {renderUtilityStats('m³', sim.water, 'Tubos conectados')}
          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
            Tubulação Subterrânea de Água (Azul)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {renderToolBtn('water_pipe', 'Tubulação de Água', 'Arraste sob ruas e bairros', 'bg-sky-500/25 border-sky-400')}
            {renderToolBtn('utility_trench', 'Vala Completa', 'Água + Esgoto + Fibra juntos!', 'bg-cyan-500/25 border-cyan-400')}
          </div>
          <button
            type="button"
            onClick={() => setActiveInfraTool(activeTool === 'infra_erase' ? null : 'infra_erase')}
            className={`w-full py-1.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTool === 'infra_erase'
                ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                : 'bg-[#0b1830] border-sky-400/20 text-slate-300'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" /> Remover tubulação de água
          </button>
          <button
            type="button"
            onClick={() => openFacilityBuilder('infrastructure', 'infra_water', 'water')}
            className="w-full py-2 px-3 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-100 text-xs font-bold cursor-pointer"
          >
            + Construir Estação de Água
          </button>
        </div>
      )}

      {activeLayer === 'sewage' && (
        <div className="space-y-2.5">
          {renderUtilityStats('m³', sim.sewage, 'Tubos de esgoto')}
          <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
            Rede Subterrânea de Esgoto Independente (Roxa)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {renderToolBtn('sewage_pipe', 'Tubulação de Esgoto', 'Independente da rede azul', 'bg-purple-500/25 border-purple-400')}
            {renderToolBtn('utility_trench', 'Vala Completa', 'Água + Esgoto + Fibra juntos!', 'bg-cyan-500/25 border-cyan-400')}
          </div>
          <button
            type="button"
            onClick={() => setActiveInfraTool(activeTool === 'infra_erase' ? null : 'infra_erase')}
            className={`w-full py-1.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTool === 'infra_erase'
                ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                : 'bg-[#0b1830] border-sky-400/20 text-slate-300'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" /> Remover tubulação de esgoto
          </button>
          <button
            type="button"
            onClick={() => openFacilityBuilder('infrastructure', 'infra_sanitation', 'sewage')}
            className="w-full py-2 px-3 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/45 text-purple-100 text-xs font-bold cursor-pointer"
          >
            + Construir Estação de Saneamento (ETE)
          </button>
        </div>
      )}

      {activeLayer === 'waste' && (
        <div className="space-y-2.5">
          {renderUtilityStats('t', sim.waste, 'Centrais ativas')}
          <div className="rounded-lg bg-emerald-950/40 border border-emerald-400/30 px-2.5 py-2 text-[10px] text-emerald-100 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5 text-emerald-400" />
              Caminhões de coleta em operação
            </span>
            <span className="font-extrabold text-emerald-300">{sim.waste.activeTrucksTarget}</span>
          </div>
          <p className="text-[10px] text-slate-300 leading-relaxed">Ligue a empresa de limpeza e os imóveis pela mesma rede de ruas para ativar a coleta de lixo.</p>
          <button type="button" onClick={() => openFacilityBuilder('infrastructure', 'infra_waste_company', 'waste')} className="w-full py-2 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-[11px] font-bold cursor-pointer">+ Empresa de Limpeza Urbana</button>
          <div className="grid grid-cols-3 gap-1">
            <button type="button" onClick={() => openFacilityBuilder('infrastructure', 'infra_ecoponto', 'waste')} className="py-1.5 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-[10px] font-bold cursor-pointer">+ Ecoponto</button>
            <button type="button" onClick={() => openFacilityBuilder('infrastructure', 'infra_recycling', 'waste')} className="py-1.5 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-[10px] font-bold cursor-pointer">+ Reciclagem</button>
            <button type="button" onClick={() => openFacilityBuilder('infrastructure', 'infra_landfill', 'waste')} className="py-1.5 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-[10px] font-bold cursor-pointer">+ Aterro</button>
          </div>
        </div>
      )}

      {activeLayer === 'internet' && (
        <div className="space-y-2.5">
          {renderUtilityStats('pts', sim.internet, 'Cabos/Antenas ativas')}
          <div className="text-[10px] font-bold uppercase tracking-wider text-orange-300 flex items-center gap-1">
            <Radio className="w-3.5 h-3.5" /> Fibra Óptica (Laranja) & Antenas
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {renderToolBtn('internet_fiber', 'Fibra Óptica', 'Cabo subterrâneo independente', 'bg-orange-500/25 border-orange-400')}
            {renderToolBtn('internet_antenna', 'Antena Regional', 'Cobertura regional (raio 9)', 'bg-orange-500/25 border-orange-400')}
            {renderToolBtn('utility_trench', 'Vala Completa', 'Água + Esgoto + Fibra juntos!', 'bg-cyan-500/25 border-cyan-400')}
            {renderToolBtn('infra_erase', 'Remover segmento', 'Apagar fibra/antena', 'bg-rose-500/25 border-rose-400')}
          </div>
        </div>
      )}

      {activeLayer === 'security' &&
        renderServiceStats('Segurança', sim.services.security, [
          { label: 'Delegacia', cat: 'services', defId: 'service_police' },
          { label: 'Bombeiros', cat: 'services', defId: 'service_fire' },
          { label: 'Centro Segurança', cat: 'services', defId: 'service_security_center' },
          { label: 'Defesa Civil', cat: 'services', defId: 'service_civil_defense' },
        ])}

      {activeLayer === 'health' &&
        renderServiceStats('Saúde', sim.services.health, [
          { label: 'Hospital', cat: 'services', defId: 'service_hospital' },
          { label: 'Base SAMU', cat: 'services', defId: 'service_samu' },
        ])}

      {activeLayer === 'education' &&
        renderServiceStats('Educação', sim.services.education, [
          { label: 'Escola Pública', cat: 'services', defId: 'service_school' },
        ])}

      {activeLayer === 'transit' && (
        <div className="space-y-3">
          {renderServiceStats('Transporte', sim.services.transit, [
            { label: 'Terminal de Ônibus', cat: 'infrastructure', defId: 'infra_bus_stop', sub: 'transport' },
            { label: 'Heliponto Urbano', cat: 'infrastructure', defId: 'infra_heliport', sub: 'transport' },
            { label: 'Trilho Ferroviário', cat: 'infrastructure', defId: 'infra_rail_track', sub: 'railway' },
            { label: 'Estação Ferroviária', cat: 'infrastructure', defId: 'infra_train_station', sub: 'railway' },
          ])}

          {/* Criador de Linhas de Ônibus Reais */}
          <div className="rounded-xl bg-[#0c1c38] border border-cyan-400/25 p-2.5 space-y-2">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Bus className="w-3.5 h-3.5" /> Linhas de Ônibus Reais ({busLines.length})
            </div>

            {busStops.length < 2 ? (
              <p className="text-[10px] text-slate-400">
                Construa pelo menos 2 Terminais de Ônibus conectados por estradas para traçar linhas com ônibus coloridos circulando entre os pontos.
              </p>
            ) : (
              <form onSubmit={handleCreateBusLine} className="space-y-2">
                <input
                  type="text"
                  value={lineName}
                  onChange={(e) => setLineName(e.target.value)}
                  maxLength={28}
                  placeholder={`Ex.: Circular Centro (Linha ${busLines.length + 1})`}
                  data-testid="input-bus-line-name"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#071021] border border-cyan-400/25 text-xs text-white placeholder:text-slate-500"
                />
                <div className="flex items-center gap-1.5">
                  {BUS_LINE_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setLineColor(hex)}
                      className={`w-4 h-4 rounded-full border cursor-pointer ${
                        lineColor === hex ? 'border-white scale-115' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <span className="text-[9px] text-slate-400 ml-auto">
                    {selectedStopUids.length} parada(s)
                  </span>
                </div>
                <div className="max-h-24 overflow-y-auto custom-scroll space-y-1">
                  {busStops.map((st, idx) => {
                    const checked = selectedStopUids.includes(st.uid);
                    return (
                      <button
                        key={st.uid}
                        type="button"
                        onClick={() => toggleStopSelection(st.uid)}
                        className={`w-full px-2 py-1 rounded border text-left text-[10px] flex items-center justify-between cursor-pointer ${
                          checked
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 font-bold'
                            : 'bg-[#081326] border-sky-400/15 text-slate-300'
                        }`}
                      >
                        <span>Terminal #{idx + 1} ({st.x}, {st.y})</span>
                        <span>{checked ? '✓ Selecionado' : '+ Incluir'}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  disabled={selectedStopUids.length < 2}
                  data-testid="btn-create-bus-line"
                  className="w-full py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-[#071021] text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Criar Linha de Ônibus
                </button>
              </form>
            )}

            {busLines.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-sky-400/15">
                {busLines.map((line) => (
                  <div
                    key={line.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#081326] border border-sky-400/15 text-[10px]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: line.color }}
                      />
                      <span className="font-bold text-white truncate">{line.name}</span>
                      <span className="text-slate-400 shrink-0">
                        ({line.stopUids.length} pts • {line.routeCoords.length} vias)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteBusLine(line.id)}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer shrink-0"
                      title="Remover linha"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeLayer === 'traffic' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <div className="rounded-lg bg-[#0c1c38] border border-emerald-400/25 p-2">
              <div className="text-[9px] text-slate-400">Vias livres</div>
              <div className="text-xs font-extrabold text-emerald-300">{trafficMetrics.fluid}</div>
            </div>
            <div className="rounded-lg bg-[#0c1c38] border border-amber-400/25 p-2">
              <div className="text-[9px] text-slate-400">Moderado</div>
              <div className="text-xs font-extrabold text-amber-300">{trafficMetrics.moderate}</div>
            </div>
            <div className="rounded-lg bg-[#0c1c38] border border-rose-400/25 p-2">
              <div className="text-[9px] text-slate-400">Congestionado</div>
              <div className="text-xs font-extrabold text-rose-400">{trafficMetrics.congested}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveInfraTool(activeTool === 'road_upgrade' ? null : 'road_upgrade')}
            data-testid="infra-tool-road_upgrade"
            className={`w-full p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
              activeTool === 'road_upgrade'
                ? 'bg-emerald-500/25 border-emerald-400 text-white shadow'
                : 'bg-[#0b1830] hover:bg-[#13294d] border-emerald-400/30 text-slate-100'
            }`}
          >
            <ArrowUpCircle className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <div className="text-xs font-extrabold leading-tight">Promover Via (+1 nível sem demolir)</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Terra → Rural → Residencial → Rua → Avenida → Pista Dupla → Rodovia
              </div>
            </div>
          </button>

          <p className="text-[10px] text-slate-400">
            Linhas de ônibus ativas reduzem o congestionamento em 20% nas vias atendidas.
          </p>
        </div>
      )}

      {activeLayer === 'pollution' && (
        <div className="space-y-2.5">
          <div className="rounded-xl bg-[#0c1c38] border border-red-400/25 p-3 flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-400">Poluição média nas áreas urbanas</div>
              <div className={`text-lg font-extrabold tabular-nums ${sim.avgPollution > 35 ? 'text-rose-400' : 'text-emerald-300'}`}>
                {sim.avgPollution} / 100
              </div>
            </div>
            <Layers className="w-6 h-6 text-red-400/80" />
          </div>
          <p className="text-[10px] text-slate-300 leading-relaxed">
            Indústrias, aterros, usinas térmicas, esgoto sem tratamento e trânsito congestionado elevam a poluição. Parques, árvores, Centrais de Reciclagem e dias de chuva reduzem o índice.
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => openFacilityBuilder('leisure', 'park_plaza')}
              className="py-2 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-[11px] font-bold cursor-pointer"
            >
              + Praça / Parque
            </button>
            <button
              type="button"
              onClick={() => openFacilityBuilder('infrastructure', 'infra_recycling', 'waste')}
              className="py-2 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-[11px] font-bold cursor-pointer"
            >
              + Reciclagem
            </button>
          </div>
        </div>
      )}

      {activeLayer === 'land_value' && (
        <div className="space-y-2.5">
          <div className="rounded-xl bg-[#0c1c38] border border-amber-400/30 p-3 flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-400">Valorização média do solo</div>
              <div className="text-lg font-extrabold text-amber-300 tabular-nums">
                {sim.avgLandValue} / 100
              </div>
            </div>
            <Sparkles className="w-6 h-6 text-amber-300" />
          </div>
          <p className="text-[10px] text-slate-300 leading-relaxed">
            Regiões próximas a praias/rios, parques, praças, escolas, hospitais, avenidas arborizadas e com infraestrutura 100% atendida ganham destaque dourado no mapa.
          </p>
          <div className="flex items-center gap-2 text-[9px] text-slate-300 pt-1">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-amber-400" />Nobre (72+)</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-emerald-400" />Valorizado (56+)</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-sky-400" />Padrão (42+)</span>
          </div>
        </div>
      )}

      {/* Legenda de cores das redes */}
      <div className="pt-2 border-t border-sky-400/15 flex flex-wrap gap-2 text-[9px] text-slate-400">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-400" />Água</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-yellow-400" />Energia</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-400" />Esgoto</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-400" />Internet</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400" />Atendido</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-400" />Sem rede</span>
      </div>
    </aside>
  );
};
