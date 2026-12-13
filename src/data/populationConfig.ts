import type {
  BuildingDefinition,
  BuildingOperationalState,
  PopulationDistributionConfig,
  WorkplacePriorityGroup,
} from '../types/game';

/**
 * DOMÍNIO DOS DISTRITOS — PARTE 02
 * Catálogo centralizado de população, capacidades por nível, funcionários,
 * prioridades de contratação, marcos de crescimento e estrutura financeira (Parte 03).
 */

export const DEFAULT_POPULATION_DISTRIBUTION: PopulationDistributionConfig = {
  workablePct: 0.6, // 60% aptos a trabalhar
  youthPct: 0.25, // 25% crianças e estudantes
  retiredPct: 0.15, // 15% aposentados e outros
};

export const WORKPLACE_PRIORITY_ORDER: WorkplacePriorityGroup[] = [
  'essential_utility',
  'waste',
  'public_service',
  'commerce_business',
  'tourism_leisure',
  'luxury',
];

export const WORKPLACE_GROUP_LABELS: Record<WorkplacePriorityGroup, string> = {
  essential_utility: 'Energia, Água e Esgoto',
  waste: 'Coleta e Reciclagem',
  public_service: 'Serviços Públicos',
  commerce_business: 'Comércios e Empresas',
  tourism_leisure: 'Turismo e Lazer',
  luxury: 'Condomínios e Luxo',
};

export const OPERATIONAL_STATE_LABELS: Record<BuildingOperationalState, string> = {
  under_construction: 'Em construção',
  evolving: 'Em evolução',
  awaiting_residents: 'Aguardando moradores',
  awaiting_workers: 'Aguardando funcionários',
  no_road: 'Sem acesso à rua',
  no_power: 'Sem energia',
  no_water: 'Sem água',
  no_sewage: 'Sem esgoto',
  partial_operation: 'Funcionamento parcial',
  normal_operation: 'Funcionamento normal',
  halted: 'Operação interrompida',
};

/**
 * Marcos de crescimento de população e empregos (Seção 19).
 * Cada marco concede XP apenas uma vez por cidade.
 * Nota: `pop_100` é unificado com o marco da Parte 01 para nunca duplicar XP!
 */
export interface PopulationMilestoneSpec {
  id: string;
  kind: 'population' | 'employed';
  target: number;
  xp: number;
  label: string;
}

export const POPULATION_MILESTONES: PopulationMilestoneSpec[] = [
  { id: 'pop_10', kind: 'population', target: 10, xp: 50, label: 'Primeiros 10 habitantes' },
  { id: 'pop_100', kind: 'population', target: 100, xp: 250, label: 'Primeiros 100 habitantes' },
  { id: 'pop_500', kind: 'population', target: 500, xp: 750, label: 'Primeiros 500 habitantes' },
  { id: 'pop_1000', kind: 'population', target: 1_000, xp: 1_500, label: 'Primeiros 1.000 habitantes' },
  { id: 'pop_5000', kind: 'population', target: 5_000, xp: 5_000, label: 'Primeiros 5.000 habitantes' },
  { id: 'pop_10000', kind: 'population', target: 10_000, xp: 10_000, label: 'Primeiros 10.000 habitantes' },
  { id: 'emp_100', kind: 'employed', target: 100, xp: 300, label: 'Primeiros 100 empregados' },
  { id: 'emp_500', kind: 'employed', target: 500, xp: 1_000, label: 'Primeiros 500 empregados' },
  { id: 'emp_1000', kind: 'employed', target: 1_000, xp: 2_500, label: 'Primeiros 1.000 empregados' },
];

export interface BuildingPopulationSpec {
  /** Capacidade residencial por nível (índice 0 = Nível 1) */
  residentsByLevel: number[];
  /** Capacidade de funcionários por nível (índice 0 = Nível 1) */
  workersByLevel: number[];
  priorityGroup: WorkplacePriorityGroup | null;
  /** Instalação essencial que opera provisoriamente no início antes de existirem trabalhadores */
  isEssentialBootstrap?: boolean;
  /** Preparação financeira para a Parte 03 (sem cobrança nesta etapa) */
  hourlyWagePerWorker: number;
  maxHourlyRevenue: number;
  hourlyMaintenanceCost: number;
}

const POP_HOUSE_RES = [4, 6, 8, 10, 12];
const MED_HOUSE_RES = [6, 9, 12, 16, 20];
const HIGH_HOUSE_RES = [8, 12, 16, 22, 28, 34, 40, 48];
const MANSION_RES = [12, 18, 24, 32, 42, 54, 68, 84];

const APT_SMALL_RES = [24, 40, 60, 90, 130, 180];
const APT_SMALL_WORKERS = [2, 4, 6, 8, 10, 12];

const APT_MED_RES = [60, 85, 115, 145, 180, 220];
const APT_MED_WORKERS = [4, 6, 8, 10, 12, 15];

const APT_LARGE_RES = [100, 130, 165, 200, 240, 290];
const APT_LARGE_WORKERS = [8, 10, 12, 14, 16, 20];

const APT_TOWER_RES = [180, 230, 290, 360, 440, 520];
const APT_TOWER_WORKERS = [12, 15, 18, 22, 26, 30];

function scaleStaff(base: number, levels = 5): number[] {
  if (base <= 0) return [0];
  return Array.from({ length: levels }, (_, i) => Math.max(base, Math.round(base * (1 + i * 0.35))));
}

/**
 * Configuração individual por construção existente (Seções 3, 4, 7, 8, 9, 10, 20).
 */
export const BUILDING_POP_SPECS: Record<string, BuildingPopulationSpec> = {
  // === 3 & 4. RESIDENCIAIS ===
  pop_vila: { residentsByLevel: POP_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 120, hourlyMaintenanceCost: 12 },
  pop_alvorada: { residentsByLevel: POP_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 120, hourlyMaintenanceCost: 12 },
  pop_jardim: { residentsByLevel: POP_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 130, hourlyMaintenanceCost: 14 },
  pop_geminada: { residentsByLevel: POP_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 140, hourlyMaintenanceCost: 15 },
  pop_varanda: { residentsByLevel: POP_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 150, hourlyMaintenanceCost: 16 },

  med_suburbana: { residentsByLevel: MED_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 280, hourlyMaintenanceCost: 28 },
  med_hortensia: { residentsByLevel: MED_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 290, hourlyMaintenanceCost: 28 },
  med_gourmet: { residentsByLevel: MED_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 310, hourlyMaintenanceCost: 30 },
  med_colonial: { residentsByLevel: MED_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 320, hourlyMaintenanceCost: 32 },
  med_prado: { residentsByLevel: MED_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 330, hourlyMaintenanceCost: 32 },
  mod_brownstone: { residentsByLevel: MED_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 360, hourlyMaintenanceCost: 36 },
  mod_german_house: { residentsByLevel: MED_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 360, hourlyMaintenanceCost: 36 },
  res_geminado_colonial: { residentsByLevel: [8, 12, 16, 20, 24], workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 380, hourlyMaintenanceCost: 38 },
  res_evolucao_real: { residentsByLevel: [6, 10, 14, 20, 28], workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 450, hourlyMaintenanceCost: 42 },

  high_contemporanea: { residentsByLevel: HIGH_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 620, hourlyMaintenanceCost: 65 },
  high_horizonte: { residentsByLevel: HIGH_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 650, hourlyMaintenanceCost: 68 },
  high_terracos: { residentsByLevel: HIGH_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 680, hourlyMaintenanceCost: 70 },
  high_neoclassica: { residentsByLevel: HIGH_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 710, hourlyMaintenanceCost: 72 },
  high_bosque: { residentsByLevel: HIGH_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 740, hourlyMaintenanceCost: 75 },
  mod_modern_house: { residentsByLevel: HIGH_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 690, hourlyMaintenanceCost: 70 },
  res_moderna_garagem: { residentsByLevel: HIGH_HOUSE_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 720, hourlyMaintenanceCost: 72 },

  man_imperial: { residentsByLevel: MANSION_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 1_450, hourlyMaintenanceCost: 160 },
  man_resort: { residentsByLevel: MANSION_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 1_550, hourlyMaintenanceCost: 170 },
  man_mediterranea: { residentsByLevel: MANSION_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 1_650, hourlyMaintenanceCost: 180 },
  man_belvedere: { residentsByLevel: MANSION_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 1_800, hourlyMaintenanceCost: 195 },
  man_mirante: { residentsByLevel: MANSION_RES, workersByLevel: [0], priorityGroup: null, hourlyWagePerWorker: 0, maxHourlyRevenue: 1_950, hourlyMaintenanceCost: 210 },
  res_condominio_clube: { residentsByLevel: [120], workersByLevel: [15], priorityGroup: 'luxury', hourlyWagePerWorker: 45, maxHourlyRevenue: 3_600, hourlyMaintenanceCost: 480 },

  apt_pequeno: { residentsByLevel: APT_SMALL_RES, workersByLevel: APT_SMALL_WORKERS, priorityGroup: 'luxury', hourlyWagePerWorker: 35, maxHourlyRevenue: 980, hourlyMaintenanceCost: 140 },
  apt_popular: { residentsByLevel: APT_SMALL_RES, workersByLevel: APT_SMALL_WORKERS, priorityGroup: 'luxury', hourlyWagePerWorker: 35, maxHourlyRevenue: 1_050, hourlyMaintenanceCost: 150 },
  apt_misto_cafe: { residentsByLevel: APT_SMALL_RES, workersByLevel: [4, 6, 8, 10, 12, 14], priorityGroup: 'luxury', hourlyWagePerWorker: 38, maxHourlyRevenue: 1_350, hourlyMaintenanceCost: 180 },
  apt_condominio: { residentsByLevel: APT_MED_RES, workersByLevel: APT_MED_WORKERS, priorityGroup: 'luxury', hourlyWagePerWorker: 40, maxHourlyRevenue: 1_900, hourlyMaintenanceCost: 240 },
  apt_moderno: { residentsByLevel: APT_MED_RES, workersByLevel: APT_MED_WORKERS, priorityGroup: 'luxury', hourlyWagePerWorker: 42, maxHourlyRevenue: 2_200, hourlyMaintenanceCost: 280 },
  apt_luxo: { residentsByLevel: APT_LARGE_RES, workersByLevel: APT_LARGE_WORKERS, priorityGroup: 'luxury', hourlyWagePerWorker: 48, maxHourlyRevenue: 3_400, hourlyMaintenanceCost: 420 },
  apt_resort_palmeiras: { residentsByLevel: APT_LARGE_RES, workersByLevel: APT_LARGE_WORKERS, priorityGroup: 'luxury', hourlyWagePerWorker: 50, maxHourlyRevenue: 3_800, hourlyMaintenanceCost: 460 },
  apt_torre: { residentsByLevel: APT_TOWER_RES, workersByLevel: APT_TOWER_WORKERS, priorityGroup: 'luxury', hourlyWagePerWorker: 52, maxHourlyRevenue: 5_200, hourlyMaintenanceCost: 620 },
  apt_arranhaceu: { residentsByLevel: APT_TOWER_RES, workersByLevel: APT_TOWER_WORKERS, priorityGroup: 'luxury', hourlyWagePerWorker: 55, maxHourlyRevenue: 6_400, hourlyMaintenanceCost: 760 },
  apt_complexo: { residentsByLevel: [350], workersByLevel: [40], priorityGroup: 'luxury', hourlyWagePerWorker: 55, maxHourlyRevenue: 9_800, hourlyMaintenanceCost: 1_200 },

  // === 7. COMÉRCIOS & EMPRESAS ===
  shop_cafe: { residentsByLevel: [0], workersByLevel: scaleStaff(2), priorityGroup: 'commerce_business', hourlyWagePerWorker: 25, maxHourlyRevenue: 320, hourlyMaintenanceCost: 40 },
  shop_bakery: { residentsByLevel: [0], workersByLevel: scaleStaff(4), priorityGroup: 'commerce_business', hourlyWagePerWorker: 26, maxHourlyRevenue: 480, hourlyMaintenanceCost: 55 },
  shop_pharmacy: { residentsByLevel: [0], workersByLevel: scaleStaff(6), priorityGroup: 'commerce_business', hourlyWagePerWorker: 30, maxHourlyRevenue: 640, hourlyMaintenanceCost: 75 },
  shop_moda_fashion: { residentsByLevel: [0], workersByLevel: scaleStaff(4), priorityGroup: 'commerce_business', hourlyWagePerWorker: 28, maxHourlyRevenue: 560, hourlyMaintenanceCost: 65 },
  shop_chocolateria: { residentsByLevel: [0], workersByLevel: scaleStaff(5), priorityGroup: 'commerce_business', hourlyWagePerWorker: 29, maxHourlyRevenue: 680, hourlyMaintenanceCost: 72 },
  shop_restaurant: { residentsByLevel: [0], workersByLevel: [4, 6, 10, 16, 24], priorityGroup: 'commerce_business', hourlyWagePerWorker: 30, maxHourlyRevenue: 1_200, hourlyMaintenanceCost: 120 },
  shop_gas_station: { residentsByLevel: [0], workersByLevel: scaleStaff(6), priorityGroup: 'commerce_business', hourlyWagePerWorker: 28, maxHourlyRevenue: 760, hourlyMaintenanceCost: 90 },
  market_super: { residentsByLevel: [0], workersByLevel: scaleStaff(12), priorityGroup: 'commerce_business', hourlyWagePerWorker: 30, maxHourlyRevenue: 1_350, hourlyMaintenanceCost: 160 },
  shop_academia: { residentsByLevel: [0], workersByLevel: [10], priorityGroup: 'commerce_business', hourlyWagePerWorker: 30, maxHourlyRevenue: 1_250, hourlyMaintenanceCost: 140 },
  shop_cinema: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 1_750, hourlyMaintenanceCost: 190 },
  shop_banco: { residentsByLevel: [0], workersByLevel: [16], priorityGroup: 'commerce_business', hourlyWagePerWorker: 42, maxHourlyRevenue: 2_800, hourlyMaintenanceCost: 260 },
  shop_gallery: { residentsByLevel: [0], workersByLevel: scaleStaff(20), priorityGroup: 'commerce_business', hourlyWagePerWorker: 32, maxHourlyRevenue: 2_100, hourlyMaintenanceCost: 240 },
  shop_mall_center: { residentsByLevel: [0], workersByLevel: [100], priorityGroup: 'commerce_business', hourlyWagePerWorker: 36, maxHourlyRevenue: 10_500, hourlyMaintenanceCost: 1_200 },
  office_tower: { residentsByLevel: [0], workersByLevel: scaleStaff(180), priorityGroup: 'commerce_business', hourlyWagePerWorker: 55, maxHourlyRevenue: 15_500, hourlyMaintenanceCost: 1_650 },

  ind_silo: { residentsByLevel: [0], workersByLevel: scaleStaff(8), priorityGroup: 'commerce_business', hourlyWagePerWorker: 30, maxHourlyRevenue: 920, hourlyMaintenanceCost: 110 },
  warehouse_hub: { residentsByLevel: [0], workersByLevel: scaleStaff(20), priorityGroup: 'commerce_business', hourlyWagePerWorker: 32, maxHourlyRevenue: 1_950, hourlyMaintenanceCost: 220 },
  factory_main: { residentsByLevel: [0], workersByLevel: scaleStaff(30), priorityGroup: 'commerce_business', hourlyWagePerWorker: 34, maxHourlyRevenue: 2_850, hourlyMaintenanceCost: 340 },
  ind_moderna: { residentsByLevel: [0], workersByLevel: scaleStaff(45), priorityGroup: 'commerce_business', hourlyWagePerWorker: 40, maxHourlyRevenue: 5_200, hourlyMaintenanceCost: 540 },
  ind_logistics: { residentsByLevel: [0], workersByLevel: scaleStaff(40), priorityGroup: 'commerce_business', hourlyWagePerWorker: 36, maxHourlyRevenue: 3_700, hourlyMaintenanceCost: 420 },
  ind_tech_park: { residentsByLevel: [0], workersByLevel: scaleStaff(40), priorityGroup: 'commerce_business', hourlyWagePerWorker: 55, maxHourlyRevenue: 6_200, hourlyMaintenanceCost: 680 },
  ind_complexo_pesado: { residentsByLevel: [0], workersByLevel: [90], priorityGroup: 'commerce_business', hourlyWagePerWorker: 42, maxHourlyRevenue: 11_500, hourlyMaintenanceCost: 1_250 },
  ind_aircraft_hangar: { residentsByLevel: [0], workersByLevel: [50], priorityGroup: 'commerce_business', hourlyWagePerWorker: 52, maxHourlyRevenue: 8_400, hourlyMaintenanceCost: 920 },
  ind_air_cargo: { residentsByLevel: [0], workersByLevel: [65], priorityGroup: 'commerce_business', hourlyWagePerWorker: 48, maxHourlyRevenue: 10_200, hourlyMaintenanceCost: 1_100 },
  ind_commercial_port: { residentsByLevel: [0], workersByLevel: [36], priorityGroup: 'commerce_business', hourlyWagePerWorker: 38, maxHourlyRevenue: 5_400, hourlyMaintenanceCost: 560 },
  ind_fish_market: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'commerce_business', hourlyWagePerWorker: 30, maxHourlyRevenue: 1_650, hourlyMaintenanceCost: 155 },
  leisure_cruise_ship: { residentsByLevel: [0], workersByLevel: [36], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 42, maxHourlyRevenue: 6_800, hourlyMaintenanceCost: 740 },
  leisure_cruise_terminal: { residentsByLevel: [0], workersByLevel: [22], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 34, maxHourlyRevenue: 3_100, hourlyMaintenanceCost: 390 },
  leisure_beach_club: { residentsByLevel: [0], workersByLevel: [4], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 28, maxHourlyRevenue: 540, hourlyMaintenanceCost: 52 },
  ind_fishing_boat: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'commerce_business', hourlyWagePerWorker: 30, maxHourlyRevenue: 1_450, hourlyMaintenanceCost: 160 },
  ind_container_ship: { residentsByLevel: [0], workersByLevel: [48], priorityGroup: 'commerce_business', hourlyWagePerWorker: 46, maxHourlyRevenue: 9_800, hourlyMaintenanceCost: 1_050 },
  ind_oil_platform: { residentsByLevel: [0], workersByLevel: [70], priorityGroup: 'commerce_business', hourlyWagePerWorker: 56, maxHourlyRevenue: 15_200, hourlyMaintenanceCost: 1_650 },

  // === 8. SERVIÇOS PÚBLICOS ===
  service_police: { residentsByLevel: [0], workersByLevel: scaleStaff(6), priorityGroup: 'public_service', hourlyWagePerWorker: 38, maxHourlyRevenue: 0, hourlyMaintenanceCost: 120 },
  service_coast_guard: { residentsByLevel: [0], workersByLevel: [18], priorityGroup: 'public_service', hourlyWagePerWorker: 44, maxHourlyRevenue: 0, hourlyMaintenanceCost: 260 },
  service_security_center: { residentsByLevel: [0], workersByLevel: scaleStaff(10), priorityGroup: 'public_service', hourlyWagePerWorker: 42, maxHourlyRevenue: 0, hourlyMaintenanceCost: 220 },
  service_fire: { residentsByLevel: [0], workersByLevel: scaleStaff(12), priorityGroup: 'public_service', hourlyWagePerWorker: 40, maxHourlyRevenue: 0, hourlyMaintenanceCost: 200 },
  service_samu: { residentsByLevel: [0], workersByLevel: scaleStaff(12), priorityGroup: 'public_service', hourlyWagePerWorker: 42, maxHourlyRevenue: 0, hourlyMaintenanceCost: 240 },
  service_civil_defense: { residentsByLevel: [0], workersByLevel: scaleStaff(10), priorityGroup: 'public_service', hourlyWagePerWorker: 40, maxHourlyRevenue: 0, hourlyMaintenanceCost: 190 },
  service_public_works: { residentsByLevel: [0], workersByLevel: scaleStaff(10), priorityGroup: 'public_service', hourlyWagePerWorker: 34, maxHourlyRevenue: 0, hourlyMaintenanceCost: 160 },
  service_school: { residentsByLevel: [0], workersByLevel: scaleStaff(15), priorityGroup: 'public_service', hourlyWagePerWorker: 36, maxHourlyRevenue: 0, hourlyMaintenanceCost: 220 },
  service_campus_univ: { residentsByLevel: [0], workersByLevel: [80], priorityGroup: 'public_service', hourlyWagePerWorker: 50, maxHourlyRevenue: 0, hourlyMaintenanceCost: 1_100 },
  service_city_hall: { residentsByLevel: [0], workersByLevel: scaleStaff(20), priorityGroup: 'public_service', hourlyWagePerWorker: 45, maxHourlyRevenue: 0, hourlyMaintenanceCost: 350 },
  service_hospital: { residentsByLevel: [0], workersByLevel: scaleStaff(50), priorityGroup: 'public_service', hourlyWagePerWorker: 50, maxHourlyRevenue: 0, hourlyMaintenanceCost: 680 },

  // === 9. INFRAESTRUTURA ===
  infra_solar: { residentsByLevel: [0], workersByLevel: scaleStaff(2), priorityGroup: 'essential_utility', isEssentialBootstrap: true, hourlyWagePerWorker: 35, maxHourlyRevenue: 0, hourlyMaintenanceCost: 70 },
  infra_water: { residentsByLevel: [0], workersByLevel: scaleStaff(2), priorityGroup: 'essential_utility', isEssentialBootstrap: true, hourlyWagePerWorker: 35, maxHourlyRevenue: 0, hourlyMaintenanceCost: 65 },
  infra_sanitation: { residentsByLevel: [0], workersByLevel: scaleStaff(2), priorityGroup: 'essential_utility', isEssentialBootstrap: true, hourlyWagePerWorker: 35, maxHourlyRevenue: 0, hourlyMaintenanceCost: 75 },
  infra_waste_company: { residentsByLevel: [0], workersByLevel: scaleStaff(6), priorityGroup: 'waste', isEssentialBootstrap: true, hourlyWagePerWorker: 30, maxHourlyRevenue: 0, hourlyMaintenanceCost: 80 },
  infra_ecoponto: { residentsByLevel: [0], workersByLevel: scaleStaff(2), priorityGroup: 'waste', hourlyWagePerWorker: 28, maxHourlyRevenue: 0, hourlyMaintenanceCost: 50 },
  infra_landfill: { residentsByLevel: [0], workersByLevel: scaleStaff(2), priorityGroup: 'waste', hourlyWagePerWorker: 28, maxHourlyRevenue: 0, hourlyMaintenanceCost: 60 },
  infra_substation: { residentsByLevel: [0], workersByLevel: scaleStaff(4), priorityGroup: 'essential_utility', hourlyWagePerWorker: 38, maxHourlyRevenue: 0, hourlyMaintenanceCost: 90 },
  infra_wind: { residentsByLevel: [0], workersByLevel: scaleStaff(6), priorityGroup: 'essential_utility', isEssentialBootstrap: true, hourlyWagePerWorker: 40, maxHourlyRevenue: 0, hourlyMaintenanceCost: 120 },
  infra_recycling: { residentsByLevel: [0], workersByLevel: scaleStaff(15), priorityGroup: 'waste', hourlyWagePerWorker: 32, maxHourlyRevenue: 280, hourlyMaintenanceCost: 160 },
  infra_power: { residentsByLevel: [0], workersByLevel: scaleStaff(40), priorityGroup: 'essential_utility', isEssentialBootstrap: true, hourlyWagePerWorker: 45, maxHourlyRevenue: 0, hourlyMaintenanceCost: 480 },
  infra_parking: { residentsByLevel: [0], workersByLevel: [2], priorityGroup: 'commerce_business', hourlyWagePerWorker: 24, maxHourlyRevenue: 160, hourlyMaintenanceCost: 30 },
  infra_bus_stop: { residentsByLevel: [0], workersByLevel: [4], priorityGroup: 'public_service', hourlyWagePerWorker: 30, maxHourlyRevenue: 0, hourlyMaintenanceCost: 85 },
  infra_heliport: { residentsByLevel: [0], workersByLevel: [16], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 48, maxHourlyRevenue: 1_250, hourlyMaintenanceCost: 310 },
  infra_train_station: { residentsByLevel: [0], workersByLevel: [45], priorityGroup: 'public_service', hourlyWagePerWorker: 40, maxHourlyRevenue: 2_800, hourlyMaintenanceCost: 650 },
  infra_control_tower: { residentsByLevel: [0], workersByLevel: [18], priorityGroup: 'public_service', hourlyWagePerWorker: 55, maxHourlyRevenue: 0, hourlyMaintenanceCost: 420 },
  infra_exec_hangar: { residentsByLevel: [0], workersByLevel: [24], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 52, maxHourlyRevenue: 3_600, hourlyMaintenanceCost: 580 },
  infra_airport_apron: { residentsByLevel: [0], workersByLevel: [35], priorityGroup: 'public_service', hourlyWagePerWorker: 46, maxHourlyRevenue: 0, hourlyMaintenanceCost: 680 },
  infra_floating_marina: { residentsByLevel: [0], workersByLevel: [16], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 34, maxHourlyRevenue: 1_650, hourlyMaintenanceCost: 220 },
  infra_ferry_boat: { residentsByLevel: [0], workersByLevel: [24], priorityGroup: 'public_service', hourlyWagePerWorker: 38, maxHourlyRevenue: 2_200, hourlyMaintenanceCost: 340 },
  infra_radar_station: { residentsByLevel: [0], workersByLevel: scaleStaff(14), priorityGroup: 'essential_utility', hourlyWagePerWorker: 50, maxHourlyRevenue: 0, hourlyMaintenanceCost: 320 },

  // === 10. TURISMO, LAZER & MEGAPROJETOS ===
  leisure_pool_club: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 30, maxHourlyRevenue: 900, hourlyMaintenanceCost: 160 },
  leisure_carousel: { residentsByLevel: [0], workersByLevel: [6], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 28, maxHourlyRevenue: 650, hourlyMaintenanceCost: 110 },
  leisure_viking_ship: { residentsByLevel: [0], workersByLevel: [8], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 30, maxHourlyRevenue: 980, hourlyMaintenanceCost: 165 },
  leisure_drop_tower: { residentsByLevel: [0], workersByLevel: [8], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 1_250, hourlyMaintenanceCost: 210 },
  leisure_ferris_wheel: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 1_900, hourlyMaintenanceCost: 290 },
  leisure_roller_coaster: { residentsByLevel: [0], workersByLevel: [20], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 35, maxHourlyRevenue: 3_400, hourlyMaintenanceCost: 480 },
  leisure_bumper_boats: { residentsByLevel: [0], workersByLevel: [6], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 28, maxHourlyRevenue: 780, hourlyMaintenanceCost: 130 },
  leisure_swing_carousel: { residentsByLevel: [0], workersByLevel: [8], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 28, maxHourlyRevenue: 900, hourlyMaintenanceCost: 150 },
  leisure_dragon_ship: { residentsByLevel: [0], workersByLevel: [8], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 30, maxHourlyRevenue: 1_100, hourlyMaintenanceCost: 180 },
  leisure_drop_festive: { residentsByLevel: [0], workersByLevel: [8], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 1_350, hourlyMaintenanceCost: 220 },
  leisure_log_flume: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 2_100, hourlyMaintenanceCost: 310 },
  leisure_ferris_neon: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 2_250, hourlyMaintenanceCost: 320 },
  leisure_steampunk_carousel: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 34, maxHourlyRevenue: 2_400, hourlyMaintenanceCost: 350 },
  leisure_great_tree_ride: { residentsByLevel: [0], workersByLevel: [14], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 34, maxHourlyRevenue: 2_600, hourlyMaintenanceCost: 370 },
  leisure_clock_pendulum: { residentsByLevel: [0], workersByLevel: [14], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 35, maxHourlyRevenue: 2_800, hourlyMaintenanceCost: 400 },
  leisure_cosmic_gyro: { residentsByLevel: [0], workersByLevel: [14], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 36, maxHourlyRevenue: 3_050, hourlyMaintenanceCost: 430 },
  leisure_sea_dragon: { residentsByLevel: [0], workersByLevel: [16], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 36, maxHourlyRevenue: 3_200, hourlyMaintenanceCost: 450 },
  leisure_titan_coaster: { residentsByLevel: [0], workersByLevel: [18], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 38, maxHourlyRevenue: 3_750, hourlyMaintenanceCost: 520 },
  leisure_splash_fort: { residentsByLevel: [0], workersByLevel: [10], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 30, maxHourlyRevenue: 1_250, hourlyMaintenanceCost: 200 },
  leisure_surf_pool: { residentsByLevel: [0], workersByLevel: [8], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 30, maxHourlyRevenue: 1_450, hourlyMaintenanceCost: 230 },
  leisure_wave_pool: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 1_750, hourlyMaintenanceCost: 270 },
  leisure_lazy_river: { residentsByLevel: [0], workersByLevel: [10], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 1_850, hourlyMaintenanceCost: 280 },
  leisure_water_racer: { residentsByLevel: [0], workersByLevel: [12], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 2_050, hourlyMaintenanceCost: 300 },
  leisure_water_tornado: { residentsByLevel: [0], workersByLevel: [14], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 34, maxHourlyRevenue: 2_500, hourlyMaintenanceCost: 360 },
  leisure_luxury_yacht: { residentsByLevel: [0], workersByLevel: [14], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 42, maxHourlyRevenue: 3_600, hourlyMaintenanceCost: 420 },
  monument_amphitheater: { residentsByLevel: [0], workersByLevel: [15], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 32, maxHourlyRevenue: 1_100, hourlyMaintenanceCost: 180 },
  leisure_aquapark: { residentsByLevel: [0], workersByLevel: [60], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 34, maxHourlyRevenue: 5_400, hourlyMaintenanceCost: 680 },

  military_tower: { residentsByLevel: [0], workersByLevel: [4], priorityGroup: 'public_service', hourlyWagePerWorker: 40, maxHourlyRevenue: 0, hourlyMaintenanceCost: 90 },
  military_barracks: { residentsByLevel: [0], workersByLevel: scaleStaff(25), priorityGroup: 'public_service', hourlyWagePerWorker: 42, maxHourlyRevenue: 0, hourlyMaintenanceCost: 320 },
  military_base: { residentsByLevel: [0], workersByLevel: scaleStaff(80), priorityGroup: 'public_service', hourlyWagePerWorker: 48, maxHourlyRevenue: 0, hourlyMaintenanceCost: 920 },

  mega_shopping: { residentsByLevel: [0], workersByLevel: [100], priorityGroup: 'commerce_business', hourlyWagePerWorker: 36, maxHourlyRevenue: 10_500, hourlyMaintenanceCost: 1_200 },
  mega_business_hub: { residentsByLevel: [0], workersByLevel: [350], priorityGroup: 'commerce_business', hourlyWagePerWorker: 58, maxHourlyRevenue: 32_000, hourlyMaintenanceCost: 3_600 },
  mega_university: { residentsByLevel: [0], workersByLevel: [100], priorityGroup: 'public_service', hourlyWagePerWorker: 52, maxHourlyRevenue: 0, hourlyMaintenanceCost: 1_400 },
  mega_hospital_complex: { residentsByLevel: [0], workersByLevel: [120], priorityGroup: 'public_service', hourlyWagePerWorker: 55, maxHourlyRevenue: 0, hourlyMaintenanceCost: 1_750 },
  mega_stadium: { residentsByLevel: [0], workersByLevel: [100], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 38, maxHourlyRevenue: 11_000, hourlyMaintenanceCost: 1_350 },
  mega_amusement_park: { residentsByLevel: [0], workersByLevel: [180], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 38, maxHourlyRevenue: 20_000, hourlyMaintenanceCost: 2_400 },
  mega_condo_oasis: { residentsByLevel: [350], workersByLevel: [40], priorityGroup: 'luxury', hourlyWagePerWorker: 52, maxHourlyRevenue: 9_600, hourlyMaintenanceCost: 1_150 },
  mega_skyscraper_giant: { residentsByLevel: [450], workersByLevel: [60], priorityGroup: 'luxury', hourlyWagePerWorker: 55, maxHourlyRevenue: 14_000, hourlyMaintenanceCost: 1_600 },
  mega_luxury_hotel: { residentsByLevel: [0], workersByLevel: [120], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 44, maxHourlyRevenue: 16_500, hourlyMaintenanceCost: 1_950 },
  mega_airport_terminal: { residentsByLevel: [0], workersByLevel: [220], priorityGroup: 'tourism_leisure', hourlyWagePerWorker: 52, maxHourlyRevenue: 28_000, hourlyMaintenanceCost: 3_400 },
  mega_imperial_complex: { residentsByLevel: [1_200], workersByLevel: [150], priorityGroup: 'luxury', hourlyWagePerWorker: 60, maxHourlyRevenue: 38_000, hourlyMaintenanceCost: 4_200 },
  mega_monumental_project: { residentsByLevel: [3_000], workersByLevel: [300], priorityGroup: 'luxury', hourlyWagePerWorker: 65, maxHourlyRevenue: 92_000, hourlyMaintenanceCost: 9_800 },
};

/**
 * Valores preparados para construções futuras (não disponibilizadas antecipadamente — Seções 3, 7–10).
 */
export const FUTURE_POPULATION_STAFF_CATALOG = {
  future_jardim_real: { residents: 120, workers: 15 },
  future_reserva_imperial: { residents: 350, workers: 40 },
  future_royal_district: { residents: 1_200, workers: 150 },
  future_imperio_distritos: { residents: 3_000, workers: 300 },
  future_cinema: { residents: 0, workers: 12 },
  future_museum: { residents: 0, workers: 15 },
  future_hotel: { residents: 0, workers: 30 },
  future_fishing_port: { residents: 0, workers: 20 },
  future_marina: { residents: 0, workers: 25 },
  future_commercial_port: { residents: 0, workers: 80 },
  future_zoo: { residents: 0, workers: 70 },
  future_resort: { residents: 0, workers: 120 },
  future_cruise_terminal: { residents: 0, workers: 200 },
} as const;

export function getBuildingPopulationSpec(def: BuildingDefinition): BuildingPopulationSpec {
  const exact = BUILDING_POP_SPECS[def.id];
  if (exact) return exact;

  // Parques, praças, decorações, estradas e monumentos simples não exigem funcionários
  if (def.isRoad || def.category === 'decoration' || def.category === 'leisure') {
    return {
      residentsByLevel: [0],
      workersByLevel: [0],
      priorityGroup: null,
      hourlyWagePerWorker: 0,
      maxHourlyRevenue: 0,
      hourlyMaintenanceCost: Math.max(0, def.maintenance * 5),
    };
  }

  return {
    residentsByLevel: def.populationCap > 0 ? [def.populationCap] : [0],
    workersByLevel: def.jobs > 0 ? scaleStaff(def.jobs) : [0],
    priorityGroup:
      def.category === 'services'
        ? 'public_service'
        : def.category === 'commercial' || def.category === 'industrial'
        ? 'commerce_business'
        : def.category === 'infrastructure'
        ? 'essential_utility'
        : null,
    hourlyWagePerWorker: def.jobs > 0 ? 32 : 0,
    maxHourlyRevenue: def.category === 'commercial' || def.category === 'industrial' ? def.jobs * 80 : 0,
    hourlyMaintenanceCost: Math.max(10, def.maintenance * 8),
  };
}

export function getResidentialCapacityForLevel(def: BuildingDefinition, level: number): number {
  const spec = getBuildingPopulationSpec(def);
  const arr = spec.residentsByLevel;
  if (arr.length === 0) return 0;
  const idx = Math.max(0, Math.min(arr.length - 1, level - 1));
  return arr[idx];
}

export function getStaffCapacityForLevel(def: BuildingDefinition, level: number): number {
  const spec = getBuildingPopulationSpec(def);
  const arr = spec.workersByLevel;
  if (arr.length === 0) return 0;
  const idx = Math.max(0, Math.min(arr.length - 1, level - 1));
  return arr[idx];
}
