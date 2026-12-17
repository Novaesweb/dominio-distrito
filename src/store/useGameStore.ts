import { computeDecreeSummary, loadActiveDecrees } from '../data/cityDecrees';
import { create } from 'zustand';
import { BUILDING_MAP } from '../data/buildings';
import { hasPremiumProduct } from '../engine/premiumStore';
import {
  ANTI_EXPLOIT_COOLDOWN_MS,
  DEMOLISH_REFUND_RATE,
  NETWORK_TOOL_PRICES,
  STARTING_ECONOMIC_BALANCE,
  XP_ACTIONS,
  applyCityXpGain,
  formatUrbanCredits,
  getBuildingEconomySpec,
  getBuildingPrice,
  getBuildingRequiredLevel,
  getBuildingUpgradePrice,
  getSectorEconomySpec,
  getTitleForLevel,
  grantGlobalAccountXp,
} from '../data/economyCatalog';
import { MAP_SIZE, createInitialDistricts } from '../data/districts';
import { DEFAULT_TAX_RATES, runEconomyTick } from '../engine/economy';
import { CITY_POLICY_MAP, computeCityPolicyModifiers } from '../data/cityPolicies';
import {
  DEFAULT_DEPARTMENT_BUDGETS,
  computeDepartmentImpact,
  computePopularApproval,
  type DepartmentBudgets,
  type DepartmentId,
} from '../data/municipalDepartments';
import { CITY_EVENTS, type CityEventDefinition } from '../data/cityEvents';
import {
  DISASTER_META,
  buildDailyCityNews,
  buildWeatherNews,
  createInitialCityNews,
  type ActiveDisaster,
  type CityNewsArticle,
  type DisasterKind,
  type PendingDisaster,
} from '../data/cityNews';
import { populateStarterVillage } from '../engine/starterVillage';
import {
  getBuildingFootprint,
  getFootprintPerimeterNeighbors,
  getFootprintTiles,
} from '../engine/footprint';
import {
  generateInitialMap,
  generateIslandEntrance,
  extendRegionalLand,
  generatePreUrbanizedInfrastructure,
  getTileIndex,
  organicNoise,
} from '../engine/mapGenerator';
import { createInitialMilitaryState } from '../engine/military';
import { getMissionById } from '../engine/missions';
import {
  getInitialConstructionDurationMs,
  shouldStartWithConstruction,
} from '../engine/constructionStages';
import {
  STARTER_SECTOR_ID,
  getStarterSectorIds,
  getExpansionSectors,
  getSectorIdForTile,
  inferUnlockedSectorsForLegacySave,
  isTileInUnlockedSector,
  migrateUnlockedParcels,
  usesLandParcels,
} from '../engine/territorialExpansion';
import {
  computeBusLineRoadPath,
  createEmptyUtilityNetworks,
  evaluateCityInfrastructure,
  inspectNetworkAtTile,
} from '../engine/infrastructureEngine';
import { POPULATION_MILESTONES } from '../data/populationConfig';
import {
  evaluateCityPopulation,
  stepPopulationOccupancy,
} from '../engine/populationEngine';
import type { MilitarySystemState } from '../engine/military';
import {
  MultiplayerRoomClient,
  PLAYER_COLORS,
  generatePlayerId,
  generateRoomCode,
} from '../engine/multiplayer';
import type {
  MultiplayerActionPayload,
  MultiplayerTransportMode,
  MultiplayerWireMessage,
} from '../engine/multiplayer';
import { cityStorage } from '../engine/saveSystem';
import { playSound } from '../engine/soundEngine';
import { triggerHaptic } from '../engine/haptics';
import { validateUrbanZoning } from '../engine/urbanRules';
import type {
  BuildingCategory,
  BuildingDefinition,
  BuildingRotation,
  BusLine,
  CameraState,
  CityHistoryPoint,
  CityInfraSimulation,
  CityPopulationSimulation,
  CityTier,
  CityMode,
  CustomDistrict,
  CustomDistrictType,
  DistrictData,
  DragCostPreview,
  InfraBuildTool,
  InfraLayerView,
  NeedKey,
  NetworkInspectionInfo,
  PropertyAssetRecord,
  UtilityNetworksState,
  EconomySnapshot,
  FactionId,
  FinancialTransaction,
  FinancialTxCategory,
  GameNotification,
  TerrainBrushSize,
  TerrainBrushType,
  GameSpeed,
  InfrastructureSubcategory,
  LeisureSubcategory,
  MapPresetId,
  PlacedBuilding,
  PlacementCheck,
  RemotePeer,
  ResidentialSubcategory,
  RoomChatMessage,
  SaveDataV1,
  SeasonType,
  TaxRates,
  TileData,
  ToolMode,
  WeatherType,
} from '../types/game';

const STARTING_MONEY = STARTING_ECONOMIC_BALANCE;

const ROAD_UPGRADE_CHAIN: Record<string, string> = {
  road_dirt: 'road_rural',
  road_rural: 'road_residential',
  road_residential: 'road_street',
  road_street: 'road_avenue',
  road_avenue: 'road_dual_avenue',
  road_dual_avenue: 'road_highway',
};

export type CityHallTab = 'overview' | 'budget' | 'departments' | 'policies' | 'alerts' | 'city';

/**
 * Calcula a duração configurável de evolução em milissegundos (padrão 4 a 5 minutos).
 * Ex: baseUpgradeSeconds = 240s (4m) no Nível 1→2, crescendo +30s por nível seguinte.
 */
export function getUpgradeDurationMs(def: BuildingDefinition, currentLevel: number): number {
  const baseSec = def.baseUpgradeSeconds ?? 240;
  const extraSec = (currentLevel - 1) * 30;
  return (baseSec + extraSec) * 1000;
}

/**
 * Calcula a rotação automática (0..3) para alinhar a fachada principal na direção da rua adjacente.
 * 0 = SE (x+1, y) | 1 = SW (x, y+1) | 2 = NW (x-1, y) | 3 = NE (x, y-1)
 */
export function computeAutoRotation(
  x: number,
  y: number,
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  mapSize = MAP_SIZE,
  w = 1,
  h = 1
): BuildingRotation {
  for (const c of getFootprintPerimeterNeighbors(x, y, w, h, mapSize)) {
    const t = tiles[getTileIndex(c.x, c.y, mapSize)];
    if (!t?.buildingUid) continue;
    const b = buildings[t.buildingUid];
    const def = b ? BUILDING_MAP[b.defId] : undefined;
    if (def?.isRoad && def.roadVariant !== 'highway') {
      return c.rot;
    }
  }
  return 0;
}

function inspectBuildingLots(
  state: Pick<GameState, 'tiles' | 'mapSize' | 'sandboxMode' | 'unlockedSectorIds' | 'buildings'>,
  x: number,
  y: number,
  def: BuildingDefinition,
  movingUid?: string
): PlacementCheck & { replacedRoadCost: number } {
  const { w, h } = getBuildingFootprint(def);
  const blockedLots: NonNullable<PlacementCheck['blockedLots']> = [];
  let reason: string | undefined;
  let replacedRoadCost = 0;

  for (const lot of getFootprintTiles(x, y, w, h)) {
    const tile = lot.x >= 0 && lot.y >= 0 && lot.x < state.mapSize && lot.y < state.mapSize
      ? state.tiles[getTileIndex(lot.x, lot.y, state.mapSize)]
      : undefined;
    let lotReason: string | undefined;
    if (!tile) {
      lotReason = `Área fora do mapa. A construção precisa de ${w}×${h} lotes.`;
    } else {
      const freeWater = state.sandboxMode && !usesLandParcels(state.mapSize) && tile.terrain === 'water' && def.canBuildOnWater && !def.isRoad;
      const occupied = tile.buildingUid ? state.buildings[tile.buildingUid] : undefined;
      const existingDef = occupied ? BUILDING_MAP[occupied.defId] : undefined;
      const canReplace = !movingUid && def.isRoad && existingDef?.isRoad && existingDef.id !== def.id;
      if (tile.terrain === 'water' && !def.canBuildOnWater) {
        lotReason = def.isRoad ? 'Use uma ponte neste lote com água.' : 'Esta construção precisa ficar em terra firme.';
      } else if (tile.terrain !== 'water' && def.canBuildOnWater) {
        lotReason = def.isRoad ? 'Pontes precisam ficar sobre a água.' : `Escolha uma área de ${w}×${h} inteiramente na água.`;
      } else if (!freeWater && !isTileInUnlockedSector(lot.x, lot.y, state.mapSize, state.unlockedSectorIds)) {
        lotReason = 'Setor fechado. Selecione a região para expandir.';
      } else if (tile.buildingUid && tile.buildingUid !== movingUid && !canReplace) {
        lotReason = `Lote ocupado. Libere espaço para a construção de ${w}×${h}.`;
      } else if (canReplace && existingDef) {
        replacedRoadCost += getBuildingPrice(existingDef);
      }
    }
    if (lotReason) {
      blockedLots.push(lot);
      reason ??= lotReason;
    }
  }
  if (blockedLots.length === 0) {
    const port = ['ind_commercial_port', 'ind_fish_market', 'leisure_cruise_terminal'].includes(def.id);
    const beach = def.id === 'leisure_beach_club';
    if (port || beach) {
      const reach = beach ? 3 : 1;
      let waterfront = false;
      for (let r = 1; r <= reach && !waterfront; r++) {
        waterfront = getFootprintPerimeterNeighbors(x - r + 1, y - r + 1, w + 2 * (r - 1), h + 2 * (r - 1), state.mapSize)
          .some(pt => state.tiles[getTileIndex(pt.x, pt.y, state.mapSize)]?.terrain === 'water');
      }
      if (!waterfront) {
        return {
          ok: false,
          reason: port ? 'Construa este terminal em terra firme, junto à água.' : 'O clube precisa ficar próximo da praia.',
          blockedLots: getFootprintTiles(x, y, w, h),
          replacedRoadCost,
        };
      }
    }
  }
  return { ok: blockedLots.length === 0, reason, blockedLots, replacedRoadCost };
}

function getDefaultPlayerName(): string {
  try {
    const saved = localStorage.getItem('dd_player_name');
    if (saved && saved.trim()) return saved.trim().slice(0, 20);
  } catch {
    // noop
  }
  return `Prefeito ${Math.floor(100 + Math.random() * 900)}`;
}

function getDefaultPlayerColor(): string {
  try {
    const saved = localStorage.getItem('dd_player_color');
    if (saved && PLAYER_COLORS.includes(saved)) return saved;
  } catch {
    // noop
  }
  return PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
}

const LOCAL_PLAYER_ID = generatePlayerId();
let mpClient: MultiplayerRoomClient | null = null;
let mpHeartbeatTimer: number | null = null;
let lastCursorBroadcastAt = 0;

const FAVORITES_STORAGE_KEY = 'dominio_dos_distritos_favorites_v1';

function loadSavedFavorites(): string[] {
  const defaults = ['road_street', 'road_dual_avenue', 'pop_vila', 'high_contemporanea', 'service_fire'];
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    const valid = parsed.filter((x): x is string => typeof x === 'string' && Boolean(BUILDING_MAP[x]));
    return valid.length > 0 ? valid : defaults;
  } catch {
    return defaults;
  }
}

function saveFavorites(ids: string[]): void {
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage quota
  }
}

interface GameState {
  cityId: string;
  cityName: string;
  mapSize: number;
  mapPresetId: MapPresetId;
  regionalLayoutVersion?: number;
  sandboxMode: boolean;
  /** Configuração interna de teste da economia (Parte 01); quando false, mantém Modo Livre */
  economicTestMode: boolean;
  cityMode?: CityMode;
  cityLevel: number;
  cityXp: number;
  claimedLevelRewards: number[];
  reached100PopXp: boolean;
  propertyAssets: Record<string, PropertyAssetRecord>;
  financialHistory: FinancialTransaction[];
  demolishAntiExploitMap: Record<string, number>;
  showEconomyLedgerModal: boolean;
  dragCostPreview: DragCostPreview | null;
  taxRates: TaxRates;
  activePolicyIds: string[];
  departmentBudgets: DepartmentBudgets;
  municipalLoanDebt: number;
  activeCityEvent: CityEventDefinition | null;
  lastEventDay: number;
  newsFeed: CityNewsArticle[];
  activeDisasters: ActiveDisaster[];
  pendingDisasters: PendingDisaster[];
  disastersEnabled: boolean;
  showNewspaperModal: boolean;
  lastDisasterDay: number;
  lastWeatherChangeAt: number;
  lastNaturalEventAt: number;
  lastAmbientNewsAt: number;
  terrainVersion: number;
  tick: number;
  day: number;
  timeOfDayMinutes: number; // 0..1439 (ex: 540 = 09:00)
  season: SeasonType;
  weather: WeatherType;
  speed: GameSpeed;
  activeVehicleCount: number;
  tiles: TileData[];
  buildings: Record<string, PlacedBuilding>;
  districts: Record<string, DistrictData>;
  economy: EconomySnapshot;
  military: MilitarySystemState;
  lastCityTier: CityTier;

  // Interação / UI
  toolMode: ToolMode;
  activeCategory: BuildingCategory;
  activeResidentialSubcategory: ResidentialSubcategory;
  activeLeisureSubcategory: LeisureSubcategory;
  activeInfraSubcategory: InfrastructureSubcategory;
  selectedBuildId: string | null;
  manualBuildRotation: BuildingRotation | null;
  movingBuildingUid: string | null;
  selectedTile: { x: number; y: number } | null;
  selectedDistrictId: string | null;
  showDistrictsOverlay: boolean;
  showOccupancyOverlay: boolean;
  showCoverageOverlay: boolean;
  showActiveWorksPanel: boolean;
  customDistricts: Record<string, CustomDistrict>;
  activeCustomDistrictId: string | null;
  districtBrushMode: 'paint' | 'erase';
  districtBrushSize: 1 | 3;
  unlockedSectorIds: string[];
  selectedLockedSectorId: string | null;
  claimedMissionIds: string[];
  urbanNeedsEnabled: boolean;
  populationSimEnabled: boolean;
  popSim: CityPopulationSimulation;
  claimedPopulationMilestones: string[];
  lastPopNotifTicks: Record<string, number>;
  showBuildingAlerts: boolean;
  showInfraCenter: boolean;
  activeInfraLayer: InfraLayerView;
  activeInfraTool: InfraBuildTool;
  utilityNetworks: UtilityNetworksState;
  infraSim: CityInfraSimulation;
  busLines: BusLine[];
  cityHistory: CityHistoryPoint[];
  inspectedNetwork: NetworkInspectionInfo | null;
  showHistoryModal: boolean;
  uiHidden: boolean;
  showCityPanel: boolean;
  showBuildMenu: boolean;
  showMinimap: boolean;
  minimapExpanded: boolean;
  showNotificationsCenter: boolean;
  showConstructionCenter: boolean;
  showSettingsModal: boolean;
  showMainMenuModal: boolean;
  showRulesModal: boolean;
  showCityHallModal: boolean;
  cityHallTab: CityHallTab;
  showMultiplayerModal: boolean;
  isNightMode: boolean;
  dayNightMode: 'auto' | 'day' | 'night';
  notifications: GameNotification[];
  notificationHistory: GameNotification[];
  favoriteBuildingIds: string[];
  lastAlertTicks: Record<string, number>;
  popMilestonesReached: number[];
  lastSavedAt: string | null;
  undoStack: Array<{ tiles: TileData[]; buildings: Record<string, PlacedBuilding> }>;
  redoStack: Array<{ tiles: TileData[]; buildings: Record<string, PlacedBuilding> }>;
  terrainBrush: TerrainBrushType;
  terrainBrushSize: TerrainBrushSize;

  // Multiplayer Cooperativo
  multiplayerStatus: 'offline' | 'connecting' | 'connected';
  multiplayerTransport: MultiplayerTransportMode;
  multiplayerWsUrl: string;
  multiplayerError: string | null;
  roomCode: string | null;
  localPlayerId: string;
  localPlayerName: string;
  localPlayerColor: string;
  isRoomHost: boolean;
  remotePeers: Record<string, RemotePeer>;
  roomChat: RoomChatMessage[];
  chatUnreadCount: number;

  // Câmera compartilhada para o Minimapa
  camera: CameraState;
  cameraTargetRequest: { x: number; y: number; seq: number } | null;

  // Ações principais
  setSpeed: (speed: GameSpeed) => void;
  setWeather: (weather: WeatherType) => void;
  setTimeOfDayMinutes: (minutes: number) => void;
  renameDistrict: (districtId: string, name: string) => void;
  pickBuildingAt: (x: number, y: number) => boolean;
  setToolMode: (mode: ToolMode) => void;
  setActiveCategory: (cat: BuildingCategory) => void;
  setActiveResidentialSubcategory: (sub: ResidentialSubcategory) => void;
  setActiveLeisureSubcategory: (sub: LeisureSubcategory) => void;
  setActiveInfraSubcategory: (sub: InfrastructureSubcategory) => void;
  selectBuildingToBuild: (defId: string | null) => void;
  cycleBuildRotation: () => void;
  startMovingBuilding: (uid: string) => void;
  selectTile: (x: number, y: number) => void;
  selectDistrict: (districtId: string | null) => void;
  clearSelection: () => void;
  toggleDistrictsOverlay: () => void;
  toggleOccupancyOverlay: () => void;
  toggleCoverageOverlay: () => void;
  toggleActiveWorksPanel: () => void;
  createCustomDistrict: (name: string, type: CustomDistrictType, color: string) => string;
  updateCustomDistrict: (
    id: string,
    patch: Partial<Pick<CustomDistrict, 'name' | 'type' | 'color'>>
  ) => void;
  deleteCustomDistrict: (id: string) => void;
  setActiveCustomDistrict: (id: string | null) => void;
  setDistrictBrushMode: (mode: 'paint' | 'erase') => void;
  setDistrictBrushSize: (size: 1 | 3) => void;
  paintCustomDistrictAt: (x: number, y: number) => void;
  selectLockedSector: (sectorId: string | null) => void;
  unlockSector: (sectorId: string) => boolean;
  unlockAllSectors: () => void;
  claimMissionReward: (missionId: string) => void;
  setUrbanNeedsEnabled: (enabled: boolean) => void;
  setPopulationSimEnabled: (enabled: boolean) => void;
  toggleBuildingAlerts: () => void;
  setShowInfraCenter: (open: boolean) => void;
  setActiveInfraLayer: (layer: InfraLayerView) => void;
  setActiveInfraTool: (tool: InfraBuildTool) => void;
  applyInfraToolAt: (x: number, y: number) => boolean;
  applyInfraPath: (coords: Array<{ x: number; y: number }>) => number;
  openFixToolForNeed: (need: NeedKey) => void;
  recomputeInfra: () => void;
  createBusLine: (name: string, color: string, stopUids: string[]) => boolean;
  deleteBusLine: (id: string) => void;
  upgradeRoadAt: (x: number, y: number) => boolean;
  inspectInfraAt: (x: number, y: number) => void;
  clearInspectedNetwork: () => void;
  toggleHistoryModal: () => void;
  toggleEconomyLedgerModal: () => void;
  setEconomicTestMode: (enabled: boolean) => void;
  setDragCostPreview: (preview: DragCostPreview | null) => void;
  computeRoadPathCost: (
    coords: Array<{ x: number; y: number }>,
    defId: string
  ) => { count: number; blockedCount: number; blockedReason?: string; totalCost: number };
  computeInfraPathCost: (coords: Array<{ x: number; y: number }>, tool: InfraBuildTool) => { count: number; totalCost: number; blockedReason?: string };
  cancelBuildingWork: (uid: string) => boolean;
  grantCityXp: (amount: number, reason: string, antiExploitKey?: string) => boolean;
  toggleUiHidden: () => void;
  setUiHidden: (hidden: boolean) => void;
  toggleCityPanel: () => void;
  setShowCityPanel: (open: boolean) => void;
  toggleBuildMenu: () => void;
  setShowBuildMenu: (open: boolean) => void;
  toggleMinimap: () => void;
  toggleMinimapExpanded: () => void;
  toggleNotificationsCenter: () => void;
  clearNotificationHistory: () => void;
  toggleConstructionCenter: () => void;
  toggleSettingsModal: () => void;
  toggleMainMenuModal: () => void;
  toggleFavoriteBuilding: (defId: string) => void;
  setActiveVehicleCount: (count: number) => void;
  toggleRulesModal: () => void;
  openCityHall: (tab?: CityHallTab) => void;
  closeCityHall: () => void;
  toggleMultiplayerModal: () => void;
  toggleNightMode: (fromRemote?: boolean) => void;
  setDayNightMode: (mode: 'auto' | 'day' | 'night') => void;
  undoLastAction: () => boolean;
  redoLastAction: () => boolean;

  // Ações de Simulação / Prefeitura
  setSandboxMode: (enabled: boolean, fromRemote?: boolean) => void;
  generateShowcaseCity: () => void;
  setTaxRate: (sector: keyof TaxRates, rate: number, fromRemote?: boolean) => void;
  toggleCityPolicy: (policyId: string) => void;
  setDepartmentBudget: (dept: DepartmentId, pct: number) => void;
  takeMunicipalLoan: (principal?: number) => void;
  repayMunicipalLoan: (amount?: number) => void;
  resolveCityEvent: (choiceId: string) => void;
  dismissCityEvent: () => void;
  toggleNewspaperModal: () => void;
  setDisastersEnabled: (enabled: boolean) => void;
  triggerCityDisaster: (kind: DisasterKind) => void;
  resolveCityDisaster: (id: string) => void;
  tickRealTimeDisasters: () => void;
  takeEmergencyGrant: () => void;
  renameCity: (name: string, fromRemote?: boolean) => void;
  exportCityJson: () => string;
  importCityJson: (rawJson: string) => boolean;

  // Ações de Construção
  canUnlockBuilding: (defId: string) => { unlocked: boolean; reason?: string };
  canPlaceAt: (x: number, y: number, defId: string) => PlacementCheck;
  canMoveBuildingTo: (x: number, y: number, uid: string) => PlacementCheck;
  placeBuilding: (x: number, y: number, defId?: string) => boolean;
  placeRoadPath: (coords: Array<{ x: number; y: number }>, defId?: string) => number;
  moveBuildingTo: (x: number, y: number) => boolean;
  rotateBuilding: (uid: string, delta: -1 | 1) => boolean;
  renameBuilding: (uid: string, customName: string) => void;
  upgradeBuilding: (uid: string) => boolean;
  tickUpgrades: () => void;
  demolishAt: (x: number, y: number) => boolean;
  clearTreeAt: (x: number, y: number) => boolean;
  plantTreeAt: (x: number, y: number) => boolean;
  editTerrainAt: (x: number, y: number) => boolean;
  setTerrainBrush: (brush: TerrainBrushType) => void;
  setTerrainBrushSize: (size: TerrainBrushSize) => void;

  // Ações de Multiplayer Cooperativo
  setLocalProfile: (name: string, color: string) => void;
  setMultiplayerConfig: (transport: MultiplayerTransportMode, wsUrl: string) => void;
  createMultiplayerRoom: (customCode?: string) => void;
  joinMultiplayerRoom: (code: string) => void;
  leaveMultiplayerRoom: () => void;
  sendChatMessage: (text: string) => void;
  clearChatUnread: () => void;
  broadcastCursor: (x: number | null, y: number | null) => void;
  requestFullRoomSync: () => void;

  // Loop e utilidades
  advanceSimulation: () => void;
  pushNotification: (
    type: GameNotification['type'],
    title: string,
    message: string
  ) => void;
  dismissNotification: (id: string) => void;

  updateCameraState: (cam: CameraState) => void;
  requestCameraFocus: (gx: number, gy: number) => void;

  saveGame: (silent?: boolean, failOnError?: boolean) => Promise<void>;
  loadGame: (silent?: boolean) => Promise<boolean>;
  resetCity: (
    newName?: string,
    preset?: MapPresetId,
    mapSize?: number,
    preUrbanized?: boolean,
    cityMode?: CityMode
  ) => void;
}

function createStarterLandAsset(cityId: string, sectorId = STARTER_SECTOR_ID): PropertyAssetRecord {
  return {
    id: `land_${cityId}_${sectorId}`,
    assetKind: 'land',
    refId: sectorId,
    label: 'Território inicial (Núcleo Central)',
    cityId,
    originalPrice: 0,
    upgradesInvested: 0,
    estimatedValue: 0,
    acquiredAt: new Date().toISOString(),
    virtualDay: 1,
    currentLevel: 1,
    status: 'free',
    wasFreeInSandbox: false,
  };
}

function createInitialBalanceTx(): FinancialTransaction {
  return {
    id: `tx_init_${Date.now().toString(36)}`,
    virtualDay: 1,
    timestamp: new Date().toISOString(),
    amount: STARTING_MONEY,
    balanceAfter: STARTING_MONEY,
    description: 'Saldo inicial da cidade (Créditos Urbanos)',
    category: 'initial_balance',
  };
}

function buildSavePayload(state: GameState): SaveDataV1 {
  const districtFactions: Record<string, FactionId> = {};
  const districtNames: Record<string, string> = {};
  for (const [id, d] of Object.entries(state.districts)) {
    districtFactions[id] = d.factionId;
    districtNames[id] = d.name;
  }

  return {
    version: 1,
    cityId: state.cityId,
    cityName: state.cityName,
    savedAt: new Date().toISOString(),
    mapSize: state.mapSize,
    mapPresetId: state.mapPresetId,
    regionalLayoutVersion: state.regionalLayoutVersion,
    tick: state.tick,
    day: state.day,
    money: state.economy.money,
    sandboxMode: state.sandboxMode,
    economicTestMode: state.economicTestMode,
    cityMode: state.cityMode,
    timeOfDayMinutes: state.timeOfDayMinutes,
    populationSimEnabled: state.populationSimEnabled,
    claimedPopulationMilestones: state.claimedPopulationMilestones,
    lastSatisfactionPct: state.popSim.satisfactionPct,
    cityLevel: state.cityLevel,
    cityXp: state.cityXp,
    claimedLevelRewards: state.claimedLevelRewards,
    reached100PopXp: state.reached100PopXp,
    propertyAssets: Object.values(state.propertyAssets),
    financialHistory: state.financialHistory.slice(-250),
    taxRates: { ...state.taxRates },
    activePolicyIds: [...state.activePolicyIds],
    municipalLoanDebt: state.municipalLoanDebt,
    departmentBudgets: { ...state.departmentBudgets },
    dayNightMode: state.dayNightMode,
    disastersEnabled: state.disastersEnabled,
    tiles: state.tiles.map((t) => ({
      x: t.x,
      y: t.y,
      terrain: t.terrain,
      districtId: t.districtId,
      hasNaturalTree: t.hasNaturalTree,
      treeSeed: t.treeSeed,
      treeSpecies: t.treeSpecies,
      elevationNoise: t.elevationNoise,
    })),
    buildings: Object.values(state.buildings),
    districtFactions,
    districtNames,
    customDistricts: Object.values(state.customDistricts),
    unlockedSectorIds: state.unlockedSectorIds,
    claimedMissionIds: state.claimedMissionIds,
    utilityNetworks: state.utilityNetworks,
    urbanNeedsEnabled: state.urbanNeedsEnabled,
    showBuildingAlerts: state.showBuildingAlerts,
    busLines: state.busLines,
    cityHistory: state.cityHistory,
  };
}

function buildInitialState(
  cityName = 'Nova Alvorada',
  preset: MapPresetId = 'green_plains',
  mapSize = MAP_SIZE,
  preUrbanized = false,
  cityMode?: CityMode
) {
  const survival = cityMode === 'survival';
  const simulateResidents = cityMode !== undefined;
  const cityId = `city_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const starterLand = getStarterSectorIds(mapSize).map(id => createStarterLandAsset(cityId, id));
  const rawTiles = generateInitialMap(202604 + preset.length * 137 + mapSize * 19, preset, mapSize);
  const preUrban = preUrbanized
    ? (preset === 'tropical_island' && cityMode !== undefined ? generateIslandEntrance(rawTiles, mapSize) : generatePreUrbanizedInfrastructure(rawTiles, mapSize))
    : preset === 'tropical_island' && cityMode !== undefined ? generateIslandEntrance(rawTiles, mapSize) : null;
  const tiles = preUrban ? preUrban.tiles : rawTiles;
  const districts = createInitialDistricts();
  const buildings: Record<string, PlacedBuilding> = preUrban ? preUrban.buildings : {};
  const initialUnlockedSectors =
    !usesLandParcels(mapSize) && (preUrbanized || cityMode === 'free' || (preset === 'monumental_coast' && !survival))
      ? getExpansionSectors(mapSize).map((s) => s.id)
      : getStarterSectorIds(mapSize);
  const initUtilityNetworks = createEmptyUtilityNetworks();
  if (preUrbanized) {
    populateStarterVillage(tiles, buildings, mapSize, initialUnlockedSectors, initUtilityNetworks);
  }
  const taxRates: TaxRates = { ...DEFAULT_TAX_RATES };
  const econ = runEconomyTick(STARTING_MONEY, tiles, buildings, districts, false, taxRates);
  const welcomeNotif: GameNotification = {
    id: 'welcome',
    type: 'info',
    title: survival ? 'Sobrevivência — Primeiro bairro' : 'Domínio dos Distritos — Modo Livre Ativo',
    message:
      survival ? 'Você tem 150.000 créditos. Abra Metas para planejar ruas, moradias, empregos, água e energia.' : 'Construa e decore com créditos ilimitados. Clique e arraste para traçar ruas.',
    timestamp: Date.now(),
  };

  const initInfra = evaluateCityInfrastructure(
    tiles,
    buildings,
    initUtilityNetworks,
    mapSize,
    simulateResidents,
    'sunny',
    [],
    simulateResidents
  );
  const initPop = evaluateCityPopulation(buildings, initInfra, simulateResidents, 0).simulation;

  return {
    cityId,
    cityName,
    mapSize,
    mapPresetId: preset,
    regionalLayoutVersion: preset === 'tropical_island' && mapSize >= 240 ? 2 : undefined,
    sandboxMode: !survival,
    cityMode,
    economicTestMode: false,
    cityLevel: 1,
    cityXp: 0,
    claimedLevelRewards: [] as number[],
    reached100PopXp: false,
    propertyAssets: Object.fromEntries(starterLand.map(asset => [asset.id, asset])) as Record<string, PropertyAssetRecord>,
    financialHistory: [createInitialBalanceTx()] as FinancialTransaction[],
    demolishAntiExploitMap: {} as Record<string, number>,
    showEconomyLedgerModal: false,
    dragCostPreview: null as DragCostPreview | null,
    taxRates,
    activePolicyIds: [] as string[],
    departmentBudgets: { ...DEFAULT_DEPARTMENT_BUDGETS },
    municipalLoanDebt: 0,
    activeCityEvent: null as CityEventDefinition | null,
    lastEventDay: 1,
    newsFeed: createInitialCityNews(cityName),
    activeDisasters: [] as ActiveDisaster[],
    pendingDisasters: [] as PendingDisaster[],
    disastersEnabled: true,
    showNewspaperModal: false,
    lastDisasterDay: 1,
    lastWeatherChangeAt: Date.now(),
    lastNaturalEventAt: Date.now(),
    lastAmbientNewsAt: Date.now(),
    terrainVersion: 0,
    tick: 0,
    day: 1,
    timeOfDayMinutes: 9 * 60,
    season: 'spring' as SeasonType,
    weather: 'sunny' as WeatherType,
    speed: 1 as GameSpeed,
    activeVehicleCount: 0,
    tiles,
    buildings,
    districts: econ.updatedDistricts,
    economy: econ.snapshot,
    military: createInitialMilitaryState(),
    lastCityTier: econ.snapshot.cityTier,
    toolMode: 'select' as ToolMode,
    activeCategory: 'residential' as BuildingCategory,
    activeResidentialSubcategory: 'popular' as ResidentialSubcategory,
    activeLeisureSubcategory: 'parks' as LeisureSubcategory,
    activeInfraSubcategory: 'roads' as InfrastructureSubcategory,
    selectedBuildId: null,
    manualBuildRotation: null as BuildingRotation | null,
    movingBuildingUid: null,
    selectedTile: null,
    selectedDistrictId: null,
    showDistrictsOverlay: false,
    showOccupancyOverlay: false,
    showCoverageOverlay: false,
    showActiveWorksPanel: false,
    customDistricts: {} as Record<string, CustomDistrict>,
    activeCustomDistrictId: null as string | null,
    districtBrushMode: 'paint' as 'paint' | 'erase',
    districtBrushSize: 1 as 1 | 3,
    unlockedSectorIds: initialUnlockedSectors as string[],
    selectedLockedSectorId: null as string | null,
    claimedMissionIds: [] as string[],
    urbanNeedsEnabled: simulateResidents,
    populationSimEnabled: simulateResidents,
    popSim: initPop,
    claimedPopulationMilestones: [] as string[],
    lastPopNotifTicks: {} as Record<string, number>,
    showBuildingAlerts: true,
    showInfraCenter: false,
    activeInfraLayer: null as InfraLayerView,
    activeInfraTool: null as InfraBuildTool,
    utilityNetworks: initUtilityNetworks,
    infraSim: initInfra,
    busLines: [] as BusLine[],
    cityHistory: [] as CityHistoryPoint[],
    inspectedNetwork: null as NetworkInspectionInfo | null,
    showHistoryModal: false,
    uiHidden: false,
    showCityPanel: false,
    showBuildMenu: false,
    showMinimap: false,
    minimapExpanded: false,
    showNotificationsCenter: false,
    showConstructionCenter: false,
    showSettingsModal: false,
    showMainMenuModal: false,
    showRulesModal: false,
    showCityHallModal: false,
    cityHallTab: 'overview' as CityHallTab,
    showMultiplayerModal: false,
    isNightMode: false,
  dayNightMode: 'auto' as const,
    notifications: [welcomeNotif],
    notificationHistory: [welcomeNotif],
    favoriteBuildingIds: loadSavedFavorites(),
    lastAlertTicks: {},
    popMilestonesReached: [],
    lastSavedAt: null,
    undoStack: [],
    redoStack: [],
    terrainBrush: 'grass' as TerrainBrushType,
    terrainBrushSize: 1 as TerrainBrushSize,

    multiplayerStatus: 'offline' as const,
    multiplayerTransport: 'local' as MultiplayerTransportMode,
    multiplayerWsUrl: 'ws://localhost:8787',
    multiplayerError: null,
    roomCode: null,
    localPlayerId: LOCAL_PLAYER_ID,
    localPlayerName: getDefaultPlayerName(),
    localPlayerColor: getDefaultPlayerColor(),
    isRoomHost: false,
    remotePeers: {},
    roomChat: [],
    chatUnreadCount: 0,

    camera: { x: 0, y: 0, zoom: 0.68, viewWidth: 1280, viewHeight: 720 },
    cameraTargetRequest: null,
  };
}

let uidCounter = 1;
function nextUid(prefix = 'b'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}_${Math.random().toString(36).slice(2, 5)}`;
}

function broadcastActionIfConnected(state: GameState, action: MultiplayerActionPayload): void {
  if (!mpClient || !mpClient.isConnected() || !state.roomCode) return;
  mpClient.send({
    roomCode: state.roomCode,
    senderId: state.localPlayerId,
    type: 'action',
    action,
  });
}

function hydrateSaveIntoState(saved: SaveDataV1) {
  const buildings: Record<string, PlacedBuilding> = {};
  for (const rawB of saved.buildings) {
    buildings[rawB.uid] = {
      ...rawB,
      rotation: rawB.rotation ?? 0,
      upgradeStartedAt: rawB.upgradeStartedAt ?? null,
      upgradeDurationMs: rawB.upgradeDurationMs ?? null,
      upgradeTargetLevel: rawB.upgradeTargetLevel ?? null,
      workElapsedMs:
        typeof rawB.workElapsedMs === 'number' && Number.isFinite(rawB.workElapsedMs)
          ? rawB.workElapsedMs
          : rawB.upgradeStartedAt && rawB.upgradeDurationMs
          ? Math.max(0, Math.min(rawB.upgradeDurationMs - 1000, Date.now() - rawB.upgradeStartedAt))
          : null,
      workMode: rawB.workMode ?? (rawB.upgradeDurationMs ? 'upgrade' : null),
    };
  }

  const tiles: TileData[] = saved.tiles.map((t) => ({
    ...t,
    treeSpecies:
      t.treeSpecies !== undefined
        ? t.treeSpecies
        : t.treeSeed < 0.42
        ? 0
        : t.treeSeed < 0.72
        ? 1
        : t.treeSeed < 0.9
        ? 2
        : 3,
    elevationNoise: t.elevationNoise ?? organicNoise(t.x, t.y),
    buildingUid: null,
  }));

  for (const b of Object.values(buildings)) {
    const def = BUILDING_MAP[b.defId];
    const { w, h } = getBuildingFootprint(def);
    for (const ft of getFootprintTiles(b.x, b.y, w, h)) {
      if (ft.x < 0 || ft.y < 0 || ft.x >= saved.mapSize || ft.y >= saved.mapSize) continue;
      const idx = getTileIndex(ft.x, ft.y, saved.mapSize);
      if (tiles[idx] && (!tiles[idx].buildingUid || (ft.x === b.x && ft.y === b.y))) {
        tiles[idx].buildingUid = b.uid;
      }
    }
  }

  if (saved.mapPresetId === 'tropical_island' && saved.mapSize >= 240 && (saved.regionalLayoutVersion ?? 0) < 2) {
    const protectedLots = new Set<number>();
    for (const network of Object.values(saved.utilityNetworks ?? {})) {
      for (const key of Object.keys(network)) {
        const [x,y] = key.split(',').map(Number);
        if (Number.isInteger(x) && Number.isInteger(y) && x>=0 && y>=0 && x<saved.mapSize && y<saved.mapSize) protectedLots.add(y*saved.mapSize+x);
      }
    }
    extendRegionalLand(tiles, saved.mapSize, protectedLots);
  }

  const districts = createInitialDistricts();
  for (const [id, faction] of Object.entries(saved.districtFactions || {})) {
    if (districts[id]) {
      districts[id].factionId = faction;
    }
  }
  for (const [id, customName] of Object.entries(saved.districtNames || {})) {
    if (districts[id] && typeof customName === 'string' && customName.trim()) {
      districts[id].name = customName.trim().slice(0, 26);
    }
  }

  const taxRates: TaxRates = saved.taxRates
    ? {
        residential: Math.max(5, Math.min(20, saved.taxRates.residential)),
        commercial: Math.max(5, Math.min(20, saved.taxRates.commercial)),
        industrial: Math.max(5, Math.min(20, saved.taxRates.industrial)),
      }
    : { ...DEFAULT_TAX_RATES };

  const restoredCityId =
    saved.cityId && saved.cityId.trim()
      ? saved.cityId
      : `city_${saved.cityName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'legacy'}_${saved.mapSize}`;
  const restoredEconomicTest = Boolean(saved.economicTestMode);
  const cityMode = saved.cityMode === 'free' || saved.cityMode === 'survival' ? saved.cityMode : undefined;
  const survival = cityMode === 'survival';
  const restoredSandbox = cityMode ? !survival : !restoredEconomicTest && saved.sandboxMode !== false;
  const safeMoney = !restoredSandbox
    ? Math.max(0, Math.round(saved.money ?? STARTING_MONEY))
    : Math.max(STARTING_MONEY, Math.round(saved.money ?? STARTING_MONEY));
  const econ = runEconomyTick(safeMoney, tiles, buildings, districts, false, taxRates);

  const customDistrictsMap: Record<string, CustomDistrict> = {};
  if (Array.isArray(saved.customDistricts)) {
    for (const cd of saved.customDistricts) {
      if (cd && cd.id && cd.name) {
        customDistrictsMap[cd.id] = {
          id: cd.id,
          name: cd.name,
          type: cd.type ?? 'custom',
          color: cd.color ?? '#38bdf8',
          tileKeys: Array.isArray(cd.tileKeys) ? cd.tileKeys : [],
          createdAt: cd.createdAt ?? new Date().toISOString(),
        };
      }
    }
  }

  const restoredPreset = saved.mapPresetId ?? 'green_plains';
  const unlockedSectorIds = usesLandParcels(saved.mapSize)
    ? migrateUnlockedParcels(
        saved.mapSize,
        saved.unlockedSectorIds,
        restoredSandbox,
        (Array.isArray(saved.propertyAssets) ? saved.propertyAssets : []).filter(asset => asset?.assetKind === 'land').map(asset => asset.refId),
        buildings,
        [
          ...Object.values(customDistrictsMap).flatMap(district => district.tileKeys),
          ...Object.values(saved.utilityNetworks ?? {}).flatMap(network => Object.keys(network ?? {})),
        ],
      )
    : cityMode === 'free' || (!cityMode && !restoredEconomicTest && restoredPreset === 'monumental_coast')
      ? getExpansionSectors(saved.mapSize).map((s) => s.id)
      : Array.isArray(saved.unlockedSectorIds) && saved.unlockedSectorIds.length > 0
      ? Array.from(new Set(saved.unlockedSectorIds))
      : inferUnlockedSectorsForLegacySave(buildings, saved.mapSize);

  const restoredNetworks: UtilityNetworksState = {
    power: { ...(saved.utilityNetworks?.power ?? {}) },
    water: { ...(saved.utilityNetworks?.water ?? {}) },
    sewage: { ...(saved.utilityNetworks?.sewage ?? {}) },
    internet: { ...(saved.utilityNetworks?.internet ?? {}) },
  };
  const restoredNeedsEnabled = Boolean(cityMode) || Boolean(saved.urbanNeedsEnabled);
  const restoredPopEnabled = Boolean(cityMode) || Boolean(saved.populationSimEnabled ?? restoredEconomicTest);
  const restoredShowAlerts = saved.showBuildingAlerts !== false;
  const restoredBusLines: BusLine[] = Array.isArray(saved.busLines)
    ? saved.busLines
        .filter((l) => l && l.id && Array.isArray(l.stopUids))
        .map((l) => ({
          ...l,
          routeCoords: computeBusLineRoadPath(l.stopUids, econ.updatedBuildings),
        }))
    : [];
  const restoredCityHistory: CityHistoryPoint[] = Array.isArray(saved.cityHistory)
    ? saved.cityHistory.slice(-48)
    : [];
  const restoredInfraSim = evaluateCityInfrastructure(
    tiles,
    econ.updatedBuildings,
    restoredNetworks,
    saved.mapSize,
    restoredNeedsEnabled,
    'sunny',
    restoredBusLines,
    restoredPopEnabled
  );
  const restoredPopEval = evaluateCityPopulation(
    econ.updatedBuildings,
    restoredInfraSim,
    restoredPopEnabled,
    0
  );
  const hydratedBuildings: Record<string, PlacedBuilding> = { ...econ.updatedBuildings };
  for (const [uid, wCount] of Object.entries(restoredPopEval.updatedWorkersByUid)) {
    if (hydratedBuildings[uid]) {
      hydratedBuildings[uid] = { ...hydratedBuildings[uid], workers: wCount };
    }
  }
  const restoredPopMilestones: string[] = Array.isArray(saved.claimedPopulationMilestones)
    ? Array.from(new Set(saved.claimedPopulationMilestones))
    : saved.reached100PopXp
    ? ['pop_100']
    : [];

  const restoredAssets: Record<string, PropertyAssetRecord> = {};
  if (Array.isArray(saved.propertyAssets) && saved.propertyAssets.length > 0) {
    for (const a of saved.propertyAssets) {
      if (a && a.id) restoredAssets[a.id] = { ...a, status: a.status ?? 'free' };
    }
  } else {
    for (const sectorId of getStarterSectorIds(saved.mapSize)) {
      const starterLand = createStarterLandAsset(restoredCityId, sectorId);
      restoredAssets[starterLand.id] = starterLand;
    }
    for (const b of Object.values(econ.updatedBuildings)) {
      const def = BUILDING_MAP[b.defId];
      if (!def || def.isRoad) continue;
      restoredAssets[`prop_${b.uid}`] = {
        id: `prop_${b.uid}`,
        assetKind: 'building',
        refId: b.uid,
        defId: b.defId,
        label: def.name,
        cityId: restoredCityId,
        originalPrice: 0,
        upgradesInvested: 0,
        estimatedValue: getBuildingPrice(def),
        acquiredAt: saved.savedAt,
        virtualDay: Math.max(1, saved.day ?? 1),
        currentLevel: b.level,
        status: 'free',
        wasFreeInSandbox: true,
      };
    }
  }
  const restoredHistory: FinancialTransaction[] =
    Array.isArray(saved.financialHistory) && saved.financialHistory.length > 0
      ? saved.financialHistory.slice(-250)
      : [createInitialBalanceTx()];

  return {
    cityId: restoredCityId,
    cityName: saved.cityName,
    mapSize: saved.mapSize,
    mapPresetId: restoredPreset,
    regionalLayoutVersion: restoredPreset === 'tropical_island' && saved.mapSize >= 240 ? 2 : saved.regionalLayoutVersion,
    tick: saved.tick,
    day: saved.day,
    timeOfDayMinutes: Number.isFinite(saved.timeOfDayMinutes) ? Math.max(0, Math.min(1439, saved.timeOfDayMinutes!)) : 540,
    sandboxMode: restoredSandbox,
    cityMode,
    economicTestMode: restoredEconomicTest,
    cityLevel: Math.max(1, Math.min(50, Math.floor(saved.cityLevel ?? 1))),
    cityXp: Math.max(0, Math.round(saved.cityXp ?? 0)),
    claimedLevelRewards: Array.isArray(saved.claimedLevelRewards) ? saved.claimedLevelRewards : [],
    reached100PopXp: Boolean(saved.reached100PopXp),
    propertyAssets: restoredAssets,
    financialHistory: restoredHistory,
    demolishAntiExploitMap: {} as Record<string, number>,
    showEconomyLedgerModal: false,
    dragCostPreview: null as DragCostPreview | null,
    taxRates,
    activePolicyIds: Array.isArray(saved.activePolicyIds) ? saved.activePolicyIds.filter((id) => Boolean(CITY_POLICY_MAP[id])) : [],
    departmentBudgets: {
      ...DEFAULT_DEPARTMENT_BUDGETS,
      ...(saved.departmentBudgets ?? {}),
    } as DepartmentBudgets,
    dayNightMode: saved.dayNightMode === 'day' || saved.dayNightMode === 'night' || saved.dayNightMode === 'auto' ? saved.dayNightMode : 'auto',
    disastersEnabled: saved.disastersEnabled !== false,
    municipalLoanDebt: typeof saved.municipalLoanDebt === 'number' && Number.isFinite(saved.municipalLoanDebt) ? Math.max(0, Math.round(saved.municipalLoanDebt)) : 0,
    tiles,
    buildings: hydratedBuildings,
    districts: econ.updatedDistricts,
    economy: restoredPopEnabled
      ? {
          ...econ.snapshot,
          population: restoredPopEval.simulation.totalPopulation,
          populationCap: restoredPopEval.simulation.totalResidentialCapacity,
          jobs: restoredPopEval.simulation.totalJobSlots,
          unemployed: restoredPopEval.simulation.unemployedWorkers,
          happiness: restoredPopEval.simulation.satisfactionPct,
        }
      : econ.snapshot,
    lastCityTier: econ.snapshot.cityTier,
    lastSavedAt: saved.savedAt,
    customDistricts: customDistrictsMap,
    activeCustomDistrictId: null,
    unlockedSectorIds,
    selectedLockedSectorId: null,
    claimedMissionIds: Array.isArray(saved.claimedMissionIds) ? saved.claimedMissionIds : [],
    utilityNetworks: restoredNetworks,
    urbanNeedsEnabled: restoredNeedsEnabled,
    populationSimEnabled: restoredPopEnabled,
    popSim: restoredPopEval.simulation,
    claimedPopulationMilestones: restoredPopMilestones,
    lastPopNotifTicks: {} as Record<string, number>,
    showBuildingAlerts: restoredShowAlerts,
    showInfraCenter: false,
    activeInfraLayer: null as InfraLayerView,
    activeInfraTool: null as InfraBuildTool,
    infraSim: restoredInfraSim,
    busLines: restoredBusLines,
    cityHistory: restoredCityHistory,
    inspectedNetwork: null as NetworkInspectionInfo | null,
    showHistoryModal: false,
  };
}

export const useGameStore = create<GameState>((set, get) => {
  const pushSystemChat = (text: string) => {
    set((s) => ({
      roomChat: [
        ...s.roomChat.slice(-49),
        {
          id: nextUid('sys'),
          senderId: 'system',
          senderName: 'Sala',
          senderColor: '#94a3b8',
          text,
          timestamp: Date.now(),
          system: true,
        },
      ],
    }));
  };

  const getLocalPeerSnapshot = (cursor: { x: number; y: number } | null = null) => {
    const s = get();
    return {
      id: s.localPlayerId,
      name: s.localPlayerName,
      color: s.localPlayerColor,
      isHost: s.isRoomHost,
      cursor,
    };
  };

  const applyRemoteAction = (action: MultiplayerActionPayload) => {
    const state = get();
    switch (action.kind) {
      case 'place': {
        const def = BUILDING_MAP[action.defId];
        if (!def) return;
        const { w, h } = getBuildingFootprint(def);
        const fpTiles = getFootprintTiles(action.x, action.y, w, h);
        for (const ft of fpTiles) {
          if (ft.x < 0 || ft.y < 0 || ft.x >= state.mapSize || ft.y >= state.mapSize) return;
          const t = state.tiles[getTileIndex(ft.x, ft.y, state.mapSize)];
          if (!t || t.buildingUid) return;
        }

        const newBuilding: PlacedBuilding = {
          uid: action.uid,
          defId: action.defId,
          x: action.x,
          y: action.y,
          rotation: action.rotation,
          level: 1,
          residents:
            def.category === 'residential' || def.category === 'megastructures'
              ? Math.max(def.populationCap > 0 ? 1 : 0, Math.round(def.populationCap * 0.5))
              : 0,
          powered: true,
          watered: true,
          roadConnected: true,
          builtAtTick: state.tick,
          variantSeed: action.variantSeed,
          health: 100,
          upgradeStartedAt: null,
          upgradeDurationMs: null,
          upgradeTargetLevel: null,
        };

        const nextTiles = state.tiles.slice();
        for (const ft of fpTiles) {
          const ti = getTileIndex(ft.x, ft.y, state.mapSize);
          nextTiles[ti] = { ...nextTiles[ti], hasNaturalTree: false, buildingUid: action.uid };
        }
        const nextBuildings = { ...state.buildings, [action.uid]: newBuilding };
        const nextMoney = state.sandboxMode
          ? state.economy.money
          : Math.max(0, state.economy.money - def.cost);
        const econ = runEconomyTick(
          nextMoney,
          nextTiles,
          nextBuildings,
          state.districts,
          false,
          state.taxRates
        );
        set({
          tiles: nextTiles,
          buildings: econ.updatedBuildings,
          districts: econ.updatedDistricts,
          economy: econ.snapshot,
        });
        break;
      }

      case 'demolish': {
        const idx = getTileIndex(action.x, action.y, state.mapSize);
        const tile = state.tiles[idx];
        if (!tile) return;

        if (!tile.buildingUid && tile.hasNaturalTree) {
          const nextTiles = state.tiles.slice();
          nextTiles[idx] = { ...tile, hasNaturalTree: false };
          set({ tiles: nextTiles });
          return;
        }
        if (!tile.buildingUid) return;
        const targetUid = tile.buildingUid;
        const existing = state.buildings[targetUid];
        const def = existing ? BUILDING_MAP[existing.defId] : null;
        const refund = !state.sandboxMode && def ? Math.round(def.cost * 0.4) : 0;

        const nextTiles = state.tiles.map((t) =>
          t.buildingUid === targetUid ? { ...t, buildingUid: null } : t
        );
        const nextBuildings = { ...state.buildings };
        delete nextBuildings[targetUid];
        const econ = runEconomyTick(
          state.economy.money + refund,
          nextTiles,
          nextBuildings,
          state.districts,
          false,
          state.taxRates
        );
        set({
          tiles: nextTiles,
          buildings: econ.updatedBuildings,
          districts: econ.updatedDistricts,
          economy: econ.snapshot,
        });
        break;
      }

      case 'move': {
        const existing = state.buildings[action.uid];
        if (!existing) return;
        const def = BUILDING_MAP[existing.defId];
        const { w, h } = getBuildingFootprint(def);
        const targetTiles = getFootprintTiles(action.x, action.y, w, h);
        for (const ft of targetTiles) {
          if (ft.x < 0 || ft.y < 0 || ft.x >= state.mapSize || ft.y >= state.mapSize) return;
          const t = state.tiles[getTileIndex(ft.x, ft.y, state.mapSize)];
          if (!t || (t.buildingUid && t.buildingUid !== action.uid)) return;
        }

        const nextTiles = state.tiles.map((t) =>
          t.buildingUid === action.uid ? { ...t, buildingUid: null } : t
        );
        for (const ft of targetTiles) {
          const ti = getTileIndex(ft.x, ft.y, state.mapSize);
          nextTiles[ti] = { ...nextTiles[ti], hasNaturalTree: false, buildingUid: action.uid };
        }
        const nextBuildings = {
          ...state.buildings,
          [action.uid]: { ...existing, x: action.x, y: action.y },
        };
        const econ = runEconomyTick(
          state.economy.money,
          nextTiles,
          nextBuildings,
          state.districts,
          false,
          state.taxRates
        );
        set({
          tiles: nextTiles,
          buildings: econ.updatedBuildings,
          districts: econ.updatedDistricts,
          economy: econ.snapshot,
        });
        break;
      }

      case 'rotate': {
        const existing = state.buildings[action.uid];
        if (!existing) return;
        const nextRot = (((existing.rotation ?? 0) + action.delta + 4) % 4) as BuildingRotation;
        set({
          buildings: {
            ...state.buildings,
            [action.uid]: { ...existing, rotation: nextRot },
          },
        });
        break;
      }

      case 'upgrade': {
        const existing = state.buildings[action.uid];
        if (!existing) return;
        const nextBuildings = {
          ...state.buildings,
          [action.uid]: {
            ...existing,
            upgradeStartedAt: action.startedAt,
            upgradeDurationMs: action.durationMs,
            upgradeTargetLevel: action.targetLevel,
          },
        };
        set({ buildings: nextBuildings });
        break;
      }

      case 'tax':
        get().setTaxRate(action.sector, action.rate, true);
        break;

      case 'sandbox':
        get().setSandboxMode(action.enabled, true);
        break;

      case 'night':
        if (state.isNightMode !== action.enabled) {
          get().toggleNightMode(true);
        }
        break;

      case 'rename':
        get().renameCity(action.cityName, true);
        break;
    }
  };

  const handleMultiplayerMessage = (msg: MultiplayerWireMessage) => {
    const state = get();
    const now = Date.now();

    if (msg.peer) {
      const prevPeer = state.remotePeers[msg.senderId];
      set((s) => ({
        remotePeers: {
          ...s.remotePeers,
          [msg.senderId]: {
            ...msg.peer!,
            lastSeen: now,
          },
        },
      }));
      if (!prevPeer && msg.type === 'hello') {
        pushSystemChat(`${msg.peer.name} entrou na sala.`);
        get().pushNotification(
          'info',
          `${msg.peer.name} conectou`,
          `Agora vocês estão construindo "${state.cityName}" juntos em tempo real!`
        );
      }
    }

    if (msg.type === 'hello') {
      // Responder com presença local e, se formos anfitriões, enviar mapa completo!
      if (mpClient && state.roomCode) {
        mpClient.send({
          roomCode: state.roomCode,
          senderId: state.localPlayerId,
          type: 'presence',
          peer: getLocalPeerSnapshot(null),
        });
        if (state.isRoomHost) {
          mpClient.send({
            roomCode: state.roomCode,
            senderId: state.localPlayerId,
            type: 'full_sync',
            peer: getLocalPeerSnapshot(null),
            syncPayload: {
              save: buildSavePayload(get()),
              isNightMode: get().isNightMode,
            },
          });
        }
      }
      return;
    }

    if (msg.type === 'request_sync') {
      if (state.isRoomHost && mpClient && state.roomCode) {
        mpClient.send({
          roomCode: state.roomCode,
          senderId: state.localPlayerId,
          type: 'full_sync',
          peer: getLocalPeerSnapshot(null),
          syncPayload: {
            save: buildSavePayload(get()),
            isNightMode: get().isNightMode,
          },
        });
      }
      return;
    }

    if (msg.type === 'full_sync' && msg.syncPayload) {
      const hydrated = hydrateSaveIntoState(msg.syncPayload.save);
      set({
        ...hydrated,
        isNightMode: msg.syncPayload.isNightMode,
        selectedTile: null,
        selectedDistrictId: null,
      });
      pushSystemChat(
        `Mapa sincronizado com ${msg.peer?.name ?? 'anfitrião'} (${Object.keys(hydrated.buildings).length} construções).`
      );
      return;
    }

    if (msg.type === 'leave') {
      const leaving = state.remotePeers[msg.senderId];
      if (leaving) {
        const nextPeers = { ...state.remotePeers };
        delete nextPeers[msg.senderId];
        set({ remotePeers: nextPeers });
        pushSystemChat(`${leaving.name} saiu da sala.`);
      }
      return;
    }

    if (msg.type === 'action' && msg.action) {
      applyRemoteAction(msg.action);
      return;
    }

    if (msg.type === 'chat' && msg.chat) {
      set((s) => ({
        roomChat: [...s.roomChat.slice(-49), msg.chat!],
        chatUnreadCount: s.chatUnreadCount + 1,
      }));
    }
  };

  const ensureMpClient = () => {
    if (!mpClient) {
      mpClient = new MultiplayerRoomClient(LOCAL_PLAYER_ID, {
        onStatusChange: (status, error) => {
          set({
            multiplayerStatus: status,
            multiplayerError: error ?? null,
          });
          if (status === 'offline' && mpHeartbeatTimer !== null) {
            window.clearInterval(mpHeartbeatTimer);
            mpHeartbeatTimer = null;
          }
        },
        onMessage: handleMultiplayerMessage,
      });
    }
    return mpClient;
  };

  const startHeartbeat = () => {
    if (mpHeartbeatTimer !== null) {
      window.clearInterval(mpHeartbeatTimer);
    }
    mpHeartbeatTimer = window.setInterval(() => {
      const s = get();
      if (!mpClient || !mpClient.isConnected() || !s.roomCode) return;

      mpClient.send({
        roomCode: s.roomCode,
        senderId: s.localPlayerId,
        type: 'presence',
        peer: getLocalPeerSnapshot(null),
      });

      // Remover peers que ficaram inativos por >16s
      const now = Date.now();
      let changed = false;
      const nextPeers: Record<string, RemotePeer> = {};
      for (const [id, peer] of Object.entries(s.remotePeers)) {
        if (now - peer.lastSeen <= 16000) {
          nextPeers[id] = peer;
        } else {
          changed = true;
        }
      }
      if (changed) {
        set({ remotePeers: nextPeers });
      }
    }, 4500);
  };

  return {
    ...buildInitialState(),

    setSpeed: (speed) => set({ speed }),

    setToolMode: (toolMode) =>
      set((s) => ({
        toolMode,
        activeInfraLayer: toolMode === 'infra' ? s.activeInfraLayer : null,
        activeInfraTool: toolMode === 'infra' ? s.activeInfraTool : null,
        selectedLockedSectorId: toolMode === 'expansion' ? s.selectedLockedSectorId : null,
        selectedBuildId: toolMode === 'build' ? s.selectedBuildId : null,
        movingBuildingUid: toolMode === 'move' ? s.movingBuildingUid : null,
      })),

    setActiveCategory: (activeCategory) => set({ activeCategory }),

    setActiveResidentialSubcategory: (activeResidentialSubcategory) =>
      set({ activeResidentialSubcategory }),

    setActiveLeisureSubcategory: (activeLeisureSubcategory) =>
      set({ activeLeisureSubcategory }),

    setActiveInfraSubcategory: (activeInfraSubcategory) =>
      set({ activeInfraSubcategory }),

    selectBuildingToBuild: (defId) => {
      if (!defId) {
        set({ selectedBuildId: null, toolMode: 'select' });
        return;
      }
      const def = BUILDING_MAP[defId];
      if (!def) return;
      if (def.premiumProductId && !hasPremiumProduct(def.premiumProductId)) {
        get().pushNotification('warning', 'Construção exclusiva', 'Desbloqueie na Loja Exclusiva da Central do Jogador.');
        return;
      }
      if (def.comingSoon) {
        get().pushNotification(
          'info',
          `${def.name} — Etapa 2`,
          'Esta estrutura militar está reservada para a próxima etapa de expansão militar.'
        );
        return;
      }
      set({
        selectedBuildId: defId,
        activeInfraTool: null,
        activeInfraLayer: null,
        manualBuildRotation: null,
        movingBuildingUid: null,
        toolMode: 'build',
        selectedTile: null,
        selectedDistrictId: null,
      });
    },

    cycleBuildRotation: () => {
      const state = get();
      if (state.toolMode !== 'build' || !state.selectedBuildId) return;
      const def = BUILDING_MAP[state.selectedBuildId];
      if (!def || def.isRoad) return;
      const next = (((state.manualBuildRotation ?? 0) + 1) % 4) as BuildingRotation;
      set({ manualBuildRotation: next });
    },

    startMovingBuilding: (uid) => {
      const state = get();
      const b = state.buildings[uid];
      if (!b) return;
      const def = BUILDING_MAP[b.defId];
      set({
        toolMode: 'move',
        movingBuildingUid: uid,
        selectedBuildId: null,
        selectedTile: null,
        selectedDistrictId: null,
      });
      if (def) {
        state.pushNotification(
          'info',
          `Movendo ${def.name}`,
          'Clique em um terreno livre no mapa para realocar a construção (ESC cancela).'
        );
      }
    },

    selectTile: (x, y) => {
      const state = get();
      if (x < 0 || y < 0 || x >= state.mapSize || y >= state.mapSize) return;
      const tile = state.tiles[getTileIndex(x, y, state.mapSize)];
      if (!tile) return;
      const lockedParcel = usesLandParcels(state.mapSize) && !tile.buildingUid &&
        !isTileInUnlockedSector(x, y, state.mapSize, state.unlockedSectorIds);
      if (state.toolMode === 'expansion' || (state.toolMode === 'select' && lockedParcel)) {
        const sid = getSectorIdForTile(x, y, state.mapSize);
        playSound('click');
        set({
          toolMode: 'expansion',
          selectedLockedSectorId: sid,
          selectedTile: null,
          selectedDistrictId: null,
        });
        return;
      }
      const occupiedWater = tile.terrain === 'water' && Boolean(tile.buildingUid);
      if (!occupiedWater && !isTileInUnlockedSector(x, y, state.mapSize, state.unlockedSectorIds)) return;
      if (!tile.buildingUid && state.toolMode === 'select') {
        set({
          selectedLockedSectorId: null,
          selectedTile: null,
          selectedDistrictId: null,
        });
        return;
      }
      set({
        selectedLockedSectorId: null,
        selectedTile: { x, y },
        selectedDistrictId: tile.districtId,
      });
    },

    selectDistrict: (districtId) =>
      set({ selectedDistrictId: districtId, selectedTile: null, selectedLockedSectorId: null }),

    clearSelection: () =>
      set({
        selectedTile: null,
        selectedDistrictId: null,
        selectedLockedSectorId: null,
        selectedBuildId: null,
        movingBuildingUid: null,
        manualBuildRotation: null,
        activeInfraLayer: null,
        activeInfraTool: null,
        dragCostPreview: null,
        toolMode: 'select',
      }),

    toggleDistrictsOverlay: () =>
      set((s) => ({ showDistrictsOverlay: !s.showDistrictsOverlay })),

    toggleOccupancyOverlay: () =>
      set((s) => ({ showOccupancyOverlay: !s.showOccupancyOverlay })),

    toggleCoverageOverlay: () =>
      set((s) => ({ showCoverageOverlay: !s.showCoverageOverlay })),

    toggleActiveWorksPanel: () =>
      set((s) => ({ showActiveWorksPanel: !s.showActiveWorksPanel })),

    createCustomDistrict: (name, type, color) => {
      const cleanName = name.trim().slice(0, 32) || 'Novo Distrito';
      const id = `cdist_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const created: CustomDistrict = {
        id,
        name: cleanName,
        type,
        color,
        tileKeys: [],
        createdAt: new Date().toISOString(),
      };
      playSound('build');
      set((s) => ({
        customDistricts: { ...s.customDistricts, [id]: created },
        activeCustomDistrictId: id,
        showDistrictsOverlay: true,
        districtBrushMode: 'paint',
      }));
      get().pushNotification(
        'success',
        `Distrito criado: ${cleanName}`,
        'Clique ou arraste no mapa para delimitar o território deste bairro.'
      );
      void get().saveGame(true);
      return id;
    },

    updateCustomDistrict: (id, patch) => {
      const state = get();
      const existing = state.customDistricts[id];
      if (!existing) return;
      const updated: CustomDistrict = {
        ...existing,
        name: patch.name !== undefined ? patch.name.trim().slice(0, 32) || existing.name : existing.name,
        type: patch.type ?? existing.type,
        color: patch.color ?? existing.color,
      };
      playSound('click');
      set({
        customDistricts: {
          ...state.customDistricts,
          [id]: updated,
        },
      });
      void get().saveGame(true);
    },

    deleteCustomDistrict: (id) => {
      const state = get();
      const target = state.customDistricts[id];
      if (!target) return;
      const next = { ...state.customDistricts };
      delete next[id];
      playSound('demolish');
      set({
        customDistricts: next,
        activeCustomDistrictId: state.activeCustomDistrictId === id ? null : state.activeCustomDistrictId,
      });
      get().pushNotification(
        'info',
        `Distrito removido: ${target.name}`,
        'A divisão territorial foi excluída mantendo todas as construções intactas.'
      );
      void get().saveGame(true);
    },

    setActiveCustomDistrict: (id) =>
      set((s) => ({
        activeCustomDistrictId: id,
        showDistrictsOverlay: id ? true : s.showDistrictsOverlay,
      })),

    setDistrictBrushMode: (mode) => {
      playSound('click');
      set({ districtBrushMode: mode });
    },

    setDistrictBrushSize: (size) => {
      playSound('click');
      set({ districtBrushSize: size });
    },

    paintCustomDistrictAt: (x, y) => {
      const state = get();
      const activeId = state.activeCustomDistrictId;
      if (!activeId || !state.customDistricts[activeId]) return;
      const radius = state.districtBrushSize === 3 ? 1 : 0;
      const affectedKeys: string[] = [];
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const tx = x + dx;
          const ty = y + dy;
          if (tx < 0 || ty < 0 || tx >= state.mapSize || ty >= state.mapSize) continue;
          if (!isTileInUnlockedSector(tx, ty, state.mapSize, state.unlockedSectorIds)) continue;
          affectedKeys.push(`${tx},${ty}`);
        }
      }
      if (affectedKeys.length === 0) return;

      const affectedSet = new Set(affectedKeys);
      let changed = false;
      const nextDistricts: Record<string, CustomDistrict> = {};

      for (const [did, dist] of Object.entries(state.customDistricts)) {
        if (did === activeId) {
          if (state.districtBrushMode === 'paint') {
            const setKeys = new Set(dist.tileKeys);
            for (const k of affectedKeys) {
              if (!setKeys.has(k)) {
                setKeys.add(k);
                changed = true;
              }
            }
            nextDistricts[did] = { ...dist, tileKeys: Array.from(setKeys) };
          } else {
            const filtered = dist.tileKeys.filter((k) => !affectedSet.has(k));
            if (filtered.length !== dist.tileKeys.length) changed = true;
            nextDistricts[did] = { ...dist, tileKeys: filtered };
          }
        } else if (state.districtBrushMode === 'paint') {
          const filtered = dist.tileKeys.filter((k) => !affectedSet.has(k));
          if (filtered.length !== dist.tileKeys.length) changed = true;
          nextDistricts[did] = { ...dist, tileKeys: filtered };
        } else {
          nextDistricts[did] = dist;
        }
      }

      if (changed) {
        set({ customDistricts: nextDistricts });
      }
    },

    selectLockedSector: (sectorId) =>
      set({
        selectedLockedSectorId: sectorId,
        selectedTile: sectorId ? null : undefined,
      }),

    unlockSector: (sectorId) => {
      const state = get();
      if (state.unlockedSectorIds.includes(sectorId)) return false;
      const sector = getExpansionSectors(state.mapSize).find((s) => s.id === sectorId);
      if (!sector) return false;
      const landSpec = getSectorEconomySpec(sectorId);

      // Modo Livre: todas as expansões são gratuitas e sem trava de nível
      if (!state.sandboxMode) {
        if (state.cityLevel < landSpec.requiredLevel) {
          playSound('error');
          state.pushNotification(
            'warning',
            `Nível ${landSpec.requiredLevel} necessário`,
            `Alcance o Nível ${landSpec.requiredLevel} para adquirir ${sector.name} (${landSpec.label}).`
          );
          return false;
        }
        if (state.economy.money < landSpec.price) {
          playSound('error');
          state.pushNotification(
            'warning',
            'Saldo insuficiente',
            `Necessário ${formatUrbanCredits(landSpec.price)} para adquirir ${sector.name}.`
          );
          return false;
        }
      }

      const paidPrice = state.sandboxMode ? 0 : landSpec.price;
      const nextMoney = state.economy.money - paidPrice;
      const nextUnlocked = [...state.unlockedSectorIds, sectorId];
      const landAssetId = `land_${state.cityId}_${sector.id}`;
      const landAsset: PropertyAssetRecord = {
        id: landAssetId,
        assetKind: 'land',
        refId: sector.id,
        label: `${sector.name} (${landSpec.label})`,
        cityId: state.cityId,
        originalPrice: paidPrice,
        upgradesInvested: 0,
        estimatedValue: landSpec.price,
        acquiredAt: new Date().toISOString(),
        virtualDay: state.day,
        currentLevel: 1,
        status: 'free',
        wasFreeInSandbox: state.sandboxMode,
      };
      const nextHistory: FinancialTransaction[] =
        paidPrice > 0
          ? [
              ...state.financialHistory.slice(-249),
              {
                id: nextUid('tx'),
                virtualDay: state.day,
                timestamp: new Date().toISOString(),
                amount: -paidPrice,
                balanceAfter: nextMoney,
                description: `Compra de terreno: ${sector.name} (${landSpec.label})`,
                category: 'land_purchase',
                refId: landAssetId,
              },
            ]
          : state.financialHistory;

      playSound('upgrade');
      set({
        unlockedSectorIds: nextUnlocked,
        selectedLockedSectorId: null,
        economy: { ...state.economy, money: nextMoney },
        propertyAssets: { ...state.propertyAssets, [landAssetId]: landAsset },
        financialHistory: nextHistory,
      });
      get().pushNotification(
        'success',
        `Território expandido: ${sector.name}!`,
        `Nova área de ${sector.width}×${sector.height} integrada à sua cidade${
          paidPrice > 0 ? ` (-${formatUrbanCredits(paidPrice)})` : ''
        }.`
      );
      if (!state.sandboxMode) {
        get().grantCityXp(XP_ACTIONS.expandTerritory, `Expansão territorial: ${sector.name}`);
      }
      get().recomputeInfra();
      void get().saveGame(true);
      return true;
    },

    unlockAllSectors: () => {
      const state = get();
      if (!state.sandboxMode) return;
      const allIds = getExpansionSectors(state.mapSize).map((s) => s.id);
      playSound('upgrade');
      set({
        unlockedSectorIds: allIds,
        selectedLockedSectorId: null,
      });
      get().pushNotification(
        'success',
        'Todo o território liberado!',
        `Todos os ${allIds.length} setores (${state.mapSize}×${state.mapSize}) estão abertos para construir livremente.`
      );
      get().recomputeInfra();
      void get().saveGame(true);
    },

    recomputeInfra: () => {
      const s = get();
      // Recalcula rotas de linhas de ônibus caso estradas ou paradas tenham mudado
      let nextBusLines = s.busLines;
      if (s.busLines.length > 0) {
        nextBusLines = s.busLines
          .map((line) => {
            const validStops = line.stopUids.filter((uid) => Boolean(s.buildings[uid]));
            return {
              ...line,
              stopUids: validStops,
              routeCoords: computeBusLineRoadPath(validStops, s.buildings),
            };
          })
          .filter((l) => l.stopUids.length >= 2);
      }
      let sim = evaluateCityInfrastructure(
        s.tiles,
        s.buildings,
        s.utilityNetworks,
        s.mapSize,
        s.urbanNeedsEnabled,
        s.weather,
        nextBusLines,
        s.populationSimEnabled
      );

      // Avalia população, contratação automática, eficiência e satisfação (Parte 02)
      const popEval = evaluateCityPopulation(
        s.buildings,
        sim,
        s.populationSimEnabled,
        s.popSim.totalPopulation,
        undefined,
        s.cityMode ? false : undefined
      );
      let nextBuildings = s.buildings;
      let workersChanged = false;
      for (const [uid, wCount] of Object.entries(popEval.updatedWorkersByUid)) {
        const b = s.buildings[uid];
        if (b && (b.workers ?? 0) !== wCount) {
          if (!workersChanged) {
            nextBuildings = { ...s.buildings };
            workersChanged = true;
          }
          nextBuildings[uid] = { ...b, workers: wCount };
        }
      }

      // Se contratação alterou funcionários de serviços/utilidades, atualiza capacidades reais na infraestrutura
      let finalPopSim = popEval.simulation;
      if (workersChanged && s.populationSimEnabled) {
        sim = evaluateCityInfrastructure(
          s.tiles,
          nextBuildings,
          s.utilityNetworks,
          s.mapSize,
          s.urbanNeedsEnabled,
          s.weather,
          nextBusLines,
          s.populationSimEnabled
        );
        finalPopSim = evaluateCityPopulation(
          nextBuildings,
          sim,
          s.populationSimEnabled,
          s.popSim.totalPopulation,
          undefined,
          s.cityMode ? false : undefined
        ).simulation;
      }

      const nextEconomy = s.populationSimEnabled
        ? {
            ...s.economy,
            population: finalPopSim.totalPopulation,
            populationCap: finalPopSim.totalResidentialCapacity,
            jobs: finalPopSim.totalJobSlots,
            unemployed: finalPopSim.unemployedWorkers,
            happiness: finalPopSim.satisfactionPct,
          }
        : s.economy;

      set({
        buildings: nextBuildings,
        infraSim: sim,
        popSim: finalPopSim,
        busLines: nextBusLines,
        economy: nextEconomy,
      });
    },

    setPopulationSimEnabled: (enabled) => {
      if (!enabled && get().cityMode) return;
      playSound('click');
      set({ populationSimEnabled: enabled });
      get().recomputeInfra();
      get().pushNotification(
        'info',
        enabled
          ? 'Simulação de População e Empregos ativada'
          : 'Simulação de População e Empregos desativada',
        enabled
          ? 'Moradores chegam progressivamente, funcionários são contratados automaticamente e eficiência/satisfação são calculadas em tempo real.'
          : 'Modo Livre simplificado: sem exigência de trabalhadores ou ocupação gradual.'
      );
      void get().saveGame(true);
    },

    setUrbanNeedsEnabled: (enabled) => {
      if (!enabled && get().cityMode) return;
      playSound('click');
      set({ urbanNeedsEnabled: enabled });
      get().recomputeInfra();
      get().pushNotification(
        'info',
        enabled ? 'Necessidades Urbanas ativadas' : 'Necessidades Urbanas desativadas (Modo Livre total)',
        enabled
          ? 'Construções agora exigem ruas, energia, água, esgoto e serviços para funcionar e evoluir.'
          : 'Evoluções e ocupação livres, sem restrições de infraestrutura.'
      );
      void get().saveGame(true);
    },

    toggleBuildingAlerts: () => {
      playSound('click');
      set((s) => ({ showBuildingAlerts: !s.showBuildingAlerts }));
    },

    setShowInfraCenter: (open) => {
      playSound('click');
      if (!open) {
        set({
          showInfraCenter: false,
          activeInfraLayer: null,
          activeInfraTool: null,
          inspectedNetwork: null,
          toolMode: get().toolMode === 'infra' ? 'select' : get().toolMode,
        });
      } else {
        set((s) => ({
          showInfraCenter: true,
          activeInfraLayer: s.activeInfraLayer ?? 'power',
        }));
      }
    },

    setActiveInfraLayer: (layer) => {
      playSound('click');
      set({
        activeInfraLayer: layer,
        activeInfraTool: null,
        inspectedNetwork: null,
        toolMode: layer ? 'select' : get().toolMode === 'infra' ? 'select' : get().toolMode,
      });
    },

    setActiveInfraTool: (tool) => {
      playSound('click');
      if (!tool || tool === 'utility_trench') {
        set({
          activeInfraTool: null,
          activeInfraLayer: null,
          showInfraCenter: false,
          toolMode: get().toolMode === 'infra' ? 'select' : get().toolMode,
        });
        return;
      }
      const autoLayer: InfraLayerView =
        tool.startsWith('power_')
          ? 'power'
          : tool === 'water_pipe'
          ? 'water'
          : tool === 'sewage_pipe'
          ? 'sewage'
          : tool.startsWith('internet_')
          ? 'internet'
          : tool === 'road_upgrade'
          ? 'traffic'
          : get().activeInfraLayer ?? 'power';
      set({
        showInfraCenter: false,
        activeInfraLayer: autoLayer,
        activeInfraTool: tool,
        inspectedNetwork: null,
        toolMode: 'infra',
        selectedBuildId: null,
        movingBuildingUid: null,
      });
    },

    computeInfraPathCost: (coords, tool) => {
      const state = get();
      if (!tool || coords.length === 0) {
        return { count: 0, totalCost: 0 };
      }

      if (tool === 'infra_erase') {
        const layer = state.activeInfraLayer;
        if (layer !== 'power' && layer !== 'water' && layer !== 'sewage' && layer !== 'internet') {
          return { count: 0, totalCost: 0 };
        }
        const keys = new Set(coords.filter(({ x, y }) =>
          x >= 0 && y >= 0 && x < state.mapSize && y < state.mapSize &&
          isTileInUnlockedSector(x, y, state.mapSize, state.unlockedSectorIds)
        ).map(({ x, y }) => `${x},${y}`));
        return { count: [...keys].filter((key) => state.utilityNetworks[layer][key]).length, totalCost: 0 };
      }

      if (tool === 'road_upgrade') {
        let count = 0;
        let totalCost = 0;
        const seen = new Set<string>();
        for (const c of coords) {
          const k = `${c.x},${c.y}`;
          if (seen.has(k)) continue;
          seen.add(k);
          if (c.x < 0 || c.y < 0 || c.x >= state.mapSize || c.y >= state.mapSize) continue;
          const tile = state.tiles[getTileIndex(c.x, c.y, state.mapSize)];
          if (!tile?.buildingUid) continue;
          const b = state.buildings[tile.buildingUid];
          if (!b) continue;
          const nextDefId = ROAD_UPGRADE_CHAIN[b.defId];
          const curDef = BUILDING_MAP[b.defId];
          const nextDef = nextDefId ? BUILDING_MAP[nextDefId] : null;
          if (!curDef || !nextDef) continue;
          if (!state.sandboxMode && state.cityLevel < getBuildingRequiredLevel(nextDef)) continue;
          count++;
          totalCost += Math.max(0, getBuildingPrice(nextDef) - getBuildingPrice(curDef));
        }
        return { count, totalCost: state.sandboxMode ? 0 : totalCost };
      }

      if (tool === 'utility_trench') {
        if (!state.sandboxMode && state.cityLevel < NETWORK_TOOL_PRICES.internet_fiber.requiredLevel) {
          return {
            count: 0,
            totalCost: 0,
            blockedReason: `Vala Completa inclui Fibra Óptica (Nível ${NETWORK_TOOL_PRICES.internet_fiber.requiredLevel}).`,
          };
        }
        let count = 0;
        let totalCost = 0;
        const seen = new Set<string>();
        for (const c of coords) {
          const k = `${c.x},${c.y}`;
          if (seen.has(k)) continue;
          seen.add(k);
          if (c.x < 0 || c.y < 0 || c.x >= state.mapSize || c.y >= state.mapSize) continue;
          if (!isTileInUnlockedSector(c.x, c.y, state.mapSize, state.unlockedSectorIds)) continue;
          const tile = state.tiles[getTileIndex(c.x, c.y, state.mapSize)];
          if (!tile) continue;
          const hasBridge =
            tile.buildingUid &&
            BUILDING_MAP[state.buildings[tile.buildingUid]?.defId ?? '']?.roadVariant === 'bridge';
          if (tile.terrain === 'water' && !hasBridge) continue;
          let tileCost = 0;
          if (!state.utilityNetworks.water[k]) tileCost += NETWORK_TOOL_PRICES.water_pipe.price;
          if (!state.utilityNetworks.sewage[k]) tileCost += NETWORK_TOOL_PRICES.sewage_pipe.price;
          if (state.utilityNetworks.internet[k] !== 'fiber') {
            tileCost += NETWORK_TOOL_PRICES.internet_fiber.price;
          }
          if (tileCost > 0) {
            count++;
            totalCost += tileCost;
          }
        }
        return { count, totalCost: state.sandboxMode ? 0 : totalCost };
      }

      const toolSpec = NETWORK_TOOL_PRICES[tool];
      if (!state.sandboxMode && state.cityLevel < toolSpec.requiredLevel) {
        return {
          count: 0,
          totalCost: 0,
          blockedReason: `${toolSpec.label} requer Nível ${toolSpec.requiredLevel}.`,
        };
      }

      let count = 0;
      let blockedReason: string | undefined;
      const seen = new Set<string>();
      for (const c of coords) {
        const k = `${c.x},${c.y}`;
        if (seen.has(k)) continue;
        seen.add(k);
        if (c.x < 0 || c.y < 0 || c.x >= state.mapSize || c.y >= state.mapSize) { blockedReason ??= 'Um trecho está fora do mapa.'; continue; }
        if (!isTileInUnlockedSector(c.x, c.y, state.mapSize, state.unlockedSectorIds)) { blockedReason ??= 'Há trechos em setores bloqueados.'; continue; }
        const tile = state.tiles[getTileIndex(c.x, c.y, state.mapSize)];
        if (!tile) continue;
        const hasBridge =
          tile.buildingUid &&
          BUILDING_MAP[state.buildings[tile.buildingUid]?.defId ?? '']?.roadVariant === 'bridge';
        if (tile.terrain === 'water' && !hasBridge) { blockedReason ??= 'A rede só pode cruzar água por uma ponte.'; continue; }

        const alreadySame =
          (tool === 'power_pole' && state.utilityNetworks.power[k] === 'pole') ||
          (tool === 'power_tower' && state.utilityNetworks.power[k] === 'tower') ||
          (tool === 'power_cable' && state.utilityNetworks.power[k] === 'cable') ||
          (tool === 'power_underground' && state.utilityNetworks.power[k] === 'underground') ||
          (tool === 'power_substation' && state.utilityNetworks.power[k] === 'substation') ||
          (tool === 'water_pipe' && Boolean(state.utilityNetworks.water[k])) ||
          (tool === 'sewage_pipe' && Boolean(state.utilityNetworks.sewage[k])) ||
          (tool === 'internet_fiber' && state.utilityNetworks.internet[k] === 'fiber') ||
          (tool === 'internet_antenna' && state.utilityNetworks.internet[k] === 'antenna');
        if (!alreadySame) count++;
      }
      return { count, totalCost: state.sandboxMode ? 0 : count * toolSpec.price, blockedReason };
    },

    applyInfraPath: (coords) => {
      const state = get();
      const tool = state.activeInfraTool;
      if (!tool || coords.length === 0) return 0;

      if (tool === 'road_upgrade') {
        let upgraded = 0;
        for (const c of coords) {
          if (get().upgradeRoadAt(c.x, c.y)) upgraded++;
        }
        return upgraded;
      }

      if (tool !== 'infra_erase') {
        const estimate = get().computeInfraPathCost(coords, tool);
        if (estimate.blockedReason) {
          playSound('error');
          state.pushNotification('warning', 'Traçado de rede inválido', estimate.blockedReason);
          return 0;
        }
        if (!state.sandboxMode && estimate.totalCost > state.economy.money) {
          playSound('error');
          state.pushNotification(
            'warning',
            'Saldo insuficiente',
            `Custo estimado: ${formatUrbanCredits(estimate.totalCost)}. Saldo disponível: ${formatUrbanCredits(state.economy.money)}.`
          );
          return 0;
        }
      }

      const nextPower = { ...state.utilityNetworks.power };
      const nextWater = { ...state.utilityNetworks.water };
      const nextSewage = { ...state.utilityNetworks.sewage };
      const nextInternet = { ...state.utilityNetworks.internet };
      let changed = 0;
      let totalCost = 0;

      for (const c of coords) {
        if (c.x < 0 || c.y < 0 || c.x >= state.mapSize || c.y >= state.mapSize) continue;
        if (!isTileInUnlockedSector(c.x, c.y, state.mapSize, state.unlockedSectorIds)) continue;
        const tile = state.tiles[getTileIndex(c.x, c.y, state.mapSize)];
        if (!tile) continue;
        const key = `${c.x},${c.y}`;

        if (tool === 'infra_erase') {
          const layer = state.activeInfraLayer;
          const network = layer === 'power' ? nextPower : layer === 'water' ? nextWater
            : layer === 'sewage' ? nextSewage : layer === 'internet' ? nextInternet : null;
          if (network?.[key]) {
            delete network[key];
            changed++;
          }
          continue;
        }

        const hasBridge =
          tile.buildingUid && BUILDING_MAP[state.buildings[tile.buildingUid]?.defId ?? '']?.roadVariant === 'bridge';
        if (tile.terrain === 'water' && !hasBridge) continue;

        if (tool === 'utility_trench') {
          let localCost = 0;
          if (!nextWater[key]) {
            nextWater[key] = true;
            localCost += NETWORK_TOOL_PRICES.water_pipe.price;
          }
          if (!nextSewage[key]) {
            nextSewage[key] = true;
            localCost += NETWORK_TOOL_PRICES.sewage_pipe.price;
          }
          if (nextInternet[key] !== 'fiber') {
            nextInternet[key] = 'fiber';
            localCost += NETWORK_TOOL_PRICES.internet_fiber.price;
          }
          if (localCost > 0) {
            changed++;
            totalCost += localCost;
          }
        } else if (tool === 'power_pole' && nextPower[key] !== 'pole') {
          nextPower[key] = 'pole';
          changed++;
          totalCost += NETWORK_TOOL_PRICES.power_pole.price;
        } else if (tool === 'power_tower' && nextPower[key] !== 'tower') {
          nextPower[key] = 'tower';
          changed++;
          totalCost += NETWORK_TOOL_PRICES.power_tower.price;
        } else if (tool === 'power_cable' && nextPower[key] !== 'cable') {
          nextPower[key] = 'cable';
          changed++;
          totalCost += NETWORK_TOOL_PRICES.power_cable.price;
        } else if (tool === 'power_underground' && nextPower[key] !== 'underground') {
          nextPower[key] = 'underground';
          changed++;
          totalCost += NETWORK_TOOL_PRICES.power_underground.price;
        } else if (tool === 'power_substation' && nextPower[key] !== 'substation') {
          nextPower[key] = 'substation';
          changed++;
          totalCost += NETWORK_TOOL_PRICES.power_substation.price;
        } else if (tool === 'water_pipe' && !nextWater[key]) {
          nextWater[key] = true;
          changed++;
          totalCost += NETWORK_TOOL_PRICES.water_pipe.price;
        } else if (tool === 'sewage_pipe' && !nextSewage[key]) {
          nextSewage[key] = true;
          changed++;
          totalCost += NETWORK_TOOL_PRICES.sewage_pipe.price;
        } else if (tool === 'internet_fiber' && nextInternet[key] !== 'fiber') {
          nextInternet[key] = 'fiber';
          changed++;
          totalCost += NETWORK_TOOL_PRICES.internet_fiber.price;
        } else if (tool === 'internet_antenna' && nextInternet[key] !== 'antenna') {
          nextInternet[key] = 'antenna';
          changed++;
          totalCost += NETWORK_TOOL_PRICES.internet_antenna.price;
        }
      }

      if (changed > 0) {
        const paidCost = state.sandboxMode ? 0 : totalCost;
        if (paidCost > state.economy.money) {
          // Proteção dupla: preserva saldo original caso a validação final falhe
          return 0;
        }
        const nextMoney = state.economy.money - paidCost;
        const nextNetworks: UtilityNetworksState = {
          power: nextPower,
          water: nextWater,
          sewage: nextSewage,
          internet: nextInternet,
        };
        const sim = evaluateCityInfrastructure(
          state.tiles,
          state.buildings,
          nextNetworks,
          state.mapSize,
          state.urbanNeedsEnabled,
          state.weather,
          state.busLines
        );
        const toolLabel =
          tool === 'utility_trench'
            ? 'Vala Completa (Água+Esgoto+Fibra)'
            : tool === 'infra_erase'
            ? 'Remoção de rede'
            : NETWORK_TOOL_PRICES[tool].label;
        const nextHistory: FinancialTransaction[] =
          paidCost > 0
            ? [
                ...state.financialHistory.slice(-249),
                {
                  id: nextUid('tx'),
                  virtualDay: state.day,
                  timestamp: new Date().toISOString(),
                  amount: -paidCost,
                  balanceAfter: nextMoney,
                  description: `${toolLabel} (${changed} trecho${changed > 1 ? 's' : ''})`,
                  category: 'infra_purchase',
                },
              ]
            : state.financialHistory;
        playSound(tool === 'infra_erase' ? 'demolish' : 'road');
        set({
          utilityNetworks: nextNetworks,
          infraSim: sim,
          economy: { ...state.economy, money: nextMoney },
          financialHistory: nextHistory,
        });
        get().recomputeInfra();
        void get().saveGame(true);
      }
      return changed;
    },

    applyInfraToolAt: (x, y) => get().applyInfraPath([{ x, y }]) > 0,

    createBusLine: (name, color, stopUids) => {
      const state = get();
      const uniqueStops = Array.from(new Set(stopUids)).filter((uid) => Boolean(state.buildings[uid]));
      if (uniqueStops.length < 2) {
        state.pushNotification(
          'warning',
          'Linha de ônibus incompleta',
          'Selecione pelo menos 2 Terminais/Pontos de Ônibus conectados por estradas.'
        );
        return false;
      }
      const routeCoords = computeBusLineRoadPath(uniqueStops, state.buildings);
      if (routeCoords.length < 2) {
        state.pushNotification(
          'warning',
          'Paradas sem conexão viária',
          'Conecte os terminais selecionados com uma estrada contínua para ativar a linha.'
        );
        return false;
      }
      const cleanName = name.trim().slice(0, 28) || `Linha ${state.busLines.length + 1}`;
      const newLine: BusLine = {
        id: nextUid('bus'),
        name: cleanName,
        color: color || '#38bdf8',
        stopUids: uniqueStops,
        routeCoords,
      };
      const nextLines = [...state.busLines, newLine];
      const sim = evaluateCityInfrastructure(
        state.tiles,
        state.buildings,
        state.utilityNetworks,
        state.mapSize,
        state.urbanNeedsEnabled,
        state.weather,
        nextLines
      );
      playSound('upgrade');
      set({ busLines: nextLines, infraSim: sim });
      get().pushNotification(
        'success',
        `Linha "${cleanName}" criada!`,
        `Rota ativa com ${uniqueStops.length} paradas (${routeCoords.length} trechos viários) — reduzindo trânsito na região.`
      );
      void get().saveGame(true);
      return true;
    },

    deleteBusLine: (id) => {
      const state = get();
      const nextLines = state.busLines.filter((l) => l.id !== id);
      if (nextLines.length === state.busLines.length) return;
      const sim = evaluateCityInfrastructure(
        state.tiles,
        state.buildings,
        state.utilityNetworks,
        state.mapSize,
        state.urbanNeedsEnabled,
        state.weather,
        nextLines
      );
      playSound('demolish');
      set({ busLines: nextLines, infraSim: sim });
      void get().saveGame(true);
    },

    upgradeRoadAt: (x, y) => {
      const state = get();
      if (x < 0 || y < 0 || x >= state.mapSize || y >= state.mapSize) return false;
      const tile = state.tiles[getTileIndex(x, y, state.mapSize)];
      if (!tile?.buildingUid) return false;
      const b = state.buildings[tile.buildingUid];
      if (!b) return false;
      const nextDefId = ROAD_UPGRADE_CHAIN[b.defId];
      const curDef = BUILDING_MAP[b.defId];
      const nextDef = nextDefId ? BUILDING_MAP[nextDefId] : null;
      if (!curDef || !nextDef) return false;

      const diffCost = state.sandboxMode
        ? 0
        : Math.max(0, getBuildingPrice(nextDef) - getBuildingPrice(curDef));
      if (!state.sandboxMode) {
        const reqLvl = getBuildingRequiredLevel(nextDef);
        if (state.cityLevel < reqLvl) {
          state.pushNotification('warning', `Nível ${reqLvl} necessário`, `${nextDef.name} libera no Nível ${reqLvl}.`);
          return false;
        }
        if (state.economy.money < diffCost) {
          state.pushNotification(
            'warning',
            'Saldo insuficiente',
            `Necessário ${formatUrbanCredits(diffCost)} para promover para ${nextDef.name}.`
          );
          return false;
        }
      }

      const nextMoney = state.economy.money - diffCost;
      const nextBuildings: Record<string, PlacedBuilding> = {
        ...state.buildings,
        [b.uid]: { ...b, defId: nextDef.id },
      };
      const sim = evaluateCityInfrastructure(
        state.tiles,
        nextBuildings,
        state.utilityNetworks,
        state.mapSize,
        state.urbanNeedsEnabled,
        state.weather,
        state.busLines
      );
      const nextHistory: FinancialTransaction[] =
        diffCost > 0
          ? [
              ...state.financialHistory.slice(-249),
              {
                id: nextUid('tx'),
                virtualDay: state.day,
                timestamp: new Date().toISOString(),
                amount: -diffCost,
                balanceAfter: nextMoney,
                description: `Promoção de via: ${curDef.name} → ${nextDef.name}`,
                category: 'infra_purchase',
                refId: b.uid,
              },
            ]
          : state.financialHistory;
      playSound('road');
      set({
        buildings: nextBuildings,
        infraSim: sim,
        economy: { ...state.economy, money: nextMoney },
        financialHistory: nextHistory,
      });
      void get().saveGame(true);
      return true;
    },

    inspectInfraAt: (x, y) => {
      const state = get();
      const info = inspectNetworkAtTile(
        x,
        y,
        state.activeInfraLayer,
        state.utilityNetworks,
        state.infraSim
      );
      if (info) playSound('click');
      set({ inspectedNetwork: info });
    },

    clearInspectedNetwork: () => set({ inspectedNetwork: null }),

    toggleHistoryModal: () => {
      playSound('click');
      set((s) => ({ showHistoryModal: !s.showHistoryModal }));
    },

    toggleEconomyLedgerModal: () => {
      playSound('click');
      set((s) => ({ showEconomyLedgerModal: !s.showEconomyLedgerModal }));
    },

    setDragCostPreview: (dragCostPreview) => set({ dragCostPreview }),

    setEconomicTestMode: (enabled) => {
      if (get().cityMode) return;
      const state = get();
      playSound('click');
      if (enabled) {
        const hasInitialTx = state.financialHistory.some((tx) => tx.category === 'initial_balance');
        const nextMoney =
          state.sandboxMode && !hasInitialTx ? STARTING_MONEY : Math.max(0, state.economy.money);
        const nextHistory = hasInitialTx
          ? state.financialHistory
          : [createInitialBalanceTx(), ...state.financialHistory];
        set({
          economicTestMode: true,
          sandboxMode: false,
          populationSimEnabled: true,
          economy: { ...state.economy, money: nextMoney },
          financialHistory: nextHistory,
        });
        get().recomputeInfra();
        get().pushNotification(
          'info',
          'Modo Econômico de Teste (Parte 01) Ativado',
          `Saldo atual: ${formatUrbanCredits(nextMoney)} • Nível ${state.cityLevel} (${getTitleForLevel(state.cityLevel)}). Receitas recorrentes chegarão na Parte 02.`
        );
      } else {
        set({
          economicTestMode: false,
          sandboxMode: true,
        });
        get().pushNotification(
          'info',
          'Modo Livre Reativado',
          'Construções, evoluções e expansões gratuitas e sem bloqueios de nível. Seu progresso foi preservado.'
        );
      }
      void get().saveGame(true);
    },

    grantCityXp: (amount, reason, antiExploitKey) => {
      const state = get();
      // Nunca conceder XP econômica por ações gratuitas do Modo Livre (Seção 13)
      if (state.sandboxMode || amount <= 0) return false;

      if (antiExploitKey) {
        const lastDemolished = state.demolishAntiExploitMap[antiExploitKey];
        if (lastDemolished && Date.now() - lastDemolished < ANTI_EXPLOIT_COOLDOWN_MS) {
          return false;
        }
      }

      const progress = applyCityXpGain(
        state.cityLevel,
        state.cityXp,
        amount,
        state.claimedLevelRewards
      );
      const nextClaimed = [
        ...state.claimedLevelRewards,
        ...progress.newRewards.map((r) => r.level),
      ];
      let runningBalance = state.economy.money;
      const rewardTxs: FinancialTransaction[] = [];
      for (const r of progress.newRewards) {
        runningBalance += r.amount;
        rewardTxs.push({
          id: nextUid('tx'),
          virtualDay: state.day,
          timestamp: new Date().toISOString(),
          amount: r.amount,
          balanceAfter: runningBalance,
          description: `Recompensa de marco — Nível ${r.level} (${getTitleForLevel(r.level)})`,
          category: 'level_reward',
        });
      }

      set({
        cityLevel: progress.level,
        cityXp: progress.xp,
        claimedLevelRewards: nextClaimed,
        economy: { ...state.economy, money: runningBalance },
        financialHistory:
          rewardTxs.length > 0
            ? [...state.financialHistory, ...rewardTxs].slice(-250)
            : state.financialHistory,
      });

      // Experiência global da conta separada da cidade (Seção 2)
      grantGlobalAccountXp(amount);

      if (progress.leveledUpTo.length > 0) {
        const topLvl = progress.leveledUpTo[progress.leveledUpTo.length - 1];
        playSound('upgrade');
        const rewardText =
          progress.totalRewardCredits > 0
            ? ` Bônus recebido: +${formatUrbanCredits(progress.totalRewardCredits)}!`
            : '';
        get().pushNotification(
          'success',
          `Subiu para o Nível ${topLvl} — ${getTitleForLevel(topLvl)}!`,
          `+${amount} XP (${reason}). Novas construções e expansões disponíveis.${rewardText}`
        );
      }
      return true;
    },

    computeRoadPathCost: (coords, defId) => {
      const state = get();
      const def = BUILDING_MAP[defId];
      const isRail = defId === 'infra_rail_track';
      if ((!def?.isRoad && !isRail) || coords.length === 0) {
        return { count: 0, blockedCount: 0, totalCost: 0 };
      }
      const unitPrice = getBuildingPrice(def);
      const bridgeDef = BUILDING_MAP['road_bridge'];
      const bridgePrice = bridgeDef ? getBuildingPrice(bridgeDef) : unitPrice;
      const canAutoBridge =
        !isRail &&
        def.roadVariant !== 'boardwalk' &&
        !def.canBuildOnWater &&
        Boolean(bridgeDef) &&
        (state.sandboxMode || state.canUnlockBuilding('road_bridge').unlocked);
      let count = 0;
      let blockedCount = 0;
      let blockedReason: string | undefined;
      let totalCost = 0;
      const seen = new Set<string>();
      for (const pt of coords) {
        const k = `${pt.x},${pt.y}`;
        if (seen.has(k)) continue;
        seen.add(k);
        if (pt.x < 0 || pt.y < 0 || pt.x >= state.mapSize || pt.y >= state.mapSize) {
          blockedCount++;
          blockedReason ??= 'Trecho fora dos limites do mapa.';
          continue;
        }
        if (!isTileInUnlockedSector(pt.x, pt.y, state.mapSize, state.unlockedSectorIds)) {
          blockedCount++;
          blockedReason ??= 'Setor fechado no caminho.';
          continue;
        }
        const tile = state.tiles[getTileIndex(pt.x, pt.y, state.mapSize)];
        if (!tile) continue;
        let effectiveId = def.id;
        let effectivePrice = unitPrice;
        if (tile.terrain === 'water' && !def.canBuildOnWater) {
          if (!canAutoBridge) {
            blockedCount++;
            blockedReason ??= isRail
              ? 'Trilhos precisam ficar em terra firme.'
              : def.roadVariant === 'boardwalk'
              ? 'O calçadão deve ficar na areia ou terra firme.'
              : 'Lote com água bloqueado.';
            continue;
          }
          effectiveId = 'road_bridge';
          effectivePrice = bridgePrice;
        }
        if (tile.terrain !== 'water' && def.canBuildOnWater) {
          blockedCount++;
          blockedReason ??= 'Pontes só podem ficar sobre a água.';
          continue;
        }
        if (tile.buildingUid) {
          const existing = state.buildings[tile.buildingUid];
          const existingDef = existing ? BUILDING_MAP[existing.defId] : undefined;
          if (existing?.defId === effectiveId) continue;
          if (isRail || !existingDef?.isRoad) {
            blockedCount++;
            blockedReason ??= 'Lote ocupado no trajeto.';
            continue;
          }
          const prevPrice = getBuildingPrice(existingDef);
          count++;
          totalCost += Math.max(0, effectivePrice - prevPrice);
        } else {
          count++;
          totalCost += effectivePrice;
        }
      }
      return {
        count,
        blockedCount,
        blockedReason,
        totalCost: state.sandboxMode ? 0 : totalCost,
      };
    },

    openFixToolForNeed: (need) => {
      const s = get();
      if (need === 'road') {
        s.setActiveCategory('infrastructure');
        s.setActiveInfraSubcategory('roads');
        s.selectBuildingToBuild('road_street');
        s.setShowBuildMenu(true);
      } else if (need === 'power') {
        s.setActiveCategory('infrastructure');
        s.setActiveInfraSubcategory('energy');
        s.setShowBuildMenu(true);
        s.setActiveInfraTool('power_pole');
      } else if (need === 'water') {
        s.setActiveCategory('infrastructure');
        s.setActiveInfraSubcategory('water');
        s.setShowBuildMenu(true);
        s.setActiveInfraTool('water_pipe');
      } else if (need === 'sewage') {
        s.setActiveCategory('infrastructure');
        s.setActiveInfraSubcategory('sewage');
        s.setShowBuildMenu(true);
        s.setActiveInfraTool('sewage_pipe');
      } else if (need === 'internet') {
        s.setActiveCategory('infrastructure');
        s.setActiveInfraSubcategory('telecom');
        s.setShowBuildMenu(true);
        s.setActiveInfraTool('internet_fiber');
      } else if (need === 'waste') {
        s.setShowInfraCenter(true);
        s.setActiveInfraLayer('waste');
        s.setActiveCategory('infrastructure');
        s.setActiveInfraSubcategory('waste');
        s.selectBuildingToBuild('infra_waste_company');
        s.setShowBuildMenu(true);
      } else if (need === 'security') {
        s.setActiveCategory('services');
        s.selectBuildingToBuild('service_police');
        s.setShowBuildMenu(true);
      } else if (need === 'health') {
        s.setActiveCategory('services');
        s.selectBuildingToBuild('service_hospital');
        s.setShowBuildMenu(true);
      } else if (need === 'education') {
        s.setActiveCategory('services');
        s.selectBuildingToBuild('service_school');
        s.setShowBuildMenu(true);
      } else if (need === 'transit') {
        s.setActiveCategory('infrastructure');
        s.setActiveInfraSubcategory('roads');
        s.selectBuildingToBuild('infra_bus_stop');
        s.setShowBuildMenu(true);
      } else {
        s.setActiveCategory('leisure');
        s.selectBuildingToBuild('park_plaza');
        s.setShowBuildMenu(true);
      }
    },

    claimMissionReward: (missionId) => {
      const state = get();
      if (state.sandboxMode || state.claimedMissionIds.includes(missionId)) return;
      const def = getMissionById(missionId, state.cityMode === 'survival');
      if (!def || def.measure(state.buildings, state.economy, state.infraSim.reports) < def.target) return;
      const nextClaimed = [...state.claimedMissionIds, missionId];
      const nextMoney = state.economy.money + def.rewardMoney;
      playSound('upgrade');
      set({
        claimedMissionIds: nextClaimed,
        economy: { ...state.economy, money: nextMoney },
      });
      get().pushNotification(
        'success',
        `Meta concluída: ${def.title}`,
        `Recompensa resgatada: +${formatUrbanCredits(def.rewardMoney)} nos cofres da cidade.`
      );
    },

    toggleUiHidden: () => set((s) => ({ uiHidden: !s.uiHidden })),

    setUiHidden: (uiHidden) => set({ uiHidden }),

    toggleCityPanel: () =>
      set((s) => ({
        showCityPanel: !s.showCityPanel,
        selectedTile: !s.showCityPanel ? null : s.selectedTile,
        selectedDistrictId: !s.showCityPanel ? null : s.selectedDistrictId,
      })),

    setShowCityPanel: (showCityPanel) => set({ showCityPanel }),

    toggleBuildMenu: () => set((s) => ({ showBuildMenu: !s.showBuildMenu })),

    setShowBuildMenu: (showBuildMenu) => set({ showBuildMenu }),

    toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),

    toggleMinimapExpanded: () => set((s) => ({ minimapExpanded: !s.minimapExpanded })),

    toggleNotificationsCenter: () =>
      set((s) => ({
        showNotificationsCenter: !s.showNotificationsCenter,
        showConstructionCenter: false,
      })),

    clearNotificationHistory: () => set({ notificationHistory: [], notifications: [] }),

    toggleConstructionCenter: () =>
      set((s) => ({
        showConstructionCenter: !s.showConstructionCenter,
        showNotificationsCenter: false,
      })),

    toggleSettingsModal: () => set((s) => ({ showSettingsModal: !s.showSettingsModal })),

    toggleMainMenuModal: () => set((s) => ({ showMainMenuModal: !s.showMainMenuModal })),

    toggleFavoriteBuilding: (defId) =>
      set((s) => {
        const exists = s.favoriteBuildingIds.includes(defId);
        const next = exists
          ? s.favoriteBuildingIds.filter((id) => id !== defId)
          : [...s.favoriteBuildingIds, defId];
        saveFavorites(next);
        return { favoriteBuildingIds: next };
      }),

    setActiveVehicleCount: (activeVehicleCount) =>
      set((s) => (s.activeVehicleCount === activeVehicleCount ? s : { activeVehicleCount })),

    toggleRulesModal: () => set((s) => ({ showRulesModal: !s.showRulesModal })),

    openCityHall: (tab = 'overview') =>
      set({ showCityHallModal: true, cityHallTab: tab }),

    closeCityHall: () => set({ showCityHallModal: false }),

    toggleMultiplayerModal: () =>
      set((s) => ({ showMultiplayerModal: !s.showMultiplayerModal })),

    toggleNightMode: (fromRemote = false) => {
      const next = !get().isNightMode;
      set(fromRemote ? { isNightMode: next } : { isNightMode: next, dayNightMode: next ? 'night' : 'day' });
      if (!fromRemote) {
        broadcastActionIfConnected(get(), { kind: 'night', enabled: next });
      }
    },

    setDepartmentBudget: (dept, pct) => {
      const clamped = Math.max(50, Math.min(150, Math.round(pct)));
      set((s) => ({
        departmentBudgets: {
          ...s.departmentBudgets,
          [dept]: clamped,
        },
      }));
    },

    toggleCityPolicy: (policyId) => {
      const policy = CITY_POLICY_MAP[policyId];
      if (!policy) return;
      const state = get();
      const exists = state.activePolicyIds.includes(policyId);
      const nextIds = exists
        ? state.activePolicyIds.filter((id) => id !== policyId)
        : [...state.activePolicyIds, policyId];
      const baseEcon = runEconomyTick(
        state.economy.money,
        state.tiles,
        state.buildings,
        state.districts,
        false,
        state.taxRates,
        state.popSim.buildingReports
      ).snapshot;
      const mods = computeCityPolicyModifiers(nextIds);
      const incomePerTick = Math.round(baseEcon.incomePerTick * mods.taxMultiplier);
      const expensesPerTick = Math.round(baseEcon.expensesPerTick * mods.maintenanceMultiplier) + mods.dailyCost;
      const nextEconomy = {
        ...baseEcon,
        happiness: Math.max(0, Math.min(100, baseEcon.happiness + mods.happinessDelta)),
        incomePerTick,
        expensesPerTick,
        netPerTick: incomePerTick - expensesPerTick,
      };
      set({ activePolicyIds: nextIds, economy: nextEconomy });
      get().pushNotification(
        exists ? 'info' : 'success',
        exists ? 'Decreto revogado' : 'Decreto sancionado!',
        exists
          ? `"${policy.name}" foi desativado na Prefeitura.`
          : `"${policy.name}" já está valendo em toda a cidade.`
      );
    },

    takeMunicipalLoan: (principal = 2500) => {
      const state = get();
      if (state.sandboxMode) return;
      const safePrincipal = Math.max(500, Math.min(5000, Math.round(principal)));
      const maxDebt = 15000;
      const totalOwed = Math.round(safePrincipal * 1.12);
      if (state.municipalLoanDebt + totalOwed > maxDebt) {
        state.pushNotification(
          'warning',
          'Limite de crédito atingido',
          'Quite parte da dívida municipal antes de contratar um novo empréstimo.'
        );
        return;
      }
      const nextMoney = state.economy.money + safePrincipal;
      const nextDebt = state.municipalLoanDebt + totalOwed;
      const tx: FinancialTransaction = {
        id: `loan_${Date.now()}`,
        virtualDay: state.day,
        timestamp: new Date().toISOString(),
        amount: safePrincipal,
        balanceAfter: nextMoney,
        description: `Empréstimo municipal (total a pagar: ₡ ${totalOwed.toLocaleString('pt-BR')})`,
        category: 'municipal_loan',
      };
      set({
        municipalLoanDebt: nextDebt,
        economy: { ...state.economy, money: nextMoney },
        financialHistory: [...state.financialHistory, tx].slice(-250),
      });
      state.pushNotification(
        'success',
        'Crédito municipal liberado!',
        `+₡ ${safePrincipal.toLocaleString('pt-BR')} creditados no caixa (juros de 12%).`
      );
    },

    resolveCityEvent: (choiceId) => {
      const state = get();
      const ev = state.activeCityEvent;
      if (!ev) return;
      const choice = ev.choices.find((c) => c.id === choiceId);
      if (!choice) return;
      const nextMoney = state.sandboxMode
        ? state.economy.money
        : Math.max(0, state.economy.money + choice.moneyDelta);
      const nextHappiness = Math.max(0, Math.min(100, state.economy.happiness + choice.happinessDelta));
      set({
        activeCityEvent: null,
        economy: { ...state.economy, money: nextMoney, happiness: nextHappiness },
        cityXp: state.cityXp + Math.max(0, choice.xpDelta),
      });
      state.pushNotification(
        'success',
        ev.title,
        `Decisão aplicada: "${choice.label}".`
      );
    },

    dismissCityEvent: () => set({ activeCityEvent: null }),

    toggleNewspaperModal: () => set((s) => ({ showNewspaperModal: !s.showNewspaperModal })),

    setDisastersEnabled: (enabled) => set({ disastersEnabled: enabled }),

    triggerCityDisaster: (kind) => {
      const state = get();
      const mapN = state.mapSize;
      const now = Date.now();
      const allStructures = Object.values(state.buildings);
      const nonRoadBuildings = allStructures.filter((b) => !BUILDING_MAP[b.defId]?.isRoad);

      let tx = Math.floor(mapN / 2);
      let ty = Math.floor(mapN / 2);
      let targetName = 'área urbana';
      let buildingUid: string | undefined;

      if (kind === 'fire' && nonRoadBuildings.length > 0) {
        const burningUids = new Set(state.activeDisasters.map((d) => d.buildingUid).filter(Boolean));
        const candidates = nonRoadBuildings.filter((b) => !burningUids.has(b.uid));
        const pool = candidates.length > 0 ? candidates : nonRoadBuildings;
        const picked = pool[Math.floor(Math.random() * pool.length)];
        tx = picked.x;
        ty = picked.y;
        buildingUid = picked.uid;
        targetName = BUILDING_MAP[picked.defId]?.name ?? 'Construção';
      } else if (kind === 'meteor' && allStructures.length > 0) {
        // Meteoro mira diretamente uma casa, prédio ou rua real da cidade!
        const picked = allStructures[Math.floor(Math.random() * allStructures.length)];
        tx = picked.x;
        ty = picked.y;
        targetName = BUILDING_MAP[picked.defId]?.name ?? 'quarteirão urbano';
      } else if (nonRoadBuildings.length > 0) {
        const anchor = nonRoadBuildings[Math.floor(Math.random() * nonRoadBuildings.length)];
        tx = Math.max(2, Math.min(mapN - 3, anchor.x + Math.floor((Math.random() - 0.5) * 6)));
        ty = Math.max(2, Math.min(mapN - 3, anchor.y + Math.floor((Math.random() - 0.5) * 6)));
      }

      const tile = state.tiles[getTileIndex(tx, ty, mapN)];
      const districtName = (tile?.districtId && state.districts[tile.districtId]?.name) || 'Centro da Ilha';

      // Meteoro entra primeiro em ALERTA DE RADAR (7 segundos antes da queda real!)
      if (kind === 'meteor') {
        const pendingId = `pend_meteor_${now.toString(36)}`;
        const pending: PendingDisaster = {
          id: pendingId,
          kind: 'meteor',
          districtName,
          x: tx,
          y: ty,
          targetLabel: targetName,
          impactAt: now + 7000,
          createdAt: now,
        };
        const warningArticle: CityNewsArticle = {
          id: `news_${pendingId}`,
          day: state.day,
          category: 'plantao',
          urgent: true,
          headline: `ALERTA DE RADAR: Meteoro em rota de colisão com ${districtName} (${targetName})!`,
          summary: `Astrônomos detectaram um meteoro se aproximando de ${targetName} em ${districtName}. Impacto iminente em 7 segundos!`,
          districtName,
          coords: { x: tx, y: ty },
          createdAt: now,
        };
        set({
          pendingDisasters: [pending, ...state.pendingDisasters].slice(0, 3),
          newsFeed: [warningArticle, ...state.newsFeed].slice(0, 40),
          lastDisasterDay: state.day,
          lastNaturalEventAt: now,
        });
        state.requestCameraFocus(tx, ty);
        triggerHaptic('alert');
        state.pushNotification('danger', '☄️ ALERTA DE RADAR!', warningArticle.headline);
        return;
      }

      const meta = DISASTER_META[kind];
      const id = `dis_${kind}_${now.toString(36)}`;
      const hasFireStation = nonRoadBuildings.some((b) => b.defId.toLowerCase().includes('fire'));
      const burnDurationMs = kind === 'fire' ? (hasFireStation ? 48_000 : 30_000) : undefined;

      const disaster: ActiveDisaster = {
        id,
        kind,
        title: meta.label,
        districtName,
        x: tx,
        y: ty,
        buildingUid,
        buildingName: kind === 'fire' ? targetName : undefined,
        startedAt: now,
        expiresAtTick: kind === 'storm' || kind === 'windstorm' ? state.tick + 12 : undefined,
        burnDurationMs,
        burnDeadlineAt: burnDurationMs ? now + burnDurationMs : undefined,
        affectedCoords: kind === 'fire' ? [{ x: tx, y: ty }] : undefined,
      };

      const article: CityNewsArticle = {
        id: `news_${id}`,
        day: state.day,
        category: 'plantao',
        urgent: true,
        headline: meta.headline(targetName, districtName),
        summary: meta.summary(targetName, districtName),
        districtName,
        coords: { x: tx, y: ty },
        disasterId: id,
        createdAt: now,
      };

      set({
        activeDisasters: [disaster, ...state.activeDisasters].slice(0, 6),
        newsFeed: [article, ...state.newsFeed].slice(0, 40),
        lastDisasterDay: state.day,
        lastNaturalEventAt: now,
        weather: kind === 'storm' ? 'rain' : state.weather,
      });

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dd:disaster-fx', { detail: disaster }));
      }
      if (kind === 'fire') {
        playSound('siren');
        triggerHaptic('alert');
      }
      state.requestCameraFocus(tx, ty);
      state.pushNotification('danger', `${meta.emoji} ${meta.label}!`, article.headline);
    },

    resolveCityDisaster: (id) => {
      const state = get();
      const target = state.activeDisasters.find((d) => d.id === id);
      if (!target) return;
      const wasRubble = Boolean(target.isRubble || target.kind === 'meteor');
      const resolvedNews: CityNewsArticle = {
        id: `news_res_${Date.now().toString(36)}`,
        day: state.day,
        category: 'distritos',
        headline: wasRubble
          ? `Área liberada para reconstrução em ${target.districtName}`
          : `Bombeiros controlam ${target.title} em ${target.districtName}`,
        summary: wasRubble
          ? `Escombros e cratera em (${target.x}, ${target.y}) foram removidos. O prefeito já pode reconstruir ruas e casas no local.`
          : `Equipes municipais salvaram a estrutura em (${target.x}, ${target.y}) e normalizaram o bairro.`,
        districtName: target.districtName,
        coords: { x: target.x, y: target.y },
        createdAt: Date.now(),
      };
      set({
        activeDisasters: state.activeDisasters.filter((d) => d.id !== id),
        newsFeed: [resolvedNews, ...state.newsFeed].slice(0, 40),
      });
      state.pushNotification('success', wasRubble ? 'Terreno limpo!' : 'Ocorrência controlada!', resolvedNews.headline);
    },

    tickRealTimeDisasters: () => {
      const state = get();
      if (state.speed === 0) return;
      const now = Date.now();
      const mapN = state.mapSize;

      // Helper interno para destruir de verdade casas, prédios e ruas sem reembolso
      const destroyCoords = (
        curTiles: TileData[],
        curBuildings: Record<string, PlacedBuilding>,
        curAssets: typeof state.propertyAssets,
        coords: Array<{ x: number; y: number }>
      ) => {
        const hitUids = new Set<string>();
        const coordKeys = new Set<string>();
        for (const c of coords) {
          if (c.x < 0 || c.y < 0 || c.x >= mapN || c.y >= mapN) continue;
          coordKeys.add(`${c.x},${c.y}`);
          const t = curTiles[getTileIndex(c.x, c.y, mapN)];
          if (t?.buildingUid) hitUids.add(t.buildingUid);
        }

        const nextBuildings = { ...curBuildings };
        const nextAssets = { ...curAssets };
        let destroyedBuildingsCount = 0;
        let destroyedRoadsCount = 0;
        const destroyedNames: string[] = [];

        for (const uid of hitUids) {
          const b = nextBuildings[uid];
          if (!b) continue;
          const def = BUILDING_MAP[b.defId];
          if (def?.isRoad) {
            destroyedRoadsCount += 1;
          } else {
            destroyedBuildingsCount += 1;
            if (def?.name && destroyedNames.length < 3) destroyedNames.push(def.name);
          }
          delete nextBuildings[uid];
          delete nextAssets[`prop_${uid}`];
        }

        const nextTiles = curTiles.map((t) => {
          const clearBuilding = t.buildingUid && hitUids.has(t.buildingUid);
          const clearTree = t.hasNaturalTree && coordKeys.has(`${t.x},${t.y}`);
          if (!clearBuilding && !clearTree) return t;
          return {
            ...t,
            buildingUid: clearBuilding ? null : t.buildingUid,
            hasNaturalTree: clearTree ? false : t.hasNaturalTree,
          };
        });

        const parts: string[] = [];
        if (destroyedBuildingsCount > 0) {
          parts.push(
            destroyedBuildingsCount === 1
              ? `1 construção (${destroyedNames[0] ?? 'prédio'})`
              : `${destroyedBuildingsCount} construções (${destroyedNames.join(', ')})`
          );
        }
        if (destroyedRoadsCount > 0) {
          parts.push(
            destroyedRoadsCount === 1
              ? '1 trecho de rua'
              : `${destroyedRoadsCount} trechos de rua`
          );
        }
        const destroyedSummary =
          parts.length > 0
            ? `Destruído no impacto: ${parts.join(' e ')}. Limpe os escombros para reconstruir.`
            : 'Cratera aberta no terreno. Limpe a área antes de construir ali.';

        return {
          nextTiles,
          nextBuildings,
          nextAssets,
          destroyedBuildingsCount,
          destroyedRoadsCount,
          destroyedSummary,
        };
      };

      // 0. Limpa automaticamente destroços/crateras após 12s para não ficarem parados no mapa
      const hasExpiredRubble = state.activeDisasters.some(
        (d) => d.rubbleExpiresAt && now >= d.rubbleExpiresAt
      );
      if (hasExpiredRubble) {
        set({
          activeDisasters: state.activeDisasters.filter(
            (d) => !d.rubbleExpiresAt || now < d.rubbleExpiresAt
          ),
        });
        return;
      }

      // 1. Executa meteoros cuja contagem regressiva chegou a zero
      const duePending = state.pendingDisasters.filter((p) => now >= p.impactAt);
      if (duePending.length > 0) {
        let curTiles = state.tiles;
        let curBuildings = state.buildings;
        let curAssets = state.propertyAssets;
        let nextActive = [...state.activeDisasters];
        let nextNews = [...state.newsFeed];
        const remainingPending = state.pendingDisasters.filter((p) => now < p.impactAt);

        for (const p of duePending) {
          const cross = [
            { x: p.x, y: p.y },
            { x: p.x + 1, y: p.y },
            { x: p.x - 1, y: p.y },
            { x: p.x, y: p.y + 1 },
            { x: p.x, y: p.y - 1 },
          ].filter((c) => {
            if (c.x < 1 || c.y < 1 || c.x >= mapN - 1 || c.y >= mapN - 1) return false;
            const tile = curTiles[getTileIndex(c.x, c.y, mapN)];
            return tile && tile.terrain !== 'water';
          });
          const impactCoords = cross.length > 0 ? cross : [{ x: p.x, y: p.y }];
          const res = destroyCoords(curTiles, curBuildings, curAssets, impactCoords);
          curTiles = res.nextTiles;
          curBuildings = res.nextBuildings;
          curAssets = res.nextAssets;

          const id = `dis_meteor_${now.toString(36)}`;
          const disaster: ActiveDisaster = {
            id,
            kind: 'meteor',
            title: 'Cratera de Meteoro',
            districtName: p.districtName,
            x: p.x,
            y: p.y,
            startedAt: now,
            isRubble: true,
            rubbleExpiresAt: now + 12_000,
            destroyedSummary: res.destroyedSummary,
            affectedCoords: impactCoords,
          };
          const article: CityNewsArticle = {
            id: `news_${id}`,
            day: state.day,
            category: 'plantao',
            urgent: true,
            headline:
              res.destroyedBuildingsCount > 0 || res.destroyedRoadsCount > 0
                ? `TRAGÉDIA EM ${p.districtName.toUpperCase()}: Meteoro destrói ${res.destroyedBuildingsCount > 0 ? 'casas' : 'vias'} e abre cratera!`
                : `PLANTÃO: Meteoro atinge o solo em ${p.districtName} e abre cratera fumegante!`,
            summary: res.destroyedSummary,
            districtName: p.districtName,
            coords: { x: p.x, y: p.y },
            disasterId: id,
            createdAt: now,
          };
          nextActive = [disaster, ...nextActive].slice(0, 6);
          nextNews = [article, ...nextNews].slice(0, 40);

          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('dd:disaster-fx', { detail: disaster }));
          }
          state.requestCameraFocus(p.x, p.y);
          state.pushNotification('danger', '☄️ IMPACTO DE METEORO!', article.summary);
        }

        const econ = runEconomyTick(
          state.economy.money,
          curTiles,
          curBuildings,
          state.districts,
          false,
          state.taxRates
        );
        set({
          tiles: curTiles,
          buildings: econ.updatedBuildings,
          districts: econ.updatedDistricts,
          economy: econ.snapshot,
          propertyAssets: curAssets,
          pendingDisasters: remainingPending,
          activeDisasters: nextActive,
          newsFeed: nextNews,
        });
        get().recomputeInfra();
        return;
      }

      // 2. Incêndios não combatidos a tempo destroem o prédio de verdade!
      const collapsedFires = state.activeDisasters.filter(
        (d) => d.kind === 'fire' && !d.isRubble && d.burnDeadlineAt && now >= d.burnDeadlineAt
      );
      if (collapsedFires.length > 0) {
        let curTiles = state.tiles;
        let curBuildings = state.buildings;
        let curAssets = state.propertyAssets;
        let nextNews = [...state.newsFeed];
        const collapsedIds = new Set(collapsedFires.map((d) => d.id));

        const nextActive = state.activeDisasters.map((d) => {
          if (!collapsedIds.has(d.id)) return d;
          const b = d.buildingUid ? curBuildings[d.buildingUid] : undefined;
          const coords: Array<{ x: number; y: number }> = [{ x: d.x, y: d.y }];
          if (b) {
            const def = BUILDING_MAP[b.defId];
            const { w, h } = getBuildingFootprint(def);
            for (let dy = 0; dy < h; dy++) {
              for (let dx = 0; dx < w; dx++) {
                coords.push({ x: b.x + dx, y: b.y + dy });
              }
            }
          }
          const res = destroyCoords(curTiles, curBuildings, curAssets, coords);
          curTiles = res.nextTiles;
          curBuildings = res.nextBuildings;
          curAssets = res.nextAssets;

          const name = d.buildingName ?? 'Construção';
          const summary = `${name} desabou em ${d.districtName} após incêndio sem controle. Limpe os escombros para reconstruir.`;
          nextNews = [
            {
              id: `news_collapse_${now.toString(36)}_${d.x}`,
              day: state.day,
              category: 'plantao' as const,
              urgent: true,
              headline: `DESABAMENTO: ${name} é destruída pelo fogo em ${d.districtName}!`,
              summary,
              districtName: d.districtName,
              coords: { x: d.x, y: d.y },
              disasterId: d.id,
              createdAt: now,
            },
            ...nextNews,
          ].slice(0, 40);
          state.pushNotification('danger', '🔥 Prédio destruído pelo fogo!', summary);

          return {
            ...d,
            title: 'Escombros de Incêndio',
            isRubble: true,
            rubbleExpiresAt: now + 12_000,
            burnDeadlineAt: undefined,
            burnDurationMs: undefined,
            destroyedSummary: summary,
            affectedCoords: coords,
          };
        });

        const econ = runEconomyTick(
          state.economy.money,
          curTiles,
          curBuildings,
          state.districts,
          false,
          state.taxRates
        );
        set({
          tiles: curTiles,
          buildings: econ.updatedBuildings,
          districts: econ.updatedDistricts,
          economy: econ.snapshot,
          propertyAssets: curAssets,
          activeDisasters: nextActive,
          newsFeed: nextNews,
        });
        get().recomputeInfra();
        return;
      }

      // 3. Ciclo natural de clima (Sol -> Nublado -> Chuva -> Sol) com ritmo calmo
      if (now - state.lastWeatherChangeAt >= 210_000) {
        const order: WeatherType[] = ['sunny', 'partly_cloudy', 'rain', 'partly_cloudy'];
        const curIdx = order.indexOf(state.weather);
        const nextWeather = order[(curIdx + 1) % order.length];
        const weatherNews = buildWeatherNews(nextWeather, state.cityName, state.day);
        set({
          weather: nextWeather,
          lastWeatherChangeAt: now,
          newsFeed: [weatherNews, ...state.newsFeed].slice(0, 40),
        });
        return;
      }

      // 4. Ocorrências naturais em tempo real (a cada ~60s quando há cidade construída)
      const buildingCount = Object.keys(state.buildings).length;
      if (
        state.disastersEnabled &&
        buildingCount >= 4 &&
        now - state.lastNaturalEventAt >= 240_000 &&
        state.activeDisasters.length < 2 &&
        state.pendingDisasters.length === 0
      ) {
        const pool: DisasterKind[] =
          state.weather === 'rain'
            ? ['storm', 'windstorm', 'fire', 'meteor']
            : ['fire', 'meteor', 'windstorm', 'meteor'];
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        get().triggerCityDisaster(chosen);
        return;
      }

      // 5. Notícias ambientais periódicas para manter o Distrito News vivo
      if (
        now - state.lastAmbientNewsAt >= 180_000 &&
        state.activeDisasters.length === 0 &&
        state.pendingDisasters.length === 0
      ) {
        const ambient = buildDailyCityNews({
          day: state.day,
          cityName: state.cityName,
          population: state.economy.population,
          happiness: state.economy.happiness,
          weather: state.weather,
          buildingCount,
          netPerTick: state.economy.netPerTick,
        });
        set({
          lastAmbientNewsAt: now,
          newsFeed: [ambient, ...state.newsFeed].slice(0, 40),
        });
      }
    },

    repayMunicipalLoan: (amount) => {
      const state = get();
      if (state.municipalLoanDebt <= 0) return;
      const pay = Math.min(
        amount ?? state.municipalLoanDebt,
        state.municipalLoanDebt,
        Math.max(0, Math.floor(state.economy.money))
      );
      if (pay <= 0) {
        state.pushNotification('warning', 'Saldo insuficiente', 'Acumule créditos no caixa para amortizar a dívida.');
        return;
      }
      const nextMoney = state.economy.money - pay;
      const nextDebt = Math.max(0, state.municipalLoanDebt - pay);
      const tx: FinancialTransaction = {
        id: `repay_${Date.now()}`,
        virtualDay: state.day,
        timestamp: new Date().toISOString(),
        amount: -pay,
        balanceAfter: nextMoney,
        description: nextDebt === 0 ? 'Quitação total de empréstimo municipal' : 'Amortização de empréstimo municipal',
        category: 'municipal_loan',
      };
      set({
        municipalLoanDebt: nextDebt,
        economy: { ...state.economy, money: nextMoney },
        financialHistory: [...state.financialHistory, tx].slice(-250),
      });
      state.pushNotification(
        'info',
        nextDebt === 0 ? 'Dívida quitada!' : 'Parcela amortizada',
        `Pago ₡ ${pay.toLocaleString('pt-BR')}. Saldo devedor: ₡ ${nextDebt.toLocaleString('pt-BR')}.`
      );
    },

    setDayNightMode: (mode) => {
      const state = get();
      const nextNight =
        mode === 'auto'
          ? state.timeOfDayMinutes >= 1140 || state.timeOfDayMinutes < 360
          : mode === 'night';
      set({ dayNightMode: mode, isNightMode: nextNight });
      broadcastActionIfConnected(get(), { kind: 'night', enabled: nextNight });
    },

    setSandboxMode: (enabled, fromRemote = false) => {
      if (get().cityMode) return;
      const state = get();
      const econ = runEconomyTick(
        state.economy.money,
        state.tiles,
        state.buildings,
        state.districts,
        false,
        state.taxRates
      );
      set({
        sandboxMode: enabled,
        buildings: econ.updatedBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
      });
      if (!fromRemote) {
        broadcastActionIfConnected(get(), { kind: 'sandbox', enabled });
        get().pushNotification(
          'info',
          enabled ? 'Modo Livre Ativado' : 'Modo Prefeitura Ativado',
          enabled
            ? 'Construções e evoluções gratuitas e ilimitadas — seu mapa foi preservado.'
            : `Economia real ativa! Caixa atual: $${state.economy.money.toLocaleString('pt-BR')}. Gerencie impostos, energia, água e demanda R/C/I.`
        );
        void get().saveGame(true);
      }
    },

    setTaxRate: (sector, rate, fromRemote = false) => {
      const clamped = Math.max(5, Math.min(20, Math.round(rate)));
      const state = get();
      const nextTaxes: TaxRates = { ...state.taxRates, [sector]: clamped };
      const econ = runEconomyTick(
        state.economy.money,
        state.tiles,
        state.buildings,
        state.districts,
        false,
        nextTaxes
      );
      set({
        taxRates: nextTaxes,
        buildings: econ.updatedBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
      });
      if (!fromRemote) {
        broadcastActionIfConnected(get(), { kind: 'tax', sector, rate: clamped });
      }
    },

    takeEmergencyGrant: () => {
      const state = get();
      if (state.economy.money >= 50000) {
        state.pushNotification(
          'info',
          'Caixa saudável',
          'Verba emergencial só pode ser solicitada quando o caixa estiver abaixo de $50.000.'
        );
        return;
      }
      const nextMoney = state.economy.money + 10000;
      const econ = runEconomyTick(
        nextMoney,
        state.tiles,
        state.buildings,
        state.districts,
        false,
        state.taxRates
      );
      set({ economy: econ.snapshot });
      get().pushNotification(
        'success',
        'Verba Estadual Recebida (+$10.000)',
        `Novo saldo disponível: $${nextMoney.toLocaleString('pt-BR')}.`
      );
      void get().saveGame(true);
    },

    renameCity: (name, fromRemote = false) => {
      const clean = name.trim().slice(0, 32);
      if (!clean) return;
      set({ cityName: clean });
      if (!fromRemote) {
        broadcastActionIfConnected(get(), { kind: 'rename', cityName: clean });
        void get().saveGame(true);
      }
    },

    exportCityJson: () => {
      return JSON.stringify(buildSavePayload(get()), null, 2);
    },

    importCityJson: (rawJson) => {
      try {
        const parsed = JSON.parse(rawJson) as SaveDataV1;
        if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tiles)) {
          get().pushNotification('danger', 'Arquivo inválido', 'O JSON não corresponde a uma cidade salva do Domínio dos Distritos.');
          return false;
        }
        const hydrated = hydrateSaveIntoState(parsed);
        set({
          ...hydrated,
          selectedTile: null,
          selectedDistrictId: null,
        });
        void get().saveGame(true);
        get().pushNotification(
          'success',
          'Cidade importada!',
          `"${hydrated.cityName}" carregada com ${Object.keys(hydrated.buildings).length} construções.`
        );
        return true;
      } catch {
        get().pushNotification('danger', 'Erro ao importar', 'Verifique se o arquivo JSON está completo e válido.');
        return false;
      }
    },

    undoLastAction: () => {
      const state = get();
      if (state.undoStack.length === 0) {
        state.pushNotification('info', 'Nada para desfazer', 'Nenhuma ação recente no histórico.');
        return false;
      }
      const prev = state.undoStack[state.undoStack.length - 1];
      const nextStack = state.undoStack.slice(0, -1);
      const nextRedo = [
        ...state.redoStack.slice(-29),
        { tiles: state.tiles, buildings: state.buildings },
      ];
      const econ = runEconomyTick(
        state.economy.money,
        prev.tiles,
        prev.buildings,
        state.districts,
        false,
        state.taxRates
      );
      playSound('click');
      set({
        tiles: prev.tiles,
        buildings: econ.updatedBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
        undoStack: nextStack,
        redoStack: nextRedo,
        selectedTile: null,
      });
      get().recomputeInfra();
      get().pushNotification('info', 'Ação desfeita (Ctrl+Z)', 'Estado anterior do mapa restaurado.');
      return true;
    },

    redoLastAction: () => {
      const state = get();
      if (state.redoStack.length === 0) {
        state.pushNotification('info', 'Nada para refazer', 'Nenhuma ação desfeita disponível.');
        return false;
      }
      const next = state.redoStack[state.redoStack.length - 1];
      const nextRedo = state.redoStack.slice(0, -1);
      const nextUndo = [
        ...state.undoStack.slice(-29),
        { tiles: state.tiles, buildings: state.buildings },
      ];
      const econ = runEconomyTick(
        state.economy.money,
        next.tiles,
        next.buildings,
        state.districts,
        false,
        state.taxRates
      );
      playSound('click');
      set({
        tiles: next.tiles,
        buildings: econ.updatedBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
        undoStack: nextUndo,
        redoStack: nextRedo,
        selectedTile: null,
      });
      get().recomputeInfra();
      get().pushNotification('info', 'Ação refeita (Ctrl+Y)', 'Alteração reaplicada no mapa.');
      return true;
    },

    canUnlockBuilding: (defId) => {
      const state = get();
      const def = BUILDING_MAP[defId];
      if (!def) return { unlocked: false, reason: 'Construção inválida.' };
      if (def.premiumProductId && !hasPremiumProduct(def.premiumProductId)) return { unlocked: false, reason: 'Desbloqueie este produto na Loja Exclusiva da Central.' };
      if (def.comingSoon) return { unlocked: false, reason: 'Conteúdo futuro ainda não disponível.' };
      // No Modo Livre, TODOS os requisitos de nível e desbloqueio são ignorados (construção 100% liberada)
      if (state.sandboxMode) return { unlocked: true };
      const reqLevel = getBuildingRequiredLevel(def);
      if (state.cityLevel < reqLevel) {
        return {
          unlocked: false,
          reason: `Requer Nível ${reqLevel} (${getTitleForLevel(reqLevel)}).`,
        };
      }
      return { unlocked: true };
    },

    canPlaceAt: (x, y, defId) => {
      const state = get();
      const def = BUILDING_MAP[defId];
      if (!def) return { ok: false, reason: 'Construção inválida.' };
      if (def.comingSoon) return { ok: false, reason: 'Conteúdo futuro ainda não disponível.' };

      const unlockCheck = state.canUnlockBuilding(defId);
      if (!unlockCheck.unlocked) {
        return { ok: false, reason: unlockCheck.reason ?? 'Construção bloqueada por nível.' };
      }

      const { w: fpW, h: fpH } = getBuildingFootprint(def);
      for (const dis of state.activeDisasters) {
        const blockedCoords = dis.affectedCoords ?? (dis.isRubble ? [{ x: dis.x, y: dis.y }] : []);
        for (const bc of blockedCoords) {
          if (bc.x >= x && bc.x < x + fpW && bc.y >= y && bc.y < y + fpH) {
            return {
              ok: false,
              reason: 'Terreno interditado por cratera/escombros! Limpe primeiro no Jornal ou com a ferramenta Demolir.',
            };
          }
        }
      }

      const lots = inspectBuildingLots(state, x, y, def);
      if (!lots.ok) return lots;
      const { replacedRoadCost } = lots;
      const fullPrice = getBuildingPrice(def);
      const effectivePrice = def.isRoad ? Math.max(0, fullPrice - replacedRoadCost) : fullPrice;
      if (!state.sandboxMode && state.economy.money < effectivePrice) {
        return {
          ok: false,
          reason: `Saldo insuficiente (necessário ${formatUrbanCredits(effectivePrice)}).`,
        };
      }

      const zoning = validateUrbanZoning(x, y, def, state.tiles, state.buildings, undefined, state.mapSize);
      if (!zoning.ok) return zoning;

      return { ok: true };
    },

    canMoveBuildingTo: (x, y, uid) => {
      const state = get();
      const b = state.buildings[uid];
      if (!b) return { ok: false, reason: 'Construção não encontrada.' };
      const def = BUILDING_MAP[b.defId];
      if (!def) return { ok: false, reason: 'Definição inválida.' };
      if (b.x === x && b.y === y) return { ok: true };
      const lots = inspectBuildingLots(state, x, y, def, uid);
      if (!lots.ok) return lots;

      const zoning = validateUrbanZoning(x, y, def, state.tiles, state.buildings, uid, state.mapSize);
      if (!zoning.ok) return zoning;

      return { ok: true };
    },

    placeBuilding: (x, y, explicitDefId) => {
      const state = get();
      const defId = explicitDefId ?? state.selectedBuildId;
      if (!defId) return false;

      const check = state.canPlaceAt(x, y, defId);
      if (!check.ok) {
        if (check.reason && !BUILDING_MAP[defId]?.isRoad) {
          state.pushNotification('warning', 'Construção bloqueada', check.reason);
        }
        return false;
      }

      const def = BUILDING_MAP[defId];
      const { w, h } = getBuildingFootprint(def);
      const uid = nextUid(def.isRoad ? 'r' : 'b');

      const autoRot = def.isRoad
        ? 0
        : state.manualBuildRotation ??
          computeAutoRotation(x, y, state.tiles, state.buildings, state.mapSize, w, h);
      const variantSeed = ((x * 37 + y * 17) % 100) / 100;

      const startsConstruction = state.cityMode !== 'free' && shouldStartWithConstruction(def);
      const initDurationMs = startsConstruction ? getInitialConstructionDurationMs(def) : null;

      const newBuilding: PlacedBuilding = {
        uid,
        defId,
        x,
        y,
        rotation: autoRot,
        level: 1,
        residents:
          !state.populationSimEnabled &&
          !startsConstruction &&
          (def.category === 'residential' || def.category === 'megastructures')
            ? def.populationCap > 0
              ? Math.max(1, Math.round(def.populationCap * 0.5))
              : 0
            : 0,
        workers: 0,
        powered: true,
        watered: true,
        roadConnected: true,
        builtAtTick: state.tick,
        variantSeed,
        health: 100,
        upgradeStartedAt: startsConstruction ? Date.now() : null,
        upgradeDurationMs: initDurationMs,
        upgradeTargetLevel: startsConstruction ? 1 : null,
        workElapsedMs: startsConstruction ? 0 : null,
        workMode: startsConstruction ? 'new' : null,
      };

      const nextTiles = state.tiles.slice();
      const nextBuildings: Record<string, PlacedBuilding> = {
        ...state.buildings,
      };

      let replacedRoadPrice = 0;
      for (const ft of getFootprintTiles(x, y, w, h)) {
        const ti = getTileIndex(ft.x, ft.y, state.mapSize);
        const prevUid = nextTiles[ti].buildingUid;
        if (prevUid && def.isRoad && nextBuildings[prevUid]) {
          const prevDef = BUILDING_MAP[nextBuildings[prevUid].defId];
          if (prevDef) replacedRoadPrice = getBuildingPrice(prevDef);
          delete nextBuildings[prevUid];
        }
        nextTiles[ti] = {
          ...nextTiles[ti],
          hasNaturalTree: false,
          buildingUid: uid,
        };
      }

      nextBuildings[uid] = newBuilding;

      if (def.isRoad) {
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= state.mapSize || ny >= state.mapSize) continue;
          const nt = nextTiles[getTileIndex(nx, ny, state.mapSize)];
          if (nt?.buildingUid && nextBuildings[nt.buildingUid]) {
            const nb = nextBuildings[nt.buildingUid];
            const nDef = BUILDING_MAP[nb.defId];
            if (nDef && !nDef.isRoad && !nb.roadConnected) {
              const nfp = getBuildingFootprint(nDef);
              nextBuildings[nb.uid] = {
                ...nb,
                rotation: computeAutoRotation(
                  nb.x,
                  nb.y,
                  nextTiles,
                  nextBuildings,
                  state.mapSize,
                  nfp.w,
                  nfp.h
                ),
              };
            }
          }
        }
      }

      const catalogPrice = getBuildingPrice(def);
      const effectivePrice = def.isRoad
        ? Math.max(0, catalogPrice - replacedRoadPrice)
        : catalogPrice;
      const paidPrice = state.sandboxMode ? 0 : effectivePrice;
      if (paidPrice > state.economy.money) {
        return false;
      }

      const nextMoney = state.economy.money - paidPrice;
      const econ = runEconomyTick(
        nextMoney,
        nextTiles,
        nextBuildings,
        state.districts,
        false,
        state.taxRates
      );

      const nextAssets = { ...state.propertyAssets };
      if (!def.isRoad) {
        const propId = `prop_${uid}`;
        nextAssets[propId] = {
          id: propId,
          assetKind: 'building',
          refId: uid,
          defId: def.id,
          label: def.name,
          cityId: state.cityId,
          originalPrice: paidPrice,
          upgradesInvested: 0,
          estimatedValue: catalogPrice,
          acquiredAt: new Date().toISOString(),
          virtualDay: state.day,
          currentLevel: 1,
          status: 'free',
          wasFreeInSandbox: state.sandboxMode,
        };
      }

      const txCategory: FinancialTxCategory = def.isRoad ? 'infra_purchase' : 'building_purchase';
      const nextHistory: FinancialTransaction[] =
        paidPrice > 0
          ? [
              ...state.financialHistory.slice(-249),
              {
                id: nextUid('tx'),
                virtualDay: state.day,
                timestamp: new Date().toISOString(),
                amount: -paidPrice,
                balanceAfter: nextMoney,
                description: `Compra: ${def.name} (${x}, ${y})`,
                category: txCategory,
                refId: uid,
              },
            ]
          : state.financialHistory;

      set({
        tiles: nextTiles,
        buildings: econ.updatedBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
        propertyAssets: nextAssets,
        financialHistory: nextHistory,
        undoStack: [
          ...state.undoStack.slice(-29),
          { tiles: state.tiles, buildings: state.buildings },
        ],
        redoStack: [],
      });
      get().recomputeInfra();

      // Se a construção conclui imediatamente (sem obra multi-etapa), concede XP imediatamente no modo econômico
      if (!startsConstruction && !state.sandboxMode && !def.isRoad) {
        const spec = getBuildingEconomySpec(def);
        if (spec.xpOnComplete > 0) {
          get().grantCityXp(spec.xpOnComplete, `${def.name} concluída`, `${x},${y}:${def.id}`);
        }
      }

      broadcastActionIfConnected(get(), {
        kind: 'place',
        x,
        y,
        defId,
        uid,
        rotation: autoRot,
        variantSeed,
      });

      // Notificação silenciosa ao construir casas/prédios para manter a tela limpa

      playSound(def.isRoad ? 'road' : 'build');
      triggerHaptic(def.isRoad ? 'road' : 'build');
      return true;
    },

    placeRoadPath: (coords, explicitDefId) => {
      const state = get();
      const defId = explicitDefId ?? state.selectedBuildId;
      if (!defId || coords.length === 0) return 0;
      const def = BUILDING_MAP[defId];
      const isRail = defId === 'infra_rail_track';
      if (!def?.isRoad && !isRail) return 0;

      const unlock = state.canUnlockBuilding(defId);
      if (!unlock.unlocked) {
        playSound('error');
        state.pushNotification('warning', isRail ? 'Trilho bloqueado por nível' : 'Via bloqueada por nível', unlock.reason ?? 'Nível insuficiente.');
        return 0;
      }

      const unitPrice = getBuildingPrice(def);
      const bridgeDef = BUILDING_MAP['road_bridge'];
      const bridgePrice = bridgeDef ? getBuildingPrice(bridgeDef) : unitPrice;
      const canAutoBridge =
        !isRail &&
        def.roadVariant !== 'boardwalk' &&
        !def.canBuildOnWater &&
        Boolean(bridgeDef) &&
        (state.sandboxMode || state.canUnlockBuilding('road_bridge').unlocked);
      const nextTiles = state.tiles.slice();
      const nextBuildings: Record<string, PlacedBuilding> = { ...state.buildings };
      const placedItems: Array<{ x: number; y: number; uid: string; variantSeed: number }> = [];
      let totalCost = 0;

      for (const pt of coords) {
        if (pt.x < 0 || pt.y < 0 || pt.x >= state.mapSize || pt.y >= state.mapSize) continue;
        if (!isTileInUnlockedSector(pt.x, pt.y, state.mapSize, state.unlockedSectorIds)) continue;
        const ti = getTileIndex(pt.x, pt.y, state.mapSize);
        const tile = nextTiles[ti];
        if (!tile) continue;

        let effectiveDefId = defId;
        let effectivePrice = unitPrice;
        if (tile.terrain === 'water' && !def.canBuildOnWater) {
          if (!canAutoBridge) continue;
          effectiveDefId = 'road_bridge';
          effectivePrice = bridgePrice;
        }
        if (tile.terrain !== 'water' && def.canBuildOnWater) continue;

        let stepCost = effectivePrice;
        if (tile.buildingUid) {
          const existing = nextBuildings[tile.buildingUid];
          const existingDef = existing ? BUILDING_MAP[existing.defId] : undefined;
          if (existing?.defId === effectiveDefId) continue;
          if (isRail || !existingDef?.isRoad) continue;
          stepCost = Math.max(0, effectivePrice - getBuildingPrice(existingDef));
        }

        if (!state.sandboxMode && state.economy.money - totalCost < stepCost) break;

        if (tile.buildingUid && nextBuildings[tile.buildingUid]) {
          delete nextBuildings[tile.buildingUid];
        }

        const uid = nextUid('r');
        const variantSeed = ((pt.x * 37 + pt.y * 17) % 100) / 100;
        nextBuildings[uid] = {
          uid,
          defId: effectiveDefId,
          x: pt.x,
          y: pt.y,
          rotation: 0,
          level: 1,
          residents: 0,
          powered: true,
          watered: true,
          roadConnected: true,
          builtAtTick: state.tick,
          variantSeed,
          health: 100,
          upgradeStartedAt: null,
          upgradeDurationMs: null,
          upgradeTargetLevel: null,
        };
        nextTiles[ti] = {
          ...tile,
          hasNaturalTree: false,
          buildingUid: uid,
        };
        totalCost += stepCost;
        placedItems.push({ x: pt.x, y: pt.y, uid, variantSeed });
      }

      if (placedItems.length === 0) return 0;

      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const p of placedItems) {
        for (const [dx, dy] of dirs) {
          const nx = p.x + dx;
          const ny = p.y + dy;
          if (nx < 0 || ny < 0 || nx >= state.mapSize || ny >= state.mapSize) continue;
          const nt = nextTiles[getTileIndex(nx, ny, state.mapSize)];
          if (nt?.buildingUid && nextBuildings[nt.buildingUid]) {
            const nb = nextBuildings[nt.buildingUid];
            const nDef = BUILDING_MAP[nb.defId];
            if (nDef && !nDef.isRoad && !nb.roadConnected) {
              const nfp = getBuildingFootprint(nDef);
              nextBuildings[nb.uid] = {
                ...nb,
                rotation: computeAutoRotation(
                  nb.x,
                  nb.y,
                  nextTiles,
                  nextBuildings,
                  state.mapSize,
                  nfp.w,
                  nfp.h
                ),
              };
            }
          }
        }
      }

      const paidCost = state.sandboxMode ? 0 : totalCost;
      const nextMoney = state.economy.money - paidCost;
      const econ = runEconomyTick(
        nextMoney,
        nextTiles,
        nextBuildings,
        state.districts,
        false,
        state.taxRates
      );
      const nextHistory: FinancialTransaction[] =
        paidCost > 0
          ? [
              ...state.financialHistory.slice(-249),
              {
                id: nextUid('tx'),
                virtualDay: state.day,
                timestamp: new Date().toISOString(),
                amount: -paidCost,
                balanceAfter: nextMoney,
                description: `${def.name} (${placedItems.length} quadrado${placedItems.length > 1 ? 's' : ''})`,
                category: 'infra_purchase',
              },
            ]
          : state.financialHistory;

      set({
        tiles: nextTiles,
        buildings: econ.updatedBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
        financialHistory: nextHistory,
        dragCostPreview: null,
        undoStack: [
          ...state.undoStack.slice(-29),
          { tiles: state.tiles, buildings: state.buildings },
        ],
        redoStack: [],
      });
      get().recomputeInfra();

      for (const item of placedItems) {
        broadcastActionIfConnected(get(), {
          kind: 'place',
          x: item.x,
          y: item.y,
          defId,
          uid: item.uid,
          rotation: 0,
          variantSeed: item.variantSeed,
        });
      }
      playSound('road');
      triggerHaptic('road');
      return placedItems.length;
    },

    moveBuildingTo: (x, y) => {
      const state = get();
      const uid = state.movingBuildingUid;
      if (!uid) return false;
      const existing = state.buildings[uid];
      if (!existing) return false;

      const check = state.canMoveBuildingTo(x, y, uid);
      if (!check.ok) {
        if (check.reason) {
          state.pushNotification('warning', 'Não foi possível mover', check.reason);
        }
        return false;
      }

      if (existing.x === x && existing.y === y) {
        set({ movingBuildingUid: null, toolMode: 'select', selectedTile: { x, y } });
        return true;
      }

      const def = BUILDING_MAP[existing.defId];
      const { w, h } = getBuildingFootprint(def);
      const newIdx = getTileIndex(x, y, state.mapSize);

      const nextTiles = state.tiles.map((t) =>
        t.buildingUid === uid ? { ...t, buildingUid: null } : t
      );
      for (const ft of getFootprintTiles(x, y, w, h)) {
        const ti = getTileIndex(ft.x, ft.y, state.mapSize);
        nextTiles[ti] = {
          ...nextTiles[ti],
          hasNaturalTree: false,
          buildingUid: uid,
        };
      }

      const hasAdjRoad = getFootprintPerimeterNeighbors(x, y, w, h, state.mapSize).some((n) => {
        const nt = nextTiles[getTileIndex(n.x, n.y, state.mapSize)];
        const bAdj = nt?.buildingUid ? state.buildings[nt.buildingUid] : null;
        return Boolean(bAdj && BUILDING_MAP[bAdj.defId]?.isRoad);
      });

      const nextRotation =
        !def?.isRoad && hasAdjRoad
          ? computeAutoRotation(x, y, nextTiles, state.buildings, state.mapSize, w, h)
          : existing.rotation;

      const nextBuildings = {
        ...state.buildings,
        [uid]: { ...existing, x, y, rotation: nextRotation },
      };

      const econ = runEconomyTick(
        state.economy.money,
        nextTiles,
        nextBuildings,
        state.districts,
        false,
        state.taxRates
      );

      set({
        tiles: nextTiles,
        buildings: econ.updatedBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
        movingBuildingUid: null,
        toolMode: 'select',
        selectedTile: { x, y },
        selectedDistrictId: nextTiles[newIdx].districtId,
      });
      get().recomputeInfra();

      broadcastActionIfConnected(get(), { kind: 'move', uid, x, y });

      if (def) {
        get().pushNotification(
          'success',
          `${def.name} realocada`,
          `Movida para (${x}, ${y}) preservando Nível ${existing.level} e progresso.`
        );
      }
      void get().saveGame(true);
      return true;
    },

    renameBuilding: (uid, customName) => {
      const state = get();
      const b = state.buildings[uid];
      if (!b) return;
      const trimmed = customName.trim().slice(0, 36);
      set({
        buildings: {
          ...state.buildings,
          [uid]: {
            ...b,
            customName: trimmed || undefined,
          },
        },
      });
    },

    rotateBuilding: (uid, delta) => {
      const state = get();
      const existing = state.buildings[uid];
      if (!existing) return false;
      const def = BUILDING_MAP[existing.defId];
      if (!def || def.isRoad) return false;

      const nextRot = (((existing.rotation ?? 0) + delta + 4) % 4) as BuildingRotation;
      set({
        buildings: {
          ...state.buildings,
          [uid]: { ...existing, rotation: nextRot },
        },
      });
      broadcastActionIfConnected(get(), { kind: 'rotate', uid, delta });
      void get().saveGame(true);
      return true;
    },

    upgradeBuilding: (uid) => {
      const state = get();
      const existing = state.buildings[uid];
      if (!existing) return false;
      const def = BUILDING_MAP[existing.defId];
      if (!def || def.isRoad) return false;

      const maxLevel = def.canEvolve === false ? 1 : (def.maxLevel ?? 5);
      if (def.canEvolve === false || maxLevel <= 1) {
        state.pushNotification(
          'info',
          'Evolução não disponível',
          `${def.name} já nasce em seu porte definitivo (${getBuildingFootprint(def).w}×${getBuildingFootprint(def).h}).`
        );
        return false;
      }
      if (existing.level >= maxLevel) {
        state.pushNotification('info', 'Nível máximo atingido', `${def.name} já está no Nível ${maxLevel}.`);
        return false;
      }

      if (existing.upgradeStartedAt && existing.upgradeDurationMs) {
        state.pushNotification(
          'info',
          'Evolução em andamento',
          `${def.name} já está evoluindo para o Nível ${existing.upgradeTargetLevel}.`
        );
        return false;
      }

      // Validação progressiva de necessidades urbanas para evolução (Seção 10 — somente quando ativado!)
      if (state.urbanNeedsEnabled) {
        const rep = state.infraSim.reports[uid];
        if (rep?.evolutionCheck && !rep.evolutionCheck.canEvolve) {
          playSound('error');
          state.pushNotification(
            'warning',
            `Requisitos pendentes para Nível ${rep.evolutionCheck.nextLevel}`,
            `Falta atender: ${rep.evolutionCheck.missingLabels.join(', ')}.`
          );
          return false;
        }
      }

      const upgradeCost = getBuildingUpgradePrice(def, existing.level);
      const reqLvl = getBuildingRequiredLevel(def);
      if (!state.sandboxMode && state.cityLevel < reqLvl) {
        playSound('error');
        state.pushNotification(
          'warning',
          `Nível ${reqLvl} necessário`,
          `Alcance o Nível ${reqLvl} para evoluir ${def.name}.`
        );
        return false;
      }
      if (!state.sandboxMode && state.economy.money < upgradeCost) {
        playSound('error');
        state.pushNotification(
          'warning',
          'Saldo insuficiente',
          `Necessário ${formatUrbanCredits(upgradeCost)} para evoluir ${def.name}.`
        );
        return false;
      }

      const durationMs = getUpgradeDurationMs(def, existing.level);
      const targetLevel = existing.level + 1;
      const now = Date.now();
      const paidCost = state.sandboxMode ? 0 : upgradeCost;

      const nextBuildings = {
        ...state.buildings,
        [uid]: {
          ...existing,
          upgradeStartedAt: now,
          upgradeDurationMs: durationMs,
          upgradeTargetLevel: targetLevel,
          workElapsedMs: 0,
          workMode: 'upgrade' as const,
        },
      };

      const nextMoney = state.economy.money - paidCost;
      const econ = runEconomyTick(
        nextMoney,
        state.tiles,
        nextBuildings,
        state.districts,
        false,
        state.taxRates
      );

      const propKey = `prop_${uid}`;
      const existingAsset = state.propertyAssets[propKey];
      const nextAssets = { ...state.propertyAssets };
      if (existingAsset) {
        nextAssets[propKey] = {
          ...existingAsset,
          upgradesInvested: existingAsset.upgradesInvested + paidCost,
          estimatedValue: existingAsset.estimatedValue + upgradeCost,
        };
      }

      const nextHistory: FinancialTransaction[] =
        paidCost > 0
          ? [
              ...state.financialHistory.slice(-249),
              {
                id: nextUid('tx'),
                virtualDay: state.day,
                timestamp: new Date().toISOString(),
                amount: -paidCost,
                balanceAfter: nextMoney,
                description: `Evolução: ${def.name} (Nív. ${existing.level} → ${targetLevel})`,
                category: 'upgrade',
                refId: uid,
              },
            ]
          : state.financialHistory;

      set({
        buildings: econ.updatedBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
        propertyAssets: nextAssets,
        financialHistory: nextHistory,
      });

      broadcastActionIfConnected(get(), {
        kind: 'upgrade',
        uid,
        startedAt: now,
        durationMs,
        targetLevel,
      });

      const mins = Math.floor(durationMs / 60000);
      const secs = Math.floor((durationMs % 60000) / 1000);
      const timeStr = secs > 0 ? `${mins}m ${secs}s` : `${mins} min`;

      get().pushNotification(
        'success',
        `Evolução iniciada: ${def.name}`,
        `Nível ${existing.level} → Nível ${targetLevel} (${timeStr})${
          paidCost > 0 ? ` • -${formatUrbanCredits(paidCost)}` : ''
        }.`
      );
      void get().saveGame(true);
      return true;
    },

    cancelBuildingWork: (uid) => {
      const state = get();
      const b = state.buildings[uid];
      if (!b || !b.upgradeDurationMs) return false;
      const def = BUILDING_MAP[b.defId];
      if (!def) return false;
      const mode: 'new' | 'upgrade' = b.workMode === 'new' ? 'new' : 'upgrade';
      const propKey = `prop_${uid}`;
      const asset = state.propertyAssets[propKey];

      if (mode === 'new') {
        const refund = !state.sandboxMode && asset && !asset.wasFreeInSandbox ? asset.originalPrice : 0;
        const nextTiles = state.tiles.map((t) =>
          t.buildingUid === uid ? { ...t, buildingUid: null } : t
        );
        const nextBuildings = { ...state.buildings };
        delete nextBuildings[uid];
        const nextAssets = { ...state.propertyAssets };
        delete nextAssets[propKey];
        const nextMoney = state.economy.money + refund;
        const econ = runEconomyTick(
          nextMoney,
          nextTiles,
          nextBuildings,
          state.districts,
          false,
          state.taxRates
        );
        const nextHistory: FinancialTransaction[] =
          refund > 0
            ? [
                ...state.financialHistory.slice(-249),
                {
                  id: nextUid('tx'),
                  virtualDay: state.day,
                  timestamp: new Date().toISOString(),
                  amount: refund,
                  balanceAfter: nextMoney,
                  description: `Cancelamento de obra: ${def.name}`,
                  category: 'work_cancel',
                  refId: uid,
                },
              ]
            : state.financialHistory;
        playSound('demolish');
        set({
          tiles: nextTiles,
          buildings: econ.updatedBuildings,
          districts: econ.updatedDistricts,
          economy: econ.snapshot,
          propertyAssets: nextAssets,
          financialHistory: nextHistory,
          selectedTile: null,
        });
        get().recomputeInfra();
        get().pushNotification(
          'info',
          `Obra cancelada: ${def.name}`,
          refund > 0
            ? `Valor estornado: +${formatUrbanCredits(refund)}.`
            : 'Construção removida sem custos.'
        );
        void get().saveGame(true);
        return true;
      }

      // Cancelar evolução em andamento -> estorna o custo da evolução paga
      const upgPrice = getBuildingUpgradePrice(def, b.level);
      const refund =
        !state.sandboxMode && asset && !asset.wasFreeInSandbox
          ? Math.min(upgPrice, asset.upgradesInvested)
          : 0;
      const nextBuildings: Record<string, PlacedBuilding> = {
        ...state.buildings,
        [uid]: {
          ...b,
          upgradeStartedAt: null,
          upgradeDurationMs: null,
          upgradeTargetLevel: null,
          workElapsedMs: null,
          workMode: null,
        },
      };
      const nextAssets = { ...state.propertyAssets };
      if (asset) {
        nextAssets[propKey] = {
          ...asset,
          upgradesInvested: Math.max(0, asset.upgradesInvested - refund),
          estimatedValue: Math.max(asset.originalPrice, asset.estimatedValue - upgPrice),
        };
      }
      const nextMoney = state.economy.money + refund;
      const nextHistory: FinancialTransaction[] =
        refund > 0
          ? [
              ...state.financialHistory.slice(-249),
              {
                id: nextUid('tx'),
                virtualDay: state.day,
                timestamp: new Date().toISOString(),
                amount: refund,
                balanceAfter: nextMoney,
                description: `Cancelamento de evolução: ${def.name}`,
                category: 'work_cancel',
                refId: uid,
              },
            ]
          : state.financialHistory;
      playSound('click');
      set({
        buildings: nextBuildings,
        economy: { ...state.economy, money: nextMoney },
        propertyAssets: nextAssets,
        financialHistory: nextHistory,
      });
      get().pushNotification(
        'info',
        `Evolução cancelada: ${def.name}`,
        refund > 0 ? `Reembolso integral da evolução: +${formatUrbanCredits(refund)}.` : 'Obra interrompida.'
      );
      void get().saveGame(true);
      return true;
    },

    tickUpgrades: () => {
      const state = get();
      if (state.speed === 0) return;
      const now = Date.now();
      let changed = false;
      const nextBuildings = { ...state.buildings };
      const completedItems: Array<{
        uid: string;
        defId: string;
        x: number;
        y: number;
        name: string;
        level: number;
        mode: 'new' | 'upgrade';
      }> = [];
      const deltaMs = state.speed * 1000;

      for (const [uid, b] of Object.entries(state.buildings)) {
        if (b.upgradeDurationMs && b.upgradeDurationMs > 0 && (b.workElapsedMs != null || b.upgradeStartedAt != null)) {
          const prevElapsed =
            typeof b.workElapsedMs === 'number' && Number.isFinite(b.workElapsedMs)
              ? b.workElapsedMs
              : Math.max(0, now - (b.upgradeStartedAt ?? now));
          const nextElapsed = prevElapsed + deltaMs;
          const mode: 'new' | 'upgrade' = b.workMode === 'new' ? 'new' : 'upgrade';
          const targetLevel = b.upgradeTargetLevel ?? (mode === 'new' ? 1 : b.level + 1);

          if (nextElapsed >= b.upgradeDurationMs) {
            changed = true;
            const def = BUILDING_MAP[b.defId];
            const unlockedResidents =
              mode === 'new' &&
              !state.populationSimEnabled &&
              def &&
              (def.category === 'residential' || def.category === 'megastructures') &&
              def.populationCap > 0
                ? Math.max(b.residents, Math.round(def.populationCap * 0.5))
                : b.residents;
            nextBuildings[uid] = {
              ...b,
              level: targetLevel,
              residents: unlockedResidents,
              upgradeStartedAt: null,
              upgradeDurationMs: null,
              upgradeTargetLevel: null,
              workElapsedMs: null,
              workMode: null,
            };
            if (def) {
              completedItems.push({
                uid,
                defId: b.defId,
                x: b.x,
                y: b.y,
                name: def.name,
                level: targetLevel,
                mode,
              });
            }
          } else {
            changed = true;
            nextBuildings[uid] = {
              ...b,
              workElapsedMs: nextElapsed,
              upgradeStartedAt: now - nextElapsed,
            };
          }
        }
      }

      if (changed) {
        if (completedItems.length > 0) {
          const nextAssets = { ...state.propertyAssets };
          for (const item of completedItems) {
            const propKey = `prop_${item.uid}`;
            if (nextAssets[propKey]) {
              nextAssets[propKey] = {
                ...nextAssets[propKey],
                currentLevel: item.level,
              };
            }
          }
          const econ = runEconomyTick(
            state.economy.money,
            state.tiles,
            nextBuildings,
            state.districts,
            false,
            state.taxRates
          );
          set({
            buildings: econ.updatedBuildings,
            districts: econ.updatedDistricts,
            economy: econ.snapshot,
            propertyAssets: nextAssets,
          });
          for (const item of completedItems) {
            const def = BUILDING_MAP[item.defId];
            if (item.mode === 'new') {
              get().pushNotification(
                'success',
                `Obra concluída: ${item.name}!`,
                `Construção finalizada e liberada para a cidade.`
              );
              if (def && !get().sandboxMode) {
                const asset = get().propertyAssets[`prop_${item.uid}`];
                if (!asset?.wasFreeInSandbox) {
                  const spec = getBuildingEconomySpec(def);
                  if (spec.xpOnComplete > 0) {
                    get().grantCityXp(
                      spec.xpOnComplete,
                      `${item.name} concluída`,
                      `${item.x},${item.y}:${item.defId}`
                    );
                  }
                }
              }
            } else {
              get().pushNotification(
                'success',
                `${item.name} evoluiu para o Nível ${item.level}!`,
                `Nova aparência arquitetônica desbloqueada.`
              );
              if (def && !get().sandboxMode) {
                const asset = get().propertyAssets[`prop_${item.uid}`];
                if (!asset?.wasFreeInSandbox) {
                  const spec = getBuildingEconomySpec(def);
                  if (spec.xpOnUpgrade > 0) {
                    get().grantCityXp(spec.xpOnUpgrade, `Evolução de ${item.name} (Nv.${item.level})`);
                  }
                }
              }
            }
          }
          playSound('upgrade');
          get().recomputeInfra();
          void get().saveGame(true);
        } else {
          set({ buildings: nextBuildings });
        }
      }
      get().tickRealTimeDisasters();
    },

    setTerrainBrush: (brush) => {
      playSound('click');
      set({ terrainBrush: brush });
    },

    setTerrainBrushSize: (size) => {
      playSound('click');
      set({ terrainBrushSize: size });
    },

    setWeather: (weather) => {
      playSound('click');
      set({ weather });
      get().recomputeInfra();
    },

    setTimeOfDayMinutes: (minutes) => {
      const safe = ((Math.floor(minutes) % 1440) + 1440) % 1440;
      const isNight = safe >= 19 * 60 + 30 || safe < 5 * 60 + 30;
      playSound('click');
      set({ timeOfDayMinutes: safe, isNightMode: isNight });
    },

    renameDistrict: (districtId, name) => {
      const clean = name.trim().slice(0, 26);
      if (!clean) return;
      const state = get();
      const target = state.districts[districtId];
      if (!target) return;
      set({
        districts: {
          ...state.districts,
          [districtId]: { ...target, name: clean },
        },
      });
      playSound('click');
      void get().saveGame(true);
    },

    pickBuildingAt: (x, y) => {
      const state = get();
      if (x < 0 || y < 0 || x >= state.mapSize || y >= state.mapSize) return false;
      const tile = state.tiles[getTileIndex(x, y, state.mapSize)];
      if (!tile?.buildingUid) return false;
      const b = state.buildings[tile.buildingUid];
      const def = b ? BUILDING_MAP[b.defId] : null;
      if (!b || !def) return false;
      playSound('click');
      set({
        toolMode: 'build',
        selectedBuildId: def.id,
        activeCategory: def.category,
        activeResidentialSubcategory: def.residentialSubcategory ?? state.activeResidentialSubcategory,
        activeLeisureSubcategory: def.leisureSubcategory ?? state.activeLeisureSubcategory,
        activeInfraSubcategory: def.infraSubcategory ?? state.activeInfraSubcategory,
        showBuildMenu: true,
        selectedTile: null,
        movingBuildingUid: null,
      });
      get().pushNotification('info', 'Modelo copiado', `"${def.name}" selecionado para construir.`);
      return true;
    },

    clearTreeAt: (x, y) => {
      const state = get();
      const radius = state.terrainBrushSize === 5 ? 2 : state.terrainBrushSize === 3 ? 1 : 0;
      let changed = false;
      const nextTiles = state.tiles.slice();
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const tx = x + dx;
          const ty = y + dy;
          if (tx < 0 || ty < 0 || tx >= state.mapSize || ty >= state.mapSize) continue;
          if ((!state.sandboxMode || usesLandParcels(state.mapSize)) && !isTileInUnlockedSector(tx, ty, state.mapSize, state.unlockedSectorIds)) {
            continue;
          }
          const idx = getTileIndex(tx, ty, state.mapSize);
          const tile = nextTiles[idx];
          if (!tile || tile.buildingUid) continue;
          const hadTree = tile.hasNaturalTree;
          const canLevel = tile.terrain !== 'water' && tile.elevationNoise !== 0.5;
          if (!hadTree && !canLevel) continue;
          nextTiles[idx] = { ...tile, hasNaturalTree: false, elevationNoise: 0.5 };
          changed = true;
        }
      }
      if (!changed) return false;
      set({
        tiles: nextTiles,
        terrainVersion: state.terrainVersion + 1,
        undoStack: [
          ...state.undoStack.slice(-29),
          { tiles: state.tiles, buildings: state.buildings },
        ],
        redoStack: [],
      });
      playSound('terrain');
      return true;
    },

    plantTreeAt: (x, y) => {
      const state = get();
      const radius = state.terrainBrushSize === 5 ? 2 : state.terrainBrushSize === 3 ? 1 : 0;
      let changed = false;
      const nextTiles = state.tiles.slice();
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const tx = x + dx;
          const ty = y + dy;
          if (tx < 0 || ty < 0 || tx >= state.mapSize || ty >= state.mapSize) continue;
          if (usesLandParcels(state.mapSize) && !isTileInUnlockedSector(tx, ty, state.mapSize, state.unlockedSectorIds)) continue;
          const idx = getTileIndex(tx, ty, state.mapSize);
          const tile = nextTiles[idx];
          if (!tile || tile.terrain === 'water' || tile.buildingUid || tile.hasNaturalTree) continue;
          const species = (tx * 7 + ty * 13 + state.tick) % 4;
          nextTiles[idx] = {
            ...tile,
            hasNaturalTree: true,
            treeSeed: ((tx * 29 + ty * 43 + Date.now()) % 100) / 100,
            treeSpecies: species,
          };
          changed = true;
        }
      }
      if (!changed) return false;
      set({
        tiles: nextTiles,
        undoStack: [
          ...state.undoStack.slice(-29),
          { tiles: state.tiles, buildings: state.buildings },
        ],
        redoStack: [],
      });
      playSound('terrain');
      void get().saveGame(true);
      return true;
    },

    editTerrainAt: (x, y) => {
      const state = get();
      const radius = state.terrainBrushSize === 5 ? 2 : state.terrainBrushSize === 3 ? 1 : 0;
      const brush = state.terrainBrush;
      let changed = false;
      const nextTiles = state.tiles.slice();
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const tx = x + dx;
          const ty = y + dy;
          if (tx < 0 || ty < 0 || tx >= state.mapSize || ty >= state.mapSize) continue;
          if ((!state.sandboxMode || usesLandParcels(state.mapSize)) && !isTileInUnlockedSector(tx, ty, state.mapSize, state.unlockedSectorIds)) {
            continue;
          }
          const idx = getTileIndex(tx, ty, state.mapSize);
          const tile = nextTiles[idx];
          if (!tile || tile.buildingUid) continue;
          if (tile.terrain === brush && !tile.hasNaturalTree) continue;
          nextTiles[idx] = {
            ...tile,
            terrain: brush,
            hasNaturalTree: brush === 'water' ? false : tile.hasNaturalTree,
            elevationNoise:
              brush === 'fertile' ? 0.34 : brush === 'sand' ? 0.5 : brush === 'water' ? 0.12 : 0.52,
          };
          changed = true;
        }
      }
      if (!changed) return false;
      set({
        tiles: nextTiles,
        undoStack: [
          ...state.undoStack.slice(-29),
          { tiles: state.tiles, buildings: state.buildings },
        ],
        redoStack: [],
      });
      playSound('terrain');
      void get().saveGame(true);
      return true;
    },

    demolishAt: (x, y) => {
      const state = get();
      if (x < 0 || y < 0 || x >= state.mapSize || y >= state.mapSize) return false;
      const idx = getTileIndex(x, y, state.mapSize);
      const tile = state.tiles[idx];
      if (!tile) return false;

      const rubbleMatch = state.activeDisasters.find(
        (d) =>
          (d.isRubble || d.kind === 'meteor') &&
          ((d.x === x && d.y === y) || d.affectedCoords?.some((c) => c.x === x && c.y === y))
      );
      if (rubbleMatch) {
        get().resolveCityDisaster(rubbleMatch.id);
        return true;
      }

      if (!tile.buildingUid && tile.hasNaturalTree) {
        const nextTiles = state.tiles.slice();
        nextTiles[idx] = { ...tile, hasNaturalTree: false };
        set({ tiles: nextTiles });
        broadcastActionIfConnected(get(), { kind: 'demolish', x, y });
        return true;
      }

      if (!tile.buildingUid) return false;

      const targetUid = tile.buildingUid;
      const existing = state.buildings[targetUid];
      const def = existing ? BUILDING_MAP[existing.defId] : null;
      const propKey = `prop_${targetUid}`;
      const asset = state.propertyAssets[propKey];
      // Demolição devolve 25% do valor efetivamente investido; construções gratuitas nunca geram reembolso!
      const totalInvested =
        asset && !asset.wasFreeInSandbox ? asset.originalPrice + asset.upgradesInvested : 0;
      const refund =
        !state.sandboxMode && totalInvested > 0
          ? Math.round(totalInvested * DEMOLISH_REFUND_RATE)
          : 0;

      const nextTiles = state.tiles.map((t) =>
        t.buildingUid === targetUid ? { ...t, buildingUid: null } : t
      );

      const nextBuildings = { ...state.buildings };
      delete nextBuildings[targetUid];
      const nextAssets = { ...state.propertyAssets };
      delete nextAssets[propKey];

      // Proteção anti-exploração: registra coordenada+modelo demolido para bloquear farm de XP por demolição/reconstrução
      const nextAntiExploit = { ...state.demolishAntiExploitMap };
      if (existing && def && !def.isRoad) {
        nextAntiExploit[`${existing.x},${existing.y}:${existing.defId}`] = Date.now();
      }

      const nextMoney = state.economy.money + refund;
      const econ = runEconomyTick(
        nextMoney,
        nextTiles,
        nextBuildings,
        state.districts,
        false,
        state.taxRates
      );
      const nextHistory: FinancialTransaction[] =
        refund > 0 && def
          ? [
              ...state.financialHistory.slice(-249),
              {
                id: nextUid('tx'),
                virtualDay: state.day,
                timestamp: new Date().toISOString(),
                amount: refund,
                balanceAfter: nextMoney,
                description: `Demolição e reembolso (25%): ${def.name}`,
                category: 'demolish_refund',
                refId: targetUid,
              },
            ]
          : state.financialHistory;

      const wasSelected =
        state.selectedTile &&
        state.tiles[getTileIndex(state.selectedTile.x, state.selectedTile.y, state.mapSize)]
          ?.buildingUid === targetUid;

      set({
        tiles: nextTiles,
        buildings: econ.updatedBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
        propertyAssets: nextAssets,
        financialHistory: nextHistory,
        demolishAntiExploitMap: nextAntiExploit,
        undoStack: [
          ...state.undoStack.slice(-29),
          { tiles: state.tiles, buildings: state.buildings },
        ],
        redoStack: [],
        selectedTile: wasSelected ? null : state.selectedTile,
      });

      broadcastActionIfConnected(get(), { kind: 'demolish', x, y });

      if (def && !def.isRoad) {
        get().pushNotification(
          'info',
          `${def.name} demolida`,
          refund > 0
            ? `Reembolso de 25% recebido: +${formatUrbanCredits(refund)}.`
            : `Terreno (${x}, ${y}) liberado.`
        );
      }

      playSound('demolish');
      get().recomputeInfra();
      return true;
    },

    // --- MULTIPLAYER COOPERATIVO ---
    setLocalProfile: (name, color) => {
      const cleanName = name.trim().slice(0, 20) || 'Prefeito';
      try {
        localStorage.setItem('dd_player_name', cleanName);
        localStorage.setItem('dd_player_color', color);
      } catch {
        // noop
      }
      set({ localPlayerName: cleanName, localPlayerColor: color });
      const s = get();
      if (mpClient && mpClient.isConnected() && s.roomCode) {
        mpClient.send({
          roomCode: s.roomCode,
          senderId: s.localPlayerId,
          type: 'presence',
          peer: getLocalPeerSnapshot(null),
        });
      }
    },

    setMultiplayerConfig: (transport, wsUrl) =>
      set({ multiplayerTransport: transport, multiplayerWsUrl: wsUrl, multiplayerError: null }),

    createMultiplayerRoom: (customCode) => {
      const state = get();
      const code = (customCode?.trim() || generateRoomCode()).toUpperCase();
      const client = ensureMpClient();
      set({
        roomCode: code,
        isRoomHost: true,
        remotePeers: {},
        roomChat: [],
        chatUnreadCount: 0,
        multiplayerError: null,
      });
      client.connect(state.multiplayerTransport, code, state.multiplayerWsUrl, {
        id: state.localPlayerId,
        name: state.localPlayerName,
        color: state.localPlayerColor,
        isHost: true,
        cursor: null,
      });
      startHeartbeat();
      pushSystemChat(
        `Sala ${code} criada! Compartilhe este código com amigos para construírem juntos.`
      );
      get().pushNotification(
        'success',
        `Sala ${code} aberta!`,
        state.multiplayerTransport === 'local'
          ? 'Abra outra aba do navegador e entre com o mesmo código para testar em tempo real.'
          : `Conectado ao servidor ${state.multiplayerWsUrl}. Compartilhe o código ${code}.`
      );
    },

    joinMultiplayerRoom: (rawCode) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) {
        set({ multiplayerError: 'Digite o código da sala (ex: BRAS-4821).' });
        return;
      }
      const state = get();
      const client = ensureMpClient();
      set({
        roomCode: code,
        isRoomHost: false,
        remotePeers: {},
        roomChat: [],
        chatUnreadCount: 0,
        multiplayerError: null,
      });
      client.connect(state.multiplayerTransport, code, state.multiplayerWsUrl, {
        id: state.localPlayerId,
        name: state.localPlayerName,
        color: state.localPlayerColor,
        isHost: false,
        cursor: null,
      });
      startHeartbeat();
      pushSystemChat(`Conectado à sala ${code}. Aguardando sincronização do mapa...`);
      // Solicitar sincronização do mapa do anfitrião logo após conectar
      window.setTimeout(() => {
        const s = get();
        if (mpClient && mpClient.isConnected() && s.roomCode === code) {
          mpClient.send({
            roomCode: code,
            senderId: s.localPlayerId,
            type: 'request_sync',
            peer: getLocalPeerSnapshot(null),
          });
        }
      }, 350);
    },

    leaveMultiplayerRoom: () => {
      const state = get();
      if (mpHeartbeatTimer !== null) {
        window.clearInterval(mpHeartbeatTimer);
        mpHeartbeatTimer = null;
      }
      if (mpClient) {
        mpClient.disconnect(true, getLocalPeerSnapshot(null));
      }
      set({
        multiplayerStatus: 'offline',
        roomCode: null,
        isRoomHost: false,
        remotePeers: {},
        roomChat: [],
        chatUnreadCount: 0,
        multiplayerError: null,
      });
      if (state.roomCode) {
        get().pushNotification('info', 'Sala encerrada', `Você saiu da sala ${state.roomCode}.`);
      }
    },

    sendChatMessage: (text) => {
      const clean = text.trim().slice(0, 220);
      if (!clean) return;
      const s = get();
      if (!mpClient || !mpClient.isConnected() || !s.roomCode) return;

      const msg: RoomChatMessage = {
        id: nextUid('msg'),
        senderId: s.localPlayerId,
        senderName: s.localPlayerName,
        senderColor: s.localPlayerColor,
        text: clean,
        timestamp: Date.now(),
      };
      set((curr) => ({
        roomChat: [...curr.roomChat.slice(-49), msg],
      }));
      mpClient.send({
        roomCode: s.roomCode,
        senderId: s.localPlayerId,
        type: 'chat',
        chat: msg,
      });
    },

    clearChatUnread: () => set({ chatUnreadCount: 0 }),

    broadcastCursor: (x, y) => {
      const now = Date.now();
      if (now - lastCursorBroadcastAt < 90) return;
      const s = get();
      if (!mpClient || !mpClient.isConnected() || !s.roomCode) return;
      lastCursorBroadcastAt = now;
      mpClient.send({
        roomCode: s.roomCode,
        senderId: s.localPlayerId,
        type: 'presence',
        peer: getLocalPeerSnapshot(x !== null && y !== null ? { x, y } : null),
      });
    },

    requestFullRoomSync: () => {
      const s = get();
      if (!mpClient || !mpClient.isConnected() || !s.roomCode) return;
      if (s.isRoomHost) {
        mpClient.send({
          roomCode: s.roomCode,
          senderId: s.localPlayerId,
          type: 'full_sync',
          peer: getLocalPeerSnapshot(null),
          syncPayload: {
            save: buildSavePayload(s),
            isNightMode: s.isNightMode,
          },
        });
        pushSystemChat('Você enviou o mapa completo para todos os jogadores da sala.');
      } else {
        mpClient.send({
          roomCode: s.roomCode,
          senderId: s.localPlayerId,
          type: 'request_sync',
          peer: getLocalPeerSnapshot(null),
        });
        pushSystemChat('Sincronização solicitada ao anfitrião...');
      }
    },

    advanceSimulation: () => {
      const state = get();
      if (state.speed === 0) return;

      const nextTick = state.tick + 1;
      const nextMinutesRaw = state.timeOfDayMinutes + 3;
      const dayIncrement = Math.floor(nextMinutesRaw / 1440);
      const nextMinutes = nextMinutesRaw % 1440;
      const nextDay = state.day + dayIncrement;

      // Simulação numérica progressiva de ocupação populacional (Parte 02 ou necessidades urbanas)
      let buildingsForTick = state.buildings;
      const prevPop = state.popSim.totalPopulation;
      let newlyFilledHomes: string[] = [];

      if (state.populationSimEnabled) {
        const occ = stepPopulationOccupancy(state.buildings, state.infraSim, state.popSim, state.cityMode === 'free', nextTick);
        if (occ.changed) buildingsForTick = occ.nextBuildings;
        newlyFilledHomes = occ.newlyFilledHomes;
      } else if (state.urbanNeedsEnabled) {
        let occChanged = false;
        const nextB: Record<string, PlacedBuilding> = { ...state.buildings };
        for (const [uid, b] of Object.entries(state.buildings)) {
          const rep = state.infraSim.reports[uid];
          if (!rep || rep.maxPopulation <= 0) continue;
          const target = rep.targetPopulation;
          const cur = b.residents ?? 0;
          if (cur !== target) {
            const diff = target - cur;
            const step =
              diff > 0
                ? Math.max(1, Math.ceil(diff * 0.35))
                : -Math.max(1, Math.ceil(Math.abs(diff) * 0.35));
            const nextRes = Math.max(0, Math.min(rep.maxPopulation, cur + step));
            if (nextRes !== cur) {
              nextB[uid] = { ...b, residents: nextRes };
              occChanged = true;
            }
          }
        }
        if (occChanged) buildingsForTick = nextB;
      }

      // Parte 01/02: não aplicar impostos, salários ou receitas recorrentes nesta etapa
      const econ = runEconomyTick(
        state.economy.money,
        state.tiles,
        buildingsForTick,
        state.districts,
        false,
        state.taxRates
      );

      // Reavalia infraestrutura + contratação automática + eficiência + satisfação em intervalo controlado
      let nextInfraSim = state.infraSim;
      let nextPopSim = state.popSim;
      let finalBuildings = econ.updatedBuildings;

      if (state.populationSimEnabled) {
        nextInfraSim = evaluateCityInfrastructure(
          state.tiles,
          buildingsForTick,
          state.utilityNetworks,
          state.mapSize,
          state.urbanNeedsEnabled,
          state.weather,
          state.busLines,
          true
        );
        const popEval = evaluateCityPopulation(
          buildingsForTick,
          nextInfraSim,
          true,
          prevPop,
          undefined,
          true
        );
        nextPopSim = popEval.simulation;
        const mergedB: Record<string, PlacedBuilding> = { ...buildingsForTick };
        let wChanged = false;
        for (const [uid, wCount] of Object.entries(popEval.updatedWorkersByUid)) {
          if (mergedB[uid] && (mergedB[uid].workers ?? 0) !== wCount) {
            mergedB[uid] = { ...mergedB[uid], workers: wCount };
            wChanged = true;
          }
        }
        finalBuildings = mergedB;
        if (wChanged) {
          nextInfraSim = evaluateCityInfrastructure(
            state.tiles,
            finalBuildings,
            state.utilityNetworks,
            state.mapSize,
            state.urbanNeedsEnabled,
            state.weather,
            state.busLines,
            true
          );
          nextPopSim = evaluateCityPopulation(finalBuildings, nextInfraSim, true, prevPop, undefined, false).simulation;
        }
        econ.snapshot.population = nextPopSim.totalPopulation;
        econ.snapshot.populationCap = nextPopSim.totalResidentialCapacity;
        econ.snapshot.jobs = nextPopSim.totalJobSlots;
        econ.snapshot.unemployed = nextPopSim.unemployedWorkers;
        econ.snapshot.happiness = nextPopSim.satisfactionPct;
      } else if (state.urbanNeedsEnabled) {
        let realPop = 0;
        let realCap = 0;
        for (const [uid, b] of Object.entries(buildingsForTick)) {
          const rep = state.infraSim.reports[uid];
          if (rep && rep.maxPopulation > 0) {
            realPop += b.residents ?? 0;
            realCap += rep.maxPopulation;
          }
        }
        econ.snapshot.population = realPop;
        econ.snapshot.populationCap = realCap;
      }

      // Notificações agrupadas e anti-spam de População & Empregos (Seção 17)
      const nextPopNotifs = { ...state.lastPopNotifTicks };
      const maybePopNotif = (
        key: string,
        cooldown: number,
        type: GameNotification['type'],
        title: string,
        msg: string
      ) => {
        const lastT = nextPopNotifs[key] ?? -999;
        if (nextTick - lastT >= cooldown) {
          nextPopNotifs[key] = nextTick;
          get().pushNotification(type, title, msg);
        }
      };

      if (state.populationSimEnabled) {
        if (prevPop === 0 && nextPopSim.totalPopulation > 0) {
          maybePopNotif(
            'first_residents',
            999999,
            'success',
            'Primeiros moradores chegaram!',
            `${nextPopSim.totalPopulation} habitante(s) já estão vivendo em ${state.cityName}.`
          );
        }
        if (newlyFilledHomes.length > 0) {
          maybePopNotif(
            'home_full',
            24,
            'info',
            'Residência totalmente ocupada',
            newlyFilledHomes.length === 1
              ? `${newlyFilledHomes[0]} atingiu 100% de ocupação.`
              : `${newlyFilledHomes.length} residências atingiram 100% de ocupação.`
          );
        }
        if (nextPopSim.utilitiesMissingWorkers > 0) {
          maybePopNotif(
            'utility_staff',
            28,
            'warning',
            'Falta de trabalhadores na infraestrutura',
            `${nextPopSim.utilitiesMissingWorkers} instalação(ões) de energia, água, esgoto ou lixo precisa(m) de funcionários.`
          );
        } else if (nextPopSim.buildingsMissingWorkers > 0 && nextPopSim.totalPopulation > 0) {
          maybePopNotif(
            'company_staff',
            30,
            'info',
            'Empresas aguardando funcionários',
            `${nextPopSim.buildingsMissingWorkers} local(is) com vagas abertas (${nextPopSim.openJobVacancies} vagas disponíveis).`
          );
        }
        if (nextPopSim.workablePopulation >= 10 && nextPopSim.unemploymentRatePct >= 30) {
          maybePopNotif(
            'high_unemployment',
            32,
            'warning',
            'Desemprego elevado / Falta de vagas',
            `Taxa de desemprego em ${nextPopSim.unemploymentRatePct}% (${nextPopSim.unemployedWorkers} trabalhadores disponíveis). Construa comércios ou empresas.`
          );
        }
        if (nextPopSim.totalPopulation >= 10 && nextPopSim.satisfactionPct < 45) {
          maybePopNotif(
            'low_satisfaction',
            30,
            'warning',
            'População insatisfeita',
            `Satisfação atual em ${nextPopSim.satisfactionPct}%. Melhore infraestrutura, serviços públicos, lazer ou empregos.`
          );
        }
      }

      // Alertas inteligentes (apenas no Modo Prefeitura, com cooldown para nunca spammar)
      const nextLastAlertTicks = { ...state.lastAlertTicks };
      if (!state.sandboxMode) {
        for (const alert of econ.alerts) {
          const prevTick = nextLastAlertTicks[alert.key] ?? -999;
          if (nextTick - prevTick >= 22) {
            nextLastAlertTicks[alert.key] = nextTick;
            get().pushNotification(alert.type, alert.title, alert.message);
          }
        }
      }

      // Comemorar subida de porte da cidade (Vilarejo → Povoado → Cidade → Metrópole)
      const tierChanged = econ.snapshot.cityTier !== state.lastCityTier;
      if (tierChanged && econ.snapshot.population > 0) {
        get().pushNotification(
          'success',
          `Sua cidade agora é: ${econ.snapshot.cityTier}!`,
          `${state.cityName} atingiu ${econ.snapshot.population.toLocaleString('pt-BR')} moradores.`
        );
      }

      // Registro histórico diário para gráficos de evolução da cidade
      let nextHistory = state.cityHistory;
      const shouldRecordHistory =
        nextDay > state.day || (state.cityHistory.length < 3 && nextTick % 8 === 0);
      if (shouldRecordHistory) {
        const pt: CityHistoryPoint = {
          day: nextDay,
          population: econ.snapshot.population,
          powerProduced: state.infraSim.power.produced,
          powerConsumed: state.infraSim.power.consumed,
          waterProduced: state.infraSim.water.produced,
          waterConsumed: state.infraSim.water.consumed,
          sewageProduced: state.infraSim.sewage.produced,
          sewageConsumed: state.infraSim.sewage.consumed,
          avgPollution: state.infraSim.avgPollution,
          avgLandValue: state.infraSim.avgLandValue,
        };
        const last = state.cityHistory[state.cityHistory.length - 1];
        if (last && last.day === nextDay) {
          nextHistory = [...state.cityHistory.slice(0, -1), pt];
        } else {
          nextHistory = [...state.cityHistory, pt].slice(-48);
        }
      }

      // Um fechamento por 24 horas efetivamente simuladas, mesmo se o relógio visual for ajustado.
      let financialHistory = get().financialHistory;
      let nextLoanDebt = state.municipalLoanDebt;
      if (state.cityMode === 'survival' && nextTick % 480 === 0) {
        const operationalBuildings = Object.fromEntries(
          Object.entries(finalBuildings).filter(([, building]) => building.workMode !== 'new')
        );
        const municipal = runEconomyTick(
          econ.snapshot.money, state.tiles, operationalBuildings, state.districts, false, state.taxRates, nextPopSim.buildingReports
        ).snapshot;
        const amount = Math.max(-econ.snapshot.money, municipal.netPerTick);
        if (amount !== 0) {
          econ.snapshot.money += amount;
          financialHistory = [...financialHistory, {
            id: `municipal_${nextTick}`,
            virtualDay: nextDay,
            timestamp: new Date().toISOString(),
            amount,
            balanceAfter: econ.snapshot.money,
            description: 'Fechamento diário de impostos e manutenção',
            category: 'municipal_cycle' as const,
          }].slice(-250);
        }
        if (nextLoanDebt > 0 && econ.snapshot.money > 0) {
          const installment = Math.min(nextLoanDebt, Math.max(50, Math.round(nextLoanDebt * 0.08)), econ.snapshot.money);
          if (installment > 0) {
            econ.snapshot.money -= installment;
            nextLoanDebt -= installment;
            financialHistory = [...financialHistory, {
              id: `loan_auto_${nextTick}`,
              virtualDay: nextDay,
              timestamp: new Date().toISOString(),
              amount: -installment,
              balanceAfter: econ.snapshot.money,
              description: 'Parcela automática do empréstimo municipal',
              category: 'municipal_loan' as const,
            }].slice(-250);
          }
        }
      }

      // Bônus de Conjunto Modular: Palácio Celestial (3+ peças distintas no mapa)
      const palacioPieces = new Set(
        Object.values(finalBuildings)
          .map((b) => b.defId)
          .filter((id) => id.startsWith('mega_palacio_'))
      );
      if (palacioPieces.size >= 3) {
        econ.snapshot.happiness = Math.min(100, econ.snapshot.happiness + 8);
        econ.snapshot.incomePerTick += 250;
        econ.snapshot.netPerTick = econ.snapshot.incomePerTick - econ.snapshot.expensesPerTick;
      }

      // Bônus de Conjunto Modular: Resort Ilha Privada (3+ peças distintas no mapa)
      const resortPieces = new Set(
        Object.values(finalBuildings)
          .map((b) => b.defId)
          .filter((id) => id.startsWith('mega_resort_'))
      );
      if (resortPieces.size >= 3) {
        econ.snapshot.happiness = Math.min(100, econ.snapshot.happiness + 7);
        econ.snapshot.incomePerTick += 220;
        econ.snapshot.netPerTick = econ.snapshot.incomePerTick - econ.snapshot.expensesPerTick;
      }

      const policyMods = computeCityPolicyModifiers(state.activePolicyIds);
      if (policyMods.activeCount > 0) {
        const adjIncome = Math.round(econ.snapshot.incomePerTick * policyMods.taxMultiplier);
        const adjExpenses =
          Math.round(econ.snapshot.expensesPerTick * policyMods.maintenanceMultiplier) +
          policyMods.dailyCost;
        econ.snapshot.happiness = Math.max(
          0,
          Math.min(100, econ.snapshot.happiness + policyMods.happinessDelta)
        );
        econ.snapshot.incomePerTick = adjIncome;
        econ.snapshot.expensesPerTick = adjExpenses;
        econ.snapshot.netPerTick = adjIncome - adjExpenses;
      }

      const nextIsNight =
        state.dayNightMode === 'auto'
          ? nextMinutes >= 1140 || nextMinutes < 360
          : state.isNightMode;

      let nextActiveEvent = state.activeCityEvent;
      let nextLastEventDay = state.lastEventDay;
      const buildingCountNow = Object.keys(finalBuildings).length;
      if (
        !nextActiveEvent &&
        nextDay >= state.lastEventDay + 2 &&
        buildingCountNow >= 6 &&
        !state.showCityHallModal &&
        !state.showEconomyLedgerModal
      ) {
        nextActiveEvent = CITY_EVENTS[(nextDay + buildingCountNow) % CITY_EVENTS.length];
        nextLastEventDay = nextDay;
      }

      // Expira desastres climáticos temporários (tempestade/vendaval) e gera notícia diária
      let nextDisasters = state.activeDisasters.filter(
        (d) => !d.expiresAtTick || nextTick < d.expiresAtTick
      );
      let nextNewsFeed = state.newsFeed;
      const nonRoadCountNow = Object.values(finalBuildings).filter((b) => !BUILDING_MAP[b.defId]?.isRoad).length;
      const deptImpact = computeDepartmentImpact(state.departmentBudgets, nonRoadCountNow);
      if (!state.sandboxMode && deptImpact.dailyBudgetDelta !== 0) {
        econ.snapshot.money = Math.max(0, econ.snapshot.money - deptImpact.dailyBudgetDelta);
        econ.snapshot.netPerTick -= deptImpact.dailyBudgetDelta;
      }
      if (deptImpact.happinessDelta !== 0) {
        econ.snapshot.happiness = Math.max(0, Math.min(100, econ.snapshot.happiness + deptImpact.happinessDelta));
      }
      const decreeSummary = computeDecreeSummary(loadActiveDecrees(state.cityName));
      if (decreeSummary.count > 0) {
        if (decreeSummary.totalHappinessDelta !== 0) {
          econ.snapshot.happiness = Math.max(0, Math.min(100, econ.snapshot.happiness + decreeSummary.totalHappinessDelta));
        }
        if (!state.sandboxMode) {
          const decreeTaxBonus = Math.round(econ.snapshot.incomePerTick * (decreeSummary.totalTaxBonusPct / 100));
          const decreeNetDelta = decreeTaxBonus - decreeSummary.totalDailyCost;
          econ.snapshot.incomePerTick += decreeTaxBonus;
          econ.snapshot.expensesPerTick += decreeSummary.totalDailyCost;
          econ.snapshot.netPerTick += decreeNetDelta;
          econ.snapshot.money = Math.max(0, econ.snapshot.money + decreeNetDelta);
        }
      }

      if (nextDay > state.day) {
        const avgTax = (state.taxRates.residential + state.taxRates.commercial + state.taxRates.industrial) / 3;
        const approvalPct = computePopularApproval({
          happiness: econ.snapshot.happiness,
          unemploymentRate: nextPopSim.unemploymentRatePct,
          avgTaxRate: avgTax,
          activeDisastersCount: nextDisasters.length,
          averageFundingPct: deptImpact.averageFundingPct,
        });
        const dailyArticle = buildDailyCityNews({
          day: nextDay,
          cityName: state.cityName,
          population: econ.snapshot.population,
          happiness: econ.snapshot.happiness,
          weather: state.weather,
          buildingCount: buildingCountNow,
          netPerTick: econ.snapshot.netPerTick,
          unsuppliedPower: nextInfraSim.power.unsuppliedBuildings,
          unsuppliedWater: nextInfraSim.water.unsuppliedBuildings,
          unemploymentRate: nextPopSim.unemploymentRatePct,
          municipalLoanDebt: nextLoanDebt,
          approvalPct,
        });
        nextNewsFeed = [dailyArticle, ...nextNewsFeed].slice(0, 40);
      }

      const shouldTriggerAutoDisaster = false;

      set({
        tick: nextTick,
        financialHistory,
        municipalLoanDebt: nextLoanDebt,
        activeCityEvent: nextActiveEvent,
        lastEventDay: nextLastEventDay,
        activeDisasters: nextDisasters,
        newsFeed: nextNewsFeed,
        day: nextDay,
        timeOfDayMinutes: nextMinutes,
        isNightMode: nextIsNight,
        buildings: finalBuildings,
        districts: econ.updatedDistricts,
        economy: econ.snapshot,
        infraSim: nextInfraSim,
        popSim: nextPopSim,
        lastCityTier: econ.snapshot.cityTier,
        lastAlertTicks: nextLastAlertTicks,
        lastPopNotifTicks: nextPopNotifs,
        cityHistory: nextHistory,
      });

      if (shouldTriggerAutoDisaster) {
        const kinds: DisasterKind[] = ['fire', 'meteor', 'windstorm', 'storm'];
        const chosen = kinds[(nextDay + buildingCountNow) % kinds.length];
        get().triggerCityDisaster(chosen);
      }

      // Marcos de crescimento de população e empregos (Seção 19 — unificados com Parte 01 sem duplicar XP!)
      if (!state.sandboxMode) {
        const claimed = new Set(get().claimedPopulationMilestones);
        if (get().reached100PopXp) claimed.add('pop_100');
        let addedAny = false;
        let reached100Now = get().reached100PopXp;
        for (const ms of POPULATION_MILESTONES) {
          if (claimed.has(ms.id)) continue;
          const val =
            ms.kind === 'population' ? econ.snapshot.population : nextPopSim.employedWorkers;
          if (val >= ms.target) {
            claimed.add(ms.id);
            addedAny = true;
            if (ms.id === 'pop_100') reached100Now = true;
            get().grantCityXp(ms.xp, `Marco: ${ms.label}`);
          }
        }
        if (addedAny) {
          set({
            claimedPopulationMilestones: Array.from(claimed),
            reached100PopXp: reached100Now,
          });
        }
      }

      if (nextTick % 15 === 0) {
        void get().saveGame(true);
      }
    },

    pushNotification: (type, title, message) =>
      set((s) => {
        const entry: GameNotification = {
          id: nextUid('n'),
          type,
          title,
          message,
          timestamp: Date.now(),
        };
        return {
          notifications: [entry, ...s.notifications].slice(0, 4),
          notificationHistory: [entry, ...s.notificationHistory].slice(0, 60),
        };
      }),

    dismissNotification: (id) =>
      set((s) => ({
        notifications: s.notifications.filter((n) => n.id !== id),
      })),

    updateCameraState: (camera) => set({ camera }),

    requestCameraFocus: (x, y) =>
      set((s) => ({
        cameraTargetRequest: { x, y, seq: (s.cameraTargetRequest?.seq ?? 0) + 1 },
      })),

    saveGame: async (silent = false, failOnError = false) => {
      const state = get();
      const payload = buildSavePayload(state);
      try {
        await cityStorage.save(payload);
      } catch (error) {
        if (get().cityId === state.cityId) get().pushNotification('danger', 'Não foi possível salvar', 'O progresso continua aberto. Tente salvar novamente ou exporte uma cópia da cidade.');
        if (failOnError) throw error;
        return;
      }
      if (get().cityId !== state.cityId) return;
      set({ lastSavedAt: payload.savedAt });

      if (!silent) {
        playSound('save');
        get().pushNotification(
          'success',
          'Cidade salva com sucesso',
          `Progresso de "${state.cityName}" gravado no navegador.`
        );
      }
    },

    loadGame: async (silent = false) => {
      const saved = await cityStorage.load();
      if (!saved) {
        if (!silent) {
          get().pushNotification(
            'info',
            'Nenhum salvamento encontrado',
            'Construa e salve sua cidade primeiro.'
          );
        }
        return false;
      }

      const hydrated = hydrateSaveIntoState(saved);
      set({
        ...hydrated,
        terrainVersion: get().terrainVersion + 1,
        selectedTile: null,
        selectedDistrictId: null,
      });

      get().tickUpgrades();

      if (!silent) {
        get().pushNotification(
          'success',
          'Cidade carregada',
          `"${saved.cityName}" restaurada com ${Object.keys(hydrated.buildings).length} construções.`
        );
      }

      return true;
    },

    resetCity: (
      newName = 'Nova Alvorada',
      preset = 'green_plains',
      mapSize = MAP_SIZE,
      preUrbanized = false,
      cityMode
    ) => {
      // O novo estado será salvo atomicamente, sem apagar a cidade anterior.
      const currentMp = {
        multiplayerStatus: get().multiplayerStatus,
        multiplayerTransport: get().multiplayerTransport,
        multiplayerWsUrl: get().multiplayerWsUrl,
        roomCode: get().roomCode,
        localPlayerId: get().localPlayerId,
        localPlayerName: get().localPlayerName,
        localPlayerColor: get().localPlayerColor,
        isRoomHost: get().isRoomHost,
        remotePeers: get().remotePeers,
        roomChat: get().roomChat,
      };
      set({
        ...buildInitialState(newName, preset, mapSize, preUrbanized, cityMode),
        ...currentMp,
        terrainVersion: get().terrainVersion + 1,
      });
      get().pushNotification(
        'info',
        `Nova cidade criada: ${newName}`,
        preUrbanized
          ? `Território ${mapSize}×${mapSize} com Vila Inicial pronta e funcionando (casas, comércio, água e energia ligados)!`
          : `Território ${mapSize}×${mapSize} pronto para o seu planejamento urbano.`
      );
    },

    generateShowcaseCity: () => {
      const st = get();
      if (!st.sandboxMode) {
        st.pushNotification(
          'warning',
          'Exclusivo do Modo Livre',
          'Ative o Modo Livre para gerar automaticamente a Cidade Vitrine Completa.'
        );
        return;
      }

      const mapN = st.mapSize;
      const cx = Math.floor(mapN * 0.5);
      const cy = Math.floor(mapN * 0.5);

      // 1. Limpa árvores naturais no núcleo planejado para abrir os quarteirões
      const nextTiles = st.tiles.map((t) =>
        t.hasNaturalTree && Math.abs(t.x - cx) <= 22 && Math.abs(t.y - cy) <= 22
          ? { ...t, hasNaturalTree: false }
          : t
      );
      set({ tiles: nextTiles });

      // 2. Traça malha viária principal (Avenidas Pista Dupla + Ruas Asfaltadas)
      const hLine = (y: number, x1: number, x2: number) =>
        Array.from({ length: x2 - x1 + 1 }, (_, i) => ({ x: x1 + i, y }));
      const vLine = (x: number, y1: number, y2: number) =>
        Array.from({ length: y2 - y1 + 1 }, (_, i) => ({ x, y: y1 + i }));

      get().placeRoadPath(hLine(cy, cx - 16, cx + 16), 'road_dual_avenue');
      get().placeRoadPath(hLine(cy - 7, cx - 16, cx + 16), 'road_street');
      get().placeRoadPath(hLine(cy + 7, cx - 16, cx + 16), 'road_street');
      get().placeRoadPath(hLine(cy + 14, cx - 14, cx + 14), 'road_street');
      get().placeRoadPath(vLine(cx - 14, cy - 7, cy + 14), 'road_street');
      get().placeRoadPath(vLine(cx - 5, cy - 7, cy + 14), 'road_dual_avenue');
      get().placeRoadPath(vLine(cx + 5, cy - 7, cy + 14), 'road_dual_avenue');
      get().placeRoadPath(vLine(cx + 14, cy - 7, cy + 14), 'road_street');

      // 2B. Calçadão da Orla / Passeio de Pedestres ligando a praça central e o parque às ruas
      get().placeRoadPath(hLine(cy - 3, cx - 4, cx + 4), 'road_boardwalk');
      get().placeRoadPath(vLine(cx, cy - 6, cy + 6), 'road_boardwalk');

      // 3. Linha Ferroviária (VLT Vermelho circulando entre 2 estações 4x4 nas pontas!)
      const railY = cy - 11;
      for (let rx = cx - 8; rx <= cx + 8; rx++) {
        get().placeBuilding(rx, railY, 'infra_rail_track');
      }
      // Estação esquerda ocupa [cx-12..cx-9] (encosta no trilho cx-8) e direita ocupa [cx+9..cx+12] (encosta no trilho cx+8)
      get().placeBuilding(cx - 12, railY - 1, 'infra_train_station');
      get().placeBuilding(cx + 9, railY - 1, 'infra_train_station');

      // Helper espiral para posicionar qualquer construção em terreno válido perto da zona desejada
      let placedCount = 0;
      const placeNear = (defId: string, tx: number, ty: number, maxR = 14): boolean => {
        for (let r = 0; r <= maxR; r++) {
          for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
              const x = tx + dx;
              const y = ty + dy;
              if (x < 2 || y < 2 || x >= mapN - 4 || y >= mapN - 4) continue;
              if (get().canPlaceAt(x, y, defId).ok) {
                if (get().placeBuilding(x, y, defId)) {
                  placedCount++;
                  return true;
                }
              }
            }
          }
        }
        return false;
      };

      // 4. Todas as categorias organizadas em distritos claros
      const plan: Array<[string, number, number]> = [
        // Decoração Central & Paradas de Ônibus HD
        ['deco_fonte_classica', cx - 1, cy - 3],
        ['infra_bus_stop', cx - 3, cy - 1],
        ['infra_bus_stop', cx + 3, cy + 1],
        ['deco_ipe_amarelo', cx - 3, cy - 3],
        ['deco_sibipiruna', cx + 2, cy - 3],
        ['deco_mobiliario_urbano', cx - 2, cy - 1],
        ['deco_mobiliario_urbano', cx + 1, cy - 1],
        ['deco_ipe_amarelo', cx + 1, cy + 1],
        ['deco_sibipiruna', cx - 2, cy + 1],

        // Polo Comercial (Novos HD em destaque no centro!)
        ['shop_academia', cx - 3, cy - 5],
        ['shop_cinema', cx + 0, cy - 5],
        ['shop_banco', cx + 2, cy - 5],
        ['shop_mall_center', cx - 3, cy + 2],
        ['market_super', cx + 2, cy + 2],
        ['shop_pharmacy', cx + 2, cy + 4],
        ['shop_cafe', cx + 3, cy + 4],
        ['shop_moda_fashion', cx + 2, cy + 5],
        ['shop_chocolateria', cx + 3, cy + 5],
        ['shop_restaurant', cx - 4, cy + 5],

        // Bairro Residencial (todos os padrões: Popular, Médio, Evolutiva Real, Alto, Mansão, Prédios)
        ['res_evolucao_real', cx - 12, cy - 5],
        ['pop_vila', cx - 10, cy - 5],
        ['pop_alvorada', cx - 9, cy - 5],
        ['med_suburbana', cx - 8, cy - 5],
        ['high_contemporanea', cx - 12, cy - 2],
        ['res_moderna_garagem', cx - 10, cy - 2],
        ['man_imperial', cx - 12, cy + 2],
        ['apt_pequeno', cx - 9, cy + 2],
        ['apt_moderno', cx - 9, cy + 4],
        ['apt_torre', cx - 12, cy + 5],
        ['deco_ipe_amarelo', cx - 7, cy - 3],
        ['deco_sibipiruna', cx - 7, cy + 2],
        ['deco_mobiliario_urbano', cx - 7, cy + 4],

        // Serviços Públicos
        ['service_cityhall', cx + 7, cy - 5],
        ['service_hospital', cx + 10, cy - 5],
        ['service_school', cx + 7, cy - 2],
        ['service_fire', cx + 10, cy - 2],
        ['service_police', cx + 12, cy - 2],
        ['service_campus_univ', cx + 7, cy + 2],

        // Parques & Lazer (Diversões + Aquático)
        ['leisure_ferris_wheel', cx - 12, cy + 9],
        ['leisure_roller_coaster', cx - 8, cy + 9],
        ['leisure_carousel', cx - 4, cy + 9],
        ['leisure_water_tornado', cx + 0, cy + 9],
        ['leisure_wave_pool', cx + 3, cy + 9],
        ['leisure_praca_fonte_imperial', cx + 7, cy + 9],

        // Indústrias & Infraestrutura Essencial
        ['ind_moderna', cx + 16, cy - 5],
        ['ind_logistics', cx + 16, cy - 2],
        ['infra_power', cx + 16, cy + 2],
        ['infra_solar', cx + 19, cy + 2],
        ['infra_water', cx + 16, cy + 5],
        ['infra_sewage', cx + 19, cy + 5],
        ['infra_recycling', cx + 16, cy + 8],
        ['infra_radar_station', cx + 19, cy + 8],
        ['infra_heliport', cx + 12, cy + 2],

        // Megaconstruções & Militar
        ['mega_stadium', cx - 12, cy + 16],
        ['mega_luxury_hotel', cx + 2, cy + 16],
        ['military_barracks', cx + 16, cy + 12],
        ['military_tower', cx + 19, cy + 12],
      ];

      for (const [defId, tx, ty] of plan) {
        placeNear(defId, tx, ty, 12);
      }

      // 5. Frota Marítima + 2 Cais para Balsas navegando automaticamente entre si!
      const waterDefs = [
        'infra_floating_marina',
        'infra_floating_marina',
        'deco_quiosque_flutuante',
        'infra_ferry_boat',
        'service_coast_guard',
        'ind_container_ship',
        'leisure_luxury_yacht',
      ];
      const currentTiles = get().tiles;
      const waterTiles = currentTiles
        .filter((t) => t.terrain === 'water' && !t.buildingUid)
        .sort(
          (a, b) =>
            Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)
        );
      for (const defId of waterDefs) {
        for (let i = 0; i < waterTiles.length; i += 4) {
          const wt = waterTiles[i];
          if (get().canPlaceAt(wt.x, wt.y, defId).ok) {
            if (get().placeBuilding(wt.x, wt.y, defId)) {
              placedCount++;
              break;
            }
          }
        }
      }

      get().requestCameraFocus(cx, cy);
      get().pushNotification(
        'success',
        'Cidade Vitrine montada!',
        `${placedCount} obras de todas as categorias + malha viária e ferrovia com VLT em operação.`
      );
    },
  };
});

