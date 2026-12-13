import { BUILDING_MAP } from '../data/buildings';
import type { PlacedBuilding, TileData } from '../types/game';
import { getBuildingFootprint, getFootprintPerimeterNeighbors } from './footprint';

export const MARITIME_TERMINAL_BY_VESSEL: Record<string, string> = {
  ind_container_ship: 'ind_commercial_port',
  ind_fishing_boat: 'ind_fish_market',
  leisure_cruise_ship: 'leisure_cruise_terminal',
};
const TERMINAL_IDS = new Set(Object.values(MARITIME_TERMINAL_BY_VESSEL));
const MAX_LOCAL_DISTANCE = 24;

interface MaritimeTerminal {
  building: PlacedBuilding;
  waterRegions: Set<number>;
  efficiency: number;
}

/** Receitas portuárias ligadas a frota real, acesso viário e mesma região de água. */
export function computeMaritimeIncomeFactors(
  tiles: TileData[],
  buildings: PlacedBuilding[],
  mapSize: number,
  hasRoad: (building: PlacedBuilding) => boolean,
  efficiency: (building: PlacedBuilding) => number
): Map<string, number> {
  const factors = new Map<string, number>();
  const portBuildings = buildings.filter(b => TERMINAL_IDS.has(b.defId));
  const vessels = buildings.filter(b => MARITIME_TERMINAL_BY_VESSEL[b.defId] !== undefined);
  for (const port of portBuildings) factors.set(port.uid, 0);
  for (const vessel of vessels) {
    if (vessel.defId === 'leisure_cruise_ship') factors.set(vessel.uid, 0.15);
  }
  if (portBuildings.length === 0) return factors;

  // Rotas entre instalações e embarcações precisam pertencer a uma massa de água
  // contínua, sem atravessar a ilha.
  const region = new Int32Array(tiles.length);
  const queue: number[] = [];
  let nextRegion = 0;
  for (let index = 0; index < tiles.length; index++) {
    if (tiles[index].terrain !== 'water' || region[index] !== 0) continue;
    queue.length = 0;
    region[index] = ++nextRegion;
    queue.push(index);
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      const x = current % mapSize;
      const y = Math.floor(current / mapSize);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= mapSize || ny >= mapSize) continue;
        const neighbor = ny * mapSize + nx;
        if (region[neighbor] !== 0 || tiles[neighbor]?.terrain !== 'water') continue;
        region[neighbor] = nextRegion;
        queue.push(neighbor);
      }
    }
  }

  const terminals: MaritimeTerminal[] = [];
  for (const building of portBuildings) {
    if (building.workMode === 'new' || !hasRoad(building)) continue;
    const { w, h } = getBuildingFootprint(BUILDING_MAP[building.defId]);
    const waterRegions = new Set(
      getFootprintPerimeterNeighbors(building.x, building.y, w, h, mapSize)
        .map(({ x, y }) => region[y * mapSize + x])
        .filter(value => value > 0)
    );
    if (waterRegions.size === 0) continue;
    const terminalEfficiency = Math.max(0, Math.min(1, efficiency(building)));
    factors.set(building.uid, 0.15);
    if (terminalEfficiency > 0) terminals.push({ building, waterRegions, efficiency: terminalEfficiency });
  }

  const trafficByTerminal = new Map<string, number>();
  for (const vessel of vessels) {
    if (vessel.workMode === 'new') continue;
    const shipRegion = region[vessel.y * mapSize + vessel.x];
    if (!shipRegion) continue;
    let closest: MaritimeTerminal | undefined;
    let closestDistance = MAX_LOCAL_DISTANCE + 1;
    for (const terminal of terminals) {
      if (terminal.building.defId !== MARITIME_TERMINAL_BY_VESSEL[vessel.defId] || !terminal.waterRegions.has(shipRegion)) continue;
      const distance = Math.abs(terminal.building.x - vessel.x) + Math.abs(terminal.building.y - vessel.y);
      if (distance > MAX_LOCAL_DISTANCE || distance >= closestDistance) continue;
      closest = terminal;
      closestDistance = distance;
    }
    if (!closest) continue;
    const vesselEfficiency = Math.max(0, Math.min(1, efficiency(vessel)));
    trafficByTerminal.set(closest.building.uid, (trafficByTerminal.get(closest.building.uid) ?? 0) + vesselEfficiency);
    const base = vessel.defId === 'leisure_cruise_ship' ? 0.15 : 1;
    factors.set(vessel.uid, base + (vessel.defId === 'leisure_cruise_ship' ? 0.85 : 0.35) * closest.efficiency);
  }
  for (const terminal of terminals) {
    const traffic = trafficByTerminal.get(terminal.building.uid) ?? 0;
    factors.set(terminal.building.uid, 0.15 + Math.min(1, traffic) * 0.85);
  }
  return factors;
}
