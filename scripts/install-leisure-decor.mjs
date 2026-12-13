import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BRAIN =
  'C:\\Users\\camil\\.gemini\\antigravity\\brain\\eae83368-c610-4255-9943-776df9341e38';

const SHEETS = [
  {
    src: path.join(BRAIN, 'leisure_sheet_1_parks_1796645899421.jpg'),
    cells: [
      { qx: 0, qy: 0, out: 'public/sprites/park_plaza.png' },
      { qx: 1, qy: 0, out: 'public/sprites/extra/park_botanical.png' },
      { qx: 0, qy: 1, out: 'public/sprites/extra/park_lake.png' },
      { qx: 1, qy: 1, out: 'public/sprites/extra/park_flowers.png' },
    ],
  },
  {
    src: path.join(BRAIN, 'leisure_sheet_2_sports_1796645911091.jpg'),
    cells: [
      { qx: 0, qy: 0, out: 'public/sprites/extra/leisure_pool_club.png' },
      { qx: 1, qy: 0, out: 'public/sprites/extra/leisure_aquapark.png' },
      { qx: 0, qy: 1, out: 'public/sprites/extra/leisure_soccer.png' },
      { qx: 1, qy: 1, out: 'public/sprites/extra/leisure_tennis.png' },
    ],
  },
  {
    src: path.join(BRAIN, 'leisure_sheet_3_monuments_a_1796645924635.jpg'),
    cells: [
      { qx: 0, qy: 0, out: 'public/sprites/extra/leisure_skate.png' },
      { qx: 1, qy: 0, out: 'public/sprites/tree_cluster.png' },
      { qx: 0, qy: 1, out: 'public/sprites/extra/monument_obelisk.png' },
      { qx: 1, qy: 1, out: 'public/sprites/extra/monument_fountain.png' },
    ],
  },
  {
    src: path.join(BRAIN, 'leisure_sheet_4_monuments_b_1796645909577.jpg'),
    cells: [
      { qx: 0, qy: 0, out: 'public/sprites/extra/monument_clock.png' },
      { qx: 1, qy: 0, out: 'public/sprites/extra/monument_amphitheater.png' },
      { qx: 0, qy: 1, out: 'public/sprites/extra/deco_canteiro_flores.png' },
      { qx: 1, qy: 1, out: 'public/sprites/extra/deco_chafariz.png' },
    ],
  },
  {
    src: path.join(BRAIN, 'leisure_sheet_5_decor_1796645919197.jpg'),
    cells: [
      { qx: 0, qy: 0, out: 'public/sprites/extra/deco_quiosque.png' },
      { qx: 1, qy: 0, out: 'public/sprites/extra/deco_portal_bairro.png' },
      { qx: 0, qy: 1, out: 'public/sprites/extra/deco_iluminacao.png' },
      { qx: 1, qy: 1, out: 'public/sprites/extra/deco_bosque.png' },
    ],
  },
];

function removeWhiteBgFloodFill(rgba, width, height) {
  const visited = new Uint8Array(width * height);
  const bgMask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isBgLike = (idx) => {
    const o = idx * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return minC >= 240 && maxC - minC <= 14;
  };

  const push = (x, y) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (!isBgLike(idx)) return;
    visited[idx] = 1;
    bgMask[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }

  for (let i = 0; i < width * height; i++) {
    if (bgMask[i]) {
      rgba[i * 4 + 3] = 0;
    }
  }

  // Soft 1px fringe cleanup
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (bgMask[idx]) continue;
      if (
        bgMask[idx - 1] ||
        bgMask[idx + 1] ||
        bgMask[idx - width] ||
        bgMask[idx + width]
      ) {
        const o = idx * 4;
        const r = rgba[o];
        const g = rgba[o + 1];
        const b = rgba[o + 2];
        const lum = 0.3 * r + 0.59 * g + 0.11 * b;
        if (lum > 224 && Math.max(r, g, b) - Math.min(r, g, b) < 18) {
          rgba[o + 3] = Math.round(rgba[o + 3] * Math.max(0, (250 - lum) / 30));
        }
      }
    }
  }
}

function measureIsoBase(rgba, width, height) {
  const colMaxY = new Int32Array(width).fill(-1);
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] > 120) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (y > colMaxY[x]) colMaxY[x] = y;
      }
    }
  }

  let sumBotX = 0;
  let cntBot = 0;
  for (let x = minX; x <= maxX; x++) {
    if (colMaxY[x] >= maxY - 2) {
      sumBotX += x;
      cntBot++;
    }
  }
  const botX = cntBot > 0 ? sumBotX / cntBot : (minX + maxX) / 2;

  const fitSlope = (xStart, xEnd) => {
    const pts = [];
    for (let x = Math.round(xStart); x <= Math.round(xEnd); x++) {
      if (x >= 0 && x < width && colMaxY[x] > 0) {
        pts.push([x, colMaxY[x]]);
      }
    }
    if (pts.length < 6) return 0.5;
    let mx = 0;
    let my = 0;
    for (const [px, py] of pts) {
      mx += px;
      my += py;
    }
    mx /= pts.length;
    my /= pts.length;
    let num = 0;
    let den = 0;
    for (const [px, py] of pts) {
      num += (px - mx) * (py - my);
      den += (px - mx) * (px - mx);
    }
    return den > 0 ? num / den : 0.5;
  };

  const sL = fitSlope(minX + (botX - minX) * 0.16, minX + (botX - minX) * 0.84);
  const sR = -fitSlope(botX + (maxX - botX) * 0.16, botX + (maxX - botX) * 0.84);
  return { minX, maxX, minY, maxY, botX, sL, sR };
}

const newMetrics = {};

for (const sheet of SHEETS) {
  const meta = await sharp(sheet.src).metadata();
  const halfW = Math.floor((meta.width ?? 1024) / 2);
  const halfH = Math.floor((meta.height ?? 1024) / 2);

  for (const cell of sheet.cells) {
    const left = cell.qx * halfW;
    const top = cell.qy * halfH;
    const { data, info } = await sharp(sheet.src)
      .extract({ left, top, width: halfW, height: halfH })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const rgba = new Uint8Array(data);
    removeWhiteBgFloodFill(rgba, info.width, info.height);

    const m0 = measureIsoBase(rgba, info.width, info.height);
    const pad = 4;
    const cLeft = Math.max(0, m0.minX - pad);
    const cTop = Math.max(0, m0.minY - pad);
    const cW = Math.min(info.width - cLeft, m0.maxX - m0.minX + 1 + pad * 2);
    const cH = Math.min(info.height - cTop, m0.maxY - m0.minY + 1 + pad * 2);

    const cropped = await sharp(Buffer.from(rgba), {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .extract({ left: cLeft, top: cTop, width: cW, height: cH })
      .png()
      .toBuffer();

    const sL = Math.max(0.35, Math.min(0.85, m0.sL));
    const sR = Math.max(0.35, Math.min(0.85, m0.sR));
    const sy = 1.0 / (sL + sR);
    const k = 0.5 - sL * sy;

    const rectified = await sharp(cropped)
      .affine(
        [
          [1, 0],
          [k, sy],
        ],
        {
          background: { r: 0, g: 0, b: 0, alpha: 0 },
          interpolator: sharp.interpolators.bicubic,
        }
      )
      .trim({ threshold: 10 })
      .resize({ width: 512, kernel: sharp.kernel.lanczos3 })
      .sharpen({ sigma: 0.55, m1: 0.45, m2: 1.15 })
      .png({ compressionLevel: 9 })
      .toBuffer();

    const outAbs = path.join(ROOT, cell.out);
    fs.mkdirSync(path.dirname(outAbs), { recursive: true });
    fs.writeFileSync(outAbs, rectified);

    const fRaw = await sharp(rectified).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const mf = measureIsoBase(fRaw.data, fRaw.info.width, fRaw.info.height);
    const anchorX = Number((mf.botX / fRaw.info.width).toFixed(4));
    const anchorY = Number((mf.maxY / fRaw.info.height).toFixed(4));
    const lotRatio = Number(((mf.maxX - mf.minX) / fRaw.info.width).toFixed(4));
    const webPath = '/' + cell.out.replace(/^public\//, '').replace(/\\/g, '/');

    newMetrics[webPath] = { anchorX, anchorY, lotRatio };
    console.log(
      `[OK] ${webPath}: slope ${sL.toFixed(2)}/${sR.toFixed(2)} -> ${mf.sL.toFixed(2)}/${mf.sR.toFixed(2)} | ${fRaw.info.width}x${fRaw.info.height} | anchor=(${anchorX}, ${anchorY}) lotRatio=${lotRatio}`
    );
  }
}

const metricsPath = path.join(ROOT, 'src', 'data', 'spriteMetrics.ts');
const metricsTxt = fs.readFileSync(metricsPath, 'utf8');
const jsonStart = metricsTxt.indexOf('{', metricsTxt.indexOf('SPRITE_METRICS'));
const jsonEnd = metricsTxt.lastIndexOf('}');
const parsed = JSON.parse(metricsTxt.slice(jsonStart, jsonEnd + 1));
Object.assign(parsed, newMetrics);
const updatedTs =
  metricsTxt.slice(0, jsonStart) +
  JSON.stringify(parsed, null, 2) +
  metricsTxt.slice(jsonEnd + 1);
fs.writeFileSync(metricsPath, updatedTs, 'utf8');
console.log('Updated src/data/spriteMetrics.ts with', Object.keys(newMetrics).length, 'calibrated leisure & decor entries.');
