import { gridToWorld, HALF_W, HALF_H } from './isoMath';
import { getRoadStyle } from './roadNetwork';

type Point = { x: number; y: number };
export interface TrafficPose { wx: number; wy: number; ux: number; uy: number }

/** Continuous lane geometry: incoming/outgoing endpoints agree across adjacent tiles. */
export function trafficPose(
  prev: Point, curr: Point, next: Point, progress: number,
  prevVar?: string, currVar?: string, nextVar?: string,
): TrafficPose {
  const p = gridToWorld(prev.x, prev.y);
  const c = gridToWorld(curr.x, curr.y);
  const n = gridToWorld(next.x, next.y);
  const initial = prev.x === curr.x && prev.y === curr.y;
  const outgoing = { x: next.x - curr.x, y: next.y - curr.y };
  const incoming = initial ? outgoing : { x: curr.x - prev.x, y: curr.y - prev.y };
  const currentLane = getRoadStyle(currVar).laneGridOffset;
  const previousLane = getRoadStyle(prevVar ?? currVar).laneGridOffset;
  const nextLane = getRoadStyle(nextVar ?? currVar).laneGridOffset;
  const off = (dir: Point, lane: number) => {
    const rightU = -dir.y;
    const rightV = dir.x;
    return { x: (rightU - rightV) * HALF_W * lane, y: (rightU + rightV) * HALF_H * lane };
  };
  const startOff = off(incoming, initial ? currentLane : (previousLane + currentLane) * .5);
  const endOff = off(outgoing, (currentLane + nextLane) * .5);
  const inOff = off(incoming, currentLane);
  const outOff = off(outgoing, currentLane);
  const currentLift = currVar === 'bridge' ? 7.5 : 0;
  const prevLift = (prevVar ?? currVar) === 'bridge' ? 7.5 : 0;
  const nextLift = (nextVar ?? currVar) === 'bridge' ? 7.5 : 0;
  const a = { x: (initial ? c.x : (p.x + c.x) * .5) + startOff.x,
    y: (initial ? c.y : (p.y + c.y) * .5) + startOff.y - (initial ? currentLift : (prevLift + currentLift) * .5) };
  const d = { x: (c.x + n.x) * .5 + endOff.x,
    y: (c.y + n.y) * .5 + endOff.y - (currentLift + nextLift) * .5 };
  let b = { x: c.x + inOff.x, y: c.y + inOff.y - currentLift };
  let e = { x: c.x + outOff.x, y: c.y + outOff.y - currentLift };
  // A velocidade permanece uniforme em segmentos retos.
  if (incoming.x === outgoing.x && incoming.y === outgoing.y) {
    b = { x: a.x + (d.x-a.x)/3, y: a.y + (d.y-a.y)/3 };
    e = { x: a.x + (d.x-a.x)*2/3, y: a.y + (d.y-a.y)*2/3 };
  }
  // Cubic control points sustain a continuous turn, including a return along a dead-end road.
  const t = Math.max(0, Math.min(1, progress));
  const q = 1 - t;
  let wx = q*q*q*a.x + 3*q*q*t*b.x + 3*q*t*t*e.x + t*t*t*d.x;
  let wy = q*q*q*a.y + 3*q*q*t*b.y + 3*q*t*t*e.y + t*t*t*d.y;
  let tx = 3*q*q*(b.x-a.x) + 6*q*t*(e.x-b.x) + 3*t*t*(d.x-e.x);
  let ty = 3*q*q*(b.y-a.y) + 6*q*t*(e.y-b.y) + 3*t*t*(d.y-e.y);
  if (Math.hypot(tx,ty) < .0001) {
    tx = (t < .5 ? c.x-p.x : n.x-c.x) || n.x-c.x;
    ty = (t < .5 ? c.y-p.y : n.y-c.y) || n.y-c.y;
  }
  const len = Math.hypot(tx,ty) || 1;
  const ux = tx / len;
  const uy = ty / len;
  if (currVar === 'connector') {
    const gu = ux / HALF_W + uy / HALF_H;
    const gv = uy / HALF_H - ux / HALF_W;
    const magnitude = Math.hypot(gu, gv) || 1;
    const shift = off({ x: gu / magnitude, y: gv / magnitude }, .18 * Math.sin(t * Math.PI));
    wx += shift.x;
    wy += shift.y;
  }
  return { wx, wy, ux, uy };
}

export function isFollowingVehicle(a: TrafficPose, b: TrafficPose): boolean {
  if (a.ux*b.ux + a.uy*b.uy < .72) return false;
  const dx = b.wx-a.wx;
  const dy = b.wy-a.wy;
  const ahead = dx*a.ux + dy*a.uy;
  const lateral = Math.abs(dx*a.uy - dy*a.ux);
  return ahead > .35 && ahead < 24 && lateral < 9;
}
