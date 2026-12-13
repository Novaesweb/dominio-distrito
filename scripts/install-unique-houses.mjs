import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BRAIN =
  'C:\\Users\\camil\\.gemini\\antigravity\\brain\\eae83368-c610-4255-9943-776df9341e38';

const TARGETS = [
  {
    id: 'man_mediterranea',
    src: path.join(BRAIN, 'man_mediterranea_new_1796605925567.jpg'),
    targetW: 512,
  },
  {
    id: 'man_imperial',
    src: path.join(BRAIN, 'man_imperial_new_1796605936692.jpg'),
    targetW: 512,
  },
  {
    id: 'med_prado',
    src: path.join(BRAIN, 'med_prado_new_1796605947223.jpg'),
    targetW: 480,
  },
  {
    id: 'high_horizonte',
    src: path.join(BRAIN, 'high_horizonte_new_1796605936446.jpg'),
    targetW: 512,
  },
  {
    id: 'high_terracos',
    src: path.join(BRAIN, 'high_terracos_new_1796605948313.jpg'),
    targetW: 512,
  },
  {
    id: 'high_neoclassica',
    src: path.join(BRAIN, 'high_neoclassica_new_1796605956417.jpg'),
    targetW: 512,
  },
  {
    id: 'high_bosque',
    src: path.join(BRAIN, 'high_bosque_new_1796605966330.jpg'),
    targetW: 512,
  },
];

/**
 * Flood-fill a partir das bordas para remover fundo branco puro (#FFFFFF) preservando
 * paredes, mármore e colunas brancas no interior da casa!
 */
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
    return minC >= 232 && maxC - minC <= 18;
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

  // Soft anti-aliasing fringe cleanup (1px rim next to transparent bg)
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
        if (lum > 215 && Math.max(r, g, b) - Math.min(r, g, b) < 22) {
          rgba[o + 3] = Math.round(rgba[o + 3] * Math.max(0, (250 - lum) / 40));
        }
      }
    }
  }
}

/**
 * Mede o vértice inferior (Sul) e as inclinações reais das bordas esquerda/direita do losango da base.
 */
function measureIsoBase(rgba, width, height) {
  const colMaxY = new Int32Array(width).fill(-1);
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = rgba[(y * width + x) * 4 + 3];
      if (a > 120) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (y > colMaxY[x]) colMaxY[x] = y;
      }
    }
  }

  // Encontra o centro médio do ponto mais baixo (vértice Sul)
  let sumBotX = 0;
  let cntBot = 0;
  for (let x = minX; x <= maxX; x++) {
    if (colMaxY[x] >= maxY - 2) {
      sumBotX += x;
      cntBot++;
    }
  }
  const botX = cntBot > 0 ? sumBotX / cntBot : (minX + maxX) / 2;

  // Regressão linear simples para slope esquerdo e direito (entre 15% e 85% de cada meia-base)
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

  const sL = fitSlope(minX + (botX - minX) * 0.16, minX + (botX - minX) * 0.84); // positivo (~+0.58)
  const sR = -fitSlope(botX + (maxX - botX) * 0.16, botX + (maxX - botX) * 0.84); // positivo (~+0.58)

  return { minX, maxX, minY, maxY, botX, sL, sR };
}

/**
 * Retifica vertical-preserving ([1, 0; k, sy]) para inclinação exata 2:1 (sL = +0.50, sR = +0.50).
 */
async function processHouse(entry) {
  const { data, info } = await sharp(entry.src)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgba = new Uint8Array(data);
  removeWhiteBgFloodFill(rgba, info.width, info.height);

  // Recorta bounding box limpa
  const m0 = measureIsoBase(rgba, info.width, info.height);
  const pad = 4;
  const left = Math.max(0, m0.minX - pad);
  const top = Math.max(0, m0.minY - pad);
  const cropW = Math.min(info.width - left, m0.maxX - m0.minX + 1 + pad * 2);
  const cropH = Math.min(info.height - top, m0.maxY - m0.minY + 1 + pad * 2);

  let buf = await sharp(Buffer.from(rgba), {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .extract({ left, top, width: cropW, height: cropH })
    .png()
    .toBuffer();

  // Calcula retificação vertical-preserving para 2:1 (slope 0.50 / 0.50)
  const sL = Math.max(0.3, Math.min(0.85, m0.sL));
  const sR = Math.max(0.3, Math.min(0.85, m0.sR));
  const denom = sL + sR;
  const sy = 1.0 / denom; // leva sL + sR -> 1.0 (0.50 + 0.50)
  const k = 0.5 - sL * sy; // corrige leve assimetria esquerda/direita mantendo verticais 100% retas!

  // Aplica affine [1, 0; k, sy] e redimensiona para alta nitidez (512px)
  const rectified = await sharp(buf)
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
    .resize({ width: entry.targetW, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.6, m1: 0.5, m2: 1.2 })
    .png({ compressionLevel: 9 })
    .toBuffer();

  // Mede âncora exata final do sprite retificado
  const finalRaw = await sharp(rectified)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const mf = measureIsoBase(finalRaw.data, finalRaw.info.width, finalRaw.info.height);
  const anchorX = Number((mf.botX / finalRaw.info.width).toFixed(4));
  const anchorY = Number((mf.maxY / finalRaw.info.height).toFixed(4));
  const lotRatio = Number(((mf.maxX - mf.minX) / finalRaw.info.width).toFixed(4));

  // Salva s1 (original HD), s2 (evolução intermediária com iluminação dourada quente),
  // e s3 (evolução máxima luxuosa com contraste arquitetônico aprimorado) — 100% exclusivo deste modelo!
  const outDir = path.join(ROOT, 'public', 'sprites', 'res');
  const p1 = path.join(outDir, `${entry.id}_s1.png`);
  const p2 = path.join(outDir, `${entry.id}_s2.png`);
  const p3 = path.join(outDir, `${entry.id}_s3.png`);

  fs.writeFileSync(p1, rectified);

  const s2Buf = await sharp(rectified)
    .modulate({ brightness: 1.03, saturation: 1.08 })
    .sharpen({ sigma: 0.7 })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(p2, s2Buf);

  const s3Buf = await sharp(rectified)
    .modulate({ brightness: 1.05, saturation: 1.14, hue: -3 })
    .sharpen({ sigma: 0.8 })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(p3, s3Buf);

  console.log(
    `[OK] ${entry.id}: slope ${sL.toFixed(2)}/${sR.toFixed(2)} -> ${mf.sL.toFixed(2)}/${mf.sR.toFixed(2)} | ${finalRaw.info.width}x${finalRaw.info.height} | anchor=(${anchorX}, ${anchorY}) lotRatio=${lotRatio}`
  );

  return {
    [`/sprites/res/${entry.id}_s1.png`]: { anchorX, anchorY, lotRatio },
    [`/sprites/res/${entry.id}_s2.png`]: { anchorX, anchorY, lotRatio },
    [`/sprites/res/${entry.id}_s3.png`]: { anchorX, anchorY, lotRatio },
  };
}

const newMetrics = {};
for (const entry of TARGETS) {
  const m = await processHouse(entry);
  Object.assign(newMetrics, m);
}

// Atualiza src/data/spriteMetrics.ts com as métricas exatas dos 7 novos modelos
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
console.log('Updated src/data/spriteMetrics.ts with', Object.keys(newMetrics).length, 'calibrated entries.');
