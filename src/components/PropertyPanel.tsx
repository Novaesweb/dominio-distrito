import React, { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Building2,
  Clock,
  Copy,
  MapPin,
  Move,
  Pencil,
  RotateCcw,
  RotateCw,
  Shield,
  Star,
  Trash2,
  Trees,
  Users,
  X,
} from 'lucide-react';
import { BUILDING_MAP, getBuildingDisplayCategory } from '../data/buildings';
import {
  DEMOLISH_REFUND_RATE,
  PROPERTY_STATUS_LABELS,
  formatUrbanCredits,
  getBuildingUpgradePrice,
} from '../data/economyCatalog';
import {
  formatWorkRemaining,
  getBuildingWorkStatus,
} from '../engine/constructionStages';
import { formatFootprint } from '../engine/footprint';
import { getTileIndex } from '../engine/mapGenerator';
import { FACTIONS, getDistrictDefenseStatus } from '../engine/military';
import { evaluateBuildingQuality } from '../engine/urbanRules';
import { getUpgradeDurationMs, useGameStore } from '../store/useGameStore';

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PropertyPanel: React.FC = () => {
  const selectedTile = useGameStore((s) => s.selectedTile);
  const selectedDistrictId = useGameStore((s) => s.selectedDistrictId);
  const tiles = useGameStore((s) => s.tiles);
  const buildings = useGameStore((s) => s.buildings);
  const districts = useGameStore((s) => s.districts);
  const mapSize = useGameStore((s) => s.mapSize);
  const speed = useGameStore((s) => s.speed);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const urbanNeedsEnabled = useGameStore((s) => s.urbanNeedsEnabled);
  const populationSimEnabled = useGameStore((s) => s.populationSimEnabled);
  const infraSim = useGameStore((s) => s.infraSim);
  const popSim = useGameStore((s) => s.popSim);
  const openFixToolForNeed = useGameStore((s) => s.openFixToolForNeed);
  const money = useGameStore((s) => s.economy.money);
  const propertyAssets = useGameStore((s) => s.propertyAssets);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const showBuildMenu = useGameStore((s) => s.showBuildMenu);
  const showMinimap = useGameStore((s) => s.showMinimap);
  const minimapExpanded = useGameStore((s) => s.minimapExpanded);

  const clearSelection = useGameStore((s) => s.clearSelection);
  const demolishAt = useGameStore((s) => s.demolishAt);
  const startMovingBuilding = useGameStore((s) => s.startMovingBuilding);
  const rotateBuilding = useGameStore((s) => s.rotateBuilding);
  const renameBuilding = useGameStore((s) => s.renameBuilding);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const upgradeBuilding = useGameStore((s) => s.upgradeBuilding);
  const selectBuildingToBuild = useGameStore((s) => s.selectBuildingToBuild);
  const placeRoadPath = useGameStore((s) => s.placeRoadPath);
  const cancelBuildingWork = useGameStore((s) => s.cancelBuildingWork);

  const [nowMs, setNowMs] = useState(() => Date.now());

  const tile = selectedTile
    ? tiles[getTileIndex(selectedTile.x, selectedTile.y, mapSize)]
    : null;

  const building = tile?.buildingUid ? buildings[tile.buildingUid] : null;
  const infraReport = building ? infraSim.reports[building.uid] ?? null : null;
  const laborReport = building ? popSim.buildingReports[building.uid] ?? null : null;
  const workStatus = building ? getBuildingWorkStatus(building, BUILDING_MAP[building.defId], nowMs) : null;
  const isUpgrading = Boolean(workStatus);

  useEffect(() => {
    if (!isUpgrading) return;
    const immediate = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(id);
    };
  }, [isUpgrading]);

  if (uiHidden || (!selectedTile && !selectedDistrictId)) return null;

  const def = building ? BUILDING_MAP[building.defId] : null;
  const district =
    districts[tile?.districtId ?? selectedDistrictId ?? ''] ?? null;

  const faction = district ? FACTIONS[district.factionId] : null;
  const defense = district ? getDistrictDefenseStatus(district) : null;

  const canEvolve = Boolean(def && !def.isRoad && def.canEvolve !== false && (def.maxLevel ?? 5) > 1);
  const maxLevel = canEvolve ? (def?.maxLevel ?? 5) : 1;
  const levelSpritePath =
    building && def
      ? def.levelSprites?.[Math.min(def.levelSprites.length - 1, building.level - 1)] ??
        def.spritePath
      : undefined;
  const nextLevelSpritePath =
    building && def && canEvolve && building.level < maxLevel
      ? def.levelSprites?.[Math.min(def.levelSprites.length - 1, building.level)] ??
        def.spritePath
      : undefined;

  const upgradePct = workStatus?.percent ?? 0;
  const remainingMs = workStatus ? workStatus.remainingMs / Math.max(1, speed || 1) : 0;

  const nextDurationMs =
    building && def ? getUpgradeDurationMs(def, building.level) : 240000;
  const nextDurationLabel = formatRemaining(nextDurationMs);
  const nextUpgradeCost =
    building && def ? getBuildingUpgradePrice(def, building.level) : 0;
  const assetRecord = building ? propertyAssets[`prop_${building.uid}`] ?? null : null;
  const demolishRefundEstimate =
    !sandboxMode && assetRecord && !assetRecord.wasFreeInSandbox
      ? Math.round((assetRecord.originalPrice + assetRecord.upgradesInvested) * DEMOLISH_REFUND_RATE)
      : 0;

  const quality =
    building && def && !def.isRoad && def.category !== 'leisure'
      ? evaluateBuildingQuality(building, tiles, buildings, mapSize)
      : null;

  const bottomReservedPx =
    (showBuildMenu ? 174 : 24) + (showMinimap ? (minimapExpanded ? 320 : 246) : 52);

  return (
    <aside
      data-testid="property-panel"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{ maxHeight: `min(62dvh, calc(100dvh - var(--topbar-h, 56px) - ${bottomReservedPx}px))` }}
      className="game-panel-gold hud-sheet-up fixed left-2 right-2 bottom-[calc(var(--dock-h,0px)+var(--safe-bottom,0px)+10px)] md:left-auto md:bottom-auto md:right-[78px] md:top-[calc(var(--topbar-h,56px)+10px)] md:w-80 z-30 overflow-y-auto custom-scroll rounded-2xl p-3.5 text-slate-100"
    >
      {/* Alça visual de Bottom Sheet no celular */}
      <div className="md:hidden flex justify-center -mt-1.5 mb-2">
        <div className="w-10 h-1 rounded-full bg-amber-300/40" />
      </div>
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-800">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-sky-400">
            {building && def
              ? `${getBuildingDisplayCategory(def)} • Terreno ${formatFootprint(def)}`
              : 'Distrito & Terreno'}
          </div>
          <h2 className="text-sm font-bold text-white truncate">
            {building && def ? (building.customName || def.name) : district?.name ?? 'Terreno'}
          </h2>
          {tile && (
            <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3" />
              Coordenada ({tile.x}, {tile.y}) •{' '}
              {tile.terrain === 'water'
                ? 'Rio / Água'
                : tile.terrain === 'fertile'
                ? 'Margem Fértil'
                : 'Planície'}
            </div>
          )}
        </div>
        <button
          onClick={clearSelection}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          title="Cancelar / Fechar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Upgrade rápido de rua em 1 toque sem precisar demolir */}
      {building && def?.isRoad && (
        <div className="mt-2.5 space-y-1.5">
          {(() => {
            const nextRoadId = def.id === 'road_dirt' ? 'road_basic' : def.id === 'road_basic' ? 'road_avenue' : null;
            const nextRoadDef = nextRoadId ? BUILDING_MAP[nextRoadId] : null;
            return (
              <div className="flex items-center gap-1.5">
                {nextRoadDef && (
                  <button
                    type="button"
                    onClick={() => {
                      placeRoadPath([{ x: building.x, y: building.y }], nextRoadDef.id);
                    }}
                    className="flex-1 py-1.5 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black cursor-pointer transition"
                  >
                    Evoluir → {nextRoadDef.name}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    selectBuildingToBuild(def.id);
                    clearSelection();
                  }}
                  className="py-1.5 px-2.5 rounded-xl bg-sky-600/90 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                >
                  <Copy className="w-3.5 h-3.5" /> Clonar Via
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* Ações rápidas no topo: Mover, Nome, Girar, Clonar e Apagar com 1 toque */}
      {building && def && !def.isRoad && (
        <div className="mt-2.5 space-y-2">
          <div className="grid grid-cols-5 gap-1">
            <button
              type="button"
              onClick={() => startMovingBuilding(building.uid)}
              className="py-1.5 px-1 rounded-xl bg-sky-600/90 hover:bg-sky-500 text-white text-[10.5px] font-bold flex items-center justify-center gap-0.5 transition cursor-pointer"
              title="Mover construção"
            >
              <Move className="w-3 h-3 shrink-0" />
              <span>Mover</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftName(building.customName || def.name);
                setEditingName((v) => !v);
              }}
              className="py-1.5 px-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10.5px] font-bold flex items-center justify-center gap-0.5 transition cursor-pointer"
              title="Trocar nome"
            >
              <Pencil className="w-3 h-3 shrink-0" />
              <span>Nome</span>
            </button>
            <button
              type="button"
              onClick={() => rotateBuilding(building.uid, 1)}
              className="py-1.5 px-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[10.5px] font-bold flex items-center justify-center transition cursor-pointer"
              title="Girar construção"
            >
              <span>Girar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                selectBuildingToBuild(def.id);
                clearSelection();
              }}
              className="py-1.5 px-1 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 text-white text-[10.5px] font-bold flex items-center justify-center gap-0.5 transition cursor-pointer"
              title="Clonar esta construção para posicionar outra igual"
            >
              <Copy className="w-3 h-3 shrink-0" />
              <span>Clonar</span>
            </button>
            <button
              type="button"
              onClick={() => demolishAt(building.x, building.y)}
              className="py-1.5 px-1 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white text-[10.5px] font-bold flex items-center justify-center transition cursor-pointer"
              title="Demolir construção"
            >
              <span>Apagar</span>
            </button>
          </div>

          {/* Sinergia Real de Vizinhança (raio de 6 tiles) */}
          {(() => {
            let nearLeisure = 0;
            let nearCommerce = 0;
            let nearPollution = 0;
            for (const other of Object.values(buildings)) {
              if (other.uid === building.uid) continue;
              const d = Math.hypot(other.x - building.x, other.y - building.y);
              if (d > 6.5) continue;
              const odef = BUILDING_MAP[other.defId];
              if (!odef) continue;
              if (odef.category === 'leisure') nearLeisure++;
              else if (odef.category === 'commercial') nearCommerce++;
              else if (odef.category === 'industrial' || odef.id === 'infra_power' || odef.id === 'infra_landfill') nearPollution++;
            }
            if (nearLeisure === 0 && nearCommerce === 0 && nearPollution === 0) return null;
            return (
              <div className="flex flex-wrap items-center gap-1 text-[10px]">
                {nearLeisure > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 font-bold">
                    +{Math.min(18, nearLeisure * 6)}% Valorização ({nearLeisure} lazer)
                  </span>
                )}
                {nearCommerce > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/35 text-sky-200 font-bold">
                    +{Math.min(12, nearCommerce * 4)}% Conveniência ({nearCommerce} comércio)
                  </span>
                )}
                {nearPollution > 0 && def.category === 'residential' && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/35 text-rose-200 font-bold">
                    -{Math.min(20, nearPollution * 7)}% Conforto (poluição próxima)
                  </span>
                )}
              </div>
            );
          })()}

          {editingName && (
            <form
              className="flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                renameBuilding(building.uid, draftName);
                setEditingName(false);
              }}
            >
              <input
                type="text"
                value={draftName}
                maxLength={36}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Novo nome da casa..."
                className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-amber-400/40 px-2.5 py-1 text-xs text-white focus:outline-none focus:border-amber-300"
                autoFocus
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
              >
                Salvar
              </button>
            </form>
          )}
        </div>
      )}

      {/* Detalhes da Construção */}
      {building && def && (
        <div className="py-3 space-y-3 border-b border-sky-400/15">
          {/* Imagem atual + Prévia visual da próxima evolução lado a lado */}
          {levelSpritePath && (
            <div className="grid grid-cols-1 gap-2">
              {nextLevelSpritePath && nextLevelSpritePath !== levelSpritePath ? (
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 rounded-xl bg-[#0c1c38]/90 border border-sky-400/20 p-2">
                  <div className="flex flex-col items-center">
                    <div className="h-24 w-full flex items-center justify-center">
                      <img
                        src={`${levelSpritePath}?v=hd17`}
                        alt={`${def.name} atual`}
                        className="max-h-full max-w-full object-contain drop-shadow"
                      />
                    </div>
                    <span className="text-[9px] font-bold text-slate-400 mt-1">
                      Atual (Nív. {building.level})
                    </span>
                  </div>
                  <div className="text-emerald-400 font-black text-sm px-0.5">→</div>
                  <div className="flex flex-col items-center">
                    <div className="h-24 w-full flex items-center justify-center">
                      <img
                        src={`${nextLevelSpritePath}?v=hd17`}
                        alt={`Prévia nível ${building.level + 1}`}
                        className="max-h-full max-w-full object-contain drop-shadow"
                      />
                    </div>
                    <span className="text-[9px] font-bold text-emerald-300 mt-1">
                      Prévia (Nív. {building.level + 1})
                    </span>
                  </div>
                </div>
              ) : (
                <div className="w-full h-32 rounded-xl bg-gradient-to-b from-[#254b65] to-[#102d36] border border-sky-400/20 flex items-center justify-center p-2">
                  <img
                    src={`${levelSpritePath}?v=hd17`}
                    alt={def.name}
                    className="max-h-full max-w-full object-contain drop-shadow-lg"
                  />
                </div>
              )}
            </div>
          )}

          {laborReport && laborReport.residentialCapacity > 0 && (
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-sky-100">
                <span>Ocupação</span>
                <strong>{Math.round(laborReport.residents * 100 / laborReport.residentialCapacity)}%</strong>
              </div>
              <progress className="block w-full h-2 accent-emerald-400" aria-label="Ocupação da residência"
                max={laborReport.residentialCapacity} value={laborReport.residents}/>
              {infraReport?.mostUrgentNeed ?
                <p className="text-amber-200">{infraReport.needs.find(n=>n.key===infraReport.mostUrgentNeed)?.guidance}</p>
                : laborReport.operationalState === 'awaiting_residents' &&
                <p className="text-sky-200">A mudança leva alguns ciclos. Deixe o tempo passar para receber os moradores.</p>}
            </div>
          )}
          {/* Descrição completa da construção */}
          <p className="text-[11px] text-slate-300 leading-relaxed">{def.description}</p>

          {/* Estágio arquitetônico atual e próximo nível */}
          {def.levelNames && (
            <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-2.5 py-2 text-[11px] space-y-0.5">
              <div className="text-slate-400 text-[10px] uppercase tracking-wide font-semibold">
                Estágio Atual (Nível {building.level}/{maxLevel})
              </div>
              <div className="font-bold text-white">
                {def.levelNames[Math.min(def.levelNames.length - 1, building.level - 1)]}
              </div>
              {building.level < maxLevel && (
                <div className="text-[10px] text-emerald-300">
                  Próximo: {def.levelNames[Math.min(def.levelNames.length - 1, building.level)]}
                </div>
              )}
            </div>
          )}

          {/* Nível atual, capacidade e orientação */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">
                {canEvolve ? 'Nível da Construção' : 'Porte / Terreno'}
              </div>
              <div className="font-bold text-amber-300 flex items-center gap-1 mt-0.5">
                {canEvolve ? (
                  <>
                    <span>
                      Nível {building.level}/{maxLevel}
                    </span>
                    <span className="flex items-center ml-0.5">
                      {Array.from({ length: Math.min(3, building.level) }).map((_, i) => (
                        <Star key={i} className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                      ))}
                    </span>
                  </>
                ) : (
                  <span className="text-amber-200">{formatFootprint(def)} • Definitivo</span>
                )}
              </div>
            </div>
            <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">Orientação</div>
              <div className="font-bold text-sky-300 mt-0.5" data-testid="panel-orientation">
                {['Sudeste', 'Sudoeste', 'Noroeste', 'Nordeste'][building.rotation ?? 0]}
              </div>
            </div>
            {def.populationCap > 0 && (
              <div className="col-span-2 bg-slate-900 rounded-lg px-2.5 py-1.5 border border-slate-800 flex items-center justify-between">
                <span className="text-[10px] text-slate-400">Moradores / Capacidade</span>
                <span className="font-bold text-emerald-400 flex items-center gap-1 tabular-nums">
                  <Users className="w-3.5 h-3.5" />
                  {laborReport?.residents ?? building.residents} / {laborReport?.residentialCapacity ?? infraReport?.maxPopulation ?? Math.round(def.populationCap * (1 + (building.level - 1) * 0.35))}
                  {laborReport && laborReport.residentialCapacity > 0 && (
                    <span className="text-[10px] text-slate-400">({laborReport.occupancyRatePct}%)</span>
                  )}
                </span>
              </div>
            )}
            {laborReport && laborReport.staffCapacity > 0 && (
              <div className="col-span-2 bg-slate-900 rounded-lg px-2.5 py-1.5 border border-slate-800 flex items-center justify-between">
                <span className="text-[10px] text-slate-400">Funcionários / Vagas</span>
                <span className="font-bold text-sky-300 tabular-nums">
                  {laborReport.activeWorkers} / {laborReport.staffCapacity}
                  {laborReport.openVacancies > 0 && (
                    <span className="text-[10px] text-amber-300 ml-1">
                      ({laborReport.openVacancies} aberta{laborReport.openVacancies > 1 ? 's' : ''})
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Operação, Eficiência & Preparação Financeira (Parte 02 — Seções 12, 13, 16, 20) */}
          {laborReport && laborReport.residentialCapacity > 0 && laborReport.residentSatisfactionPct !== undefined && (
            <div className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300">
              <progress className="w-full accent-emerald-400" aria-label="Ocupação residencial" max={100} value={laborReport.occupancyRatePct} />
              <p>Felicidade {laborReport.residentSatisfactionPct}% · Atratividade {laborReport.residentialAttractivenessPct}%</p>
              <p className="mt-1">{laborReport.occupancyRatePct === 100 ? 'Residência totalmente ocupada.' : laborReport.residentialDemandNote}</p>
            </div>
          )}
          {laborReport && !def.isRoad && def.category !== 'decoration' && (
            <div
              data-testid="building-labor-report"
              className="rounded-xl bg-[#0c1c38]/95 border border-emerald-400/25 p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-300">
                  Operação & Eficiência
                </span>
                <span
                  data-testid="building-operational-state"
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border ${
                    laborReport.operationalState === 'normal_operation'
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : laborReport.operationalState === 'partial_operation' ||
                        laborReport.operationalState === 'awaiting_residents' ||
                        laborReport.operationalState === 'awaiting_workers' ||
                        laborReport.operationalState === 'under_construction' ||
                        laborReport.operationalState === 'evolving'
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                  }`}
                >
                  {laborReport.operationalStateLabel}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Eficiência operacional</span>
                  <span
                    data-testid="building-efficiency-pct"
                    className={`font-extrabold tabular-nums ${
                      laborReport.operationalEfficiencyPct >= 80
                        ? 'text-emerald-300'
                        : laborReport.operationalEfficiencyPct >= 40
                        ? 'text-amber-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {laborReport.operationalEfficiencyPct}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      laborReport.operationalEfficiencyPct >= 80
                        ? 'bg-emerald-400'
                        : laborReport.operationalEfficiencyPct >= 40
                        ? 'bg-amber-400'
                        : 'bg-rose-400'
                    }`}
                    style={{ width: `${Math.min(100, laborReport.operationalEfficiencyPct)}%` }}
                  />
                </div>
                {laborReport.isBootstrapEssential && laborReport.activeWorkers < laborReport.staffCapacity && (
                  <p className="text-[10px] text-amber-200/90 leading-snug">
                    Operação provisória inicial ativa para abastecer os primeiros moradores enquanto funcionários chegam.
                  </p>
                )}
                {!populationSimEnabled && (
                  <p className="text-[9.5px] text-slate-400">
                    Modo Livre: eficiência informativa sem bloqueios operacionais.
                  </p>
                )}
              </div>

              {(laborReport.financialPrep.maxHourlyRevenue > 0 ||
                laborReport.financialPrep.hourlyWagePerWorker > 0 ||
                laborReport.financialPrep.hourlyMaintenanceCost > 0) && (
                <div className="pt-1.5 border-t border-white/10 space-y-1 text-[10px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-300 uppercase tracking-wider text-[9px]">
                      Estrutura Financeira
                    </span>
                    <span className="text-[9px] text-slate-400">Parte 03 — sem cobrança</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[9.5px]">
                    <div className="rounded bg-[#081326] px-1.5 py-1 text-center">
                      <div className="text-slate-400">Receita/h</div>
                      <div className="font-semibold text-slate-300">Em breve</div>
                    </div>
                    <div className="rounded bg-[#081326] px-1.5 py-1 text-center">
                      <div className="text-slate-400">Salários/h</div>
                      <div className="font-semibold text-slate-300">Em breve</div>
                    </div>
                    <div className="rounded bg-[#081326] px-1.5 py-1 text-center">
                      <div className="text-slate-400">Manut./h</div>
                      <div className="font-semibold text-slate-300">Em breve</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Consumo de Recursos e Necessidades Urbanas Reais (Seção 11) */}
          {infraReport && !def.isRoad && def.category !== 'decoration' && (
            <div
              data-testid="building-needs-report"
              className="rounded-xl bg-[#0c1c38]/95 border border-sky-400/25 p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider font-bold text-sky-300">
                  Infraestrutura & Necessidades
                </span>
                <span className="text-[9px] text-slate-400">
                  {urbanNeedsEnabled ? 'Ativo' : 'Informativo (Modo Livre)'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 text-[10px]">
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Energia</span>
                  <span className="font-bold text-yellow-300 tabular-nums">{infraReport.powerDemand} MW</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Água</span>
                  <span className="font-bold text-sky-300 tabular-nums">{infraReport.waterDemand} m³</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Esgoto</span>
                  <span className="font-bold text-purple-300 tabular-nums">{infraReport.sewageGenerated} m³</span>
                </div>
                <div className="rounded bg-[#081326] px-2 py-1 flex justify-between">
                  <span className="text-slate-400">Lixo</span>
                  <span className="font-bold text-emerald-300 tabular-nums">{infraReport.wasteGenerated} t</span>
                </div>
              </div>

              <div className="space-y-1">
                {infraReport.needs.map((n) => {
                  const badge =
                    n.status === 'met'
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                      : n.status === 'partial'
                      ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                      : n.status === 'unmet'
                      ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                      : 'bg-slate-800/70 border-slate-700 text-slate-400';
                  const dot =
                    n.status === 'met'
                      ? 'bg-emerald-400'
                      : n.status === 'partial'
                      ? 'bg-amber-400'
                      : n.status === 'unmet'
                      ? 'bg-rose-400'
                      : 'bg-slate-500';
                  const stateLbl =
                    n.status === 'met'
                      ? 'Atendida'
                      : n.status === 'partial'
                      ? 'Parcial'
                      : n.status === 'unmet'
                      ? 'Pendente'
                      : 'Não exigida';
                  return (
                    <div key={n.key} className={`rounded-lg border px-2 py-1 text-[10px] ${badge}`}>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <span className={`w-2 h-2 rounded-full ${dot}`} />
                          {n.label}
                        </span>
                        <span className="text-[9px] font-bold uppercase">{stateLbl}</span>
                      </div>
                      {n.guidance && (n.status === 'unmet' || n.status === 'partial') && (
                        <div className="mt-1 pt-1 border-t border-white/10 space-y-1">
                          <p className="text-[10px] text-slate-200 leading-snug">{n.guidance}</p>
                          {n.fixAction && (
                            <button
                              type="button"
                              onClick={() => openFixToolForNeed(n.key)}
                              data-testid={`fix-need-${n.key}`}
                              className="px-2 py-0.5 rounded bg-sky-500/25 hover:bg-sky-500/40 border border-sky-300/40 text-sky-100 text-[10px] font-bold cursor-pointer transition"
                            >
                              Abrir ferramenta →
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {infraReport.evolutionCheck && infraReport.evolutionCheck.missingLabels.length > 0 && (
                <div className="rounded-lg bg-amber-950/45 border border-amber-400/35 px-2 py-1.5 text-[10px] text-amber-100">
                  <strong className="text-amber-300">
                    Requisitos para Nível {infraReport.evolutionCheck.nextLevel}:
                  </strong>{' '}
                  {infraReport.evolutionCheck.missingLabels.join(', ')}.
                </div>
              )}
            </div>
          )}

          {/* Nota de Qualidade Urbana (Regras de Acesso, Lazer, Serviços e Conforto) */}
          {quality && (
            <div
              data-testid="quality-report"
              className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 text-[10px] uppercase font-semibold">
                  Qualidade do Local
                </span>
                <span
                  className={`font-bold text-[11px] ${
                    quality.score >= 75
                      ? 'text-emerald-400'
                      : quality.score >= 50
                      ? 'text-amber-300'
                      : 'text-rose-400'
                  }`}
                >
                  {quality.score}% • {quality.label}
                </span>
              </div>
              <div className="flex flex-wrap gap-1 text-[10px]">
                <span
                  className={`px-1.5 py-0.5 rounded ${
                    quality.hasLocalRoad
                      ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-950/70 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {quality.hasLocalRoad
                    ? 'Rua OK'
                    : quality.adjacentOnlyToHighway
                    ? 'Só Rodovia (sem acesso)'
                    : 'Sem Rua'}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded ${
                    quality.hasLeisure
                      ? 'bg-pink-950/60 text-pink-300 border border-pink-500/30'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {quality.hasLeisure ? 'Lazer OK' : 'Sem Parque'}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded ${
                    quality.hasHealth
                      ? 'bg-cyan-950/60 text-cyan-300 border border-cyan-500/30'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {quality.hasHealth ? 'Saúde OK' : 'Sem Hospital'}
                </span>
                {quality.nearIndustry && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-950/70 text-rose-300 border border-rose-500/30">
                    Indústria Próxima
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Barra de Progresso de Obra / Evolução em 4 Etapas (0% a 100%) */}
          {workStatus && (
            <div
              data-testid="upgrade-progress-box"
              className="rounded-xl bg-emerald-950/45 border border-emerald-500/40 p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-300">
                  {workStatus.mode === 'new'
                    ? `Construção inicial → Nível ${workStatus.targetLevel}`
                    : `Nível ${building.level} → Nível ${workStatus.targetLevel}`}
                </span>
                <span className="font-bold text-white tabular-nums">{upgradePct}%</span>
              </div>
              <div className="text-[10px] font-bold text-amber-300">
                {workStatus.stageLabel} — <span className="text-slate-300 font-normal">{workStatus.stageDescription}</span>
              </div>
              <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-700 relative">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 via-sky-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${Math.max(2, upgradePct)}%` }}
                />
                <span className="absolute left-1/4 top-0 bottom-0 w-px bg-slate-950/70" />
                <span className="absolute left-[60%] top-0 bottom-0 w-px bg-slate-950/70" />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-emerald-400" />
                  {speed === 0 ? 'Obra pausada' : 'Tempo restante'}
                </span>
                <span className="font-mono font-bold text-emerald-200 tabular-nums">
                  {speed === 0 ? 'Pausado' : formatWorkRemaining(remainingMs)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => cancelBuildingWork(building.uid)}
                data-testid="panel-cancel-work-btn"
                className="w-full py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/45 text-rose-100 text-[10px] font-bold cursor-pointer transition"
              >
                Cancelar obra em andamento
              </button>
            </div>
          )}

          {/* Registro Patrimonial da Propriedade (Seção 18) */}
          {assetRecord && !def.isRoad && (
            <div className="rounded-xl bg-[#0c1c38]/90 border border-amber-400/25 p-2.5 text-[10px] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-amber-300">Patrimônio</span>
                <span className="text-emerald-300 font-bold">
                  {PROPERTY_STATUS_LABELS[assetRecord.status]}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Valor estimado</span>
                <span className="font-bold text-white tabular-nums">
                  {formatUrbanCredits(assetRecord.estimatedValue)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Investido (compra + evol.)</span>
                <span className="font-semibold text-slate-200 tabular-nums">
                  {assetRecord.wasFreeInSandbox
                    ? 'Gratuito (Modo Livre)'
                    : formatUrbanCredits(assetRecord.originalPrice + assetRecord.upgradesInvested)}
                </span>
              </div>
            </div>
          )}

          {/* 6 Ações da Construção: Mover, Girar Esq, Girar Dir, Evoluir, Demolir, Cancelar */}
          <div className="space-y-2">
            {/* Botão Evoluir (manual) */}
            {canEvolve && !isUpgrading && building.level < maxLevel && (
              <button
                onClick={() => upgradeBuilding(building.uid)}
                data-testid="panel-upgrade-btn"
                disabled={!sandboxMode && money < nextUpgradeCost}
                className="w-full py-2 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                Evoluir → Nível {building.level + 1} ({nextDurationLabel} •{' '}
                {sandboxMode ? `Grátis / Ref. ${formatUrbanCredits(nextUpgradeCost)}` : formatUrbanCredits(nextUpgradeCost)})
              </button>
            )}
            {!def.isRoad && !canEvolve && (
              <div className="w-full py-1.5 px-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] text-slate-400 text-center">
                Evolução não disponível — já construída no porte definitivo ({formatFootprint(def)})
              </div>
            )}

            {/* Girar Esquerda / Girar Direita */}
            {!def.isRoad && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => rotateBuilding(building.uid, -1)}
                  data-testid="panel-rotate-left-btn"
                  className="py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-sky-300" />
                  Girar Esq.
                </button>
                <button
                  onClick={() => rotateBuilding(building.uid, 1)}
                  data-testid="panel-rotate-right-btn"
                  className="py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5 text-sky-300" />
                  Girar Dir.
                </button>
              </div>
            )}

            {/* Mover / Demolir */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => startMovingBuilding(building.uid)}
                data-testid="panel-move-btn"
                className="py-1.5 rounded-xl bg-sky-600/90 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Move className="w-3.5 h-3.5" />
                Mover
              </button>
              <button
                onClick={() => demolishAt(building.x, building.y)}
                data-testid="panel-demolish-btn"
                className="py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                title={
                  demolishRefundEstimate > 0
                    ? `Demolir e receber 25% de reembolso (+${formatUrbanCredits(demolishRefundEstimate)})`
                    : 'Demolir construção'
                }
              >
                <Trash2 className="w-3.5 h-3.5" />
                {demolishRefundEstimate > 0
                  ? `Demolir (+${formatUrbanCredits(demolishRefundEstimate)})`
                  : 'Demolir'}
              </button>
            </div>

            {/* Fechar */}
            <button
              onClick={clearSelection}
              data-testid="panel-cancel-btn"
              className="w-full py-1.5 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Ação para remover árvore natural em terreno vazio */}
      {!building && tile?.hasNaturalTree && (
        <div className="py-3 border-b border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
            <Trees className="w-4 h-4" />
            <span>Vegetação Natural neste terreno</span>
          </div>
          <button
            onClick={() => demolishAt(tile.x, tile.y)}
            data-testid="panel-clear-tree-btn"
            className="w-full py-2 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remover Árvores (Grátis)
          </button>
        </div>
      )}

      {/* Informações do Distrito */}
      {district && (
        <div className="pt-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full ring-2 ring-white/20"
                style={{ backgroundColor: district.color }}
              />
              <span className="text-xs font-bold text-white">{district.name}</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-sky-300 border border-slate-700">
              Nível {district.developmentLevel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-900/90 rounded-lg p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">Construções</div>
              <div className="font-bold text-slate-100 flex items-center gap-1 mt-0.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                {district.buildingCount}
              </div>
            </div>
            <div className="bg-slate-900/90 rounded-lg p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">Capacidade</div>
              <div className="font-bold text-emerald-400 mt-0.5">
                {district.populationCap} morad.
              </div>
            </div>
          </div>

          {faction && defense && (
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-sky-400" />
                <div>
                  <div className="text-slate-400 text-[10px]">Controle Territorial</div>
                  <div className="font-semibold text-slate-200">{faction.name}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">Defesa</div>
                <div className="font-bold text-amber-300">{defense.label}</div>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
