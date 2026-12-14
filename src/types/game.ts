export type BuildingCategory =
  | 'residential'
  | 'megastructures'
  | 'commercial'
  | 'industrial'
  | 'services'
  | 'leisure'
  | 'infrastructure'
  | 'military'
  | 'decoration';

export type MapPresetId =
  | 'green_plains'
  | 'mountain_valley'
  | 'coastal_city'
  | 'monumental_coast'
  | 'tropical_island'
  | 'rural_region'
  | 'great_rivers'
  | 'desert_oasis';

export type SeasonType = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherType = 'sunny' | 'partly_cloudy' | 'rain';

export type EmergencyVehicleType =
  | 'police_car'
  | 'fire_truck'
  | 'ambulance'
  | 'samu_ambulance'
  | 'rescue_pickup'
  | 'tactical_suv';

export type ResidentialSubcategory =
  | 'popular'
  | 'medium'
  | 'high'
  | 'mansion'
  | 'apartment';

export type LeisureSubcategory = 'parks' | 'amusement' | 'pools_sports' | 'monuments';

export type InfrastructureSubcategory =
  | 'roads'
  | 'railway'
  | 'transport'
  | 'energy'
  | 'water'
  | 'sewage'
  | 'waste'
  | 'telecom';

export type TerrainType = 'grass' | 'water' | 'fertile' | 'sand';
export interface PlacementCheck {
  ok: boolean;
  reason?: string;
  blockedLots?: Array<{ x: number; y: number }>;
}
export type TerrainBrushType = 'grass' | 'fertile' | 'sand' | 'water';
export type TerrainBrushSize = 1 | 3 | 5;

export type RoadVariant =
  | 'dirt'
  | 'rural'
  | 'residential'
  | 'street'
  | 'avenue'
  | 'dual_avenue'
  | 'highway'
  | 'connector'
  | 'bridge'
  | 'boardwalk';

export type GameSpeed = 0 | 1 | 2 | 4 | 8;

export type ToolMode =
  | 'select'
  | 'build'
  | 'demolish'
  | 'move'
  | 'rotate'
  | 'eyedropper'
  | 'clear_trees'
  | 'edit_terrain'
  | 'plant_trees'
  | 'district'
  | 'expansion'
  | 'infra';

export type PowerNodeVariant = 'pole' | 'tower' | 'cable' | 'underground' | 'substation';
export type InternetNodeVariant = 'fiber' | 'antenna';

export interface UtilityNetworksState {
  /** Rede elétrica: postes, torres, cabos aéreos, cabeamento subterrâneo e subestações compactas */
  power: Record<string, PowerNodeVariant>;
  /** Tubulação subterrânea de água potável (azul) */
  water: Record<string, true>;
  /** Tubulação subterrânea de esgoto independente (roxa) */
  sewage: Record<string, true>;
  /** Rede de internet: fibra óptica subterrânea ou antenas regionais (laranja) */
  internet: Record<string, InternetNodeVariant>;
}

export type InfraLayerView =
  | null
  | 'power'
  | 'water'
  | 'sewage'
  | 'waste'
  | 'internet'
  | 'security'
  | 'health'
  | 'education'
  | 'transit'
  | 'traffic'
  | 'pollution'
  | 'land_value';

export type InfraBuildTool =
  | null
  | 'power_pole'
  | 'power_tower'
  | 'power_cable'
  | 'power_underground'
  | 'power_substation'
  | 'water_pipe'
  | 'sewage_pipe'
  | 'internet_fiber'
  | 'internet_antenna'
  | 'utility_trench'
  | 'road_upgrade'
  | 'infra_erase';

export interface BusLine {
  id: string;
  name: string;
  color: string;
  stopUids: string[];
  routeCoords: Array<{ x: number; y: number }>;
}

export interface CityHistoryPoint {
  day: number;
  population: number;
  powerProduced: number;
  powerConsumed: number;
  waterProduced: number;
  waterConsumed: number;
  sewageProduced: number;
  sewageConsumed: number;
  avgPollution: number;
  avgLandValue: number;
}

export interface NetworkInspectionInfo {
  x: number;
  y: number;
  kind: 'power' | 'water' | 'sewage' | 'internet';
  energized: boolean;
  producerNames: string[];
  capacity: number;
  demand: number;
  utilizationPct: number;
  connectedBuildings: number;
}

export type NeedKey =
  | 'road'
  | 'power'
  | 'water'
  | 'sewage'
  | 'waste'
  | 'internet'
  | 'security'
  | 'health'
  | 'education'
  | 'commerce_leisure'
  | 'transit';

export type NeedStatus = 'met' | 'partial' | 'unmet' | 'not_required';

export interface BuildingNeedItem {
  key: NeedKey;
  label: string;
  status: NeedStatus;
  requiredNow: boolean;
  guidance?: string;
  fixAction?:
    | { kind: 'road' }
    | { kind: 'infra'; layer: Exclude<InfraLayerView, null>; tool?: InfraBuildTool }
    | { kind: 'build'; defId: string };
}

export interface EvolutionRequirementCheck {
  canEvolve: boolean;
  nextLevel: number;
  missingLabels: string[];
  hasCapacityHeadroom: boolean;
}

export interface BuildingInfraReport {
  uid: string;
  maxPopulation: number;
  targetPopulation: number;
  maxJobs: number;
  powerDemand: number;
  waterDemand: number;
  sewageGenerated: number;
  wasteGenerated: number;
  wasteAccumulated: number;
  roadConnected: boolean;
  powerNetworkId: number | null;
  waterNetworkId: number | null;
  sewageNetworkId: number | null;
  internetConnected: boolean;
  needs: BuildingNeedItem[];
  mostUrgentNeed: NeedKey | null;
  hasAnyProblem: boolean;
  evolutionCheck: EvolutionRequirementCheck | null;
}

export interface UtilityNetworkSummary {
  produced: number;
  consumed: number;
  available: number;
  utilizationPct: number;
  suppliedBuildings: number;
  unsuppliedBuildings: number;
  connectedSegments: number;
  disconnectedNetworks: number;
  overloaded: boolean;
}

export interface ServiceCapacitySummary {
  capacity: number;
  demand: number;
  coveredBuildings: number;
  uncoveredBuildings: number;
  facilities: number;
  utilizationPct: number;
  overloaded: boolean;
}

export interface CityInfraSimulation {
  urbanNeedsEnabled: boolean;
  connectedRoadKeys: Set<string>;
  isolatedRoadKeys: Set<string>;
  energizedPowerKeys: Set<string>;
  disconnectedPowerKeys: Set<string>;
  pressurizedWaterKeys: Set<string>;
  disconnectedWaterKeys: Set<string>;
  activeSewageKeys: Set<string>;
  disconnectedSewageKeys: Set<string>;
  activeInternetKeys: Set<string>;
  disconnectedInternetKeys: Set<string>;
  power: UtilityNetworkSummary;
  water: UtilityNetworkSummary;
  sewage: UtilityNetworkSummary;
  waste: UtilityNetworkSummary & { activeTrucksTarget: number };
  internet: UtilityNetworkSummary & { antennaCount: number; fiberCount: number };
  services: {
    security: ServiceCapacitySummary;
    fire: ServiceCapacitySummary;
    health: ServiceCapacitySummary;
    education: ServiceCapacitySummary;
    leisure: ServiceCapacitySummary;
    transit: ServiceCapacitySummary;
  };
  weatherModifiers: {
    solarMult: number;
    windMult: number;
    waterMult: number;
    pollutionMult: number;
    label: string;
  };
  roadCongestionByKey: Record<string, { load: number; capacity: number; ratio: number }>;
  tilePollution: Record<string, number>;
  tileLandValue: Record<string, number>;
  avgPollution: number;
  avgLandValue: number;
  powerCompMeta: Record<number, { producerNames: string[]; capacity: number; demand: number; buildings: number }>;
  waterCompMeta: Record<number, { producerNames: string[]; capacity: number; demand: number; buildings: number }>;
  sewageCompMeta: Record<number, { producerNames: string[]; capacity: number; demand: number; buildings: number }>;
  powerCompByKey: Record<string, number>;
  waterCompByKey: Record<string, number>;
  sewageCompByKey: Record<string, number>;
  reports: Record<string, BuildingInfraReport>;
}

export type CustomDistrictType =
  | 'residential'
  | 'commercial'
  | 'business'
  | 'industrial'
  | 'tourist'
  | 'luxury'
  | 'military'
  | 'custom';

export interface CustomDistrict {
  id: string;
  name: string;
  type: CustomDistrictType;
  color: string;
  /** Coordenadas de grade no formato "x,y" pertencentes a este bairro/distrito */
  tileKeys: string[];
  createdAt: string;
}

export type ConstructionStageNumber = 1 | 2 | 3 | 4;

/** 0: SE, 1: SW, 2: NW, 3: NE */
export type BuildingRotation = 0 | 1 | 2 | 3;

/**
 * Produção de recursos preparada internamente para a futura etapa econômica.
 * Não bloqueia nem restringe construções enquanto o Modo Livre estiver ativo.
 */
export interface BuildingResourceProduction {
  power?: number;
  water?: number;
  sanitation?: number;
  goods?: number;
  commerce?: number;
  civic?: number;
}

/**
 * Requisitos futuros de desbloqueio (sempre ignorados no Modo Livre).
 */
export interface BuildingUnlockRequirements {
  minCityTier?: CityTier;
  minPopulation?: number;
  requiredBuildingIds?: string[];
  bypassedInFreeMode: true;
}

/**
 * Estrutura preparada para futuras regras econômicas, consumo, produção e desbloqueio.
 */
export interface BuildingFutureRules {
  buildCost: number;
  upgradeCosts: number[];
  powerConsumption: number;
  waterConsumption: number;
  sanitationConsumption: number;
  resourceProduction: BuildingResourceProduction;
  populationCapacity: number;
  jobsGenerated: number;
  maintenanceCost: number;
  unlockRequirements: BuildingUnlockRequirements;
}

export interface BuildingDefinition {
  id: string;
  /** Direito local de demonstração da Loja Exclusiva, quando aplicável. */
  premiumProductId?: string;
  name: string;
  category: BuildingCategory;
  residentialSubcategory?: ResidentialSubcategory;
  leisureSubcategory?: LeisureSubcategory;
  infraSubcategory?: InfrastructureSubcategory;
  description: string;
  /** Finalidade/função resumida para o tooltip informativo */
  purpose?: string;
  /** Largura real de ocupação no mapa em terrenos (eixo X, padrão 1) */
  footprintW?: number;
  /** Profundidade real de ocupação no mapa em terrenos (eixo Y, padrão 1) */
  footprintH?: number;
  /** Se falso, a construção já nasce no porte final e não possui evolução */
  canEvolve?: boolean;
  /** Preparação para veículos de emergência (viaturas, ambulâncias, bombeiros) */
  emergencyVehicleType?: EmergencyVehicleType;
  /** Rótulos descritivos de cada nível evolutivo (ex: '2 andares', 'Arranha-céu de luxo') */
  levelNames?: string[];
  /** Oculta modelos legados/cartoon do menu de construção mantendo compatibilidade com saves antigos */
  hiddenFromBuildMenu?: boolean;
  /** Exibe o selo "NOVO" no cartão da construção e na aba da categoria */
  isNew?: boolean;
  /** Se verdadeiro, aplica iluminação noturna de torre/arranha-céu e piscinas iluminadas */
  hasPool?: boolean;
  isTower?: boolean;
  cost: number; // Reservado para futura etapa econômica
  maintenance: number;
  taxIncome: number;
  powerDelta: number;
  waterDelta: number;
  /** Saldo de saneamento (+ gera capacidade de tratamento; - gera esgoto) */
  sanitationDelta?: number;
  populationCap: number;
  jobs: number;
  happinessBonus: number;
  /** Estrutura padronizada pronta para futuras regras de economia, recursos e desbloqueio */
  futureRules?: BuildingFutureRules;
  serviceType?:
    | 'health'
    | 'education'
    | 'police'
    | 'fire'
    | 'leisure'
    | 'military'
    | 'civic'
    | 'civil_defense'
    | 'monitoring';
  serviceRadius?: number;
  isRoad?: boolean;
  roadVariant?: RoadVariant;
  canBuildOnWater?: boolean;
  spritePath?: string;
  /** Sprites opcionais por nível para evolução visual distinta */
  levelSprites?: string[];
  /** Nível máximo alcançável (ex: 5 ou 6 para casas) */
  maxLevel?: number;
  /** Tempo base de evolução em segundos (ex: 240s = 4min, 300s = 5min) */
  baseUpgradeSeconds?: number;
  spriteScale?: number;
  spriteAnchorY?: number;
  militaryDefense?: number;
  comingSoon?: boolean;
}

export interface PlacedBuilding {
  uid: string;
  defId: string;
  customName?: string;
  x: number;
  y: number;
  rotation: BuildingRotation;
  level: number;
  residents: number;
  /** Funcionários atualmente alocados pela contratação automática (Parte 02) */
  workers?: number;
  powered: boolean;
  watered: boolean;
  roadConnected: boolean;
  builtAtTick: number;
  variantSeed: number;
  health: number;
  /** Sistema de construção e evolução com progresso persistente (0%..100%) */
  upgradeStartedAt: number | null; // Epoch ms (legado / referência)
  upgradeDurationMs: number | null;
  upgradeTargetLevel: number | null;
  /** Progresso acumulado em ms (respeita pausa, velocidade e salvamento exato) */
  workElapsedMs?: number | null;
  /** 'new' para construção inicial (0->Nív. 1) ou 'upgrade' para evolução (Nív. N->N+1) */
  workMode?: 'new' | 'upgrade' | null;
}

export interface TileData {
  x: number;
  y: number;
  terrain: TerrainType;
  districtId: string;
  hasNaturalTree: boolean;
  treeSeed: number;
  /** Espécie de árvore natural (0..3) para variedade realista */
  treeSpecies?: number;
  /** Elevação/variação orgânica do solo (0..1) */
  elevationNoise?: number;
  buildingUid: string | null;
}

export type FactionId = 'player' | 'neutral' | 'rival_north' | 'rival_east';

export interface DistrictData {
  id: string;
  name: string;
  color: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  population: number;
  populationCap: number;
  income: number;
  expenses: number;
  infrastructureScore: number;
  developmentLevel: number;
  buildingCount: number;
  factionId: FactionId;
  defenseRating: number;
  garrisonStrength: number;
  underAttack: boolean;
}

export interface TaxRates {
  residential: number; // 5..20 (%)
  commercial: number;  // 5..20 (%)
  industrial: number;  // 5..20 (%)
}

export interface CityDemand {
  residential: number; // -100..100
  commercial: number;  // -100..100
  industrial: number;  // -100..100
}

export type CityAlertCategory =
  | 'power'
  | 'water'
  | 'health'
  | 'education'
  | 'safety'
  | 'jobs'
  | 'budget'
  | 'roads';

export interface CityAlert {
  key: string;
  severity: 'info' | 'warning' | 'danger';
  category: CityAlertCategory;
  title: string;
  message: string;
}

export type CityTier =
  | 'Vilarejo'
  | 'Povoado'
  | 'Cidade Pequena'
  | 'Cidade Média'
  | 'Metrópole'
  | 'Megalópole';

export interface RemotePeer {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
  cursor: { x: number; y: number } | null;
  lastSeen: number;
}

export interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
  system?: boolean;
}

export interface EconomySnapshot {
  money: number;
  population: number;
  populationCap: number;
  jobs: number;
  unemployed: number;
  powerProduced: number;
  powerConsumed: number;
  waterProduced: number;
  waterConsumed: number;
  happiness: number;
  incomePerTick: number;
  expensesPerTick: number;
  netPerTick: number;
  healthCoverage: number;
  educationCoverage: number;
  safetyCoverage: number;
  disconnectedBuildings: number;
  demand: CityDemand;
  cityTier: CityTier;
  nextTierPop: number | null;
  taxIncomeBreakdown: {
    residential: number;
    commercial: number;
    industrial: number;
  };
  expenseBreakdown: {
    roads: number;
    utilities: number;
    services: number;
    leisure: number;
    military: number;
  };
  activeAlerts: CityAlert[];
}

export interface GameNotification {
  id: string;
  type: 'info' | 'success' | 'warning' | 'danger';
  title: string;
  message: string;
  timestamp: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  viewWidth: number;
  viewHeight: number;
}

export type CurrencyKind = 'urban_credits' | 'dominium' | 'brl';

export interface WalletBalances {
  /** Créditos Urbanos — dinheiro virtual da cidade (ativo na Parte 01) */
  urbanCredits: number;
  /** Dominium — moeda premium preparada para etapas futuras (sem conversão) */
  dominium: number;
  /** Real (R$) — preparado para loja oficial futura (sem pagamentos nesta etapa) */
  brlPrepared: true;
}

export type PropertyStatus = 'free' | 'collateral' | 'blocked' | 'repossessed';

export interface PropertyAssetRecord {
  id: string;
  assetKind: 'building' | 'land';
  /** UID da construção ou ID do setor territorial */
  refId: string;
  defId?: string;
  label: string;
  cityId: string;
  originalPrice: number;
  upgradesInvested: number;
  estimatedValue: number;
  acquiredAt: string;
  virtualDay: number;
  currentLevel: number;
  status: PropertyStatus;
  /** Construções/terrenos criados gratuitamente no Modo Livre nunca geram reembolso financeiro */
  wasFreeInSandbox: boolean;
}

export type FinancialTxCategory =
  | 'initial_balance'
  | 'municipal_cycle'
  | 'building_purchase'
  | 'land_purchase'
  | 'infra_purchase'
  | 'upgrade'
  | 'level_reward'
  | 'work_cancel'
  | 'demolish_refund'
  | 'municipal_loan';

export interface FinancialTransaction {
  id: string;
  virtualDay: number;
  timestamp: string;
  /** Positivo para créditos/reembolsos, negativo para compras/evoluções */
  amount: number;
  balanceAfter: number;
  description: string;
  category: FinancialTxCategory;
  refId?: string;
}

export interface GlobalAccountProgression {
  totalAccountXp: number;
  accountLevel: number;
  updatedAt: string;
}

export interface DragCostPreview {
  kind: 'road' | 'rail' | 'infra';
  label: string;
  count: number;
  blockedCount?: number;
  blockedReason?: string;
  totalCost: number;
  affordable: boolean;
}

export type BuildingOperationalState =
  | 'under_construction'
  | 'evolving'
  | 'awaiting_residents'
  | 'awaiting_workers'
  | 'no_road'
  | 'no_power'
  | 'no_water'
  | 'no_sewage'
  | 'partial_operation'
  | 'normal_operation'
  | 'halted';

export type WorkplacePriorityGroup =
  | 'essential_utility'
  | 'waste'
  | 'public_service'
  | 'commerce_business'
  | 'tourism_leisure'
  | 'luxury';

export interface PopulationDistributionConfig {
  /** População apta a trabalhar (padrão 0.60) */
  workablePct: number;
  /** Crianças e estudantes (padrão 0.25) */
  youthPct: number;
  /** Aposentados e outros (padrão 0.15) */
  retiredPct: number;
}

/** Estrutura financeira preparada para a Parte 03 (sem cobranças/receitas ainda) */
export interface BuildingFinancialPrep {
  maxHourlyRevenue: number;
  hourlyWagePerWorker: number;
  hourlyMaintenanceCost: number;
  operationalExpenses: number;
  operationalEfficiency: number;
  occupancyRate: number;
  staffCapacity: number;
  activeWorkers: number;
}

export interface BuildingLaborReport {
  residentSatisfactionPct?: number;
  residentialAttractivenessPct?: number;
  residentialDemandNote?: string;
  uid: string;
  residentialCapacity: number;
  residents: number;
  occupancyRatePct: number;
  staffCapacity: number;
  activeWorkers: number;
  openVacancies: number;
  workerEfficiencyPct: number;
  infraEfficiencyPct: number;
  operationalEfficiencyPct: number;
  operationalState: BuildingOperationalState;
  operationalStateLabel: string;
  priorityGroup: WorkplacePriorityGroup | null;
  roadComponentId: number | null;
  isBootstrapEssential: boolean;
  financialPrep: BuildingFinancialPrep;
}

export interface CityPopulationSimulation {
  enabled: boolean;
  totalPopulation: number;
  totalResidentialCapacity: number;
  availableHousing: number;
  occupancyRatePct: number;
  workablePopulation: number;
  youthPopulation: number;
  retiredPopulation: number;
  employedWorkers: number;
  unemployedWorkers: number;
  unemploymentRatePct: number;
  totalJobSlots: number;
  openJobVacancies: number;
  satisfactionPct: number;
  satisfactionFactors: {
    infra: number;
    jobs: number;
    waste: number;
    security: number;
    health: number;
    education: number;
    leisure: number;
    housing: number;
    /** Gancho preparado para influência futura dos impostos municipais (Parte 03) */
    taxFuture: number;
  };
  populationGrowthDelta: number;
  jobsByCategory: Record<string, { label: string; filled: number; capacity: number }>;
  buildingReports: Record<string, BuildingLaborReport>;
  buildingsMissingWorkers: number;
  utilitiesMissingWorkers: number;
}

export type CityMode = 'free' | 'survival';

export interface SaveDataV1 {
  cityMode?: CityMode;
  timeOfDayMinutes?: number;
  version: 1;
  cityId?: string;
  cityName: string;
  savedAt: string;
  mapSize: number;
  mapPresetId?: MapPresetId;
  regionalLayoutVersion?: number;
  tick: number;
  day: number;
  money: number;
  sandboxMode?: boolean;
  economicTestMode?: boolean;
  populationSimEnabled?: boolean;
  claimedPopulationMilestones?: string[];
  lastSatisfactionPct?: number;
  cityLevel?: number;
  cityXp?: number;
  claimedLevelRewards?: number[];
  reached100PopXp?: boolean;
  propertyAssets?: PropertyAssetRecord[];
  financialHistory?: FinancialTransaction[];
  taxRates?: TaxRates;
  activePolicyIds?: string[];
  municipalLoanDebt?: number;
  departmentBudgets?: Record<string, number>;
  dayNightMode?: 'auto' | 'day' | 'night';
  disastersEnabled?: boolean;
  tiles: Array<{
    x: number;
    y: number;
    terrain: TerrainType;
    districtId: string;
    hasNaturalTree: boolean;
    treeSeed: number;
    treeSpecies?: number;
    elevationNoise?: number;
  }>;
  buildings: PlacedBuilding[];
  districtFactions: Record<string, FactionId>;
  districtNames?: Record<string, string>;
  customDistricts?: CustomDistrict[];
  unlockedSectorIds?: string[];
  claimedMissionIds?: string[];
  utilityNetworks?: UtilityNetworksState;
  urbanNeedsEnabled?: boolean;
  showBuildingAlerts?: boolean;
  busLines?: BusLine[];
  cityHistory?: CityHistoryPoint[];
}
