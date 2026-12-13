import type { TileData } from '../types/game';
import type { GraphicsQuality } from './graphicsSettings';
import { gridToWorld } from './isoMath';

// Chunks ficam no espaço da câmera para que consultar a viewport não exija
// percorrer todos os lotes da ilha a cada quadro.
const TREE_CHUNK_SIZE = 512;

export interface TreeChunkBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function indexTreeTiles(
  tiles: readonly TileData[],
  isAllowed: (tile: TileData) => boolean
): Map<string, TileData[]> {
  const chunks = new Map<string, TileData[]>();
  for (const tile of tiles) {
    if (!tile.hasNaturalTree || tile.buildingUid || !isAllowed(tile)) continue;
    const point = gridToWorld(tile.x, tile.y);
    const key = `${Math.floor(point.x / TREE_CHUNK_SIZE)},${Math.floor(point.y / TREE_CHUNK_SIZE)}`;
    const chunk = chunks.get(key) ?? [];
    chunk.push(tile);
    chunks.set(key, chunk);
  }
  return chunks;
}

export function treeChunkBounds(bounds: TreeChunkBounds): TreeChunkBounds {
  return {
    minX: Math.floor(bounds.minX / TREE_CHUNK_SIZE),
    maxX: Math.floor(bounds.maxX / TREE_CHUNK_SIZE),
    minY: Math.floor(bounds.minY / TREE_CHUNK_SIZE),
    maxY: Math.floor(bounds.maxY / TREE_CHUNK_SIZE),
  };
}

export function treeRenderDensity(zoom: number, quality: GraphicsQuality): number {
  if (zoom >= 0.36) return 100;
  if (zoom >= 0.25) return quality === 'low' ? 70 : 100;
  if (quality === 'ultra') return 100;
  if (quality === 'high') return 80;
  return quality === 'medium' ? 60 : 40;
}

export function shouldDrawTree(tile: TileData, density: number): boolean {
  // Decisão estável por coordenada. Alterar a câmera nunca altera os dados do mapa.
  const hash = ((Math.imul(tile.x + 37, 73856093) ^ Math.imul(tile.y + 73, 19349663)) >>> 0) % 100;
  return hash < density;
}
