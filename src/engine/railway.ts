import { BUILDING_MAP } from '../data/buildings';
import type { PlacedBuilding } from '../types/game';
import { getBuildingFootprint, getFootprintPerimeterNeighbors } from './footprint';
import type { Point2D } from './isoMath';

export const RAIL_TRACK_ID = 'infra_rail_track';
const STATION_IDS = new Set(['infra_train_station', 'infra_rail_stop']);
const DIRECTIONS: Point2D[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
const keyFor = ({ x, y }: Point2D) => `${x},${y}`;

export function getRailwayLayout(buildings: PlacedBuilding[], mapSize: number) {
  const tracks = new Map<string, Point2D>();
  const stationsByTrack = new Map<string, Set<string>>();
  const platformDirections = new Map<string, Point2D[]>();

  for (const building of buildings) {
    if (building.defId === RAIL_TRACK_ID && building.workMode !== 'new') {
      tracks.set(keyFor(building), { x: building.x, y: building.y });
    }
  }
  for (const building of buildings) {
    if (!STATION_IDS.has(building.defId) || building.workMode === 'new') continue;
    const { x, y } = building;
    const { w, h } = getBuildingFootprint(BUILDING_MAP[building.defId]);
    for (const neighbor of getFootprintPerimeterNeighbors(x, y, w, h, mapSize)) {
      const key = keyFor(neighbor);
      if (!tracks.has(key)) continue;
      const stations = stationsByTrack.get(key) ?? new Set<string>();
      stations.add(building.uid);
      stationsByTrack.set(key, stations);
      const direction = {
        x: Math.max(x, Math.min(x + w - 1, neighbor.x)) - neighbor.x,
        y: Math.max(y, Math.min(y + h - 1, neighbor.y)) - neighbor.y,
      };
      platformDirections.set(key, [...(platformDirections.get(key) ?? []), direction]);
    }
  }

  const links = new Map<string, Point2D[]>();
  for (const [key, track] of tracks) {
    links.set(key, DIRECTIONS.filter(({ x, y }) => tracks.has(keyFor({ x: track.x + x, y: track.y + y }))));
  }

  const visited = new Set<string>();
  const routes: Point2D[][] = [];
  // Start searches at platform tracks so each network gets one service.
  for (const [start, stations] of stationsByTrack) {
    if (visited.has(start)) continue;
    const parents = new Map<string, string>();
    const queue = [start];
    visited.add(start);
    let destination: string | undefined;
    for (const key of queue) {
      if (key !== start && !destination && [...(stationsByTrack.get(key) ?? [])].some((id) => !stations.has(id))) {
        destination = key;
      }
      const track = tracks.get(key)!;
      for (const direction of links.get(key)!) {
        const next = keyFor({ x: track.x + direction.x, y: track.y + direction.y });
        if (visited.has(next)) continue;
        visited.add(next);
        parents.set(next, key);
        queue.push(next);
      }
    }
    if (!destination) continue;
    const path: Point2D[] = [];
    for (let key: string | undefined = destination; key !== undefined; key = parents.get(key)) {
      path.push(tracks.get(key)!);
    }
    routes.push(path.reverse());
  }

  return {
    tracks: [...tracks].map(([key, point]) => ({
      ...point,
      directions: DIRECTIONS.filter((direction) => {
        const matches = ({ x, y }: Point2D) => x === direction.x && y === direction.y;
        return links.get(key)?.some(matches) || platformDirections.get(key)?.some(matches);
      }),
    })),
    routes,
  };
}
