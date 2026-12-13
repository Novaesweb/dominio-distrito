import { BUILDING_MAP, BUILDINGS } from '../data/buildings';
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
      residents: def.populationCap > 0 ? Math.max(8, Math.round(def.populationCap * 0.8)) : 0,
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

  for (const [rx, ry] of streetCoords) {
    place('road_street', rx, ry);
    const key = `${rx},${ry}`;
    utilityNetworks.power[key] = 'cable';
    utilityNetworks.water[key] = true;
    utilityNetworks.sewage[key] = true;
  }

  // 2. Infraestrutura essencial conectada diretamente à rua vertical (roadX = originX + 5)
  const sewageDefId = BUILDINGS.find((b) => b.infraSubcategory === 'sewage')?.id;
  place('infra_power', originX + 4, originY + 1);
  place('infra_water', originX + 6, originY + 1);
  place(sewageDefId, originX + 4, originY + 2);
  place('infra_waste_company', originX + 6, originY + 2);

  // Conecta utilidades nos lotes da vila para todos começarem abastecidos
  for (let dy = 1; dy <= 9; dy++) {
    for (let dx = 1; dx <= 9; dx++) {
      const key = `${originX + dx},${originY + dy}`;
      utilityNetworks.power[key] = 'cable';
      utilityNetworks.water[key] = true;
      utilityNetworks.sewage[key] = true;
    }
  }

  // 3. Casas iniciais + comércio de bairro + praça + detalhes vivos
  place('pop_vila', originX + 2, originY + 4);
  place('pop_alvorada', originX + 3, originY + 4);
  place('pop_jardim', originX + 4, originY + 4);
  place('pop_vila', originX + 6, originY + 4);
  place('pop_alvorada', originX + 7, originY + 4);

  place('shop_bakery', originX + 2, originY + 6);
  place('shop_cafe', originX + 3, originY + 6);
  place('park_plaza', originX + 6, originY + 6);
  place('deco_kit_palm', originX + 8, originY + 6);
  place('deco_kit_streetlight', originX + 4, originY + 6);
  place('deco_kit_cow', originX + 8, originY + 8);
}
