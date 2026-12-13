import React, { useState } from 'react';
import {
  Briefcase,
  Building2,
  Car,
  ChevronDown,
  ChevronRight,
  Coins,
  Droplets,
  Flame,
  GraduationCap,
  Hammer,
  HeartPulse,
  Landmark,
  MapPin,
  Pencil,
  Radio,
  Shield,
  Smile,
  Trash2,
  TrendingUp,
  Users,
  Waves,
  X,
  Zap,
  Bus,
} from 'lucide-react';
import { BUILDING_MAP } from '../data/buildings';
import { formatUrbanCredits } from '../data/economyCatalog';
import { useGameStore } from '../store/useGameStore';

interface AccordionSectionProps {
  title: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  badge?: string;
  children: React.ReactNode;
}

const AccordionSection: React.FC<AccordionSectionProps> = ({
  title,
  icon,
  defaultOpen = true,
  badge,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-sky-400/15 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-sky-500/10 transition cursor-pointer"
      >
        <span className="flex items-center gap-2 text-xs font-bold text-slate-100">
          {icon}
          <span>{title}</span>
        </span>
        <span className="flex items-center gap-1.5">
          {badge && (
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/25 text-sky-300">
              {badge}
            </span>
          )}
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          )}
        </span>
      </button>
      {open && <div className="px-3 pb-3 pt-0.5 space-y-1.5">{children}</div>}
    </div>
  );
};

const StatRow: React.FC<{
  label: string;
  value: string;
  icon?: React.ReactNode;
  valueClass?: string;
}> = ({ label, value, icon, valueClass = 'text-slate-100' }) => (
  <div className="flex items-center justify-between gap-2 text-[11px] py-0.5">
    <span className="flex items-center gap-1.5 text-slate-400">
      {icon}
      <span>{label}</span>
    </span>
    <span className={`font-semibold tabular-nums ${valueClass}`}>{value}</span>
  </div>
);

export const CityOverviewPanel: React.FC = () => {
  const showCityPanel = useGameStore((s) => s.showCityPanel);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const selectedTile = useGameStore((s) => s.selectedTile);
  const selectedDistrictId = useGameStore((s) => s.selectedDistrictId);
  const cityName = useGameStore((s) => s.cityName);
  const tiles = useGameStore((s) => s.tiles);
  const buildings = useGameStore((s) => s.buildings);
  const districts = useGameStore((s) => s.districts);
  const showDistrictsOverlay = useGameStore((s) => s.showDistrictsOverlay);
  const economy = useGameStore((s) => s.economy);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const populationSimEnabled = useGameStore((s) => s.populationSimEnabled);
  const popSim = useGameStore((s) => s.popSim);
  const activeVehicleCount = useGameStore((s) => s.activeVehicleCount);
  const showBuildMenu = useGameStore((s) => s.showBuildMenu);
  const showMinimap = useGameStore((s) => s.showMinimap);
  const minimapExpanded = useGameStore((s) => s.minimapExpanded);

  const setShowCityPanel = useGameStore((s) => s.setShowCityPanel);
  const toggleConstructionCenter = useGameStore((s) => s.toggleConstructionCenter);
  const toggleDistrictsOverlay = useGameStore((s) => s.toggleDistrictsOverlay);
  const renameDistrict = useGameStore((s) => s.renameDistrict);
  const [editingDistrictId, setEditingDistrictId] = useState<string | null>(null);
  const [districtDraft, setDistrictDraft] = useState('');

  // Evita colisão quando o painel da construção selecionada está aberto
  if (uiHidden || !showCityPanel || selectedTile || selectedDistrictId) return null;

  const bottomReservedPx =
    (showBuildMenu ? 174 : 24) + (showMinimap ? (minimapExpanded ? 320 : 246) : 52);

  const allBuildings = Object.values(buildings);
  const totalBuildings = allBuildings.length;
  const evolvingList = allBuildings.filter((b) => Boolean(b.upgradeStartedAt && b.upgradeDurationMs));

  const buildableTiles = tiles.filter((t) => t.terrain !== 'water');
  const occupiedTilesCount = buildableTiles.filter((t) => Boolean(t.buildingUid)).length;
  const availableTilesCount = buildableTiles.length - occupiedTilesCount;
  const occupiedPct =
    buildableTiles.length > 0 ? Math.round((occupiedTilesCount / buildableTiles.length) * 100) : 0;

  // Contagens reais por categoria de infraestrutura e serviço público
  const powerUnits = allBuildings.filter((b) => (BUILDING_MAP[b.defId]?.powerDelta ?? 0) > 0).length;
  const waterUnits = allBuildings.filter((b) => (BUILDING_MAP[b.defId]?.waterDelta ?? 0) > 0).length;
  const sanitationUnits = allBuildings.filter(
    (b) => (BUILDING_MAP[b.defId]?.sanitationDelta ?? 0) > 0
  ).length;
  const transitUnits = allBuildings.filter(
    (b) => b.defId === 'infra_bus_stop' || b.defId === 'infra_heliport'
  ).length;

  const policeUnits = allBuildings.filter(
    (b) => b.defId === 'service_police' || b.defId === 'service_security_center'
  ).length;
  const fireUnits = allBuildings.filter((b) => b.defId === 'service_fire').length;
  const healthUnits = allBuildings.filter(
    (b) => b.defId === 'service_hospital' || b.defId === 'service_samu'
  ).length;
  const educationUnits = allBuildings.filter(
    (b) => b.defId === 'service_school' || b.defId === 'mega_university'
  ).length;
  const cityHallUnits = allBuildings.filter((b) => b.defId === 'service_city_hall').length;

  return (
    <aside
      data-testid="city-overview-panel"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{ '--overview-reserve': `${bottomReservedPx}px` } as React.CSSProperties}
      className={`game-city-overview game-panel-gold hud-sheet-up ${showMinimap ? minimapExpanded ? 'game-city-overview-map-expanded' : 'game-city-overview-map-visible' : ''} fixed left-2 right-2 bottom-[calc(var(--dock-h,0px)+var(--safe-bottom,0px)+10px)] max-h-[58dvh] md:left-auto md:bottom-auto md:right-[78px] md:top-[calc(var(--topbar-h,56px)+10px)] md:w-80 z-30 overflow-y-auto custom-scroll rounded-2xl text-slate-100`}
    >
      {/* Alça visual de Bottom Sheet no celular */}
      <div className="md:hidden flex justify-center pt-2 pb-0.5">
        <div className="w-10 h-1 rounded-full bg-amber-300/40" />
      </div>
      {/* Cabeçalho do Painel Direito */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-sky-400/20 bg-[#0c1c38]/90 sticky top-0 z-10">
        <div className="min-w-0">
          <div className="text-[9px] uppercase tracking-widest font-bold text-amber-300">
            Painel Estratégico
          </div>
          <h2 className="text-sm font-extrabold text-white truncate">Minha Cidade</h2>
        </div>
        <button
          type="button"
          onClick={() => setShowCityPanel(false)}
          data-testid="close-city-panel"
          title="Recolher painel Minha Cidade"
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-sky-500/15 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 1. Resumo da Cidade */}
      <AccordionSection
        title="Resumo da Cidade"
        icon={<Building2 className="w-3.5 h-3.5 text-sky-400" />}
        defaultOpen
        badge={economy.cityTier}
      >
        <StatRow label="Nome da cidade" value={cityName} valueClass="text-white" />
        <StatRow label="Classificação" value={economy.cityTier} valueClass="text-amber-300" />
        <StatRow
          label="Habitantes"
          value={economy.population.toLocaleString('pt-BR')}
          icon={<Users className="w-3 h-3 text-emerald-400" />}
          valueClass="text-emerald-300"
        />
        <StatRow label="Total de construções" value={`${totalBuildings}`} />
        <StatRow
          label="Veículos circulando"
          value={`${activeVehicleCount}`}
          icon={<Car className="w-3 h-3 text-sky-400" />}
          valueClass="text-sky-300"
        />
        <StatRow
          label="Obras / Evoluções ativas"
          value={`${evolvingList.length}`}
          icon={<Hammer className="w-3 h-3 text-amber-400" />}
          valueClass={evolvingList.length > 0 ? 'text-amber-300' : 'text-slate-300'}
        />

        {/* Barra de ocupação territorial */}
        <div className="pt-1.5 mt-1 border-t border-sky-400/10 space-y-1">
          <StatRow label="Área ocupada" value={`${occupiedTilesCount} lotes (${occupiedPct}%)`} />
          <StatRow
            label="Área disponível"
            value={`${availableTilesCount} lotes`}
            valueClass="text-emerald-300"
          />
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${Math.min(100, occupiedPct)}%` }}
            />
          </div>
        </div>

        {evolvingList.length > 0 && (
          <button
            type="button"
            onClick={toggleConstructionCenter}
            className="w-full mt-1 py-1.5 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-bold transition cursor-pointer"
          >
            Abrir Central de Obras ({evolvingList.length})
          </button>
        )}
      </AccordionSection>

      {/* 1B. População e Empregos (Parte 02 — Seção 15) */}
      <AccordionSection
        title="População e Empregos"
        icon={<Briefcase className="w-3.5 h-3.5 text-emerald-400" />}
        defaultOpen={populationSimEnabled}
        badge={
          populationSimEnabled
            ? `${popSim.employedWorkers}/${popSim.totalJobSlots} vagas`
            : 'Modo Livre'
        }
      >
        <div data-testid="city-population-jobs-section" className="space-y-1.5">
          {!populationSimEnabled && (
            <div className="rounded-lg bg-sky-950/50 border border-sky-400/25 px-2 py-1.5 text-[10px] text-sky-200/90 leading-snug">
              Modo Livre ativo (visualização informativa). Ative <strong>População e Empregos</strong> nas Configurações ou no Modo Econômico para ocupação gradual e contratação.
            </div>
          )}

          <StatRow
            label="População total"
            value={popSim.totalPopulation.toLocaleString('pt-BR')}
            icon={<Users className="w-3 h-3 text-emerald-400" />}
            valueClass="text-white"
          />
          <StatRow
            label="Capacidade residencial"
            value={`${popSim.totalResidentialCapacity.toLocaleString('pt-BR')} morad.`}
          />
          <StatRow
            label="Moradias disponíveis"
            value={`${popSim.availableHousing.toLocaleString('pt-BR')} vagas`}
            valueClass="text-emerald-300"
          />
          <StatRow
            label="Taxa de ocupação"
            value={`${popSim.occupancyRatePct}%`}
            valueClass={popSim.occupancyRatePct >= 80 ? 'text-emerald-300' : 'text-sky-300'}
          />
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-300"
              style={{ width: `${Math.min(100, popSim.occupancyRatePct)}%` }}
            />
          </div>

          {/* Distribuição Demográfica 60% / 25% / 15% */}
          <div className="pt-1.5 mt-1 border-t border-sky-400/10 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
              Distribuição da População
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-emerald-400"
                style={{ width: '60%' }}
                title="60% Aptos a trabalhar"
              />
              <div
                className="h-full bg-sky-400"
                style={{ width: '25%' }}
                title="25% Crianças e estudantes"
              />
              <div
                className="h-full bg-amber-400"
                style={{ width: '15%' }}
                title="15% Aposentados e outros"
              />
            </div>
            <StatRow
              label="Aptos a trabalhar (60%)"
              value={popSim.workablePopulation.toLocaleString('pt-BR')}
              valueClass="text-emerald-300"
            />
            <StatRow
              label="Crianças e estudantes (25%)"
              value={popSim.youthPopulation.toLocaleString('pt-BR')}
              valueClass="text-sky-300"
            />
            <StatRow
              label="Aposentados e outros (15%)"
              value={popSim.retiredPopulation.toLocaleString('pt-BR')}
              valueClass="text-amber-300"
            />
          </div>

          {/* Mercado de Trabalho */}
          <div className="pt-1.5 mt-1 border-t border-sky-400/10 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
              Empregos & Desemprego
            </div>
            <StatRow
              label="Trabalhadores empregados"
              value={popSim.employedWorkers.toLocaleString('pt-BR')}
              valueClass="text-emerald-300"
            />
            <StatRow
              label="Desempregados"
              value={`${popSim.unemployedWorkers.toLocaleString('pt-BR')} (${popSim.unemploymentRatePct}%)`}
              valueClass={popSim.unemploymentRatePct > 20 ? 'text-rose-300' : 'text-slate-200'}
            />
            <StatRow
              label="Vagas totais"
              value={popSim.totalJobSlots.toLocaleString('pt-BR')}
            />
            <StatRow
              label="Vagas abertas"
              value={popSim.openJobVacancies.toLocaleString('pt-BR')}
              valueClass={popSim.openJobVacancies > 0 ? 'text-amber-300' : 'text-slate-300'}
            />
            <StatRow
              label="Satisfação da população"
              value={`${popSim.satisfactionPct}%`}
              icon={<Smile className="w-3 h-3 text-emerald-400" />}
              valueClass={
                popSim.satisfactionPct >= 70
                  ? 'text-emerald-300'
                  : popSim.satisfactionPct >= 45
                  ? 'text-amber-300'
                  : 'text-rose-300'
              }
            />
            <StatRow
              label="Crescimento populacional"
              value={
                popSim.populationGrowthDelta > 0
                  ? `+${popSim.populationGrowthDelta.toLocaleString('pt-BR')}`
                  : popSim.populationGrowthDelta < 0
                  ? `${popSim.populationGrowthDelta.toLocaleString('pt-BR')}`
                  : 'Estável (0)'
              }
              icon={<TrendingUp className="w-3 h-3 text-sky-400" />}
              valueClass={
                popSim.populationGrowthDelta > 0
                  ? 'text-emerald-300'
                  : popSim.populationGrowthDelta < 0
                  ? 'text-rose-300'
                  : 'text-slate-300'
              }
            />
          </div>

          {/* Distribuição de empregos por categoria */}
          <div className="pt-1.5 mt-1 border-t border-sky-400/10 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
              Empregos por Categoria
            </div>
            {Object.values(popSim.jobsByCategory).every((cat) => cat.capacity === 0) ? (
              <div className="text-[10px] text-slate-400">
                Nenhuma vaga instalada ainda. Construa serviços, utilidades ou comércios.
              </div>
            ) : (
              Object.entries(popSim.jobsByCategory)
                .filter(([, cat]) => cat.capacity > 0)
                .map(([group, cat]) => {
                  const pct =
                    cat.capacity > 0 ? Math.min(100, Math.round((cat.filled / cat.capacity) * 100)) : 0;
                  return (
                    <div key={group} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-300 truncate">{cat.label}</span>
                        <span className="font-bold tabular-nums text-slate-100">
                          {cat.filled}/{cat.capacity} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            pct >= 90 ? 'bg-emerald-400' : pct >= 50 ? 'bg-amber-400' : 'bg-rose-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        </div>
      </AccordionSection>

      {/* 2. Infraestrutura */}
      <AccordionSection
        title="Infraestrutura"
        icon={<Zap className="w-3.5 h-3.5 text-yellow-400" />}
        defaultOpen={false}
        badge="Modo Livre"
      >
        <StatRow
          label="Energia"
          value={powerUnits > 0 ? `${powerUnits} un. • Livre` : 'Em desenvolvimento'}
          icon={<Zap className="w-3 h-3 text-yellow-400" />}
          valueClass={powerUnits > 0 ? 'text-yellow-200' : 'text-slate-400'}
        />
        <StatRow
          label="Água"
          value={waterUnits > 0 ? `${waterUnits} un. • Livre` : 'Em desenvolvimento'}
          icon={<Droplets className="w-3 h-3 text-sky-400" />}
          valueClass={waterUnits > 0 ? 'text-sky-200' : 'text-slate-400'}
        />
        <StatRow
          label="Esgoto"
          value={sanitationUnits > 0 ? `${sanitationUnits} un. • Livre` : 'Em desenvolvimento'}
          icon={<Waves className="w-3 h-3 text-teal-400" />}
          valueClass={sanitationUnits > 0 ? 'text-teal-200' : 'text-slate-400'}
        />
        <StatRow
          label="Coleta de lixo"
          value="Em breve"
          icon={<Trash2 className="w-3 h-3 text-slate-400" />}
          valueClass="text-slate-400"
        />
        <StatRow
          label="Telecomunicações"
          value="Em breve"
          icon={<Radio className="w-3 h-3 text-slate-400" />}
          valueClass="text-slate-400"
        />
        <StatRow
          label="Transporte público"
          value={transitUnits > 0 ? `${transitUnits} terminal(is)` : 'Em breve'}
          icon={<Bus className="w-3 h-3 text-indigo-300" />}
          valueClass={transitUnits > 0 ? 'text-indigo-200' : 'text-slate-400'}
        />
      </AccordionSection>

      {/* 3. Serviços Públicos */}
      <AccordionSection
        title="Serviços Públicos"
        icon={<Shield className="w-3.5 h-3.5 text-cyan-400" />}
        defaultOpen={false}
        badge={`${policeUnits + fireUnits + healthUnits + educationUnits + cityHallUnits} un.`}
      >
        <StatRow
          label="Polícia & Monitoramento"
          value={`${policeUnits} unidade(s)`}
          icon={<Shield className="w-3 h-3 text-sky-400" />}
          valueClass={policeUnits > 0 ? 'text-sky-200' : 'text-slate-400'}
        />
        <StatRow
          label="Bombeiros"
          value={`${fireUnits} unidade(s)`}
          icon={<Flame className="w-3 h-3 text-rose-400" />}
          valueClass={fireUnits > 0 ? 'text-rose-200' : 'text-slate-400'}
        />
        <StatRow
          label="Saúde (Hospitais / SAMU)"
          value={`${healthUnits} unidade(s)`}
          icon={<HeartPulse className="w-3 h-3 text-emerald-400" />}
          valueClass={healthUnits > 0 ? 'text-emerald-200' : 'text-slate-400'}
        />
        <StatRow
          label="Educação"
          value={`${educationUnits} unidade(s)`}
          icon={<GraduationCap className="w-3 h-3 text-amber-300" />}
          valueClass={educationUnits > 0 ? 'text-amber-200' : 'text-slate-400'}
        />
        <StatRow
          label="Prefeitura"
          value={cityHallUnits > 0 ? `${cityHallUnits} instalada` : 'Não construída'}
          icon={<Landmark className="w-3 h-3 text-amber-400" />}
          valueClass={cityHallUnits > 0 ? 'text-amber-300' : 'text-slate-400'}
        />
      </AccordionSection>

      {/* 4. Economia (estrutura futura sem bloquear Modo Livre) */}
      <AccordionSection
        title="Economia"
        icon={<Coins className="w-3.5 h-3.5 text-amber-400" />}
        defaultOpen={false}
        badge={sandboxMode ? 'Modo Livre' : 'Parte 01–02'}
      >
        <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/25 px-2.5 py-1.5 text-[10px] text-emerald-200/90 leading-snug mb-1">
          {sandboxMode
            ? 'Modo Livre ativo: sem cobranças ou bloqueios. Receitas/salários por hora entram na Parte 03.'
            : 'Modo Econômico ativo: saldo, preços, patrimônio e mercado de trabalho ativos. Receita/h e salários entram na Parte 03.'}
        </div>
        <StatRow
          label="Saldo"
          value={sandboxMode ? 'Ilimitado (Livre)' : formatUrbanCredits(economy.money)}
          valueClass="text-emerald-300"
        />
        <StatRow label="Receitas por hora" value="Parte 03" valueClass="text-slate-400" />
        <StatRow label="Salários e manutenção" value="Parte 03" valueClass="text-slate-400" />
        <StatRow label="Impostos" value="Parte 03" valueClass="text-slate-400" />
        <StatRow
          label="Empregos gerados"
          value={`${popSim.employedWorkers.toLocaleString('pt-BR')} / ${popSim.totalJobSlots.toLocaleString('pt-BR')} vagas`}
          icon={<TrendingUp className="w-3 h-3 text-sky-400" />}
          valueClass="text-sky-200"
        />
        <StatRow label="Produção de recursos" value="Parte 03" valueClass="text-slate-400" />
      </AccordionSection>

      {/* 5. Bairros & Distritos (renomeáveis) */}
      <AccordionSection
        title="Bairros & Distritos"
        icon={<MapPin className="w-3.5 h-3.5 text-sky-400" />}
        defaultOpen={false}
        badge={`${Object.keys(districts).length} áreas`}
      >
        <button
          type="button"
          onClick={toggleDistrictsOverlay}
          className="w-full mb-1.5 px-2.5 py-1.5 rounded-lg bg-[#0d1e3b] hover:bg-[#13294d] border border-sky-400/25 text-[10px] font-bold text-sky-200 transition cursor-pointer"
        >
          {showDistrictsOverlay ? 'Ocultar placas de bairros no mapa (D)' : 'Mostrar placas de bairros no mapa (D)'}
        </button>
        <div className="space-y-1">
          {Object.values(districts).map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-[#0b1830]/80 border border-sky-400/15 text-[11px]"
            >
              {editingDistrictId === d.id ? (
                <form
                  className="flex items-center gap-1 w-full"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (districtDraft.trim()) renameDistrict(d.id, districtDraft);
                    setEditingDistrictId(null);
                  }}
                >
                  <input
                    value={districtDraft}
                    onChange={(e) => setDistrictDraft(e.target.value)}
                    maxLength={26}
                    autoFocus
                    className="flex-1 min-w-0 bg-[#060f1f] border border-sky-400/40 rounded px-1.5 py-0.5 text-[11px] text-white outline-none"
                  />
                  <button
                    type="submit"
                    className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                  >
                    OK
                  </button>
                </form>
              ) : (
                <>
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: d.color }}
                    />
                    <span className="truncate font-semibold text-slate-200">{d.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDistrictId(d.id);
                      setDistrictDraft(d.name);
                    }}
                    title={`Renomear ${d.name}`}
                    className="p-1 rounded hover:bg-sky-500/20 text-slate-400 hover:text-sky-200 cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </AccordionSection>
    </aside>
  );
};
