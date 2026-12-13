import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Converte um modelo 3D .glb (com textura PBR baseColor embutida)
 * em sprite isométrico HD (2x supersampling Lanczos3 -> WebP).
 */

const GLB_PATH =
  process.argv[2] ||
  'C:/Users/camil/.gemini/antigravity/brain/96440d21-0d90-4c88-b17e-85ea62de6329/.user_uploaded/media_1797191908966_3daf9940.glb';
const OUT_PATH = path.resolve(process.argv[3] || 'public/sprites/kits/mech-robot-hd.webp');

const buf = fs.readFileSync(GLB_PATH);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const binHeaderOffset = 20 + jsonLen;
const binLen = buf.readUInt32LE(binHeaderOffset);
const binStart = binHeaderOffset + 8;
const bin = buf.subarray(binStart, binStart + binLen);

function readAccessor(accessorIndex) {
  const acc = gltf.accessors[accessorIndex];
  const bv = gltf.bufferViews[acc.bufferView];
  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const compMap = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const comps = compMap[acc.type];
  const count = acc.count;
  const stride = bv.byteStride || 0;

  if (acc.componentType === 5126) {
    // FLOAT
    const out = new Float32Array(count * comps);
    const step = stride || comps * 4;
    for (let i = 0; i < count; i++) {
      const base = byteOffset + i * step;
      for (let c = 0; c < comps; c++) {
        out[i * comps + c] = bin.readFloatLE(base + c * 4);
      }
    }
    return out;
  }
  if (acc.componentType === 5125) {
    // UNSIGNED_INT
    const out = new Uint32Array(count * comps);
    const step = stride || comps * 4;
    for (let i = 0; i < count; i++) {
      out[i] = bin.readUInt32LE(byteOffset + i * step);
    }
    return out;
  }
  if (acc.componentType === 5123) {
    // UNSIGNED_SHORT
    const out = new Uint32Array(count * comps);
    const step = stride || comps * 2;
    for (let i = 0; i < count; i++) {
      out[i] = bin.readUInt16LE(byteOffset + i * step);
    }
    return out;
  }
  throw new Error(`Unsupported componentType ${acc.componentType}`);
}

const prim = gltf.meshes[0].primitives[0];
const posRaw = readAccessor(prim.attributes.POSITION);
const normRaw = prim.attributes.NORMAL !== undefined ? readAccessor(prim.attributes.NORMAL) : null;
const uvRaw = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(prim.attributes.TEXCOORD_0) : null;
const indices = readAccessor(prim.indices);

// Carrega textura baseColor embutida (redimensiona se > 1024px)
let tex = null;
const imgMeta = gltf.images?.[0];
if (imgMeta && imgMeta.bufferView !== undefined) {
  const bv = gltf.bufferViews[imgMeta.bufferView];
  const imgBuf = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  tex = await sharp(imgBuf)
    .resize({ width: 1024, height: 1024, fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
}

const vertCount = posRaw.length / 3;
let minX = Infinity;
let minY = Infinity;
let minZ = Infinity;
let maxX = -Infinity;
let maxY = -Infinity;
let maxZ = -Infinity;
for (let i = 0; i < vertCount; i++) {
  const x = posRaw[i * 3];
  const y = posRaw[i * 3 + 1];
  const z = posRaw[i * 3 + 2];
  if (x < minX) minX = x;
  if (x > maxX) maxX = x;
  if (y < minY) minY = y;
  if (y > maxY) maxY = y;
  if (z < minZ) minZ = z;
  if (z > maxZ) maxZ = z;
}
const cx = (minX + maxX) * 0.5;
const cz = (minZ + maxZ) * 0.5;

const W = 1024;
const H = 1024;
const A = [512, 760];
const yaw = (-25 * Math.PI) / 180;
const cosY = Math.cos(yaw);
const sinY = Math.sin(yaw);
const normalize = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const SUN = normalize([-0.42, 0.95, 0.45]);

const projX = new Float32Array(vertCount);
const projY = new Float32Array(vertCount);
const projZ = new Float32Array(vertCount);

let maxAbsX = 1e-4;
let maxUp = 1e-4;
let maxDown = 1e-4;
for (let i = 0; i < vertCount; i++) {
  const lx = posRaw[i * 3] - cx;
  const ly = posRaw[i * 3 + 1] - minY;
  const lz = posRaw[i * 3 + 2] - cz;
  const rx = lx * cosY + lz * sinY;
  const ry = ly;
  const rz = -lx * sinY + lz * cosY;
  const px = (rx - rz) * 0.70710678118;
  const py = (rx + rz) * 0.35355339059 - ry * 0.8660254;
  const pz = (rx + rz) * 0.6123724357 + ry * 0.5;
  projX[i] = px;
  projY[i] = py;
  projZ[i] = pz;
  if (Math.abs(px) > maxAbsX) maxAbsX = Math.abs(px);
  if (-py > maxUp) maxUp = -py;
  if (py > maxDown) maxDown = py;
}

const scale = Math.min(460 / maxAbsX, 700 / maxUp, 240 / maxDown);
const color = Buffer.alloc(W * H * 4);
const zBuf = new Float32Array(W * H);
zBuf.fill(-Infinity);

for (let t = 0; t < indices.length; t += 3) {
  const i0 = indices[t];
  const i1 = indices[t + 1];
  const i2 = indices[t + 2];
  const ax = A[0] + projX[i0] * scale;
  const ay = A[1] + projY[i0] * scale;
  const az = projZ[i0];
  const bx = A[0] + projX[i1] * scale;
  const by = A[1] + projY[i1] * scale;
  const bz = projZ[i1];
  const cx2 = A[0] + projX[i2] * scale;
  const cy2 = A[1] + projY[i2] * scale;
  const cz2 = projZ[i2];

  const det = (by - cy2) * (ax - cx2) + (cx2 - bx) * (ay - cy2);
  if (Math.abs(det) < 1e-6) continue;

  let nx = 0;
  let ny = 1;
  let nz = 0;
  if (normRaw) {
    nx = normRaw[i0 * 3] + normRaw[i1 * 3] + normRaw[i2 * 3];
    ny = normRaw[i0 * 3 + 1] + normRaw[i1 * 3 + 1] + normRaw[i2 * 3 + 1];
    nz = normRaw[i0 * 3 + 2] + normRaw[i1 * 3 + 2] + normRaw[i2 * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
  }
  const rnx = nx * cosY + nz * sinY;
  const rnz = -nx * sinY + nz * cosY;
  const ndl = rnx * SUN[0] + ny * SUN[1] + rnz * SUN[2];
  const illum = 0.52 + 0.52 * Math.max(0, ndl);

  const xMin = Math.max(0, Math.floor(Math.min(ax, bx, cx2)));
  const xMax = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx2)));
  const yMin = Math.max(0, Math.floor(Math.min(ay, by, cy2)));
  const yMax = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy2)));

  const u0 = uvRaw ? uvRaw[i0 * 2] : 0;
  const v0 = uvRaw ? uvRaw[i0 * 2 + 1] : 0;
  const u1 = uvRaw ? uvRaw[i1 * 2] : 0;
  const v1 = uvRaw ? uvRaw[i1 * 2 + 1] : 0;
  const u2 = uvRaw ? uvRaw[i2 * 2] : 0;
  const v2 = uvRaw ? uvRaw[i2 * 2 + 1] : 0;

  for (let y = yMin; y <= yMax; y++) {
    for (let x = xMin; x <= xMax; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const w0 = ((by - cy2) * (px - cx2) + (cx2 - bx) * (py - cy2)) / det;
      const w1 = ((cy2 - ay) * (px - cx2) + (ax - cx2) * (py - cy2)) / det;
      const w2 = 1 - w0 - w1;
      if (w0 < -0.0002 || w1 < -0.0002 || w2 < -0.0002) continue;
      const d = w0 * az + w1 * bz + w2 * cz2;
      const idx = y * W + x;
      if (d <= zBuf[idx]) continue;

      let r = 175 * illum;
      let g = 180 * illum;
      let b = 188 * illum;
      if (tex && uvRaw) {
        const u = ((w0 * u0 + w1 * u1 + w2 * u2) % 1 + 1) % 1;
        const vt = ((w0 * v0 + w1 * v1 + w2 * v2) % 1 + 1) % 1;
        const tx = Math.min(tex.info.width - 1, Math.max(0, Math.floor(u * tex.info.width)));
        const ty = Math.min(tex.info.height - 1, Math.max(0, Math.floor(vt * tex.info.height)));
        const k = (ty * tex.info.width + tx) * 4;
        r = tex.data[k] * illum;
        g = tex.data[k + 1] * illum;
        b = tex.data[k + 2] * illum;
      }

      zBuf[idx] = d;
      const o = idx * 4;
      color[o] = Math.round(Math.min(255, Math.max(0, r)));
      color[o + 1] = Math.round(Math.min(255, Math.max(0, g)));
      color[o + 2] = Math.round(Math.min(255, Math.max(0, b)));
      color[o + 3] = 255;
    }
  }
}

let x0 = W;
let y0 = H;
let x1 = 0;
let y1 = 0;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (color[(y * W + x) * 4 + 3] > 0) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
}
const cw = x1 - x0 + 1;
const ch = y1 - y0 + 1;
const targetW = Math.min(340, Math.round(cw * 0.5));
fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
await sharp(color, { raw: { width: W, height: H, channels: 4 } })
  .extract({ left: x0, top: y0, width: cw, height: ch })
  .resize({ width: targetW, kernel: sharp.kernel.lanczos3 })
  .webp({ quality: 92, alphaQuality: 100 })
  .toFile(OUT_PATH);

console.log('Baked GLB sprite:', OUT_PATH, {
  anchorX: Number(((A[0] - x0) / cw).toFixed(4)),
  anchorY: Number(((A[1] - y0) / ch).toFixed(4)),
  width: targetW,
  height: Math.round((ch * targetW) / cw),
  bytes: fs.statSync(OUT_PATH).size,
});
