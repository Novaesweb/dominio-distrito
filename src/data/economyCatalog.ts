import type {
  BuildingDefinition,
  GlobalAccountProgression,
  InfraBuildTool,
  PropertyStatus,
} from '../types/game';

/**
 * DOMÍNIO DOS DISTRITOS — PARTE 01
 * Catálogo centralizado de Créditos Urbanos, preços individuais, evoluções,
 * 50 níveis, tabela de XP, recompensas de marco e estados patrimoniais.
 *
 * Nenhum preço fixo deve ficar espalhado fora deste arquivo.
 */

export const STARTING_ECONOMIC_BALANCE = 150_000;
export const MAX_CITY_LEVEL = 50;
export const DEMOLISH_REFUND_RATE = 0.25;
export const ANTI_EXPLOIT_COOLDOWN_MS = 5 * 60 * 1000;

export const CURRENCY_METADATA = {
  urban_credits: {
    id: 'urban_credits',
    name: 'Créditos Urbanos',
    symbol: '$',
    active: true,
    description: 'Dinheiro virtual utilizado dentro da cidade.',
  },
  dominium: {
    id: 'dominium',
    name: 'Dominium',
    symbol: 'DM',
    active: false,
    description: 'Futura moeda premium independente (sem conversão nesta etapa).',
  },
  brl: {
    id: 'brl',
    name: 'Real (R$)',
    symbol: 'R$',
    active: false,
    description: 'Pagamentos reais da loja oficial (não ativado nesta etapa).',
  },
} as const;

export const PROPERTY_STATUS_LABELS: Record<PropertyStatus, string> = {
  free: 'Propriedade livre',
  collateral: 'Utilizada como garantia',
  blocked: 'Propriedade bloqueada',
  repossessed: 'Retomada pelo banco',
};

// ==================== NÍVEIS, TÍTULOS, XP & RECOMPENSAS (SEÇÕES 11–14) ====================

export interface LevelMilestone {
  level: number;
  title: string;
}

export const LEVEL_MILESTONES: LevelMilestone[] = [
  { level: 1, title: 'Fundador da Vila' },
  { level: 5, title: 'Construtor Urbano' },
  { level: 10, title: 'Gestor Municipal' },
  { level: 15, title: 'Planejador Urbano' },
  { level: 20, title: 'Arquiteto Regional' },
  { level: 25, title: 'Mestre Construtor' },
  { level: 30, title: 'Mestre dos Distritos' },
  { level: 40, title: 'Grande Urbanista' },
  { level: 50, title: 'Lenda dos Distritos' },
];

export const LEVEL_REWARD_TABLE: Record<number, number> = {
  3: 5_000,
  5: 10_000,
  10: 25_000,
  15: 50_000,
  20: 100_000,
  25: 200_000,
  30: 350_000,
  40: 750_000,
  50: 1_500_000,
};

export function getTitleForLevel(level: number): string {
  let title = LEVEL_MILESTONES[0].title;
  for (const m of LEVEL_MILESTONES) {
    if (level >= m.level) title = m.title;
  }
  return title;
}

/**
 * Fórmula oficial (Seção 12):
 * XP necessário = arredondar(100 × nível atual ^ 1,6)
 * Nv 1->2: 100 | Nv 2->3: 303 | Nv 5->6: 1.313 | Nv 10->11: 3.981 | Nv 20->21: 12.068
 */
export function getXpRequiredForNextLevel(currentLevel: number): number {
  const safeLvl = Math.max(1, Math.min(MAX_CITY_LEVEL, Math.floor(currentLevel)));
  if (safeLvl >= MAX_CITY_LEVEL) return 0;
  return Math.round(100 * Math.pow(safeLvl, 1.6));
}

export interface LevelProgressResult {
  level: number;
  xp: number;
  leveledUpTo: number[];
  newRewards: Array<{ level: number; amount: number }>;
  totalRewardCredits: number;
}

/**
 * Aplica ganho de XP preservando toda a experiência excedente entre subidas de nível
 * e pagando recompensas de marco apenas uma vez por cidade.
 */
export function applyCityXpGain(
  currentLevel: number,
  currentXp: number,
  gainedXp: number,
  claimedRewards: number[]
): LevelProgressResult {
  let level = Math.max(1, Math.min(MAX_CITY_LEVEL, currentLevel));
  let xp = Math.max(0, currentXp) + Math.max(0, Math.round(gainedXp));
  const leveledUpTo: number[] = [];
  const claimedSet = new Set(claimedRewards);
  const newRewards: Array<{ level: number; amount: number }> = [];
  let totalRewardCredits = 0;

  while (level < MAX_CITY_LEVEL) {
    const needed = getXpRequiredForNextLevel(level);
    if (needed <= 0 || xp < needed) break;
    xp -= needed;
    level += 1;
    leveledUpTo.push(level);
    const reward = LEVEL_REWARD_TABLE[level];
    if (reward && !claimedSet.has(level)) {
      claimedSet.add(level);
      newRewards.push({ level, amount: reward });
      totalRewardCredits += reward;
    }
  }

  return { level, xp, leveledUpTo, newRewards, totalRewardCredits };
}

export const XP_ACTIONS = {
  completeHouse: 20,
  evolveHouse: 30,
  completeCommerce: 40,
  completeBusiness: 80,
  completePublicService: 100,
  expandTerritory: 150,
  reach100Inhabitants: 250,
  completeCondominium: 500,
  completeMegaproject: 2000,
} as const;

// ==================== EXPERIÊNCIA GLOBAL DA CONTA (SEÇÃO 2) ====================

const GLOBAL_ACCOUNT_XP_KEY = 'dd_global_account_progression_v1';

export function loadGlobalAccountProgression(): GlobalAccountProgression {
  try {
    const raw =
      typeof window !== 'undefined' ? window.localStorage.getItem(GLOBAL_ACCOUNT_XP_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GlobalAccountProgression>;
      const totalAccountXp = Math.max(0, Number(parsed.totalAccountXp) || 0);
      const accountLevel = Math.max(1, Math.min(MAX_CITY_LEVEL, Number(parsed.accountLevel) || 1));
      return {
        totalAccountXp,
        accountLevel,
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { totalAccountXp: 0, accountLevel: 1, updatedAt: new Date().toISOString() };
}

export function grantGlobalAccountXp(amount: number): GlobalAccountProgression {
  const prev = loadGlobalAccountProgression();
  if (amount <= 0) return prev;
  const totalAccountXp = prev.totalAccountXp + Math.round(amount);
  let lvl = 1;
  let rem = totalAccountXp;
  while (lvl < MAX_CITY_LEVEL) {
    const need = getXpRequiredForNextLevel(lvl);
    if (rem < need) break;
    rem -= need;
    lvl += 1;
  }
  const next: GlobalAccountProgression = {
    totalAccountXp,
    accountLevel: lvl,
    updatedAt: new Date().toISOString(),
  };
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(GLOBAL_ACCOUNT_XP_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore
  }
  return next;
}

// ==================== PREÇOS DE INFRAESTRUTURA DE REDE & VIAS (SEÇÃO 8) ====================

export const NETWORK_TOOL_PRICES: Record<
  Exclude<InfraBuildTool, null | 'infra_erase' | 'utility_trench' | 'road_upgrade'>,
  { price: number; requiredLevel: number; label: string }
> = {
  power_pole: { price: 250, requiredLevel: 1, label: 'Poste elétrico' },
  power_cable: { price: 70, requiredLevel: 1, label: 'Cabo elétrico' },
  power_underground: { price: 70, requiredLevel: 2, label: 'Cabo subterrâneo' },
  power_tower: { price: 600, requiredLevel: 3, label: 'Torre de transmissão' },
  power_substation: { price: 18_000, requiredLevel: 3, label: 'Subestação elétrica' },
  water_pipe: { price: 50, requiredLevel: 1, label: 'Tubulação de água' },
  sewage_pipe: { price: 60, requiredLevel: 1, label: 'Tubulação de esgoto' },
  internet_fiber: { price: 100, requiredLevel: 5, label: 'Fibra óptica' },
  internet_antenna: { price: 20_000, requiredLevel: 5, label: 'Antena de internet' },
};

export const SIDEWALK_REFERENCE_PRICE = 30;

// ==================== PREÇOS DE EXPANSÃO TERRITORIAL (SEÇÃO 9) ====================

export interface LandTierSpec {
  id: string;
  label: string;
  price: number;
  requiredLevel: number;
}

export const LAND_TIER_TABLE: Record<string, LandTierSpec> = {
  starter: { id: 'starter', label: 'Território inicial', price: 0, requiredLevel: 1 },
  small: { id: 'small', label: 'Expansão pequena', price: 20_000, requiredLevel: 2 },
  medium: { id: 'medium', label: 'Expansão média', price: 50_000, requiredLevel: 5 },
  large: { id: 'large', label: 'Expansão grande', price: 150_000, requiredLevel: 10 },
  coastal: { id: 'coastal', label: 'Terreno litorâneo', price: 250_000, requiredLevel: 12 },
  special: { id: 'special', label: 'Terreno especial', price: 500_000, requiredLevel: 18 },
  megaterritory: { id: 'megaterritory', label: 'Megaterritório', price: 1_000_000, requiredLevel: 25 },
};

// Mapeamento dos 9 setores (3x3) da cidade para os perfis oficiais da Seção 9
export const SECTOR_LAND_TIER_MAP: Record<string, keyof typeof LAND_TIER_TABLE> = {
  sector_1_1: 'starter', // Núcleo Central (Gratuito, Nv 1)
  sector_0_1: 'small', // Terras do Norte ($20.000, Nv 2)
  sector_1_0: 'small', // Encosta Oeste ($20.000, Nv 2)
  sector_2_1: 'medium', // Horizonte Sul ($50.000, Nv 5)
  sector_1_2: 'coastal', // Orla Leste ($250.000, Nv 12)
  sector_0_0: 'medium', // Planície Noroeste ($50.000, Nv 5)
  sector_2_0: 'large', // Campos Sudoeste ($150.000, Nv 10)
  sector_0_2: 'coastal', // Vale das Águas Norte ($250.000, Nv 12)
  sector_2_2: 'special', // Península Sudeste ($500.000, Nv 18)
};

export function getSectorEconomySpec(sectorId: string): LandTierSpec {
  const parcel = /^parcel_(\d+)_(\d+)$/.exec(sectorId);
  if (parcel) {
    const row = Number(parcel[1]);
    const col = Number(parcel[2]);
    const distance = Math.max(0, 5 - row, row - 6, 5 - col, col - 6);
    if (distance === 0) return LAND_TIER_TABLE.starter;
    return {
      id: 'parcel',
      label: 'Parcela de expansão',
      price: 5_000 + distance * 3_000,
      requiredLevel: Math.min(5, distance),
    };
  }
  const tierKey = SECTOR_LAND_TIER_MAP[sectorId] ?? 'medium';
  return LAND_TIER_TABLE[tierKey];
}

// ==================== CATÁLOGO DE PREÇOS & NÍVEIS POR CONSTRUÇÃO (SEÇÕES 4–10, 15) ====================

export interface BuildingEconomySpec {
  price: number;
  requiredLevel: number;
  /** Custo de cada evolução manual (índice 0 = Nív 1->2, índice 1 = Nív 2->3, ...) */
  upgradeCosts: number[];
  xpOnComplete: number;
  xpOnUpgrade: number;
}

function defaultUpgradeScale(basePrice: number, levels = 7): number[] {
  const factors = [0.58, 1.0, 1.65, 2.8, 4.2, 6.0, 8.5];
  return factors.slice(0, levels).map((f) => Math.max(500, Math.round((basePrice * f) / 500) * 500));
}

const POPULAR_UPGRADES = [3_500, 6_000, 10_000, 18_000];
const MEDIUM_UPGRADES = [10_000, 18_000, 30_000, 48_000];
const HIGH_UPGRADES = [25_000, 42_000, 68_000, 105_000, 150_000, 210_000, 290_000];
const MANSION_UPGRADES = [65_000, 110_000, 175_000, 260_000, 380_000, 520_000, 700_000];
const APARTMENT_UPGRADES = [38_000, 65_000, 110_000, 180_000, 280_000];
const TOWER_UPGRADES = [180_000, 300_000, 480_000, 720_000, 1_050_000];

/**
 * Tabela individual centralizada para TODAS as construções existentes no catálogo.
 */
export const BUILDING_ECONOMY_OVERRIDES: Record<string, BuildingEconomySpec> = {
  med_brick_house_3d: { price: 18000, requiredLevel: 3, upgradeCosts: [], xpOnComplete: 20, xpOnUpgrade: 0 },
  mega_futuristic_tower_3d: { price: 850000, requiredLevel: 15, upgradeCosts: [], xpOnComplete: 500, xpOnUpgrade: 0 },
  mega_palacio_celestial: { price: 1800000, requiredLevel: 20, upgradeCosts: [], xpOnComplete: 2000, xpOnUpgrade: 0 },
  // === 4. RESIDENCIAIS ===
  pop_vila: { price: 6_000, requiredLevel: 1, upgradeCosts: POPULAR_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  pop_alvorada: { price: 6_000, requiredLevel: 1, upgradeCosts: POPULAR_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  pop_jardim: { price: 6_500, requiredLevel: 1, upgradeCosts: POPULAR_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  pop_geminada: { price: 7_000, requiredLevel: 1, upgradeCosts: POPULAR_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  pop_varanda: { price: 7_500, requiredLevel: 2, upgradeCosts: POPULAR_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },

  med_suburbana: { price: 18_000, requiredLevel: 3, upgradeCosts: MEDIUM_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  med_hortensia: { price: 18_500, requiredLevel: 3, upgradeCosts: MEDIUM_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  med_gourmet: { price: 20_000, requiredLevel: 3, upgradeCosts: MEDIUM_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  med_colonial: { price: 21_000, requiredLevel: 4, upgradeCosts: MEDIUM_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  med_prado: { price: 22_000, requiredLevel: 4, upgradeCosts: MEDIUM_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  mod_brownstone: { price: 24_000, requiredLevel: 4, upgradeCosts: MEDIUM_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  mod_german_house: { price: 25_000, requiredLevel: 4, upgradeCosts: MEDIUM_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  res_geminado_colonial: { price: 26_000, requiredLevel: 4, upgradeCosts: MEDIUM_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  res_evolucao_real: { price: 20_000, requiredLevel: 2, upgradeCosts: MEDIUM_UPGRADES, xpOnComplete: 30, xpOnUpgrade: 40 },

  high_contemporanea: { price: 45_000, requiredLevel: 5, upgradeCosts: HIGH_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  high_horizonte: { price: 48_000, requiredLevel: 5, upgradeCosts: HIGH_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  high_terracos: { price: 52_000, requiredLevel: 6, upgradeCosts: HIGH_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  high_neoclassica: { price: 55_000, requiredLevel: 6, upgradeCosts: HIGH_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  high_bosque: { price: 58_000, requiredLevel: 7, upgradeCosts: HIGH_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  mod_modern_house: { price: 50_000, requiredLevel: 5, upgradeCosts: HIGH_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  res_moderna_garagem: { price: 54_000, requiredLevel: 6, upgradeCosts: HIGH_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },

  man_imperial: { price: 120_000, requiredLevel: 10, upgradeCosts: MANSION_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  man_resort: { price: 135_000, requiredLevel: 11, upgradeCosts: MANSION_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  man_mediterranea: { price: 145_000, requiredLevel: 11, upgradeCosts: MANSION_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  man_belvedere: { price: 160_000, requiredLevel: 12, upgradeCosts: MANSION_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  man_mirante: { price: 175_000, requiredLevel: 13, upgradeCosts: MANSION_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  res_condominio_clube: { price: 320_000, requiredLevel: 14, upgradeCosts: [], xpOnComplete: 500, xpOnUpgrade: 0 },

  apt_pequeno: { price: 65_000, requiredLevel: 6, upgradeCosts: APARTMENT_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  apt_popular: { price: 72_000, requiredLevel: 6, upgradeCosts: APARTMENT_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  apt_misto_cafe: { price: 85_000, requiredLevel: 7, upgradeCosts: APARTMENT_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  apt_condominio: { price: 110_000, requiredLevel: 8, upgradeCosts: APARTMENT_UPGRADES, xpOnComplete: 500, xpOnUpgrade: 30 },
  apt_moderno: { price: 140_000, requiredLevel: 9, upgradeCosts: APARTMENT_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  apt_luxo: { price: 220_000, requiredLevel: 12, upgradeCosts: APARTMENT_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  apt_resort_palmeiras: { price: 280_000, requiredLevel: 13, upgradeCosts: APARTMENT_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  apt_torre: { price: 350_000, requiredLevel: 15, upgradeCosts: TOWER_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  apt_arranhaceu: { price: 480_000, requiredLevel: 18, upgradeCosts: TOWER_UPGRADES, xpOnComplete: 20, xpOnUpgrade: 30 },
  apt_complexo: { price: 650_000, requiredLevel: 20, upgradeCosts: TOWER_UPGRADES, xpOnComplete: 500, xpOnUpgrade: 30 },

  // === 5. COMÉRCIOS & EMPRESAS ===
  shop_cafe: { price: 10_000, requiredLevel: 1, upgradeCosts: defaultUpgradeScale(10_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  shop_bakery: { price: 12_000, requiredLevel: 2, upgradeCosts: defaultUpgradeScale(12_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  shop_pharmacy: { price: 16_000, requiredLevel: 2, upgradeCosts: defaultUpgradeScale(16_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  shop_moda_fashion: { price: 14_000, requiredLevel: 2, upgradeCosts: defaultUpgradeScale(14_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  shop_chocolateria: { price: 18_000, requiredLevel: 3, upgradeCosts: defaultUpgradeScale(18_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  shop_restaurant: { price: 20_000, requiredLevel: 3, upgradeCosts: defaultUpgradeScale(20_000, 4), xpOnComplete: 50, xpOnUpgrade: 35 },
  shop_gas_station: { price: 22_000, requiredLevel: 3, upgradeCosts: defaultUpgradeScale(22_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  market_super: { price: 35_000, requiredLevel: 4, upgradeCosts: defaultUpgradeScale(35_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  shop_academia: { price: 32_000, requiredLevel: 4, upgradeCosts: [], xpOnComplete: 50, xpOnUpgrade: 0 },
  shop_cinema: { price: 50_000, requiredLevel: 6, upgradeCosts: [], xpOnComplete: 60, xpOnUpgrade: 0 },
  shop_banco: { price: 80_000, requiredLevel: 8, upgradeCosts: [], xpOnComplete: 80, xpOnUpgrade: 0 },
  shop_gallery: { price: 55_000, requiredLevel: 6, upgradeCosts: defaultUpgradeScale(55_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  shop_mall_center: { price: 500_000, requiredLevel: 15, upgradeCosts: [], xpOnComplete: 500, xpOnUpgrade: 0 },
  office_tower: { price: 850_000, requiredLevel: 20, upgradeCosts: defaultUpgradeScale(850_000, 4), xpOnComplete: 80, xpOnUpgrade: 30 },

  // Indústrias & Empresas
  ind_silo: { price: 28_000, requiredLevel: 3, upgradeCosts: defaultUpgradeScale(28_000, 4), xpOnComplete: 80, xpOnUpgrade: 30 },
  warehouse_hub: { price: 45_000, requiredLevel: 5, upgradeCosts: defaultUpgradeScale(45_000, 4), xpOnComplete: 80, xpOnUpgrade: 30 },
  factory_main: { price: 65_000, requiredLevel: 6, upgradeCosts: defaultUpgradeScale(65_000, 4), xpOnComplete: 80, xpOnUpgrade: 30 },
  ind_moderna: { price: 140_000, requiredLevel: 7, upgradeCosts: defaultUpgradeScale(140_000, 4), xpOnComplete: 80, xpOnUpgrade: 30 },
  ind_logistics: { price: 95_000, requiredLevel: 8, upgradeCosts: defaultUpgradeScale(95_000, 4), xpOnComplete: 80, xpOnUpgrade: 30 },
  ind_tech_park: { price: 250_000, requiredLevel: 12, upgradeCosts: defaultUpgradeScale(250_000, 4), xpOnComplete: 80, xpOnUpgrade: 30 },
  ind_complexo_pesado: { price: 320_000, requiredLevel: 12, upgradeCosts: [], xpOnComplete: 220, xpOnUpgrade: 0 },
  ind_aircraft_hangar: { price: 420_000, requiredLevel: 15, upgradeCosts: [], xpOnComplete: 260, xpOnUpgrade: 0 },
  ind_air_cargo: { price: 580_000, requiredLevel: 16, upgradeCosts: [], xpOnComplete: 320, xpOnUpgrade: 0 },
  ind_commercial_port: { price: 240_000, requiredLevel: 8, upgradeCosts: [], xpOnComplete: 230, xpOnUpgrade: 0 },
  ind_fish_market: { price: 38_000, requiredLevel: 3, upgradeCosts: [], xpOnComplete: 65, xpOnUpgrade: 0 },
  leisure_cruise_ship: { price: 420_000, requiredLevel: 12, upgradeCosts: [], xpOnComplete: 260, xpOnUpgrade: 0 },
  leisure_cruise_terminal: { price: 130_000, requiredLevel: 7, upgradeCosts: [], xpOnComplete: 155, xpOnUpgrade: 0 },
  leisure_beach_club: { price: 15_000, requiredLevel: 2, upgradeCosts: [], xpOnComplete: 35, xpOnUpgrade: 0 },
  ind_fishing_boat: { price: 45_000, requiredLevel: 4, upgradeCosts: [], xpOnComplete: 90, xpOnUpgrade: 0 },
  ind_container_ship: { price: 480_000, requiredLevel: 14, upgradeCosts: [], xpOnComplete: 340, xpOnUpgrade: 0 },
  ind_oil_platform: { price: 780_000, requiredLevel: 18, upgradeCosts: [], xpOnComplete: 520, xpOnUpgrade: 0 },

  // === 6. SERVIÇOS PÚBLICOS ===
  service_police: { price: 15_000, requiredLevel: 3, upgradeCosts: defaultUpgradeScale(15_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },
  service_coast_guard: { price: 65_000, requiredLevel: 6, upgradeCosts: [], xpOnComplete: 140, xpOnUpgrade: 0 },
  service_school: { price: 25_000, requiredLevel: 4, upgradeCosts: defaultUpgradeScale(25_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },
  service_campus_univ: { price: 380_000, requiredLevel: 14, upgradeCosts: [], xpOnComplete: 450, xpOnUpgrade: 0 },
  service_fire: { price: 30_000, requiredLevel: 5, upgradeCosts: defaultUpgradeScale(30_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },
  service_city_hall: { price: 40_000, requiredLevel: 5, upgradeCosts: defaultUpgradeScale(40_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },
  service_public_works: { price: 35_000, requiredLevel: 5, upgradeCosts: defaultUpgradeScale(35_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },
  service_samu: { price: 45_000, requiredLevel: 6, upgradeCosts: defaultUpgradeScale(45_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },
  service_civil_defense: { price: 50_000, requiredLevel: 7, upgradeCosts: defaultUpgradeScale(50_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },
  service_security_center: { price: 75_000, requiredLevel: 10, upgradeCosts: defaultUpgradeScale(75_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },
  service_hospital: { price: 120_000, requiredLevel: 10, upgradeCosts: defaultUpgradeScale(120_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },

  // === 7. INFRAESTRUTURA (Essenciais no Nível 1!) ===
  infra_waste_company: { price: 12_000, requiredLevel: 1, upgradeCosts: defaultUpgradeScale(12_000, 4), xpOnComplete: 50, xpOnUpgrade: 30 },
  infra_ecoponto: { price: 8_000, requiredLevel: 1, upgradeCosts: defaultUpgradeScale(8_000, 3), xpOnComplete: 40, xpOnUpgrade: 30 },
  infra_water: { price: 10_000, requiredLevel: 1, upgradeCosts: defaultUpgradeScale(10_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  infra_solar: { price: 12_000, requiredLevel: 1, upgradeCosts: defaultUpgradeScale(12_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  infra_sanitation: { price: 12_000, requiredLevel: 1, upgradeCosts: defaultUpgradeScale(12_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  infra_landfill: { price: 8_000, requiredLevel: 1, upgradeCosts: defaultUpgradeScale(8_000, 3), xpOnComplete: 40, xpOnUpgrade: 30 },
  infra_parking: { price: 8_000, requiredLevel: 2, upgradeCosts: [], xpOnComplete: 20, xpOnUpgrade: 0 },
  infra_bus_stop: { price: 12_000, requiredLevel: 2, upgradeCosts: defaultUpgradeScale(12_000, 3), xpOnComplete: 40, xpOnUpgrade: 30 },
  infra_substation: { price: 18_000, requiredLevel: 3, upgradeCosts: defaultUpgradeScale(18_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  infra_wind: { price: 35_000, requiredLevel: 5, upgradeCosts: defaultUpgradeScale(35_000, 4), xpOnComplete: 40, xpOnUpgrade: 30 },
  infra_recycling: { price: 45_000, requiredLevel: 8, upgradeCosts: defaultUpgradeScale(45_000, 4), xpOnComplete: 60, xpOnUpgrade: 30 },
  infra_power: { price: 180_000, requiredLevel: 12, upgradeCosts: defaultUpgradeScale(180_000, 4), xpOnComplete: 100, xpOnUpgrade: 30 },
  infra_radar_station: { price: 140_000, requiredLevel: 10, upgradeCosts: defaultUpgradeScale(140_000, 3), xpOnComplete: 120, xpOnUpgrade: 35 },
  infra_heliport: { price: 160_000, requiredLevel: 14, upgradeCosts: [], xpOnComplete: 80, xpOnUpgrade: 0 },
  infra_rail_track: { price: 650, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  infra_train_station: { price: 420_000, requiredLevel: 12, upgradeCosts: [], xpOnComplete: 350, xpOnUpgrade: 0 },
  infra_control_tower: { price: 220_000, requiredLevel: 14, upgradeCosts: [], xpOnComplete: 180, xpOnUpgrade: 0 },
  infra_exec_hangar: { price: 360_000, requiredLevel: 15, upgradeCosts: [], xpOnComplete: 240, xpOnUpgrade: 0 },
  infra_airport_apron: { price: 480_000, requiredLevel: 18, upgradeCosts: [], xpOnComplete: 320, xpOnUpgrade: 0 },
  infra_floating_marina: { price: 85_000, requiredLevel: 5, upgradeCosts: [], xpOnComplete: 140, xpOnUpgrade: 0 },
  infra_ferry_boat: { price: 165_000, requiredLevel: 8, upgradeCosts: [], xpOnComplete: 210, xpOnUpgrade: 0 },

  // === 8. ESTRADAS ===
  road_dirt: { price: 50, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  road_rural: { price: 80, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  road_residential: { price: 120, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  road_street: { price: 150, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  road_avenue: { price: 400, requiredLevel: 2, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  road_connector: { price: 450, requiredLevel: 2, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  road_dual_avenue: { price: 650, requiredLevel: 4, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  road_highway: { price: 800, requiredLevel: 6, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  road_bridge: { price: 1_500, requiredLevel: 2, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  road_boardwalk: { price: 180, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },

  // === 10. LAZER, TURISMO, DECORAÇÃO & MEGAPROJETOS ===
  tree_cluster: { price: 100, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  deco_bosque: { price: 100, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  deco_canteiro_flores: { price: 150, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  deco_iluminacao: { price: 150, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  park_flowers: { price: 600, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 10, xpOnUpgrade: 0 },
  deco_quiosque: { price: 1_500, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 10, xpOnUpgrade: 0 },
  deco_chafariz: { price: 3_000, requiredLevel: 2, upgradeCosts: [], xpOnComplete: 10, xpOnUpgrade: 0 },
  monument_fountain: { price: 3_000, requiredLevel: 2, upgradeCosts: [], xpOnComplete: 15, xpOnUpgrade: 0 },
  deco_portal_bairro: { price: 4_500, requiredLevel: 2, upgradeCosts: [], xpOnComplete: 15, xpOnUpgrade: 0 },
  park_plaza: { price: 8_000, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 20, xpOnUpgrade: 0 },
  deco_torre_relogio: { price: 12_000, requiredLevel: 3, upgradeCosts: [], xpOnComplete: 20, xpOnUpgrade: 0 },
  monument_clock: { price: 15_000, requiredLevel: 4, upgradeCosts: [], xpOnComplete: 25, xpOnUpgrade: 0 },
  deco_obelisco: { price: 18_000, requiredLevel: 4, upgradeCosts: [], xpOnComplete: 25, xpOnUpgrade: 0 },
  monument_obelisk: { price: 24_000, requiredLevel: 5, upgradeCosts: [], xpOnComplete: 30, xpOnUpgrade: 0 },
  leisure_quadra_basquete: { price: 20_000, requiredLevel: 3, upgradeCosts: [], xpOnComplete: 30, xpOnUpgrade: 0 },
  leisure_skate: { price: 22_000, requiredLevel: 3, upgradeCosts: [], xpOnComplete: 30, xpOnUpgrade: 0 },
  leisure_tennis: { price: 28_000, requiredLevel: 4, upgradeCosts: [], xpOnComplete: 30, xpOnUpgrade: 0 },
  leisure_soccer: { price: 35_000, requiredLevel: 4, upgradeCosts: [], xpOnComplete: 35, xpOnUpgrade: 0 },
  leisure_jardim_tropical: { price: 40_000, requiredLevel: 4, upgradeCosts: [], xpOnComplete: 40, xpOnUpgrade: 0 },
  leisure_praca_fonte_imperial: { price: 45_000, requiredLevel: 5, upgradeCosts: [], xpOnComplete: 40, xpOnUpgrade: 0 },
  park_botanical: { price: 50_000, requiredLevel: 5, upgradeCosts: [], xpOnComplete: 45, xpOnUpgrade: 0 },
  park_lake: { price: 50_000, requiredLevel: 5, upgradeCosts: [], xpOnComplete: 45, xpOnUpgrade: 0 },
  leisure_parque_lago_ponte: { price: 65_000, requiredLevel: 6, upgradeCosts: [], xpOnComplete: 50, xpOnUpgrade: 0 },
  leisure_pool_club: { price: 85_000, requiredLevel: 7, upgradeCosts: [], xpOnComplete: 60, xpOnUpgrade: 0 },
  leisure_carousel: { price: 65_000, requiredLevel: 6, upgradeCosts: [], xpOnComplete: 60, xpOnUpgrade: 0 },
  leisure_viking_ship: { price: 95_000, requiredLevel: 8, upgradeCosts: [], xpOnComplete: 80, xpOnUpgrade: 0 },
  leisure_drop_tower: { price: 120_000, requiredLevel: 9, upgradeCosts: [], xpOnComplete: 90, xpOnUpgrade: 0 },
  leisure_ferris_wheel: { price: 180_000, requiredLevel: 10, upgradeCosts: [], xpOnComplete: 120, xpOnUpgrade: 0 },
  leisure_roller_coaster: { price: 320_000, requiredLevel: 12, upgradeCosts: [], xpOnComplete: 180, xpOnUpgrade: 0 },
  leisure_bumper_boats: { price: 75_000, requiredLevel: 6, upgradeCosts: [], xpOnComplete: 65, xpOnUpgrade: 0 },
  leisure_swing_carousel: { price: 85_000, requiredLevel: 7, upgradeCosts: [], xpOnComplete: 75, xpOnUpgrade: 0 },
  leisure_dragon_ship: { price: 110_000, requiredLevel: 8, upgradeCosts: [], xpOnComplete: 85, xpOnUpgrade: 0 },
  leisure_drop_festive: { price: 130_000, requiredLevel: 9, upgradeCosts: [], xpOnComplete: 95, xpOnUpgrade: 0 },
  leisure_log_flume: { price: 195_000, requiredLevel: 10, upgradeCosts: [], xpOnComplete: 130, xpOnUpgrade: 0 },
  leisure_ferris_neon: { price: 210_000, requiredLevel: 11, upgradeCosts: [], xpOnComplete: 140, xpOnUpgrade: 0 },
  leisure_steampunk_carousel: { price: 220_000, requiredLevel: 11, upgradeCosts: [], xpOnComplete: 145, xpOnUpgrade: 0 },
  leisure_great_tree_ride: { price: 240_000, requiredLevel: 12, upgradeCosts: [], xpOnComplete: 155, xpOnUpgrade: 0 },
  leisure_clock_pendulum: { price: 260_000, requiredLevel: 12, upgradeCosts: [], xpOnComplete: 165, xpOnUpgrade: 0 },
  leisure_cosmic_gyro: { price: 280_000, requiredLevel: 13, upgradeCosts: [], xpOnComplete: 175, xpOnUpgrade: 0 },
  leisure_sea_dragon: { price: 290_000, requiredLevel: 13, upgradeCosts: [], xpOnComplete: 180, xpOnUpgrade: 0 },
  leisure_titan_coaster: { price: 340_000, requiredLevel: 14, upgradeCosts: [], xpOnComplete: 200, xpOnUpgrade: 0 },
  leisure_splash_fort: { price: 115_000, requiredLevel: 8, upgradeCosts: [], xpOnComplete: 85, xpOnUpgrade: 0 },
  leisure_surf_pool: { price: 135_000, requiredLevel: 9, upgradeCosts: [], xpOnComplete: 95, xpOnUpgrade: 0 },
  leisure_wave_pool: { price: 160_000, requiredLevel: 10, upgradeCosts: [], xpOnComplete: 110, xpOnUpgrade: 0 },
  leisure_lazy_river: { price: 175_000, requiredLevel: 10, upgradeCosts: [], xpOnComplete: 115, xpOnUpgrade: 0 },
  leisure_water_racer: { price: 190_000, requiredLevel: 11, upgradeCosts: [], xpOnComplete: 125, xpOnUpgrade: 0 },
  leisure_water_tornado: { price: 230_000, requiredLevel: 12, upgradeCosts: [], xpOnComplete: 150, xpOnUpgrade: 0 },
  leisure_luxury_yacht: { price: 280_000, requiredLevel: 10, upgradeCosts: [], xpOnComplete: 180, xpOnUpgrade: 0 },
  monument_amphitheater: { price: 110_000, requiredLevel: 8, upgradeCosts: [], xpOnComplete: 80, xpOnUpgrade: 0 },
  leisure_aquapark: { price: 450_000, requiredLevel: 14, upgradeCosts: [], xpOnComplete: 150, xpOnUpgrade: 0 },

  // Decoração Urbana & Paisagismo (Novos sprites HD)
  deco_ipe_amarelo: { price: 1_500, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 15, xpOnUpgrade: 0 },
  deco_sibipiruna: { price: 1_800, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 15, xpOnUpgrade: 0 },
  deco_mobiliario_urbano: { price: 2_500, requiredLevel: 1, upgradeCosts: [], xpOnComplete: 20, xpOnUpgrade: 0 },
  deco_fonte_classica: { price: 12_000, requiredLevel: 2, upgradeCosts: [], xpOnComplete: 45, xpOnUpgrade: 0 },

  // Militar
  military_wall: { price: 500, requiredLevel: 8, upgradeCosts: [], xpOnComplete: 0, xpOnUpgrade: 0 },
  military_tower: { price: 12_000, requiredLevel: 8, upgradeCosts: [], xpOnComplete: 40, xpOnUpgrade: 0 },
  military_barracks: { price: 95_000, requiredLevel: 12, upgradeCosts: defaultUpgradeScale(95_000, 3), xpOnComplete: 100, xpOnUpgrade: 30 },
  military_base: { price: 280_000, requiredLevel: 16, upgradeCosts: defaultUpgradeScale(280_000, 3), xpOnComplete: 150, xpOnUpgrade: 30 },

  // Megaconstruções & Empreendimentos
  mega_shopping: { price: 500_000, requiredLevel: 15, upgradeCosts: [], xpOnComplete: 2_000, xpOnUpgrade: 0 },
  mega_university: { price: 450_000, requiredLevel: 18, upgradeCosts: [], xpOnComplete: 2_000, xpOnUpgrade: 0 },
  mega_condo_oasis: { price: 750_000, requiredLevel: 16, upgradeCosts: [], xpOnComplete: 500, xpOnUpgrade: 0 },
  mega_hospital_complex: { price: 800_000, requiredLevel: 22, upgradeCosts: [], xpOnComplete: 2_000, xpOnUpgrade: 0 },
  mega_stadium: { price: 900_000, requiredLevel: 20, upgradeCosts: [], xpOnComplete: 2_000, xpOnUpgrade: 0 },
  mega_skyscraper_giant: { price: 1_200_000, requiredLevel: 22, upgradeCosts: [], xpOnComplete: 2_000, xpOnUpgrade: 0 },
  mega_luxury_hotel: { price: 1_400_000, requiredLevel: 18, upgradeCosts: [], xpOnComplete: 1_500, xpOnUpgrade: 0 },
  mega_airport_terminal: { price: 3_200_000, requiredLevel: 22, upgradeCosts: [], xpOnComplete: 2_500, xpOnUpgrade: 0 },
  mega_amusement_park: { price: 2_000_000, requiredLevel: 24, upgradeCosts: [], xpOnComplete: 2_000, xpOnUpgrade: 0 },
  mega_business_hub: { price: 2_500_000, requiredLevel: 25, upgradeCosts: [], xpOnComplete: 2_000, xpOnUpgrade: 0 },
  mega_imperial_complex: { price: 2_500_000, requiredLevel: 28, upgradeCosts: [], xpOnComplete: 2_000, xpOnUpgrade: 0 },
  mega_monumental_project: { price: 8_000_000, requiredLevel: 35, upgradeCosts: [], xpOnComplete: 2_000, xpOnUpgrade: 0 },
};

/**
 * Configuração preparada para empreendimentos futuros ainda sem modelo gráfico (Seção 10).
 * Não disponibilizados para compra nesta etapa.
 */
export const FUTURE_ECONOMY_CATALOG: Record<
  string,
  { name: string; price: number; requiredLevel: number; available: false }
> = {
  future_restaurant: { name: 'Restaurante', price: 20_000, requiredLevel: 3, available: false },
  future_real_estate: { name: 'Imobiliária', price: 40_000, requiredLevel: 5, available: false },
  future_construction_co: { name: 'Construtora', price: 60_000, requiredLevel: 6, available: false },
  future_commercial_bank: { name: 'Banco Comercial (Empresa)', price: 80_000, requiredLevel: 8, available: false },
  future_dealership: { name: 'Concessionária', price: 100_000, requiredLevel: 10, available: false },
  future_health_post: { name: 'Posto de Saúde', price: 20_000, requiredLevel: 4, available: false },
  future_adv_school: { name: 'Escola Avançada', price: 90_000, requiredLevel: 12, available: false },
  future_water_reservoir: { name: 'Reservatório', price: 15_000, requiredLevel: 3, available: false },
  future_telecom_hub: { name: 'Central de Telecomunicações', price: 40_000, requiredLevel: 8, available: false },
  future_adv_water: { name: 'Estação de Água Avançada', price: 120_000, requiredLevel: 12, available: false },
  future_cinema: { name: 'Cinema', price: 50_000, requiredLevel: 6, available: false },
  future_fishing_port: { name: 'Porto Pesqueiro', price: 60_000, requiredLevel: 7, available: false },
  future_hotel: { name: 'Hotel', price: 120_000, requiredLevel: 10, available: false },
  future_marina: { name: 'Marina', price: 180_000, requiredLevel: 12, available: false },
  future_commercial_port: { name: 'Porto Comercial', price: 350_000, requiredLevel: 16, available: false },
  future_resort: { name: 'Resort', price: 1_500_000, requiredLevel: 24, available: false },
  future_jardim_real: { name: 'Condomínio Jardim Real', price: 750_000, requiredLevel: 18, available: false },
  future_reserva_imperial: { name: 'Reserva Imperial', price: 2_500_000, requiredLevel: 28, available: false },
  future_royal_district: { name: 'Royal District', price: 8_000_000, requiredLevel: 40, available: false },
  future_imperio_distritos: { name: 'Império dos Distritos', price: 25_000_000, requiredLevel: 50, available: false },
};

export function getBuildingEconomySpec(def: BuildingDefinition): BuildingEconomySpec {
  const override = BUILDING_ECONOMY_OVERRIDES[def.id];
  if (override) return override;

  // Fallback consistente caso uma nova construção seja adicionada no futuro
  const fallbackPrice = Math.max(500, def.cost * 25);
  return {
    price: fallbackPrice,
    requiredLevel: def.category === 'megastructures' ? 15 : 1,
    upgradeCosts: defaultUpgradeScale(fallbackPrice, Math.max(1, (def.maxLevel ?? 3) - 1)),
    xpOnComplete:
      def.category === 'megastructures'
        ? XP_ACTIONS.completeMegaproject
        : def.category === 'services'
        ? XP_ACTIONS.completePublicService
        : def.category === 'commercial'
        ? XP_ACTIONS.completeCommerce
        : def.category === 'industrial'
        ? XP_ACTIONS.completeBusiness
        : def.category === 'residential'
        ? XP_ACTIONS.completeHouse
        : 20,
    xpOnUpgrade: XP_ACTIONS.evolveHouse,
  };
}

export function getBuildingPrice(def: BuildingDefinition): number {
  return getBuildingEconomySpec(def).price;
}

export function getBuildingRequiredLevel(def: BuildingDefinition): number {
  return getBuildingEconomySpec(def).requiredLevel;
}

/**
 * Retorna o preço exato da evolução de `currentLevel` -> `currentLevel + 1`.
 */
export function getBuildingUpgradePrice(def: BuildingDefinition, currentLevel: number): number {
  const spec = getBuildingEconomySpec(def);
  const idx = Math.max(0, currentLevel - 1);
  if (spec.upgradeCosts.length > 0) {
    if (idx < spec.upgradeCosts.length) return spec.upgradeCosts[idx];
    const last = spec.upgradeCosts[spec.upgradeCosts.length - 1];
    return Math.round(last * Math.pow(1.45, idx - spec.upgradeCosts.length + 1));
  }
  return Math.max(1_000, Math.round(spec.price * 0.6 * currentLevel));
}

export function formatUrbanCredits(amount: number): string {
  const neg = amount < 0;
  const abs = Math.abs(Math.round(amount));
  return `${neg ? '-' : ''}$ ${abs.toLocaleString('pt-BR')}`;
}
