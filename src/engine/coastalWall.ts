import type { Graphics } from 'pixi.js';
import type { TileData } from '../types/game';
import type { GraphicsQuality } from './graphicsSettings';
import { gridToWorld, type Point2D } from './isoMath';
import { getCoastalWallSegments, type CoastalWallSegment } from './mapGenerator';

interface WallJoint {
  point: Point2D;
  normal: Point2D;
  height: number;
}

interface WallEdge {
  source: CoastalWallSegment;
  start: Point2D;
  end: Point2D;
  normal: Point2D;
}

const hash = (x: number, y: number): number =>
  (Math.imul(Math.round(x * 2) + 381, 73856093) ^ Math.imul(Math.round(y * 2) + 911, 19349663)) >>> 0;
const pointKey = (p: Point2D) => `${p.x},${p.y}`;
const mix = (a: Point2D, b: Point2D, t: number): Point2D => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const offset = (p: Point2D, n: Point2D, amount: number, elevation = 0): Point2D => ({
  x: p.x + n.x * amount,
  y: p.y + n.y * amount - elevation,
});
const polygon = (...pts: Point2D[]): number[] => pts.flatMap(p => [p.x, p.y]);
const normalized = (p: Point2D): Point2D => {
  const length = Math.hypot(p.x, p.y) || 1;
  return { x: p.x / length, y: p.y / length };
};

/** Une os blocos em uma muralha contínua, arredondando o encontro de segmentos. */
function buildJoints(edges: WallEdge[]): Map<string, WallJoint> {
  const neighbors = new Map<string, Array<{ edge: WallEdge; other: Point2D }>>();
  for (const edge of edges) {
    for (const [p, other] of [[edge.start, edge.end], [edge.end, edge.start]]) {
      const key = pointKey(p);
      const list = neighbors.get(key) ?? [];
      list.push({ edge, other });
      neighbors.set(key, list);
    }
  }
  const joints = new Map<string, WallJoint>();
  for (const [key, list] of neighbors) {
    const first = list[0];
    const point = pointKey(first.edge.start) === key ? first.edge.start : first.edge.end;
    const normal = normalized(list.reduce((n, { edge }) => ({
      x: n.x + edge.normal.x,
      y: n.y + edge.normal.y,
    }), { x: 0, y: 0 }));
    const rounded = list.length === 2 ? {
      x: point.x * 0.78 + (list[0].other.x + list[1].other.x) * 0.11,
      y: point.y * 0.78 + (list[0].other.y + list[1].other.y) * 0.11,
    } : point;
    const seed = hash(point.x / 32, point.y / 16);
    joints.set(key, { point: rounded, normal, height: 20 + seed % 8 });
  }
  return joints;
}

function drawAccess(
  g: Graphics,
  a: WallJoint,
  b: WallJoint,
  normal: Point2D,
  seed: number,
): void {
  const center = mix(a.point, b.point, 0.5);
  const tangent = normalized({ x: b.point.x - a.point.x, y: b.point.y - a.point.y });
  const height = (a.height + b.height) * 0.5;
  const ramp = seed % 3 === 0;
  const length = ramp ? 32 : 23;
  const width = ramp ? 12 : 10;
  const at = (distance: number, side: number, z: number) =>
    offset(offset(center, normal, distance, z), tangent, side);
  g.poly(polygon(at(-2, -width-2, height), at(-2, width+2, height),
    at(length, width+3, 0), at(length, -width-3, 0))).fill({ color: 0x655f53 });
  if (ramp) {
    g.poly(polygon(at(-2, -width, height), at(-2, width, height),
      at(length, width, 0), at(length, -width, 0))).fill({ color: 0xbda98b })
      .stroke({ color: 0xe2d1ad, alpha: 0.9, width: 1 });
    return;
  }
  for (let i = 0; i < 6; i++) {
    const from = 1 + length * i / 6;
    const to = 1 + length * (i + 1) / 6;
    const z = height * (1 - i / 6);
    const nextZ = height * (1 - (i + 1) / 6);
    g.poly(polygon(at(from, -width, z), at(from, width, z), at(to, width, z), at(to, -width, z)))
      .fill({ color: i % 2 === 0 ? 0xdac8a6 : 0xcaba9a });
    g.poly(polygon(at(to, -width, z), at(to, width, z), at(to, width, nextZ), at(to, -width, nextZ)))
      .fill({ color: 0x8e8069 });
  }
}

/**
 * Muralha 2.5D sobre a borda interna da areia. O corredor é recalculado
 * dos tiles sempre que o jogador edita o terreno ou constrói junto à praia.
 * O contorno ignora portos, acessos viários, lagos e margens interiores.
 */
export function renderCoastalWall(
  g: Graphics,
  tiles: TileData[],
  mapSize: number,
  quality: GraphicsQuality,
): number {
  const edges: WallEdge[] = getCoastalWallSegments(tiles, mapSize).map(source => {
    const land = gridToWorld(source.landX, source.landY);
    const beach = gridToWorld(source.beachX, source.beachY);
    return {
      source,
      start: gridToWorld(source.x1, source.y1),
      end: gridToWorld(source.x2, source.y2),
      normal: normalized({ x: beach.x - land.x, y: beach.y - land.y }),
    };
  });
  const joints = buildJoints(edges);
  // Fundo para frente. A muralha continua sob a ordem isométrica das construções.
  edges.sort((a, b) => a.start.y + a.end.y - b.start.y - b.end.y);
  for (const edge of edges) {
    const a = joints.get(pointKey(edge.start))!;
    const b = joints.get(pointKey(edge.end))!;
    const seed = hash(edge.source.x1, edge.source.y1);
    const faceOut = edge.normal.y >= 0;
    const faceSign = faceOut ? 1 : -1;
    const frontA = offset(a.point, a.normal, 6 * faceSign);
    const frontB = offset(b.point, b.normal, 6 * faceSign);
    const crestA = offset(frontA, a.normal, 0, a.height);
    const crestB = offset(frontB, b.normal, 0, b.height);
    const rearA = offset(a.point, a.normal, -6 * faceSign, a.height);
    const rearB = offset(b.point, b.normal, -6 * faceSign, b.height);

    g.poly(polygon(offset(a.point, a.normal, -3), offset(b.point, b.normal, -3),
      offset(b.point, b.normal, 13), offset(a.point, a.normal, 13)))
      .fill({ color: 0x39392d, alpha: 0.19 });
    g.poly(polygon(frontA, frontB, crestB, crestA))
      .fill({ color: faceOut ? 0x969283 : 0x706d63 });
    const detailed = quality !== 'low';
    const rows = detailed ? 3 : 2;
    if (detailed) {
      const seams: Array<[Point2D, Point2D]> = [];
      // Pedras alternadas de formato e tonalidade irregular nas fiadas.
      for (let row = 0; row < rows; row++) {
        const y0 = row / rows;
        const y1 = (row + 1) / rows;
        const stones = 5 + ((seed >>> (row * 3)) % 2);
        const stagger = (row % 2) * 0.35;
        for (let col = 0; col < stones; col++) {
          const x0 = Math.max(0, (col - stagger) / stones);
          const x1 = Math.min(1, (col + 1 - stagger) / stones);
          const left = mix(frontA, frontB, x0);
          const right = mix(frontA, frontB, x1);
          const leftTop = mix(crestA, crestB, x0);
          const rightTop = mix(crestA, crestB, x1);
          if (((seed >>> (col + row)) & 3) === 0) {
            g.poly(polygon(mix(left, leftTop, y0 + 0.04), mix(right, rightTop, y0 + 0.04),
              mix(right, rightTop, y1 - 0.035), mix(left, leftTop, y1 - 0.035)))
              .fill({ color: 0xe0d9c6, alpha: faceOut ? 0.32 : 0.18 });
          }
          if (col > 0) {
            const bottom = mix(left, leftTop, y0);
            const top = mix(left, leftTop, y1);
            seams.push([bottom, top]);
          }
        }
        const lineA = mix(frontA, crestA, y1);
        const lineB = mix(frontB, crestB, y1);
        seams.push([lineA, lineB]);
      }
      for (const [from, to] of seams) g.moveTo(from.x, from.y).lineTo(to.x, to.y);
      g.stroke({ color: 0x4d473c, alpha: 0.56, width: 0.85 });
    }
    g.poly(polygon(crestA, crestB, rearB, rearA))
      .fill({ color: 0xcac4b1 }).stroke({ color: 0x685d4d, width: 1, alpha: 0.64 });
    if (detailed) {
      for (let i = 1; i < 5; i++) {
        const from = mix(crestA, crestB, i / 5);
        const to = mix(rearA, rearB, i / 5);
        g.moveTo(from.x, from.y).lineTo(to.x, to.y);
      }
      g.stroke({ color: 0x625d53, width: 0.65, alpha: 0.55 });
    }
    g.moveTo(crestA.x, crestA.y).lineTo(crestB.x, crestB.y)
      .stroke({ color: 0xf5e8c9, width: 1.5, alpha: 0.9 });
    if (detailed && seed % 17 === 0) {
      drawAccess(g, a, b, edge.normal, seed);
    }
    if (detailed && seed % 23 === 0) {
      const top = mix(crestA, crestB, 0.5);
      g.moveTo(top.x, top.y).lineTo(top.x, top.y - 17).stroke({ color: 0x4b4b44, width: 2 });
      g.circle(top.x, top.y - 17, 3.2).fill({ color: 0x68533d });
      g.circle(top.x, top.y - 17, 1.8).fill({ color: 0xffd995 });
    }
  }
  return edges.length;
}
