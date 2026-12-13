import { BUILDING_MAP } from '../data/buildings';
import { MAP_SIZE } from '../data/districts';
import type { BuildingDefinition, PlacedBuilding, TileData } from '../types/game';
import { getBuildingFootprint, getFootprintCenter, getFootprintPerimeterNeighbors } from './footprint';
import { getTileIndex } from './mapGenerator';

export interface UrbanRuleDoc {
  id: string;
  title: string;
  category: 'Zoneamento' | 'Vias & Trânsito' | 'Evolução & Lazer' | 'Futuro (Economia)';
  summary: string;
  active: boolean;
}

export const URBAN_RULES_DOCS: UrbanRuleDoc[] = [
  {
    id: 'road_hierarchy',
    title: 'Conexão Universal de Ruas, Avenidas, Rurais e Rodovias',
    category: 'Vias & Trânsito',
    summary:
      'Todas as categorias de vias se conectam automaticamente formando curvas suaves de 90°, cruzamentos em T/X, rotatórias e transições organizadas entre diferentes larguras e pisos.',
    active: true,
  },
  {
    id: 'highway_no_driveway',
    title: 'Rodovias sem Acesso Direto de Casas',
    category: 'Vias & Trânsito',
    summary:
      'Rodovias Expressas são vias rápidas com acostamento; casas e comércios precisam de Rua Urbana ou Avenida para acesso local.',
    active: true,
  },
  {
    id: 'traffic_signals',
    title: 'Sinaleiras Automáticas nos Cruzamentos',
    category: 'Vias & Trânsito',
    summary:
      'Cruzamentos em T e X de Ruas e Avenidas recebem sinaleiras animadas com parada real de carros, táxis, caminhões e ônibus.',
    active: true,
  },
  {
    id: 'industrial_buffer',
    title: 'Separação Industrial × Zonas Sensíveis',
    category: 'Zoneamento',
    summary:
      'Fábricas e indústrias não podem ficar coladas (distância ≤ 1) a Mansões de Luxo, Hospitais, Escolas ou Parques/Piscinas.',
    active: true,
  },
  {
    id: 'terrain_water',
    title: 'Proteção de Água e Terrenos Ocupados',
    category: 'Zoneamento',
    summary:
      'Apenas Pontes podem ser construídas sobre rios. Nenhum prédio pode sobrepor lotes ocupados; árvores naturais são limpas automaticamente.',
    active: true,
  },
  {
    id: 'leisure_coverage',
    title: 'Cobertura de Lazer, Esportes e Serviços',
    category: 'Evolução & Lazer',
    summary:
      'Parques, Piscinas, Quadras, Monumentos, Hospitais, Escolas e Segurança elevam a Nota de Qualidade do Bairro (0–100%).',
    active: true,
  },
  {
    id: 'manual_evolution',
    title: 'Evolução Manual Persistente (Nív. 3, 8 e 15)',
    category: 'Evolução & Lazer',
    summary:
      'Casas populares evoluem até Nível 3, padrão médio até Nível 5, alto padrão e mansões até Nível 8, e prédios/apartamentos até Nível 15 com progresso salvo automaticamente.',
    active: true,
  },
  {
    id: 'future_economy',
    title: 'Economia, Dinheiro e Custos de Obra',
    category: 'Futuro (Economia)',
    summary:
      'Atualmente em Modo Livre (construção e evolução ilimitadas). A estrutura de receitas, energia, água e custos já está pronta para ativação futura.',
    active: false,
  },
];

const SENSITIVE_CATEGORIES = new Set(['leisure', 'services']);

function isSensitiveForIndustry(def: BuildingDefinition): boolean {
  if (SENSITIVE_CATEGORIES.has(def.category)) return true;
  if (def.residentialSubcategory === 'mansion') return true;
  return false;
}

/**
 * Valida regras de zoneamento urbano ao posicionar ou mover uma construção em (x, y).
 */
export function validateUrbanZoning(
  x: number,
  y: number,
  def: BuildingDefinition,
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  ignoreUid?: string,
  mapSize = MAP_SIZE
): { ok: boolean; reason?: string } {
  // Regra 1: Separação Industrial × Zonas Sensíveis (distância Chebyshev <= 1)
  const isIndustry = def.category === 'industrial';
  const isSensitive = isSensitiveForIndustry(def);

  if (isIndustry || isSensitive) {
    const { w, h } = getBuildingFootprint(def);
    const minNx = Math.max(0, x - 1);
    const maxNx = Math.min(mapSize - 1, x + w);
    const minNy = Math.max(0, y - 1);
    const maxNy = Math.min(mapSize - 1, y + h);

    for (let ny = minNy; ny <= maxNy; ny++) {
      for (let nx = minNx; nx <= maxNx; nx++) {
        if (nx >= x && nx < x + w && ny >= y && ny < y + h) continue;
        const nt = tiles[getTileIndex(nx, ny, mapSize)];
        if (!nt?.buildingUid || nt.buildingUid === ignoreUid) continue;
        const nb = buildings[nt.buildingUid];
        const ndef = nb ? BUILDING_MAP[nb.defId] : null;
        if (!ndef) continue;

        if (isIndustry && isSensitiveForIndustry(ndef)) {
          return {
            ok: false,
            reason: `Regra de Zoneamento: Indústria não pode ficar colada a ${ndef.name}. Separe com árvores ou ruas.`,
          };
        }
        if (isSensitive && ndef.category === 'industrial') {
          return {
            ok: false,
            reason: `Regra de Zoneamento: ${def.name} não pode ficar colada à área industrial (${ndef.name}).`,
          };
        }
      }
    }
  }

  return { ok: true };
}

export interface BuildingQualityReport {
  hasLocalRoad: boolean;
  adjacentOnlyToHighway: boolean;
  hasLeisure: boolean;
  hasHealth: boolean;
  hasEducation: boolean;
  hasSafety: boolean;
  nearIndustry: boolean;
  score: number; // 0-100
  label: string;
}

/**
 * Avalia a qualidade urbana de um lote/construção com base nas regras da cidade.
 */
export function evaluateBuildingQuality(
  b: PlacedBuilding,
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  mapSize = MAP_SIZE
): BuildingQualityReport {
  let hasLocalRoad = false;
  let hasHighwayAdj = false;

  const selfDef = BUILDING_MAP[b.defId];
  const { w, h } = getBuildingFootprint(selfDef);
  const selfCenter = getFootprintCenter(b.x, b.y, w, h);

  for (const n of getFootprintPerimeterNeighbors(b.x, b.y, w, h, mapSize)) {
    const nt = tiles[getTileIndex(n.x, n.y, mapSize)];
    if (!nt?.buildingUid) continue;
    const nb = buildings[nt.buildingUid];
    const ndef = nb ? BUILDING_MAP[nb.defId] : null;
    if (!ndef?.isRoad) continue;
    if (ndef.roadVariant === 'highway') hasHighwayAdj = true;
    else hasLocalRoad = true;
  }

  let hasLeisure = false;
  let hasHealth = false;
  let hasEducation = false;
  let hasSafety = false;
  let nearIndustry = false;

  for (const other of Object.values(buildings)) {
    if (other.uid === b.uid) continue;
    const odef = BUILDING_MAP[other.defId];
    if (!odef) continue;
    const ofp = getBuildingFootprint(odef);
    const oCenter = getFootprintCenter(other.x, other.y, ofp.w, ofp.h);
    const dist = Math.hypot(oCenter.cx - selfCenter.cx, oCenter.cy - selfCenter.cy);

    if (odef.serviceType && odef.serviceRadius && dist <= odef.serviceRadius + Math.max(w, h) * 0.5) {
      if (odef.serviceType === 'leisure') hasLeisure = true;
      if (odef.serviceType === 'health') hasHealth = true;
      if (odef.serviceType === 'education') hasEducation = true;
      if (
        odef.serviceType === 'police' ||
        odef.serviceType === 'fire' ||
        odef.serviceType === 'civil_defense' ||
        odef.serviceType === 'monitoring'
      ) {
        hasSafety = true;
      }
    }
    if (odef.category === 'industrial' && dist <= 3.2 + Math.max(w, h) * 0.5) {
      nearIndustry = true;
    }
  }

  let score = 20;
  if (hasLocalRoad) score += 25;
  if (hasLeisure) score += 20;
  if (hasHealth) score += 15;
  if (hasEducation) score += 10;
  if (hasSafety) score += 10;
  if (nearIndustry) score -= 22;
  score = Math.max(5, Math.min(100, score));

  const label =
    score >= 85
      ? 'Excelente'
      : score >= 65
      ? 'Ótimo'
      : score >= 45
      ? 'Regular'
      : 'Precisa de Infraestrutura';

  return {
    hasLocalRoad,
    adjacentOnlyToHighway: !hasLocalRoad && hasHighwayAdj,
    hasLeisure,
    hasHealth,
    hasEducation,
    hasSafety,
    nearIndustry,
    score,
    label,
  };
}
