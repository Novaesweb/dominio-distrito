import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const UPLOAD_DIR =
  'C:\\Users\\camil\\.gemini\\antigravity\\brain\\eae83368-c610-4255-9943-776df9341e38\\.user_uploaded';

const SHEETS = [
  {
    file: path.join(UPLOAD_DIR, 'media_1796653063505_a161b489.jpg'),
    cols: 2,
    rows: 2,
    cells: [
      { cx: 0, cy: 0, out: 'public/sprites/extra/infra_solar.png' },
      { cx: 1, cy: 0, out: 'public/sprites/extra/infra_wind.png' },
      { cx: 0, cy: 1, out: 'public/sprites/extra/infra_ecoponto.png' },
      { cx: 1, cy: 1, out: 'public/sprites/infra_power.png' },
    ],
  },
  {
    file: path.join(UPLOAD_DIR, 'media_1796653063512_732cf2f2.jpg'),
    cols: 2,
    rows: 2,
    cells: [
      { cx: 0, cy: 0, out: 'public/sprites/res/res_moderna_garagem.png' },
      { cx: 1, cy: 0, out: 'public/sprites/res/res_geminado_colonial.png' },
      { cx: 0, cy: 1, out: 'public/sprites/res/apt_misto_cafe.png' },
      { cx: 1, cy: 1, out: 'public/sprites/res/apt_resort_palmeiras.png' },
    ],
  },
  {
    file: path.join(UPLOAD_DIR, 'media_1796653063518_3af030f9.jpg'),
    cols: 2,
    rows: 3,
    cells: [
      { cx: 0, cy: 0, out: 'public/sprites/res/res_condominio_clube.png' },
      { cx: 1, cy: 0, out: 'public/sprites/extra/infra_substation.png' },
      { cx: 0, cy: 1, out: 'public/sprites/infra_water.png', skipRectify: true },
      { cx: 1, cy: 1, out: 'public/sprites/infra_sanitation.png' },
      { cx: 0, cy: 2, out: 'public/sprites/extra/infra_landfill.png' },
      { cx: 1, cy: 2, out: 'public/sprites/extra/infra_recycling.png' },
    ],
  },
  {
    file: path.join(UPLOAD_DIR, 'media_1796653063529_93129c7e.jpg'),
    cols: 2,
    rows: 2,
    cells: [
      { cx: 0, cy: 0, out: 'public/sprites/extra/leisure_praca_fonte_imperial.png' },
      { cx: 1, cy: 0, out: 'public/sprites/extra/leisure_parque_lago_ponte.png' },
      { cx: 0, cy: 1, out: 'public/sprites/extra/leisure_jardim_tropical.png' },
      { cx: 1, cy: 1, out: 'public/sprites/extra/leisure_quadra_basquete.png' },
    ],
  },
];

function removeMagentaBgFloodFill(rgba, width, height) {
  const total = width * height;
  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // Magenta puro e halos JPEG de magenta próximos ao fundo (#FF00FF)
  const isMagentaBg = (idx) => {
    const o = idx * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const magStrength = Math.min(r, b) - g;
    return magStrength >= 58 && r >= 135 && b >= 135 && Math.abs(r - b) <= 68;
  };

  const push = (x, y) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (!isMagentaBg(idx)) return;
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

  // Limpa ilhas de magenta neon artificial (#FF00FF com compressão JPEG) presas entre folhas, varandas e hastes metálicas
  for (let i = 0; i < total; i++) {
    if (bgMask[i]) continue;
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const mag = Math.min(r, b) - g;
    if (mag >= 68 && r >= 150 && b >= 150 && Math.abs(r - b) <= 68) {
      bgMask[i] = 1;
    }
  }

  for (let i = 0; i < total; i++) {
    if (bgMask[i]) rgba[i * 4 + 3] = 0;
  }

  // 3 passadas de despill anti-halo magenta nas bordas externas e frestas abertas
  for (let pass = 0; pass < 3; pass++) {
    const borderPixels = [];
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (rgba[idx * 4 + 3] === 0) continue;
        if (
          rgba[(idx - 1) * 4 + 3] < 95 ||
          rgba[(idx + 1) * 4 + 3] < 95 ||
          rgba[(idx - width) * 4 + 3] < 95 ||
          rgba[(idx + width) * 4 + 3] < 95
        ) {
          borderPixels.push(idx);
        }
      }
    }
    for (const idx of borderPixels) {
      const o = idx * 4;
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      const mag = Math.min(r, b) - g;
      if (mag > 14) {
        if (mag > 44) {
          rgba[o + 3] = Math.max(0, Math.round(rgba[o + 3] * (1 - (mag - 38) / 80)));
        }
        const targetCap = Math.min(255, g + 10);
        rgba[o] = Math.round(r * 0.2 + Math.min(r, targetCap) * 0.8);
        rgba[o + 2] = Math.round(b * 0.2 + Math.min(b, targetCap) * 0.8);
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
      if (x >= 0 && x < width && colMaxY[x] > 0) pts.push([x, colMaxY[x]]);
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

function findBestSplit(rgba, w, h, axis, approxPos, searchHalfSpan) {
  const start = Math.max(2, Math.round(approxPos - searchHalfSpan));
  const end = Math.min((axis === 'y' ? h : w) - 3, Math.round(approxPos + searchHalfSpan));
  let bestPos = Math.round(approxPos);
  let bestNonMag = Infinity;
  let bestRunStart = -1;
  let bestRunLen = 0;
  let curRunStart = -1;
  let curRunLen = 0;

  for (let p = start; p <= end; p++) {
    let nonMag = 0;
    const len = axis === 'y' ? w : h;
    for (let k = 0; k < len; k += 2) {
      const x = axis === 'y' ? k : p;
      const y = axis === 'y' ? p : k;
      const o = (y * w + x) * 4;
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      const isMag = Math.min(r, b) - g >= 60 && r >= 145 && b >= 145;
      if (!isMag) nonMag++;
    }
    if (nonMag === 0) {
      if (curRunStart < 0) curRunStart = p;
      curRunLen++;
      if (curRunLen > bestRunLen) {
        bestRunLen = curRunLen;
        bestRunStart = curRunStart;
      }
    } else {
      curRunStart = -1;
      curRunLen = 0;
    }
    if (nonMag < bestNonMag) {
      bestNonMag = nonMag;
      bestPos = p;
    }
  }

  if (bestRunLen >= 3) {
    return Math.round(bestRunStart + bestRunLen / 2);
  }
  return bestPos;
}

for (const sheet of SHEETS) {
  const full = await sharp(sheet.file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = full.info.width;
  const h = full.info.height;

  // Detecta exatamente as faixas vazias de magenta entre linhas e colunas (evita cortar topo de torres altas!)
  const colBounds = [0];
  for (let c = 1; c < sheet.cols; c++) {
    colBounds.push(findBestSplit(full.data, w, h, 'x', (w * c) / sheet.cols, w * 0.14));
  }
  colBounds.push(w);

  const rowBounds = [0];
  for (let r = 1; r < sheet.rows; r++) {
    rowBounds.push(findBestSplit(full.data, w, h, 'y', (h * r) / sheet.rows, h * 0.16));
  }
  rowBounds.push(h);

  for (const cell of sheet.cells) {
    const left = colBounds[cell.cx];
    const top = rowBounds[cell.cy];
    const width = colBounds[cell.cx + 1] - left;
    const height = rowBounds[cell.cy + 1] - top;

    const { data, info } = await sharp(sheet.file)
      .extract({ left, top, width, height })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const rgba = new Uint8Array(data);
    removeMagentaBgFloodFill(rgba, info.width, info.height);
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

    const sL = Math.max(0.38, Math.min(0.75, m0.sL));
    const sR = Math.max(0.38, Math.min(0.75, m0.sR));
    let pipeline = sharp(cropped);
    if (cell.skipRectify) {
      // Estação de água tem beirada curva do rio: escala vertical gentil para alinhar à isometria 2:1
      pipeline = pipeline.affine(
        [
          [1, 0],
          [0, 0.82],
        ],
        {
          background: { r: 0, g: 0, b: 0, alpha: 0 },
          interpolator: sharp.interpolators.bicubic,
        }
      );
    } else {
      const sy = 1.0 / (sL + sR);
      const k = 0.5 - sL * sy;
      pipeline = pipeline.affine(
        [
          [1, 0],
          [k, sy],
        ],
        {
          background: { r: 0, g: 0, b: 0, alpha: 0 },
          interpolator: sharp.interpolators.bicubic,
        }
      );
    }

    const rectified = await pipeline
      .trim({ threshold: 10 })
      .resize({ width: 512, kernel: sharp.kernel.lanczos3 })
      .sharpen({ sigma: 0.5, m1: 0.4, m2: 1.1 })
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
      `[OK] ${webPath}: slope ${sL.toFixed(2)}/${sR.toFixed(2)} -> ${mf.sL.toFixed(2)}/${mf.sR.toFixed(2)} | ${fRaw.info.width}x${fRaw.info.height} | anchor=(${anchorX}, ${anchorY})`
    );
  }
}

const metricsPath = path.join(ROOT, 'src', 'data', 'spriteMetrics.ts');
const metricsTxt = fs.readFileSync(metricsPath, 'utf8');
const jsonStart = metricsTxt.indexOf('{', metricsTxt.indexOf('SPRITE_METRICS'));
const jsonEnd = metricsTxt.lastIndexOf('}');
const parsed = JSON.parse(metricsTxt.slice(jsonStart, jsonEnd + 1));
Object.assign(parsed, newMetrics);
fs.writeFileSync(
  metricsPath,
  metricsTxt.slice(0, jsonStart) + JSON.stringify(parsed, null, 2) + metricsTxt.slice(jsonEnd + 1),
  'utf8'
);
console.log(`Updated src/data/spriteMetrics.ts with ${Object.keys(newMetrics).length} calibrated HD entries.`);
