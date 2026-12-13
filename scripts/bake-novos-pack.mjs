import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Baker 3D -> Sprite Isométrico HD (2x supersampling) para os pacotes em Downloads\novos.
 * Suporta:
 *  - map_Kd explícito no .mtl (Kenney City Kit Roads)
 *  - Texturas por nome de material (Ultimate Stylized Nature)
 *  - Materiais Kd flat-shaded (Quaternius Train Pack, Farm Animals, Toon Shooter)
 */

const NOVOS_ROOT = process.argv[2] || 'C:/Users/camil/Downloads/novos';
const EXPORT_ROOT = path.resolve('public/sprites/kits');
fs.mkdirSync(EXPORT_ROOT, { recursive: true });

const normalize = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const srgb = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055);

function parseObjMtl(objPath) {
  const objText = fs.readFileSync(objPath, 'utf8');
  const mtlPath = objPath.replace(/\.obj$/i, '.mtl');
  const mtlText = fs.existsSync(mtlPath) ? fs.readFileSync(mtlPath, 'utf8') : '';
  const baseDir = path.dirname(objPath);

  const mats = {};
  let mat = 'default';
  for (const rawLine of mtlText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const tag = parts[0];
    if (tag === 'newmtl') {
      mat = parts.slice(1).join(' ');
      mats[mat] = { kd: [0.72, 0.72, 0.72], mapKd: null };
    } else if (tag === 'Kd' && mats[mat]) {
      mats[mat].kd = parts.slice(1, 4).map(Number);
    } else if (tag === 'map_Kd' && mats[mat]) {
      const rel = parts.slice(1).join(' ').replace(/\\/g, '/');
      mats[mat].mapKd = path.resolve(baseDir, rel);
    }
  }

  const verts = [];
  const uvs = [];
  const norms = [];
  const triangles = [];
  mat = 'default';

  for (const rawLine of objText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const tag = parts[0];
    if (tag === 'v') {
      verts.push(parts.slice(1, 4).map(Number));
    } else if (tag === 'vt') {
      uvs.push(parts.slice(1, 3).map(Number));
    } else if (tag === 'vn') {
      norms.push(parts.slice(1, 4).map(Number));
    } else if (tag === 'usemtl') {
      mat = parts.slice(1).join(' ');
    } else if (tag === 'f') {
      const face = parts.slice(1).map((token) =>
        token.split('/').map((val, idx) => {
          if (!val) return -1;
          const n = Number(val);
          const arr = idx === 0 ? verts : idx === 1 ? uvs : norms;
          return n < 0 ? arr.length + n : n - 1;
        })
      );
      for (let i = 1; i < face.length - 1; i++) {
        triangles.push({ vs: [face[0], face[i], face[i + 1]], mat });
      }
    }
  }

  const min = verts[0].slice();
  const max = verts[0].slice();
  for (const p of verts) {
    for (let i = 0; i < 3; i++) {
      if (p[i] < min[i]) min[i] = p[i];
      if (p[i] > max[i]) max[i] = p[i];
    }
  }
  for (const p of verts) {
    p[0] -= (min[0] + max[0]) * 0.5;
    p[1] -= min[1];
    p[2] -= (min[2] + max[2]) * 0.5;
  }

  return {
    mats,
    verts,
    uvs,
    norms,
    triangles,
    extent: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  };
}

const textureCache = new Map();
async function loadTextureBuffer(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  if (textureCache.has(filePath)) return textureCache.get(filePath);
  // Limita texturas gigantes (ex.: 4K/8K de casca de árvore) a 512px para bake instantâneo
  const img = sharp(filePath);
  const meta = await img.metadata();
  const resized =
    (meta.width ?? 0) > 512 || (meta.height ?? 0) > 512
      ? img.resize({ width: 512, height: 512, fit: 'inside' })
      : img;
  const loaded = await resized.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  textureCache.set(filePath, loaded);
  return loaded;
}

function findNatureTexturePath(matName, texDir) {
  if (!texDir || !fs.existsSync(texDir)) return null;
  const candidates = [
    `${matName}.png`,
    `${matName.replace(/Trunk/i, 'Bark')}.png`,
    `${matName.replace(/Bark/i, 'Trunk')}.png`,
    `${matName}s.png`,
    matName.includes('Flower') ? 'Flowers.png' : '',
    matName.includes('Bush') ? 'Bush_Leaves.png' : '',
    matName.includes('Rock') ? 'Rocks.png' : '',
    matName.includes('Leaves') ? 'NormalTree_Leaves.png' : '',
  ].filter(Boolean);
  for (const name of candidates) {
    const full = path.join(texDir, name);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

// 2x supersampling: renderiza em 1024x1024 e reduz com lanczos3 no sharp
const W = 1024;
const H = 1024;
const A = [512, 704];
const SUN = normalize([-0.45, 1, 0.36]);
const rot = (p, yaw) => [
  p[0] * Math.cos(yaw) + p[2] * Math.sin(yaw),
  p[1],
  -p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw),
];
const project = (p) => [
  (p[0] - p[2]) * 0.70710678118,
  (p[0] + p[2]) * 0.35355339059 - p[1] * 0.8660254,
  (p[0] + p[2]) * 0.6123724357 + p[1] * 0.5,
];

function renderMesh(mesh, yaw, matTextures, fixedScale) {
  const pts = mesh.verts.map((p) => project(rot(p, yaw)));
  let maxX = 1e-4;
  let maxUp = 1e-4;
  let maxDown = 1e-4;
  for (const p of pts) {
    if (Math.abs(p[0]) > maxX) maxX = Math.abs(p[0]);
    if (-p[1] > maxUp) maxUp = -p[1];
    if (p[1] > maxDown) maxDown = p[1];
  }
  const scale = fixedScale ?? Math.min(470 / maxX, 660 / maxUp, 290 / maxDown);
  const v = pts.map((p) => [A[0] + p[0] * scale, A[1] + p[1] * scale, p[2]]);
  const color = Buffer.alloc(W * H * 4);
  const z = new Float32Array(W * H);
  z.fill(-Infinity);

  for (const tri of mesh.triangles) {
    const a = v[tri.vs[0][0]];
    const b = v[tri.vs[1][0]];
    const c = v[tri.vs[2][0]];
    if (!a || !b || !c) continue;
    const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(det) < 1e-9) continue;

    const p0 = mesh.verts[tri.vs[0][0]];
    const p1 = mesh.verts[tri.vs[1][0]];
    const p2 = mesh.verts[tri.vs[2][0]];
    const faceNormal = normalize(
      cross(
        [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]],
        [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]
      )
    );
    const n0 = tri.vs[0][2] >= 0 ? mesh.norms[tri.vs[0][2]] : null;
    const n1 = tri.vs[1][2] >= 0 ? mesh.norms[tri.vs[1][2]] : null;
    const n2 = tri.vs[2][2] >= 0 ? mesh.norms[tri.vs[2][2]] : null;
    const n =
      n0 && n1 && n2
        ? normalize([n0[0] + n1[0] + n2[0], n0[1] + n1[1] + n2[1], n0[2] + n1[2] + n2[2]])
        : faceNormal;

    const tex = matTextures.get(tri.mat) ?? null;
    const uv0 = tri.vs[0][1] >= 0 ? mesh.uvs[tri.vs[0][1]] : null;
    const uv1 = tri.vs[1][1] >= 0 ? mesh.uvs[tri.vs[1][1]] : null;
    const uv2 = tri.vs[2][1] >= 0 ? mesh.uvs[tri.vs[2][1]] : null;
    const textured = Boolean(tex && uv0 && uv1 && uv2);

    // Folhagens usam iluminação bilateral suave para não ficar escuras nas costas
    const ndl = dot(rot(n, yaw), SUN);
    const isFoliage = /leaf|leaves|bush|flower|plant|grass/i.test(tri.mat);
    const illum = isFoliage ? 0.68 + 0.32 * Math.abs(ndl) : 0.54 + 0.46 * Math.max(0, ndl);
    const kd = mesh.mats[tri.mat]?.kd || [0.6, 0.6, 0.6];

    const xMin = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const xMax = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const yMin = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const yMax = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));

    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / det;
        const w1 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / det;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.0001 || w1 < -0.0001 || w2 < -0.0001) continue;
        const d = w0 * a[2] + w1 * b[2] + w2 * c[2];
        const idx = y * W + x;
        if (d <= z[idx]) continue;

        let r0;
        let g0;
        let b0;
        if (textured) {
          const u = ((w0 * uv0[0] + w1 * uv1[0] + w2 * uv2[0]) % 1 + 1) % 1;
          const vt = ((w0 * uv0[1] + w1 * uv1[1] + w2 * uv2[1]) % 1 + 1) % 1;
          const tx = Math.min(tex.info.width - 1, Math.max(0, Math.floor(u * tex.info.width)));
          const ty = Math.min(tex.info.height - 1, Math.max(0, Math.floor((1 - vt) * tex.info.height)));
          const k = (ty * tex.info.width + tx) * 4;
          if (tex.data[k + 3] < 110) continue;
          r0 = tex.data[k] * illum;
          g0 = tex.data[k + 1] * illum;
          b0 = tex.data[k + 2] * illum;
        } else {
          r0 = 255 * srgb(kd[0] * illum);
          g0 = 255 * srgb(kd[1] * illum);
          b0 = 255 * srgb(kd[2] * illum);
        }

        z[idx] = d;
        const o = idx * 4;
        color[o] = Math.round(Math.min(255, Math.max(0, r0)));
        color[o + 1] = Math.round(Math.min(255, Math.max(0, g0)));
        color[o + 2] = Math.round(Math.min(255, Math.max(0, b0)));
        color[o + 3] = 255;
      }
    }
  }

  return { color, scale };
}

const JOBS = [
  // 1. Trens (4 ângulos: 0, 90, 180, 270)
  { pack: 'train', obj: 'Train Pack - April 2019/OBJ/CargoTrain_Front.obj', prefix: 'quat-cargotrain-front', angles: [0, 90, 180, 270], targetW: 256 },
  { pack: 'train', obj: 'Train Pack - April 2019/OBJ/CargoTrain_Container.obj', prefix: 'quat-cargotrain-container', angles: [0, 90, 180, 270], targetW: 256 },
  { pack: 'train', obj: 'Train Pack - April 2019/OBJ/Locomotive_Front.obj', prefix: 'quat-locomotive-front', angles: [0, 90, 180, 270], targetW: 256 },
  { pack: 'train', obj: 'Train Pack - April 2019/OBJ/Locomotive_PassengerWagon.obj', prefix: 'quat-locomotive-wagon', angles: [0, 90, 180, 270], targetW: 256 },

  // 2. Infraestrutura e Mobiliário Urbano (Kenney City Kit Roads)
  { pack: 'roads', obj: 'Models/OBJ format/electricity-pole.obj', prefix: 'kenney-roads-electricity-pole', angles: [0], targetW: 256 },
  { pack: 'roads', obj: 'Models/OBJ format/electricity-pole-wide.obj', prefix: 'kenney-roads-electricity-pole-wide', angles: [0], targetW: 256 },
  { pack: 'roads', obj: 'Models/OBJ format/light-curved-double.obj', prefix: 'kenney-roads-light-curved-double', angles: [0], targetW: 256 },
  { pack: 'roads', obj: 'Models/OBJ format/traffic-light-hanging.obj', prefix: 'kenney-roads-traffic-light-hanging', angles: [0], targetW: 256 },
  { pack: 'roads', obj: 'Models/OBJ format/sign-highway.obj', prefix: 'kenney-roads-sign-highway', angles: [0], targetW: 320 },
  { pack: 'roads', obj: 'Models/OBJ format/road-sign-stop.obj', prefix: 'kenney-roads-sign-stop', angles: [0], targetW: 220 },
  { pack: 'roads', obj: 'Models/OBJ format/construction-fence.obj', prefix: 'kenney-roads-construction-fence', angles: [0], targetW: 256 },
  { pack: 'roads', obj: 'Models/OBJ format/construction-light.obj', prefix: 'kenney-roads-construction-light', angles: [0], targetW: 220 },
  { pack: 'roads', obj: 'Models/OBJ format/dumpster.obj', prefix: 'kenney-roads-dumpster', angles: [0], targetW: 256 },

  // 3. Natureza & Biomas HD (Ultimate Stylized Nature)
  { pack: 'nature', obj: 'Ultimate Stylized Nature - May 2022/OBJ/PalmTree_1.obj', texDir: 'Ultimate Stylized Nature - May 2022/Textures', prefix: 'nat-palm-1', angles: [0], targetW: 320 },
  { pack: 'nature', obj: 'Ultimate Stylized Nature - May 2022/OBJ/PineTree_1.obj', texDir: 'Ultimate Stylized Nature - May 2022/Textures', prefix: 'nat-pine-1', angles: [0], targetW: 320 },
  { pack: 'nature', obj: 'Ultimate Stylized Nature - May 2022/OBJ/MapleTree_1.obj', texDir: 'Ultimate Stylized Nature - May 2022/Textures', prefix: 'nat-maple-1', angles: [0], targetW: 320 },
  { pack: 'nature', obj: 'Ultimate Stylized Nature - May 2022/OBJ/BirchTree_1.obj', texDir: 'Ultimate Stylized Nature - May 2022/Textures', prefix: 'nat-birch-1', angles: [0], targetW: 320 },
  { pack: 'nature', obj: 'Ultimate Stylized Nature - May 2022/OBJ/Bush_Flowers.obj', texDir: 'Ultimate Stylized Nature - May 2022/Textures', prefix: 'nat-bush-flowers', angles: [0], targetW: 240 },
  { pack: 'nature', obj: 'Ultimate Stylized Nature - May 2022/OBJ/Rock_1.obj', texDir: 'Ultimate Stylized Nature - May 2022/Textures', prefix: 'nat-rock-1', angles: [0], targetW: 240 },

  // 4. Props Portuários / Industriais (Toon Shooter Game Kit)
  { pack: 'industrial', obj: 'Toon Shooter Game Kit - Dec 2022/Environment/OBJ/Container_Long.obj', prefix: 'ind-container-long', angles: [0], targetW: 320 },
  { pack: 'industrial', obj: 'Toon Shooter Game Kit - Dec 2022/Environment/OBJ/GasTank.obj', prefix: 'ind-gas-tank', angles: [0], targetW: 256 },
  { pack: 'industrial', obj: 'Toon Shooter Game Kit - Dec 2022/Environment/OBJ/Crate.obj', prefix: 'ind-crate', angles: [0], targetW: 220 },

  // 5. Animais de Fazenda / Parque (Quaternius Farm Animals)
  { pack: 'farm', obj: 'Farm Animals by @Quaternius/OBJ/Cow.obj', prefix: 'farm-cow', angles: [0], targetW: 220 },
  { pack: 'farm', obj: 'Farm Animals by @Quaternius/OBJ/Horse.obj', prefix: 'farm-horse', angles: [0], targetW: 220 },
  { pack: 'farm', obj: 'Farm Animals by @Quaternius/OBJ/Sheep.obj', prefix: 'farm-sheep', angles: [0], targetW: 220 },
];

const metrics = {};

for (const job of JOBS) {
  const fullObj = path.join(NOVOS_ROOT, job.obj);
  if (!fs.existsSync(fullObj)) {
    throw new Error(`OBJ not found: ${fullObj}`);
  }
  const mesh = parseObjMtl(fullObj);
  const texDir = job.texDir ? path.join(NOVOS_ROOT, job.texDir) : null;
  const matTextures = new Map();

  for (const [matName, matInfo] of Object.entries(mesh.mats)) {
    const texPath = matInfo.mapKd || findNatureTexturePath(matName, texDir);
    if (texPath) {
      const loaded = await loadTextureBuffer(texPath);
      if (loaded) matTextures.set(matName, loaded);
    }
  }

  const fixedScale =
    job.pack === 'train'
      ? Math.min(
          ...job.angles.map((deg) => {
            const p = mesh.verts.map((v) => project(rot(v, (deg * Math.PI) / 180)));
            const mx = Math.max(...p.map((q) => Math.abs(q[0])));
            const mu = Math.max(...p.map((q) => -q[1]));
            const md = Math.max(1e-4, ...p.map((q) => q[1]));
            return Math.min(470 / mx, 660 / mu, 296 / md);
          })
        )
      : undefined;

  for (const deg of job.angles) {
    const rendered = renderMesh(mesh, (deg * Math.PI) / 180, matTextures, fixedScale);
    let x0 = W;
    let y0 = H;
    let x1 = 0;
    let y1 = 0;
    if (job.pack === 'train') {
      x0 = 0;
      y0 = 0;
      x1 = W - 1;
      y1 = H - 1;
    } else {
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (rendered.color[(y * W + x) * 4 + 3] > 0) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
    }
    if (x0 > x1 || y0 > y1) throw new Error(`Empty render: ${job.prefix}`);
    const width = x1 - x0 + 1;
    const height = y1 - y0 + 1;
    const target = Math.min(job.targetW, Math.round(width * 0.5));
    const filename = job.pack === 'train' ? `${job.prefix}-${deg}.webp` : `${job.prefix}.webp`;
    const outPath = path.join(EXPORT_ROOT, filename);

    await sharp(rendered.color, { raw: { width: W, height: H, channels: 4 } })
      .extract({ left: x0, top: y0, width, height })
      .resize({ width: target, kernel: sharp.kernel.lanczos3 })
      .webp({ quality: 92, alphaQuality: 100 })
      .toFile(outPath);

    metrics['/sprites/kits/' + filename] = {
      anchorX: Number(((A[0] - x0) / width).toFixed(4)),
      anchorY: Number(((A[1] - y0) / height).toFixed(4)),
      width: target,
      height: Math.round((height * target) / width),
    };
  }
  console.log(`Baked ${job.prefix} (${job.angles.length} angle(s))`);
}

fs.writeFileSync(path.join(EXPORT_ROOT, 'novos-metrics.json'), JSON.stringify(metrics, null, 2));
console.log(`Done! Total sprites baked: ${Object.keys(metrics).length}`);
