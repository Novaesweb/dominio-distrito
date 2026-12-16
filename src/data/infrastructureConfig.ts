import type {
  BuildingDefinition,
  InfraBuildTool,
  InfraLayerView,
  InfrastructureSubcategory,
  NeedKey,
} from '../types/game';
import { getBuildingFootprint } from '../engine/footprint';
import { NETWORK_TOOL_PRICES } from './economyCatalog';
import { getResidentialCapacityForLevel, getStaffCapacityForLevel } from './populationConfig';

/**
 * Catálogo configurável de capacidades, consumos e raios de conexão (Seção 14).
 * Todos os valores podem ser ajustados aqui sem alterar o motor principal.
 */
export const INFRA_CONFIG = {
  /** Mínimo de trechos conectados para uma rua contar como malha viária ativa (evita 1 tile isolado) */
  minConnectedRoadTiles: 2,
  /** Distância máxima automática de uma construção até rede elétrica ativa */
  powerAutoConnectDist: 6,
  /** Distância ampliada ao redor de torres de transmissão / subestações */
  powerSubstationConnectDist: 8,
  /** Distância máxima automática de uma construção até tubulação azul de água ativa */
  waterAutoConnectDist: 6,
  /** Distância máxima automática de uma construção até tubulação roxa de esgoto ativa */
  sewageAutoConnectDist: 6,
  /** Distância máxima automática até fibra óptica subterrânea ativa */
  fiberAutoConnectDist: 2,
  /** Raio regional de uma antena de internet */
  antennaCoverageRadius: 9,
  /** Capacidade de construções por antena de internet */
  antennaBuildingCapacity: 28,
  /** Capacidade de coleta por caminhão de lixo */
  truckWasteCapacity: 40,
  /** Distância máxima para considerar comércio / lazer próximo */
  commerceLeisureRadius: 10,
};

export interface BuildingResourceProfile {
  maxPopulation: number;
  maxJobs: number;
  powerDemand: number;
  waterDemand: number;
  sewageGenerated: number;
  wasteGenerated: number;
  powerCapacity: number;
  waterCapacity: number;
  sewageCapacity: number;
  wasteCapacity: number;
  internetCapacity: number;
  serviceCapacity: number;
  serviceRadius: number;
}

/**
 * Calcula capacidade real e demanda configurável por categoria, subcategoria, porte e nível.
 */
export function getBuildingResourceProfile(
  def: BuildingDefinition,
  level = 1
): BuildingResourceProfile {
  const safeLvl = Math.max(1, level);
  const lvlScale = 1 + (safeLvl - 1) * 0.35;
  const infraLvlScale = 1 + (safeLvl - 1) * 0.85;
  const { w, h } = getBuildingFootprint(def);
  const area = w * h;

  // 1. Capacidade populacional e de funcionários centralizada (Parte 02)
  const maxPopulation = getResidentialCapacityForLevel(def, safeLvl);
  const maxJobs = getStaffCapacityForLevel(def, safeLvl);

  // 2. Capacidades finitas das instalações fornecedoras (escalam com evolução!)
  let powerCapacity = 0;
  let waterCapacity = 0;
  let sewageCapacity = 0;
  let wasteCapacity = 0;
  let internetCapacity = 0;
  let serviceCapacity = 0;
  let serviceRadius = def.serviceRadius ?? 9;

  switch (def.id) {
    case 'infra_power':
      powerCapacity = Math.round(160 * infraLvlScale);
      break;
    case 'infra_solar':
      powerCapacity = Math.round(210 * infraLvlScale);
      break;
    case 'infra_wind':
      powerCapacity = Math.round(95 * infraLvlScale);
      break;
    case 'infra_substation':
      powerCapacity = Math.round(320 * infraLvlScale);
      break;
    case 'infra_water':
      waterCapacity = Math.round(220 * infraLvlScale);
      break;
    case 'infra_sanitation':
      sewageCapacity = Math.round(220 * infraLvlScale);
      break;
    case 'infra_waste_company':
      wasteCapacity = Math.round(220 * infraLvlScale);
      break;
    case 'infra_recycling':
      wasteCapacity = Math.round(180 * infraLvlScale);
      break;
    case 'infra_ecoponto':
      wasteCapacity = Math.round(75 * infraLvlScale);
      break;
    case 'infra_landfill':
      wasteCapacity = Math.round(280 * infraLvlScale);
      sewageCapacity = Math.round(60 * infraLvlScale);
      break;
    case 'ind_tech_park':
      internetCapacity = Math.round(90 * lvlScale);
      break;
    case 'infra_radar_station':
      internetCapacity = Math.round(240 * lvlScale);
      serviceRadius = 18;
      break;
    case 'service_security_center':
      internetCapacity = Math.round(50 * lvlScale);
      serviceCapacity = Math.round(280 * lvlScale);
      serviceRadius = 13;
      break;
    case 'service_city_hall':
      internetCapacity = Math.round(40 * lvlScale);
      serviceCapacity = Math.round(240 * lvlScale);
      serviceRadius = 13;
      break;
    case 'service_police':
      serviceCapacity = Math.round(180 * lvlScale);
      serviceRadius = 11;
      break;
    case 'service_coast_guard':
      serviceCapacity = Math.round(280 * lvlScale);
      serviceRadius = 16;
      break;
    case 'service_fire':
    case 'service_civil_defense':
      serviceCapacity = Math.round(180 * lvlScale);
      serviceRadius = 11;
      break;
    case 'service_hospital':
      serviceCapacity = Math.round(240 * lvlScale);
      serviceRadius = 12;
      break;
    case 'service_samu':
      serviceCapacity = Math.round(150 * lvlScale);
      serviceRadius = 11;
      break;
    case 'mega_hospital_complex':
      serviceCapacity = Math.round(650 * lvlScale);
      serviceRadius = 18;
      break;
    case 'service_school':
      serviceCapacity = Math.round(190 * lvlScale);
      serviceRadius = 11;
      break;
    case 'service_campus_univ':
    case 'mega_university':
      serviceCapacity = Math.round(520 * lvlScale);
      serviceRadius = 18;
      break;
    case 'infra_bus_stop':
      serviceCapacity = Math.round(140 * lvlScale);
      serviceRadius = 9;
      break;
    case 'infra_train_station':
      serviceCapacity = Math.round(420 * lvlScale);
      serviceRadius = 18;
      break;
    case 'infra_control_tower':
    case 'infra_exec_hangar':
    case 'infra_airport_apron':
      serviceCapacity = Math.round(220 * lvlScale);
      serviceRadius = 16;
      break;
    case 'mega_airport_terminal':
      serviceCapacity = Math.round(680 * lvlScale);
      serviceRadius = 24;
      break;
    case 'infra_heliport':
      serviceCapacity = Math.round(200 * lvlScale);
      serviceRadius = 12;
      break;
    case 'infra_floating_marina':
      serviceCapacity = Math.round(260 * lvlScale);
      serviceRadius = 16;
      break;
    case 'infra_ferry_boat':
      serviceCapacity = Math.round(380 * lvlScale);
      serviceRadius = 18;
      break;
    case 'military_base':
    case 'military_barracks':
      serviceCapacity = Math.round(220 * lvlScale);
      serviceRadius = 12;
      break;
    default:
      if (def.category === 'leisure') {
        serviceCapacity = Math.round((area >= 4 ? 180 : 90) * lvlScale);
        serviceRadius = def.serviceRadius ?? (area >= 4 ? 10 : 7);
      }
      break;
  }

  // 3. Consumos & produção de resíduos proporcionais à categoria, porte e nível
  const isUtilityProducer =
    powerCapacity > 0 || waterCapacity > 0 || sewageCapacity > 0 || wasteCapacity > 0;
  const isDecoration = def.category === 'decoration';
  const isRailTrack = def.id === 'infra_rail_track';

  const isOffshore = Boolean(def.canBuildOnWater && !def.isRoad);

  let powerDemand = 0;
  let waterDemand = 0;
  let sewageGenerated = 0;
  let wasteGenerated = 0;

  if (!def.isRoad && !isRailTrack && !isDecoration && !isOffshore) {
    if (def.category === 'residential') {
      const subMult =
        def.residentialSubcategory === 'popular'
          ? 1
          : def.residentialSubcategory === 'medium'
          ? 1.6
          : def.residentialSubcategory === 'high'
          ? 2.5
          : def.residentialSubcategory === 'mansion'
          ? 4.2
          : area >= 9
          ? 12
          : area >= 4
          ? 6.5
          : 3.4;
      powerDemand = Math.max(2, Math.round(2.5 * subMult * lvlScale));
      waterDemand = Math.max(2, Math.round(2.2 * subMult * lvlScale));
      sewageGenerated = Math.max(2, Math.round(2.0 * subMult * lvlScale));
      wasteGenerated = Math.max(1, Math.round(1.6 * subMult * lvlScale));
    } else if (def.category === 'commercial') {
      powerDemand = Math.max(4, Math.round((4 + area * 3.5) * lvlScale));
      waterDemand = Math.max(3, Math.round((3 + area * 2.5) * lvlScale));
      sewageGenerated = Math.max(3, Math.round((2.8 + area * 2.2) * lvlScale));
      wasteGenerated = Math.max(3, Math.round((3 + area * 2.4) * lvlScale));
    } else if (def.category === 'industrial') {
      powerDemand = Math.max(8, Math.round((7 + area * 5.5) * lvlScale));
      waterDemand = Math.max(6, Math.round((5 + area * 4.0) * lvlScale));
      sewageGenerated = Math.max(6, Math.round((5 + area * 4.2) * lvlScale));
      wasteGenerated = Math.max(5, Math.round((4.5 + area * 3.5) * lvlScale));
    } else if (def.category === 'megastructures') {
      powerDemand = Math.max(18, Math.round((16 + area * 4) * lvlScale));
      waterDemand = Math.max(15, Math.round((12 + area * 3.2) * lvlScale));
      sewageGenerated = Math.max(14, Math.round((11 + area * 3.0) * lvlScale));
      wasteGenerated = Math.max(12, Math.round((9 + area * 2.6) * lvlScale));
    } else if (def.category === 'services' || def.category === 'military') {
      powerDemand = Math.max(4, Math.round((4 + area * 2.5) * lvlScale));
      waterDemand = Math.max(3, Math.round((3 + area * 2.0) * lvlScale));
      sewageGenerated = Math.max(3, Math.round((2.5 + area * 1.8) * lvlScale));
      wasteGenerated = Math.max(2, Math.round((2 + area * 1.4) * lvlScale));
    } else if (def.category === 'leisure') {
      powerDemand = Math.max(1, Math.round(1.5 * area));
      waterDemand = def.hasPool ? Math.max(4, Math.round(3 * area)) : Math.max(1, area);
      sewageGenerated = def.hasPool ? Math.max(2, area * 2) : 1;
      wasteGenerated = Math.max(1, Math.round(1.5 * area));
    } else if (!isUtilityProducer) {
      powerDemand = Math.max(2, Math.abs(def.powerDelta || 2));
      waterDemand = Math.max(1, Math.abs(def.waterDelta || 1));
      sewageGenerated = 1;
      wasteGenerated = 1;
    } else {
      // Produtores consomem pequena quantidade auxiliar de outros recursos (mas nunca travam a si mesmos)
      powerDemand = powerCapacity > 0 ? 0 : Math.max(3, Math.abs(def.powerDelta || 4));
      waterDemand = waterCapacity > 0 ? 0 : Math.max(0, Math.abs(def.waterDelta || 0));
    }
  }

  return {
    maxPopulation,
    maxJobs,
    powerDemand,
    waterDemand,
    sewageGenerated,
    wasteGenerated,
    powerCapacity,
    waterCapacity,
    sewageCapacity,
    wasteCapacity,
    internetCapacity,
    serviceCapacity,
    serviceRadius,
  };
}

/**
 * Requisitos progressivos por nível (Seção 10):
 * Nív. 1: Rua, Energia, Água
 * Nív. 2: + Esgoto, Coleta de lixo
 * Nív. 3: + Internet, Segurança
 * Nív. 4: + Saúde, Educação, Transporte público
 * Nív. 5: + Comércio e Lazer
 * Nív. 6+: Infraestrutura completa + capacidade de sobra
 */
export function getRequiredNeedsForLevel(
  def: BuildingDefinition,
  targetLevel: number
): NeedKey[] {
  if (def.isRoad || def.id === 'infra_rail_track' || def.category === 'decoration' || def.canBuildOnWater) return [];
  const prof = getBuildingResourceProfile(def, targetLevel);

  // Instalações produtoras de utilidades exigem apenas acesso viário (+ energia auxiliar se não forem usinas)
  const isUtilityPlant =
    prof.powerCapacity > 0 ||
    prof.waterCapacity > 0 ||
    prof.sewageCapacity > 0 ||
    prof.wasteCapacity > 0;
  if (isUtilityPlant) {
    return prof.powerDemand > 0 ? ['road', 'power'] : ['road'];
  }

  const reqs: NeedKey[] = ['road', 'power', 'water'];

  // Construções comerciais, industriais, torres e alto padrão já exigem esgoto e lixo desde o Nív. 1
  const needsSewageWasteAt1 =
    def.category === 'commercial' ||
    def.category === 'industrial' ||
    def.category === 'megastructures' ||
    def.category === 'services' ||
    def.residentialSubcategory === 'high' ||
    def.residentialSubcategory === 'mansion' ||
    def.residentialSubcategory === 'apartment';

  if (targetLevel >= 2 || needsSewageWasteAt1) {
    reqs.push('sewage', 'waste');
  }

  // Internet exigida em alto padrão, escritórios/empresas, torres ou a partir do Nív. 3
  const needsInternetEarly =
    def.id === 'office_tower' ||
    def.id === 'ind_tech_park' ||
    def.id === 'mega_business_hub' ||
    def.residentialSubcategory === 'high' ||
    def.residentialSubcategory === 'mansion';

  if (targetLevel >= 3 || needsInternetEarly) {
    reqs.push('internet');
  }
  if (targetLevel >= 3) {
    reqs.push('security');
  }
  if (targetLevel >= 4) {
    reqs.push('health');
    if (def.category === 'residential' || def.category === 'megastructures') {
      reqs.push('education');
    }
    reqs.push('transit');
  }
  if (targetLevel >= 5) {
    reqs.push('commerce_leisure');
  }

  return Array.from(new Set(reqs));
}

export const NEED_DISPLAY_ORDER: NeedKey[] = [
  'road',
  'power',
  'water',
  'sewage',
  'waste',
  'internet',
  'security',
  'health',
  'education',
  'commerce_leisure',
  'transit',
];

export const NEED_LABELS: Record<NeedKey, string> = {
  road: 'Conexão com rua',
  power: 'Energia elétrica',
  water: 'Água potável',
  sewage: 'Rede de esgoto',
  waste: 'Coleta de lixo',
  internet: 'Internet',
  security: 'Segurança',
  health: 'Saúde',
  education: 'Educação',
  commerce_leisure: 'Comércio e lazer',
  transit: 'Transporte público',
};

/**
 * Catálogo completo das ferramentas de construção de redes (postes, cabos, tubulações, antenas e fibra)
 * exibidas diretamente nas abas de Infraestrutura do BuildMenu e na Central de Infraestrutura.
 */
export interface InfraNetworkToolCatalogItem {
  id: string;
  tool: Exclude<InfraBuildTool, null | 'road_upgrade'>;
  infraSubcategory: Extract<InfrastructureSubcategory, 'energy' | 'water' | 'sewage' | 'telecom'>;
  layer: Exclude<InfraLayerView, null>;
  name: string;
  shortLabel: string;
  badge: string;
  accent: string;
  description: string;
  purpose: string;
  capacityLabel: string;
  producesLabel: string;
  consumesLabel: string;
  requirementsLabel: string;
  connectionGuide: string;
  unitPrice: number;
  requiredLevel: number;
  isEraser?: boolean;
}

export const INFRA_NETWORK_TOOL_CATALOG: InfraNetworkToolCatalogItem[] = [
  // === ENERGIA ===
  {
    id: 'net_power_pole',
    tool: 'power_pole',
    infraSubcategory: 'energy',
    layer: 'power',
    name: 'Poste Elétrico',
    shortLabel: 'Poste Elétrico',
    badge: 'Rede Aérea',
    accent: '#facc15',
    description: 'Poste de distribuição urbana com fiação aérea que leva eletricidade das usinas até casas e empresas.',
    purpose: 'Distribui energia elétrica ao longo de ruas e bairros (alcance automático de 3 lotes ao redor).',
    capacityLabel: 'Alcance: 3 lotes por poste',
    producesLabel: 'Distribui energia da rede ativa',
    consumesLabel: 'Sem consumo próprio',
    requirementsLabel: 'Usina Solar, Eólica, Usina de Energia ou Subestação ligada à rede',
    connectionGuide: 'Clique e arraste a partir de uma usina ou subestação seguindo pelas ruas até perto das construções.',
    unitPrice: NETWORK_TOOL_PRICES.power_pole.price,
    requiredLevel: NETWORK_TOOL_PRICES.power_pole.requiredLevel,
  },
  {
    id: 'net_power_cable',
    tool: 'power_cable',
    infraSubcategory: 'energy',
    layer: 'power',
    name: 'Cabo Elétrico Aéreo',
    shortLabel: 'Cabo Aéreo',
    badge: 'Fiação',
    accent: '#fde047',
    description: 'Condutor aéreo econômico para interligar postes, usinas e bairros vizinhos.',
    purpose: 'Conecta trechos entre postes elétricos e subestações de forma rápida e barata.',
    capacityLabel: 'Alcance: 3 lotes por trecho',
    producesLabel: 'Conduz energia elétrica',
    consumesLabel: 'Sem consumo próprio',
    requirementsLabel: 'Ligado a uma fonte produtora de energia',
    connectionGuide: 'Clique e arraste unindo usinas, postes e bairros sem deixar intervalos vazios.',
    unitPrice: NETWORK_TOOL_PRICES.power_cable.price,
    requiredLevel: NETWORK_TOOL_PRICES.power_cable.requiredLevel,
  },
  {
    id: 'net_power_underground',
    tool: 'power_underground',
    infraSubcategory: 'energy',
    layer: 'power',
    name: 'Cabo Subterrâneo',
    shortLabel: 'Cabo Subterr.',
    badge: 'Subterrâneo',
    accent: '#eab308',
    description: 'Fiação elétrica enterrada que abastece áreas nobres sem poluição visual na superfície.',
    purpose: 'Distribui energia sob ruas e praças mantendo o visual limpo na visão normal do mapa.',
    capacityLabel: 'Alcance: 3 lotes • invisível fora da camada',
    producesLabel: 'Conduz energia subterrânea',
    consumesLabel: 'Sem consumo próprio',
    requirementsLabel: 'Nível 2 • Ligado a usina ou subestação ativa',
    connectionGuide: 'Arraste sob ruas e terrenos conectando diretamente a uma usina, poste ou subestação.',
    unitPrice: NETWORK_TOOL_PRICES.power_underground.price,
    requiredLevel: NETWORK_TOOL_PRICES.power_underground.requiredLevel,
  },
  {
    id: 'net_power_tower',
    tool: 'power_tower',
    infraSubcategory: 'energy',
    layer: 'power',
    name: 'Torre de Transmissão',
    shortLabel: 'Torre Transm.',
    badge: 'Alta Tensão',
    accent: '#f59e0b',
    description: 'Torre metálica de alta tensão para transportar energia por longas distâncias com raio ampliado.',
    purpose: 'Interliga usinas distantes a grandes distritos cobrindo até 5 lotes ao redor.',
    capacityLabel: 'Alcance ampliado: 5 lotes',
    producesLabel: 'Transmissão de longa distância',
    consumesLabel: 'Sem consumo próprio',
    requirementsLabel: 'Nível 3 • Ligada a uma usina elétrica',
    connectionGuide: 'Arraste saindo da usina até novos setores ou subestações para expandir a malha elétrica.',
    unitPrice: NETWORK_TOOL_PRICES.power_tower.price,
    requiredLevel: NETWORK_TOOL_PRICES.power_tower.requiredLevel,
  },
  {
    id: 'net_power_substation',
    tool: 'power_substation',
    infraSubcategory: 'energy',
    layer: 'power',
    name: 'Subestação Compacta (Nó)',
    shortLabel: 'Subest. Nó',
    badge: 'Distribuição',
    accent: '#fbbf24',
    description: 'Transformador compacto de rede (1 lote) que amplia o raio local de entrega elétrica para 5 lotes.',
    purpose: 'Estabiliza e amplia a distribuição elétrica no centro de bairros adensados.',
    capacityLabel: 'Raio ampliado: 5 lotes',
    producesLabel: 'Amplia cobertura da rede elétrica',
    consumesLabel: 'Sem consumo próprio',
    requirementsLabel: 'Nível 3 • Conectada a postes, cabos ou torres energizadas',
    connectionGuide: 'Posicione sobre um ponto ligado à rede elétrica para cobrir um quarteirão inteiro.',
    unitPrice: NETWORK_TOOL_PRICES.power_substation.price,
    requiredLevel: NETWORK_TOOL_PRICES.power_substation.requiredLevel,
  },
  {
    id: 'net_power_erase',
    tool: 'infra_erase',
    infraSubcategory: 'energy',
    layer: 'power',
    name: 'Remover Rede Elétrica',
    shortLabel: 'Remover Rede',
    badge: 'Borracha',
    accent: '#fb7185',
    description: 'Remove postes, cabos e torres elétricas selecionados sem demolir ruas nem prédios.',
    purpose: 'Permite reorganizar o traçado da rede elétrica no mapa.',
    capacityLabel: 'Ferramenta de remoção',
    producesLabel: '—',
    consumesLabel: 'Gratuito',
    requirementsLabel: 'Nenhum',
    connectionGuide: 'Clique ou arraste sobre trechos amarelos da rede elétrica para removê-los.',
    unitPrice: 0,
    requiredLevel: 1,
    isEraser: true,
  },

  // === ÁGUA ===
  {
    id: 'net_water_pipe',
    tool: 'water_pipe',
    infraSubcategory: 'water',
    layer: 'water',
    name: 'Tubulação de Água (Azul)',
    shortLabel: 'Cano de Água',
    badge: 'Rede Azul',
    accent: '#38bdf8',
    description: 'Encanamento subterrâneo pressurizado que leva água potável das Estações de Água até todos os lotes.',
    purpose: 'Abastece casas, prédios, comércios, indústrias e serviços públicos com água tratada.',
    capacityLabel: 'Alcance automático: 2 lotes por cano',
    producesLabel: 'Distribui água potável da Estação de Água',
    consumesLabel: 'Sem consumo próprio',
    requirementsLabel: 'Conectada a uma Estação de Água ativa e energizada',
    connectionGuide: 'Construa a Estação de Água, selecione Tubulação de Água e clique+arraste sob as ruas até as construções.',
    unitPrice: NETWORK_TOOL_PRICES.water_pipe.price,
    requiredLevel: NETWORK_TOOL_PRICES.water_pipe.requiredLevel,
  },
  {
    id: 'net_water_erase',
    tool: 'infra_erase',
    infraSubcategory: 'water',
    layer: 'water',
    name: 'Remover Tubulação de Água',
    shortLabel: 'Remover Canos',
    badge: 'Borracha',
    accent: '#fb7185',
    description: 'Remove canos de água subterrâneos sem afetar ruas, prédios ou tubulações de esgoto.',
    purpose: 'Reorganiza o traçado da rede hidráulica azul.',
    capacityLabel: 'Ferramenta de remoção',
    producesLabel: '—',
    consumesLabel: 'Gratuito',
    requirementsLabel: 'Nenhum',
    connectionGuide: 'Clique ou arraste sobre canos azuis no mapa para removê-los.',
    unitPrice: 0,
    requiredLevel: 1,
    isEraser: true,
  },

  // === ESGOTO ===
  {
    id: 'net_sewage_pipe',
    tool: 'sewage_pipe',
    infraSubcategory: 'sewage',
    layer: 'sewage',
    name: 'Tubulação de Esgoto',
    shortLabel: 'Cano de Esgoto',
    badge: 'Rede Cobre',
    accent: '#d49464',
    description: 'Rede subterrânea independente que coleta o esgoto das construções e conduz até a Estação de Saneamento.',
    purpose: 'Remove esgoto sanitário de casas evoluídas, apartamentos, comércios, indústrias e serviços.',
    capacityLabel: 'Alcance automático: 2 lotes por cano',
    producesLabel: 'Escoa esgoto para a Estação de Saneamento',
    consumesLabel: 'Sem consumo próprio',
    requirementsLabel: 'Conectada a uma Estação de Saneamento (ETE) ativa',
    connectionGuide: 'Construa a Estação de Saneamento, selecione Tubulação de Esgoto e arraste sob as ruas até os imóveis.',
    unitPrice: NETWORK_TOOL_PRICES.sewage_pipe.price,
    requiredLevel: NETWORK_TOOL_PRICES.sewage_pipe.requiredLevel,
  },
  {
    id: 'net_sewage_erase',
    tool: 'infra_erase',
    infraSubcategory: 'sewage',
    layer: 'sewage',
    name: 'Remover Tubulação de Esgoto',
    shortLabel: 'Remover Canos',
    badge: 'Borracha',
    accent: '#fb7185',
    description: 'Remove trechos da rede de esgoto sem mexer na rede de água nem nas construções.',
    purpose: 'Permite ajustar ou corrigir ligações de esgoto.',
    capacityLabel: 'Ferramenta de remoção',
    producesLabel: '—',
    consumesLabel: 'Gratuito',
    requirementsLabel: 'Nenhum',
    connectionGuide: 'Clique ou arraste sobre os canos de cobre no mapa para removê-los.',
    unitPrice: 0,
    requiredLevel: 1,
    isEraser: true,
  },

  // === TELECOMUNICAÇÕES ===
  {
    id: 'net_internet_antenna',
    tool: 'internet_antenna',
    infraSubcategory: 'telecom',
    layer: 'internet',
    name: 'Antena Regional de Internet',
    shortLabel: 'Antena Internet',
    badge: 'Torre Sinal',
    accent: '#fb923c',
    description: 'Torre de telecomunicações de alta velocidade que irradia sinal regional e alimenta a rede de fibra óptica.',
    purpose: 'Fornece internet para empresas, alto padrão, escritórios e construções de nível 3+.',
    capacityLabel: `Raio ${INFRA_CONFIG.antennaCoverageRadius} lotes • até ${INFRA_CONFIG.antennaBuildingCapacity} prédios`,
    producesLabel: `+${INFRA_CONFIG.antennaBuildingCapacity} pontos de conexão de internet`,
    consumesLabel: 'Requer energia elétrica próxima',
    requirementsLabel: `Nível ${NETWORK_TOOL_PRICES.internet_antenna.requiredLevel} • Energia elétrica na região`,
    connectionGuide: 'Posicione em área com energia elétrica para cobrir um raio de 9 lotes ou puxe Fibra Óptica saindo da antena.',
    unitPrice: NETWORK_TOOL_PRICES.internet_antenna.price,
    requiredLevel: NETWORK_TOOL_PRICES.internet_antenna.requiredLevel,
  },
  {
    id: 'net_internet_fiber',
    tool: 'internet_fiber',
    infraSubcategory: 'telecom',
    layer: 'internet',
    name: 'Fibra Óptica Subterrânea (Laranja)',
    shortLabel: 'Fibra Óptica',
    badge: 'Rede Laranja',
    accent: '#f97316',
    description: 'Cabo subterrâneo de fibra óptica que estende a internet de alta velocidade de uma Antena Regional até bairros distantes.',
    purpose: 'Garante sinal de internet estável para centros empresariais, torres e casas de alto padrão.',
    capacityLabel: 'Alcance automático: 2 lotes por cabo',
    producesLabel: 'Distribui conexão da Antena Regional',
    consumesLabel: 'Sem consumo próprio',
    requirementsLabel: `Nível ${NETWORK_TOOL_PRICES.internet_fiber.requiredLevel} • Ligada a uma Antena Regional ativa`,
    connectionGuide: 'Instale uma Antena Regional e arraste a Fibra Óptica sob as ruas saindo da antena até os imóveis.',
    unitPrice: NETWORK_TOOL_PRICES.internet_fiber.price,
    requiredLevel: NETWORK_TOOL_PRICES.internet_fiber.requiredLevel,
  },
  {
    id: 'net_internet_erase',
    tool: 'infra_erase',
    infraSubcategory: 'telecom',
    layer: 'internet',
    name: 'Remover Rede de Internet',
    shortLabel: 'Remover Fibra',
    badge: 'Borracha',
    accent: '#fb7185',
    description: 'Remove cabos de fibra óptica ou antenas regionais selecionadas no mapa.',
    purpose: 'Reorganiza o cabeamento de telecomunicações sem afetar ruas nem prédios.',
    capacityLabel: 'Ferramenta de remoção',
    producesLabel: '—',
    consumesLabel: 'Gratuito',
    requirementsLabel: 'Nenhum',
    connectionGuide: 'Clique ou arraste sobre cabos laranjas ou antenas na camada de Internet.',
    unitPrice: 0,
    requiredLevel: 1,
    isEraser: true,
  },
];
