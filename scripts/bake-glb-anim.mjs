import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Avalia a animação esqueletal real (glTF 2.0 skinning + hierarchy) de um .glb
 * e gera uma sequência de sprites isométricos HD perfeitamente alinhados (zero tremor).
 */

const GLB_PATH =
  process.argv[2] ||
  'C:/Users/camil/.gemini/antigravity/brain/96440d21-0d90-4c88-b17e-85ea62de6329/.user_uploaded/media_1797191908966_3daf9940.glb';
const OUT_DIR = path.resolve('public/sprites/kits');
const FRAME_COUNT = 12;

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
  const compMap = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const comps = compMap[acc.type];
  const count = acc.count;
  const stride = bv.byteStride || 0;

  if (acc.componentType === 5126) {
    const out = new Float32Array(count * comps);
    const step = stride || comps * 4;
    for (let i = 0; i < count; i++) {
      const base = byteOffset + i * step;
      for (let c = 0; c < comps; c++) out[i * comps + c] = bin.readFloatLE(base + c * 4);
    }
    return out;
  }
  if (acc.componentType === 5125) {
    const out = new Uint32Array(count * comps);
    const step = stride || comps * 4;
    for (let i = 0; i < count; i++) {
      const base = byteOffset + i * step;
      for (let c = 0; c < comps; c++) out[i * comps + c] = bin.readUInt32LE(base + c * 4);
    }
    return out;
  }
  if (acc.componentType === 5123) {
    const out = new Uint16Array(count * comps);
    const step = stride || comps * 2;
    for (let i = 0; i < count; i++) {
      const base = byteOffset + i * step;
      for (let c = 0; c < comps; c++) out[i * comps + c] = bin.readUInt16LE(base + c * 2);
    }
    return out;
  }
  if (acc.componentType === 5121) {
    const out = new Uint8Array(count * comps);
    const step = stride || comps;
    for (let i = 0; i < count; i++) {
      const base = byteOffset + i * step;
      for (let c = 0; c < comps; c++) out[i * comps + c] = bin[base + c];
    }
    return out;
  }
  throw new Error(`Unsupported componentType ${acc.componentType}`);
}

// Column-major 4x4 matrix math (glTF convention)
function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[row] * b[col * 4] +
        a[4 + row] * b[col * 4 + 1] +
        a[8 + row] * b[col * 4 + 2] +
        a[12 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function mat4FromTRS(t, q, s) {
  const [x, y, z, w] = q;
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  const [sx, sy, sz] = s;
  const m = new Float32Array(16);
  m[0] = (1 - (yy + zz)) * sx;
  m[1] = (xy + wz) * sx;
  m[2] = (xz - wy) * sx;
  m[3] = 0;
  m[4] = (xy - wz) * sy;
  m[5] = (1 - (xx + zz)) * sy;
  m[6] = (yz + wx) * sy;
  m[7] = 0;
  m[8] = (xz + wy) * sz;
  m[9] = (yz - wx) * sz;
  m[10] = (1 - (xx + yy)) * sz;
  m[11] = 0;
  m[12] = t[0];
  m[13] = t[1];
  m[14] = t[2];
  m[15] = 1;
  return m;
}

function slerp(a, b, t) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const bx = dot < 0 ? -b[0] : b[0];
  const by = dot < 0 ? -b[1] : b[1];
  const bz = dot < 0 ? -b[2] : b[2];
  const bw = dot < 0 ? -b[3] : b[3];
  if (dot < 0) dot = -dot;
  if (dot > 0.9995) {
    const rx = a[0] + t * (bx - a[0]);
    const ry = a[1] + t * (by - a[1]);
    const rz = a[2] + t * (bz - a[2]);
    const rw = a[3] + t * (bw - a[3]);
    const l = Math.hypot(rx, ry, rz, rw) || 1;
    return [rx / l, ry / l, rz / l, rw / l];
  }
  const theta0 = Math.acos(Math.min(1, dot));
  const theta = theta0 * t;
  const s0 = Math.cos(theta) - (dot * Math.sin(theta)) / Math.sin(theta0);
  const s1 = Math.sin(theta) / Math.sin(theta0);
  return [s0 * a[0] + s1 * bx, s0 * a[1] + s1 * by, s0 * a[2] + s1 * bz, s0 * a[3] + s1 * bw];
}

const prim = gltf.meshes[0].primitives[0];
const posRaw = readAccessor(prim.attributes.POSITION);
const normRaw = readAccessor(prim.attributes.NORMAL);
const uvRaw = readAccessor(prim.attributes.TEXCOORD_0);
const jointsRaw = readAccessor(prim.attributes.JOINTS_0);
const weightsRaw = readAccessor(prim.attributes.WEIGHTS_0);
const indices = readAccessor(prim.indices);

const skin = gltf.skins[0];
const ibmsRaw = readAccessor(skin.inverseBindMatrices);
const ibms = skin.joints.map((_, idx) => ibmsRaw.subarray(idx * 16, idx * 16 + 16));

const anim = gltf.animations[0];
const samplerCache = anim.samplers.map((s) => ({
  times: readAccessor(s.input),
  values: readAccessor(s.output),
}));

const minTime = gltf.accessors[anim.samplers[0].input].min[0];
const maxTime = gltf.accessors[anim.samplers[0].input].max[0];

// Parent map for node hierarchy
const parentOf = new Array(gltf.nodes.length).fill(-1);
gltf.nodes.forEach((node, idx) => {
  for (const child of node.children || []) parentOf[child] = idx;
});

function sampleAnimationAt(timeSec) {
  const localT = gltf.nodes.map((n) => (n.translation ? [...n.translation] : [0, 0, 0]));
  const localR = gltf.nodes.map((n) => (n.rotation ? [...n.rotation] : [0, 0, 0, 1]));
  const localS = gltf.nodes.map((n) => (n.scale ? [...n.scale] : [1, 1, 1]));

  for (const ch of anim.channels) {
    const nodeIdx = ch.target.node;
    if (nodeIdx === undefined) continue;
    const { times, values } = samplerCache[ch.sampler];
    let k = 0;
    while (k < times.length - 2 && times[k + 1] <= timeSec) k++;
    const t0 = times[k];
    const t1 = times[Math.min(k + 1, times.length - 1)];
    const alpha = t1 > t0 ? Math.max(0, Math.min(1, (timeSec - t0) / (t1 - t0))) : 0;

    if (ch.target.path === 'translation') {
      const a = k * 3;
      const b = Math.min(k + 1, times.length - 1) * 3;
      localT[nodeIdx] = [
        values[a] + (values[b] - values[a]) * alpha,
        values[a + 1] + (values[b + 1] - values[a + 1]) * alpha,
        values[a + 2] + (values[b + 2] - values[a + 2]) * alpha,
      ];
    } else if (ch.target.path === 'scale') {
      const a = k * 3;
      const b = Math.min(k + 1, times.length - 1) * 3;
      localS[nodeIdx] = [
        values[a] + (values[b] - values[a]) * alpha,
        values[a + 1] + (values[b + 1] - values[a + 1]) * alpha,
        values[a + 2] + (values[b + 2] - values[a + 2]) * alpha,
      ];
    } else if (ch.target.path === 'rotation') {
      const a = k * 4;
      const b = Math.min(k + 1, times.length - 1) * 4;
      localR[nodeIdx] = slerp(
        [values[a], values[a + 1], values[a + 2], values[a + 3]],
        [values[b], values[b + 1], values[b + 2], values[b + 3]],
        alpha
      );
    }
  }

  const localMats = gltf.nodes.map((_, i) => mat4FromTRS(localT[i], localR[i], localS[i]));
  const worldMats = new Array(gltf.nodes.length).fill(null);
  function getWorld(i) {
    if (worldMats[i]) return worldMats[i];
    const p = parentOf[i];
    worldMats[i] = p === -1 ? localMats[i] : mat4Mul(getWorld(p), localMats[i]);
    return worldMats[i];
  }
  const jointMats = skin.joints.map((jNode, ji) => mat4Mul(getWorld(jNode), ibms[ji]));

  const vertCount = posRaw.length / 3;
  const outPos = new Float32Array(posRaw.length);
  const outNorm = new Float32Array(normRaw.length);

  for (let i = 0; i < vertCount; i++) {
    const px = posRaw[i * 3];
    const py = posRaw[i * 3 + 1];
    const pz = posRaw[i * 3 + 2];
    const nx = normRaw[i * 3];
    const ny = normRaw[i * 3 + 1];
    const nz = normRaw[i * 3 + 2];

    let sx = 0;
    let sy = 0;
    let sz = 0;
    let snx = 0;
    let sny = 0;
    let snz = 0;

    for (let k = 0; k < 4; k++) {
      const w = weightsRaw[i * 4 + k];
      if (w <= 0) continue;
      const m = jointMats[jointsRaw[i * 4 + k]];
      sx += w * (m[0] * px + m[4] * py + m[8] * pz + m[12]);
      sy += w * (m[1] * px + m[5] * py + m[9] * pz + m[13]);
      sz += w * (m[2] * px + m[6] * py + m[10] * pz + m[14]);
      snx += w * (m[0] * nx + m[4] * ny + m[8] * nz);
      sny += w * (m[1] * nx + m[5] * ny + m[9] * nz);
      snz += w * (m[2] * nx + m[6] * ny + m[10] * nz);
    }

    outPos[i * 3] = sx;
    outPos[i * 3 + 1] = sy;
    outPos[i * 3 + 2] = sz;
    const nl = Math.hypot(snx, sny, snz) || 1;
    outNorm[i * 3] = snx / nl;
    outNorm[i * 3 + 1] = sny / nl;
    outNorm[i * 3 + 2] = snz / nl;
  }
  return { outPos, outNorm };
}

// BaseColor texture
const imgMeta = gltf.images[0];
const bv = gltf.bufferViews[imgMeta.bufferView];
const imgBuf = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
const tex = await sharp(imgBuf)
  .resize({ width: 1024, height: 1024, fit: 'inside' })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

// Amostra os 12 quadros primeiro para obter um bounding box global fixo (zero tremor!)
const frames = [];
let gMinX = Infinity;
let gMinY = Infinity;
let gMinZ = Infinity;
let gMaxX = -Infinity;
let gMaxY = -Infinity;
let gMaxZ = -Infinity;

for (let f = 0; f < FRAME_COUNT; f++) {
  const t = minTime + (f / FRAME_COUNT) * (maxTime - minTime);
  const sampled = sampleAnimationAt(t);
  frames.push(sampled);
  for (let i = 0; i < sampled.outPos.length; i += 3) {
    const x = sampled.outPos[i];
    const y = sampled.outPos[i + 1];
    const z = sampled.outPos[i + 2];
    if (x < gMinX) gMinX = x;
    if (x > gMaxX) gMaxX = x;
    if (y < gMinY) gMinY = y;
    if (y > gMaxY) gMaxY = y;
    if (z < gMinZ) gMinZ = z;
    if (z > gMaxZ) gMaxZ = z;
  }
}

const cx = (gMinX + gMaxX) * 0.5;
const cz = (gMinZ + gMaxZ) * 0.5;
const W = 768;
const H = 768;
const A = [384, 570];
const yaw = (-25 * Math.PI) / 180;
const cosY = Math.cos(yaw);
const sinY = Math.sin(yaw);
const sunLen = Math.hypot(-0.42, 0.95, 0.45);
const SUN = [-0.42 / sunLen, 0.95 / sunLen, 0.45 / sunLen];

// Calcula escala fixa global
let maxAbsX = 1e-4;
let maxUp = 1e-4;
let maxDown = 1e-4;
for (const { outPos } of frames) {
  for (let i = 0; i < outPos.length; i += 3) {
    const lx = outPos[i] - cx;
    const ly = outPos[i + 1] - gMinY;
    const lz = outPos[i + 2] - cz;
    const rx = lx * cosY + lz * sinY;
    const rz = -lx * sinY + lz * cosY;
    const px = (rx - rz) * 0.70710678118;
    const py = (rx + rz) * 0.35355339059 - ly * 0.8660254;
    if (Math.abs(px) > maxAbsX) maxAbsX = Math.abs(px);
    if (-py > maxUp) maxUp = -py;
    if (py > maxDown) maxDown = py;
  }
}
const scale = Math.min(340 / maxAbsX, 520 / maxUp, 175 / maxDown);

// Renderiza cada quadro e acumula crop global idêntico
const renderedBuffers = [];
let cropX0 = W;
let cropY0 = H;
let cropX1 = 0;
let cropY1 = 0;
const vertCount = posRaw.length / 3;
const projX = new Float32Array(vertCount);
const projY = new Float32Array(vertCount);
const projZ = new Float32Array(vertCount);

for (let f = 0; f < FRAME_COUNT; f++) {
  const { outPos, outNorm } = frames[f];
  for (let i = 0; i < vertCount; i++) {
    const lx = outPos[i * 3] - cx;
    const ly = outPos[i * 3 + 1] - gMinY;
    const lz = outPos[i * 3 + 2] - cz;
    const rx = lx * cosY + lz * sinY;
    const rz = -lx * sinY + lz * cosY;
    projX[i] = (rx - rz) * 0.70710678118;
    projY[i] = (rx + rz) * 0.35355339059 - ly * 0.8660254;
    projZ[i] = (rx + rz) * 0.6123724357 + ly * 0.5;
  }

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

    let nx = outNorm[i0 * 3] + outNorm[i1 * 3] + outNorm[i2 * 3];
    let ny = outNorm[i0 * 3 + 1] + outNorm[i1 * 3 + 1] + outNorm[i2 * 3 + 1];
    let nz = outNorm[i0 * 3 + 2] + outNorm[i1 * 3 + 2] + outNorm[i2 * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const rnx = nx * cosY + nz * sinY;
    const rnz = -nx * sinY + nz * cosY;
    const illum = 0.52 + 0.52 * Math.max(0, rnx * SUN[0] + ny * SUN[1] + rnz * SUN[2]);

    const xMin = Math.max(0, Math.floor(Math.min(ax, bx, cx2)));
    const xMax = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx2)));
    const yMin = Math.max(0, Math.floor(Math.min(ay, by, cy2)));
    const yMax = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy2)));

    const u0 = uvRaw[i0 * 2];
    const v0 = uvRaw[i0 * 2 + 1];
    const u1 = uvRaw[i1 * 2];
    const v1 = uvRaw[i1 * 2 + 1];
    const u2 = uvRaw[i2 * 2];
    const v2 = uvRaw[i2 * 2 + 1];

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

        const u = ((w0 * u0 + w1 * u1 + w2 * u2) % 1 + 1) % 1;
        const vt = ((w0 * v0 + w1 * v1 + w2 * v2) % 1 + 1) % 1;
        const tx = Math.min(tex.info.width - 1, Math.max(0, Math.floor(u * tex.info.width)));
        const ty = Math.min(tex.info.height - 1, Math.max(0, Math.floor(vt * tex.info.height)));
        const k = (ty * tex.info.width + tx) * 4;

        zBuf[idx] = d;
        const o = idx * 4;
        color[o] = Math.round(Math.min(255, Math.max(0, tex.data[k] * illum)));
        color[o + 1] = Math.round(Math.min(255, Math.max(0, tex.data[k + 1] * illum)));
        color[o + 2] = Math.round(Math.min(255, Math.max(0, tex.data[k + 2] * illum)));
        color[o + 3] = 255;
      }
    }
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (color[(y * W + x) * 4 + 3] > 0) {
        if (x < cropX0) cropX0 = x;
        if (x > cropX1) cropX1 = x;
        if (y < cropY0) cropY0 = y;
        if (y > cropY1) cropY1 = y;
      }
    }
  }
  renderedBuffers.push(color);
}

const cw = cropX1 - cropX0 + 1;
const ch = cropY1 - cropY0 + 1;
const targetW = Math.min(280, Math.round(cw * 0.55));
const anchorX = Number(((A[0] - cropX0) / cw).toFixed(4));
const anchorY = Number(((A[1] - cropY0) / ch).toFixed(4));

for (let f = 0; f < FRAME_COUNT; f++) {
  const outFile = path.join(OUT_DIR, `mech-robot-fold-${f}.webp`);
  await sharp(renderedBuffers[f], { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: cropX0, top: cropY0, width: cw, height: ch })
    .resize({ width: targetW, kernel: sharp.kernel.lanczos3 })
    .webp({ quality: 90, alphaQuality: 100 })
    .toFile(outFile);
}

// Atualiza também a imagem base mech-robot-hd.webp para bater exatamente com o frame 0
fs.copyFileSync(
  path.join(OUT_DIR, 'mech-robot-fold-0.webp'),
  path.join(OUT_DIR, 'mech-robot-hd.webp')
);

console.log('Baked 12 skeletal fold_arms.001 frames!', { anchorX, anchorY, width: targetW, height: Math.round((ch * targetW) / cw) });
