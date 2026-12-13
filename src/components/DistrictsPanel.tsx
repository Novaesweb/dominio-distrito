import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Eraser,
  Eye,
  EyeOff,
  Hammer,
  Layers,
  Paintbrush,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CUSTOM_DISTRICT_TYPE_META,
  DISTRICT_COLOR_PALETTE,
  computeCustomDistrictStats,
} from '../engine/customDistricts';
import { computeDistrictInfraSummary } from '../engine/infrastructureEngine';
import { computeDistrictPopulationSummary } from '../engine/populationEngine';
import { useGameStore } from '../store/useGameStore';
import type { CustomDistrictType } from '../types/game';

const DISTRICT_TYPES = Object.keys(CUSTOM_DISTRICT_TYPE_META) as CustomDistrictType[];

export const DistrictsPanel: React.FC = () => {
  const toolMode = useGameStore((s) => s.toolMode);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const customDistricts = useGameStore((s) => s.customDistricts);
  const activeCustomDistrictId = useGameStore((s) => s.activeCustomDistrictId);
  const districtBrushMode = useGameStore((s) => s.districtBrushMode);
  const districtBrushSize = useGameStore((s) => s.districtBrushSize);
  const showDistrictsOverlay = useGameStore((s) => s.showDistrictsOverlay);
  const tiles = useGameStore((s) => s.tiles);
  const buildings = useGameStore((s) => s.buildings);
  const mapSize = useGameStore((s) => s.mapSize);
  const infraSim = useGameStore((s) => s.infraSim);
  const popSim = useGameStore((s) => s.popSim);

  const setToolMode = useGameStore((s) => s.setToolMode);
  const createCustomDistrict = useGameStore((s) => s.createCustomDistrict);
  const updateCustomDistrict = useGameStore((s) => s.updateCustomDistrict);
  const deleteCustomDistrict = useGameStore((s) => s.deleteCustomDistrict);
  const setActiveCustomDistrict = useGameStore((s) => s.setActiveCustomDistrict);
  const setDistrictBrushMode = useGameStore((s) => s.setDistrictBrushMode);
  const setDistrictBrushSize = useGameStore((s) => s.setDistrictBrushSize);
  const toggleDistrictsOverlay = useGameStore((s) => s.toggleDistrictsOverlay);

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<CustomDistrictType>('residential');
  const [newColor, setNewColor] = useState(CUSTOM_DISTRICT_TYPE_META.residential.defaultColor);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const districtList = useMemo(
    () => Object.values(customDistricts),
    [customDistricts]
  );

  const activeDistrict = activeCustomDistrictId
    ? customDistricts[activeCustomDistrictId] ?? null
    : null;

  const activeStats = useMemo(() => {
    if (!activeDistrict) return null;
    return computeCustomDistrictStats(activeDistrict, tiles, buildings, mapSize);
  }, [activeDistrict, tiles, buildings, mapSize]);

  const activeInfra = useMemo(() => {
    if (!activeDistrict) return null;
    return computeDistrictInfraSummary(activeDistrict, infraSim, tiles, buildings, mapSize);
  }, [activeDistrict, infraSim, tiles, buildings, mapSize]);

  const activePop = useMemo(() => {
    if (!activeDistrict) return null;
    return computeDistrictPopulationSummary(activeDistrict, popSim, tiles, buildings, mapSize);
  }, [activeDistrict, popSim, tiles, buildings, mapSize]);

  if (uiHidden || toolMode !== 'district') return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createCustomDistrict(newName, newType, newColor);
    setNewName('');
  };

  return (
    <aside
      data-testid="districts-panel"
      className="fixed right-3 top-[calc(var(--topbar-h,56px)+8px)] z-25 w-80 max-w-[calc(100vw-4rem)] max-h-[calc(100vh-var(--topbar-h,56px)-190px)] overflow-y-auto custom-scroll rounded-2xl bg-[#081326]/96 border border-sky-400/30 shadow-2xl backdrop-blur-md p-3.5 text-slate-100 space-y-3"
    >
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-sky-400/15">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-white leading-tight">Bairros e Distritos</h2>
            <p className="text-[10px] text-slate-400">
              Crie bairros organizacionais e pinte os limites no mapa
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setToolMode('select')}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          title="Fechar ferramenta Distritos"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Alternar exibição das divisões no mapa */}
      <button
        type="button"
        onClick={toggleDistrictsOverlay}
        data-testid="btn-toggle-district-overlay"
        className="w-full py-1.5 px-2.5 rounded-lg bg-[#0d1d38] hover:bg-[#142a4f] border border-sky-400/25 flex items-center justify-between text-xs font-semibold text-sky-200 cursor-pointer transition"
      >
        <span className="flex items-center gap-1.5">
          {showDistrictsOverlay ? <Eye className="w-3.5 h-3.5 text-emerald-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
          Divisões territoriais no mapa
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
          {showDistrictsOverlay ? 'Visíveis' : 'Ocultas'}
        </span>
      </button>

      {/* Criar novo distrito */}
      <form onSubmit={handleCreate} className="rounded-xl bg-[#0c1c38]/90 border border-sky-400/20 p-2.5 space-y-2">
        <div className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
          <Plus className="w-3.5 h-3.5" /> Novo Distrito
        </div>
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          maxLength={32}
          placeholder="Ex.: Jardim Europa, Polo Tech..."
          data-testid="input-district-name"
          className="w-full px-2.5 py-1.5 rounded-lg bg-[#071021] border border-sky-400/25 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={newType}
            onChange={(e) => {
              const t = e.target.value as CustomDistrictType;
              setNewType(t);
              setNewColor(CUSTOM_DISTRICT_TYPE_META[t].defaultColor);
            }}
            data-testid="select-district-type"
            className="px-2 py-1.5 rounded-lg bg-[#071021] border border-sky-400/25 text-[11px] text-white focus:outline-none"
          >
            {DISTRICT_TYPES.map((t) => (
              <option key={t} value={t}>
                {CUSTOM_DISTRICT_TYPE_META[t].label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 justify-end">
            <input
              type="color"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              title="Cor personalizada"
              className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              data-testid="btn-create-district"
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#071021] text-xs font-extrabold cursor-pointer transition"
            >
              Criar
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1 pt-0.5">
          {DISTRICT_COLOR_PALETTE.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setNewColor(hex)}
              className={`w-4 h-4 rounded-full border cursor-pointer transition ${
                newColor === hex ? 'border-white scale-110' : 'border-white/25'
              }`}
              style={{ backgroundColor: hex }}
              title={hex}
            />
          ))}
        </div>
      </form>

      {/* Pincel de delimitação do distrito ativo */}
      {activeDistrict && (
        <div className="rounded-xl bg-sky-950/50 border border-sky-400/35 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-white flex items-center gap-1.5 truncate">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: activeDistrict.color }}
              />
              Editando: {activeDistrict.name}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDistrictBrushMode('paint')}
              data-testid="district-brush-paint"
              className={`flex-1 py-1.5 px-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                districtBrushMode === 'paint'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-[#081326] border-sky-400/20 text-slate-300'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" /> Pintar área
            </button>
            <button
              type="button"
              onClick={() => setDistrictBrushMode('erase')}
              data-testid="district-brush-erase"
              className={`flex-1 py-1.5 px-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                districtBrushMode === 'erase'
                  ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                  : 'bg-[#081326] border-sky-400/20 text-slate-300'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" /> Apagar
            </button>
            {([1, 3] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setDistrictBrushSize(sz)}
                className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  districtBrushSize === sz
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-[#081326] border-sky-400/20 text-slate-300'
                }`}
              >
                {sz}×{sz}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-sky-200/80">
            Clique ou arraste o mouse sobre os terrenos liberados para delimitar ou alterar os limites.
          </p>
        </div>
      )}

      {/* Painel de informações do distrito selecionado */}
      {activeDistrict && activeStats && (
        <div
          data-testid="district-info-card"
          className="rounded-xl bg-[#0c1c38]/95 border border-sky-400/25 p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] uppercase tracking-wider font-bold text-sky-400">
                {CUSTOM_DISTRICT_TYPE_META[activeDistrict.type]?.label ?? 'Personalizado'}
              </div>
              <h3 className="text-sm font-extrabold text-white">{activeDistrict.name}</h3>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setRenamingId(activeDistrict.id);
                  setRenameDraft(activeDistrict.name);
                }}
                className="p-1.5 rounded-lg bg-[#081326] hover:bg-sky-500/20 border border-sky-400/20 text-slate-300 hover:text-white cursor-pointer"
                title="Renomear distrito"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activeDistrict.id)}
                className="p-1.5 rounded-lg bg-[#081326] hover:bg-rose-500/20 border border-rose-400/25 text-rose-300 cursor-pointer"
                title="Excluir distrito (mantém todas as construções)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {renamingId === activeDistrict.id && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!renameDraft.trim()) return;
                updateCustomDistrict(activeDistrict.id, { name: renameDraft });
                setRenamingId(null);
              }}
              className="flex gap-1"
            >
              <input
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                maxLength={32}
                autoFocus
                className="flex-1 px-2 py-1 rounded bg-[#071021] border border-sky-400/40 text-xs text-white"
              />
              <button
                type="submit"
                className="px-2 py-1 rounded bg-emerald-500 text-[#071021] font-bold text-xs cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {confirmDeleteId === activeDistrict.id && (
            <div className="rounded-lg bg-rose-950/60 border border-rose-400/40 p-2 text-[11px] space-y-1.5">
              <p className="text-rose-100">
                Excluir o distrito <strong>{activeDistrict.name}</strong>? Suas construções permanecerão intactas.
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    deleteCustomDistrict(activeDistrict.id);
                    setConfirmDeleteId(null);
                  }}
                  className="flex-1 py-1 rounded bg-rose-500 hover:bg-rose-400 text-white font-bold cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="flex-1 py-1 rounded bg-slate-800 text-slate-200 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="rounded-lg bg-[#081326] border border-sky-400/15 p-2">
              <div className="text-[9px] text-slate-400 flex items-center gap-1">
                <Users className="w-3 h-3 text-emerald-400" /> Habitantes
              </div>
              <div className="text-sm font-extrabold text-white tabular-nums mt-0.5">
                {activeStats.population.toLocaleString('pt-BR')}
              </div>
            </div>
            <div className="rounded-lg bg-[#081326] border border-sky-400/15 p-2">
              <div className="text-[9px] text-slate-400">Construções</div>
              <div className="text-sm font-extrabold text-white tabular-nums mt-0.5">
                {activeStats.buildingCount}
              </div>
            </div>
            <div className="rounded-lg bg-[#081326] border border-sky-400/15 p-2">
              <div className="text-[9px] text-slate-400 flex items-center gap-1">
                <Hammer className="w-3 h-3 text-amber-400" /> Obras ativas
              </div>
              <div className="text-sm font-extrabold text-amber-300 tabular-nums mt-0.5">
                {activeStats.activeWorksCount}
              </div>
            </div>
            <div className="rounded-lg bg-[#081326] border border-sky-400/15 p-2">
              <div className="text-[9px] text-slate-400">Área total</div>
              <div className="text-sm font-extrabold text-sky-300 tabular-nums mt-0.5">
                {activeStats.totalTiles} lotes
              </div>
            </div>
            <div className="rounded-lg bg-[#081326] border border-sky-400/15 p-2">
              <div className="text-[9px] text-slate-400">Área ocupada</div>
              <div className="text-xs font-bold text-slate-200 tabular-nums mt-0.5">
                {activeStats.occupiedTiles} lotes
              </div>
            </div>
            <div className="rounded-lg bg-[#081326] border border-sky-400/15 p-2">
              <div className="text-[9px] text-slate-400">Área disponível</div>
              <div className="text-xs font-bold text-emerald-300 tabular-nums mt-0.5">
                {activeStats.availableTiles} lotes
              </div>
            </div>
          </div>
          {activePop && (
            <div
              data-testid="district-population-summary"
              className="pt-2 border-t border-sky-400/15 space-y-1.5"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                População & Empregos do Distrito
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px]">
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Ocupação</span>
                  <span className="font-bold text-emerald-300 tabular-nums">
                    {activePop.inhabitants}/{activePop.residentialCapacity} ({activePop.occupancyPct}%)
                  </span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Trab. moradores</span>
                  <span className="font-bold text-sky-300 tabular-nums">
                    {activePop.residentWorkers}
                  </span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Empresas</span>
                  <span className="font-bold text-slate-200 tabular-nums">
                    {activePop.businessesCount}
                  </span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Empregos</span>
                  <span className="font-bold text-sky-200 tabular-nums">
                    {activePop.jobsFilled}/{activePop.jobsCapacity}
                  </span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Vagas livres</span>
                  <span className={`font-bold tabular-nums ${activePop.openJobs > 0 ? 'text-amber-300' : 'text-slate-300'}`}>
                    {activePop.openJobs}
                  </span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Serv. públicos</span>
                  <span className="font-bold text-cyan-300 tabular-nums">
                    {activePop.publicServicesCount}
                  </span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Satisfação</span>
                  <span className={`font-bold tabular-nums ${activePop.satisfactionPct >= 70 ? 'text-emerald-300' : activePop.satisfactionPct >= 45 ? 'text-amber-300' : 'text-rose-300'}`}>
                    {activePop.satisfactionPct}%
                  </span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Faltando func.</span>
                  <span className={`font-bold tabular-nums ${activePop.buildingsMissingWorkers > 0 ? 'text-rose-400' : 'text-emerald-300'}`}>
                    {activePop.buildingsMissingWorkers}
                  </span>
                </div>
              </div>
            </div>
          )}
          {activeInfra && (
            <div className="pt-2 border-t border-sky-400/15 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                Infraestrutura do Bairro
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px]">
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Energia</span>
                  <span className="font-bold text-yellow-300">{activeInfra.powerConsumption} MW</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Água</span>
                  <span className="font-bold text-sky-300">{activeInfra.waterConsumption} m³</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Esgoto</span>
                  <span className="font-bold text-purple-300">{activeInfra.sewageProduction} m³</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Lixo</span>
                  <span className="font-bold text-emerald-300">{activeInfra.wasteProduction} t</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Internet</span>
                  <span className="font-bold text-orange-300">{activeInfra.internetCoveragePct}%</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Serviços</span>
                  <span className="font-bold text-cyan-300">{activeInfra.servicesCoveragePct}%</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Com problemas</span>
                  <span className={`font-bold ${activeInfra.buildingsWithProblems > 0 ? 'text-rose-400' : 'text-emerald-300'}`}>
                    {activeInfra.buildingsWithProblems}
                  </span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Vagas livres</span>
                  <span className="font-bold text-slate-200">{activeInfra.availableCapacity}</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Valor do solo</span>
                  <span className="font-bold text-amber-300">{activeInfra.avgLandValue}/100</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Poluição média</span>
                  <span className={`font-bold ${activeInfra.avgPollution > 35 ? 'text-rose-400' : 'text-emerald-300'}`}>
                    {activeInfra.avgPollution}/100
                  </span>
                </div>
              </div>
            </div>
          )}
          <p className="text-[10px] text-slate-400">
            Distrito organizacional — sem impostos ou restrições de construção.
          </p>
        </div>
      )}

      {/* Lista de distritos criados */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Distritos criados ({districtList.length})
        </div>
        {districtList.length === 0 ? (
          <p className="text-[11px] text-slate-400 rounded-lg bg-[#0c1c38]/60 border border-sky-400/15 p-2.5">
            Nenhum distrito personalizado criado ainda. Crie o primeiro acima para delimitar seus bairros no mapa!
          </p>
        ) : (
          <div className="space-y-1">
            {districtList.map((d) => {
              const isSelected = d.id === activeCustomDistrictId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setActiveCustomDistrict(d.id)}
                  className={`w-full px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                    isSelected
                      ? 'bg-sky-500/20 border-sky-400 text-white'
                      : 'bg-[#0c1c38]/80 border-sky-400/15 text-slate-300 hover:bg-[#13294d]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                      style={{ backgroundColor: d.color }}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold truncate">{d.name}</span>
                      <span className="block text-[10px] text-slate-400">
                        {CUSTOM_DISTRICT_TYPE_META[d.type]?.label} • {d.tileKeys.length} lotes
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
