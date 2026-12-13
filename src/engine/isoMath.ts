// Matemática Isométrica 2:1 (Dimétrica clássica para City Builders)
export const TILE_WIDTH = 128;
export const TILE_HEIGHT = 64;
export const HALF_W = TILE_WIDTH / 2;
export const HALF_H = TILE_HEIGHT / 2;

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Converte coordenadas de grade (gx, gy) para o centro do losango no espaço do mundo.
 */
export function gridToWorld(gx: number, gy: number): Point2D {
  return {
    x: (gx - gy) * HALF_W,
    y: (gx + gy) * HALF_H,
  };
}

/**
 * Converte uma posição (wx, wy) no espaço do mundo para coordenadas de grade inteiras (gx, gy).
 */
export function worldToGrid(wx: number, wy: number): Point2D {
  const gx = Math.floor((wx / HALF_W + wy / HALF_H) / 2 + 0.5);
  const gy = Math.floor((wy / HALF_H - wx / HALF_W) / 2 + 0.5);
  return { x: gx, y: gy };
}

/**
 * Retorna os 4 vértices de um tile isométrico (topo, direita, baixo, esquerda)
 * centrados no ponto retornado por gridToWorld(gx, gy).
 */
export function getTileDiamondPoints(cx: number, cy: number): number[] {
  return [
    cx,
    cy - HALF_H, // Top
    cx + HALF_W,
    cy, // Right
    cx,
    cy + HALF_H, // Bottom
    cx - HALF_W,
    cy, // Left
  ];
}

/**
 * Calcula chave de profundidade (zIndex) para ordenação correta em 2.5D.
 * Objetos mais ao sul/leste (maior gx + gy) ficam na frente.
 */
export function getIsoDepth(gx: number, gy: number, layerOffset = 0): number {
  return (gx + gy) * 100 + gx * 0.1 + layerOffset;
}
