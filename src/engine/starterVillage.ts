import { getResidentialCapacityForLevel, getStaffCapacityForLevel } from '../data/populationConfig';
import { BUILDING_MAP } from '../data/buildings';
import { getBuildingFootprint, getFootprintTiles } from './footprint';
import { getTileIndex } from './mapGenerator';
import { isTileInUnlockedSector } from './territorialExpansion';
import type { PlacedBuilding, TileData, UtilityNetworksState } from '../types/game';

/**
 * Gera uma Vila Inicial viva e 100% operacional dentro dos setores iniciais desbloqueados:
 * - Avenida + rua transversal pavimentadas
 * - Casas populares, comércio de bairro, praça e postes
 * - Energia, água, saneamento e coleta já conectados (zero alertas vermelhos)
 * Tudo 100% editável e demolível pelo jogador.
 */
export function populateStarterVillage(
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  mapSize: number,
  unlockedSectors: string[],
  utilityNetworks: UtilityNetworksState
): void {
  const isDryFree = (x: number, y: number): boolean => {
    if (x < 2 || y < 2 || x >= mapSize - 2 || y >= mapSize - 2) return false;
    if (!isTileInUnlockedSector(x, y, mapSize, unlockedSectors)) return false;
    const t = tiles[getTileIndex(x, y, mapSize)];
    return Boolean(t && t.terrain !== 'water' && !t.buildingUid);
  };

  // Encontra um bloco seco 11x11 livre nos setores iniciais (preferindo próximo ao centro)
  const mid = Math.floor(mapSize / 2);
  let originX = -1;
  let originY = -1;
  let bestDist = Infinity;

  for (let y = Math.max(4, mid - 28); y <= Math.min(mapSize - 14, mid + 28); y += 2) {
    for (let x = Math.max(4, mid - 28); x <= Math.min(mapSize - 14, mid + 28); x += 2) {
      let ok = true;
      for (let dy = 0; dy < 11 && ok; dy++) {
        for (let dx = 0; dx < 11; dx++) {
          if (!isDryFree(x + dx, y + dy)) {
            ok = false;
            break;
          }
        }
      }
      if (!ok) continue;
      const d = Math.hypot(x + 5 - mid, y + 5 - mid);
      if (d < bestDist) {
        bestDist = d;
        originX = x;
        originY = y;
      }
    }
  }

  if (originX < 0 || originY < 0) return;

  let seq = 1;
  const place = (defId: string | undefined, gx: number, gy: number): boolean => {
    if (!defId) return false;
    const def = BUILDING_MAP[defId];
    if (!def) return false;
    const { w, h } = getBuildingFootprint(def);
    const cells = getFootprintTiles(gx, gy, w, h);
    for (const c of cells) {
      if (!isDryFree(c.x, c.y)) return false;
    }
    const uid = `starter_${defId}_${seq++}`;
    buildings[uid] = {
      uid,
      defId,
      x: gx,
      y: gy,
      rotation: 0,
      level: 1,
      residents: getResidentialCapacityForLevel(def, 1),
      workers: getStaffCapacityForLevel(def, 1),
      powered: true,
      watered: true,
      roadConnected: true,
      builtAtTick: 0,
      variantSeed: (gx * 31 + gy * 17) % 100,
      health: 100,
      upgradeStartedAt: null,
      upgradeDurationMs: null,
      upgradeTargetLevel: null,
    };
    for (const c of cells) {
      const idx = getTileIndex(c.x, c.y, mapSize);
      tiles[idx] = {
        ...tiles[idx],
        buildingUid: uid,
        hasNaturalTree: false,
      };
    }
    return true;
  };

  // 1. Cruz viária limpa no coração da vila + redes subterrâneas/aéreas ao longo da rua
  const roadY = originY + 5;
  const roadX = originX + 5;
  const streetCoords: Array<[number, number]> = [];
  for (let dx = 1; dx <= 9; dx++) streetCoords.push([originX + dx, roadY]);
  for (let dy = 1; dy <= 9; dy++) {
    if (originY + dy !== roadY) streetCoords.push([roadX, originY + dy]);
  }

  // Rua em U no bairro residencial, conectada nas duas extremidades.
  for (let dy = 6; dy <= 9; dy++) {
    streetCoords.push([originX+1,originY+dy],[originX+9,originY+dy]);
  }
  for (const dx of [2,3,4,6,7,8]) streetCoords.push([originX+dx,originY+9]);
  for (const [rx, ry] of streetCoords) {
    place('road_street', rx, ry);
    const key = `${rx},${ry}`;
    utilityNetworks.power[key] = 'cable';
    utilityNetworks.water[key] = true;
    utilityNetworks.sewage[key] = true;
  }

  // Lotes de duas células ficam dos dois lados da rua central, sem invadir o asfalto.
  const lot = (id: string, x: number, y: number) => place(id, originX+x, originY+y);
  lot('infra_solar', 3, 1);
  lot('infra_sanitation', 3, 3);
  lot('infra_waste_company', 6, 1);
  lot('infra_water', 6, 3);

  // As redes acompanham as ruas. Lotes vazios continuam livres de redes pagas.
  lot('pop_vila', 1, 4);
  lot('pop_alvorada', 2, 4);
  lot('shop_bakery', 6, 4);
  lot('shop_cafe', 7, 4);
  lot('pop_jardim', 8, 4);
  lot('pop_geminada', 9, 4);
  lot('pop_sobrado_varanda', 2, 6);
  lot('pop_varanda', 3, 6);
  lot('park_plaza', 4, 6);
  lot('deco_kit_streetlight', 6, 6);
  lot('pop_casa_praia_deck', 7, 6);
  lot('med_suburbana', 8, 6);
  lot('med_hortensia', 2, 8);
  lot('med_prado', 8, 8);
  lot('deco_kit_palm', 4, 8);
  lot('deco_kit_palm', 6, 8);

  // Dois jardins internos e uma faixa de vegetação no limite de serviços.
  for (const [dx,dy] of [[2,1],[2,2],[1,3],[8,1],[8,3],[9,2],[3,7],[7,7],[3,8],[7,8],[0,6],[10,8]]) {
    const tile = tiles[getTileIndex(originX+dx,originY+dy,mapSize)];
    if (!tile.buildingUid) {
      tile.hasNaturalTree = true;
      tile.treeSeed = ((dx*41+dy*23)%97)/97;
    }
  }
}
