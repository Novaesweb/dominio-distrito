import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const UPLOAD_DIR =
  'C:/Users/camil/.gemini/antigravity/brain/eae83368-c610-4255-9943-776df9341e38/.user_uploaded';
const BASE_DIR =
  'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos/public/sprites';
const SERVICES_DIR = path.join(BASE_DIR, 'services');
const APTS_DIR = path.join(BASE_DIR, 'apts');

fs.mkdirSync(SERVICES_DIR, { recursive: true });
fs.mkdirSync(APTS_DIR, { recursive: true });

const SERVICES_SHEET = path.join(UPLOAD_DIR, 'media_1796590153143_5f016ad2.jpg');
const APT_SHEET_A = path.join(UPLOAD_DIR, 'media_1796590153202_9583099f.jpg');
const APT_SHEET_B = path.join(UPLOAD_DIR, 'media_1796590153217_4b2f2d65.jpg');

/**
 * Recorta um prédio em fundo PRETO puro (#000000) usando BFS a partir das bordas,
 * preservando 100% de janelas escuras, pneus e sombras internas do lote!
 */
async function cutBlackBuilding(cropBuf, mirrorToSW = false, targetWidth = 340) {
  const { data, info } = await sharp(cropBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);

  const isBlackBg = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxC = Math.max(r, g, b);
    return maxC <= 24;
  };

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const seed = (x, y) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    if (isBlackBg(idx)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    seed(x, 0);
    seed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    seed(0, y);
    seed(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0 && !visited[idx - 1] && isBlackBg(idx - 1)) {
      visited[idx - 1] = 1;
      isBg[idx - 1] = 1;
      queue[tail++] = idx - 1;
    }
    if (x + 1 < w && !visited[idx + 1] && isBlackBg(idx + 1)) {
      visited[idx + 1] = 1;
      isBg[idx + 1] = 1;
      queue[tail++] = idx + 1;
    }
    if (y > 0 && !visited[idx - w] && isBlackBg(idx - w)) {
      visited[idx - w] = 1;
      isBg[idx - w] = 1;
      queue[tail++] = idx - w;
    }
    if (y + 1 < h && !visited[idx + w] && isBlackBg(idx + w)) {
      visited[idx + w] = 1;
      isBg[idx + w] = 1;
      queue[tail++] = idx + w;
    }
  }

  for (let i = 0; i < total; i++) {
    if (isBg[i]) data[i * 4 + 3] = 0;
  }

  // Suavização anti-serrilhado de 1px na borda preta externa
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (isBg[idx]) continue;
      if (isBg[idx - 1] || isBg[idx + 1] || isBg[idx - w] || isBg[idx + w]) {
        const o = idx * 4;
        const maxC = Math.max(data[o], data[o + 1], data[o + 2]);
        if (maxC < 44) {
          data[o + 3] = Math.round(Math.max(0, (maxC - 16) / 28) * 210);
        }
      }
    }
  }

  const rawPng = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
  const trimmed = await sharp(rawPng).trim({ threshold: 8 }).png().toBuffer();

  let pipe = sharp(trimmed);
  if (mirrorToSW) pipe = pipe.flop();

  return pipe
    .resize({ width: targetWidth, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.65, m1: 0.6, m2: 0.25 })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Recorta prédio em fundo MAGENTA (#FF00FF) preservando flores primaveras internas
 * via BFS externo + despill rigoroso nas bordas.
 */
async function cutMagentaBuilding(cropBuf, mirrorToSW = false, targetWidth = 320) {
  const { data, info } = await sharp(cropBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);

  const isPureMagenta = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const mag = (r < b ? r : b) - g;
    // Fundo chroma-key #FF00FF puro/quase puro (protege 100% árvores de Ipê Rosa / Primaveras!)
    return (r >= 195 && b >= 185 && g <= 80 && mag >= 115) || mag >= 150;
  };

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const seed = (x, y) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    if (isPureMagenta(idx)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    seed(x, 0);
    seed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    seed(0, y);
    seed(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0 && !visited[idx - 1] && isPureMagenta(idx - 1)) {
      visited[idx - 1] = 1;
      isBg[idx - 1] = 1;
      queue[tail++] = idx - 1;
    }
    if (x + 1 < w && !visited[idx + 1] && isPureMagenta(idx + 1)) {
      visited[idx + 1] = 1;
      isBg[idx + 1] = 1;
      queue[tail++] = idx + 1;
    }
    if (y > 0 && !visited[idx - w] && isPureMagenta(idx - w)) {
      visited[idx - w] = 1;
      isBg[idx - w] = 1;
      queue[tail++] = idx - w;
    }
    if (y + 1 < h && !visited[idx + w] && isPureMagenta(idx + w)) {
      visited[idx + w] = 1;
      isBg[idx + w] = 1;
      queue[tail++] = idx + w;
    }
  }

  // Frestas fechadas de magenta puro (#FF00FF entre folhas/antenas)
  for (let i = 0; i < total; i++) {
    if (!isBg[i]) {
      const o = i * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      if (r >= 225 && b >= 215 && g <= 45) {
        isBg[i] = 1;
      }
    }
  }

  for (let i = 0; i < total; i++) {
    if (isBg[i]) data[i * 4 + 3] = 0;
  }

  // Despill de 2px na borda
  const dist = new Uint8Array(total);
  dist.fill(99);
  for (let i = 0; i < total; i++) if (isBg[i]) dist[i] = 0;
  for (let pass = 1; pass <= 2; pass++) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (dist[idx] <= pass) continue;
        if (
          dist[idx - 1] === pass - 1 ||
          dist[idx + 1] === pass - 1 ||
          dist[idx - w] === pass - 1 ||
          dist[idx + w] === pass - 1
        ) {
          dist[idx] = pass;
        }
      }
    }
  }

  for (let i = 0; i < total; i++) {
    const d = dist[i];
    if (d === 1 || d === 2) {
      const o = i * 4;
      let r = data[o];
      const g = data[o + 1];
      let b = data[o + 2];
      const mag = (r < b ? r : b) - g;
      if (mag > 8) {
        if (d === 1 && mag > 26) {
          data[o + 3] = Math.round(Math.max(0, (70 - mag) / 44) * 200);
        }
        r = Math.max(0, Math.round(r - mag * 0.95));
        b = Math.max(0, Math.round(b - mag * 1.1));
        data[o] = r;
        data[o + 2] = b;
      }
    }
  }

  const rawPng = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
  const trimmed = await sharp(rawPng).trim({ threshold: 10 }).png().toBuffer();

  let pipe = sharp(trimmed);
  if (mirrorToSW) pipe = pipe.flop();

  return pipe
    .resize({ width: targetWidth, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.7, m1: 0.65, m2: 0.25 })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Detecta componentes conectados em uma folha de sprites (fundo preto ou magenta)
 * e retorna bounding boxes organizados por linhas e colunas!
 */
async function detectSheetGrid(sheetPath, bgMode, rows, cols) {
  const { data, info } = await sharp(sheetPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = info.width;
  const H = info.height;
  const fg = new Uint8Array(W * H);

  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    if (bgMode === 'black') {
      fg[i] = Math.max(r, g, b) > 22 ? 1 : 0;
    } else {
      const mag = (r < b ? r : b) - g;
      fg[i] = mag < 70 ? 1 : 0;
    }
  }

  const visited = new Int32Array(W * H);
  const queue = new Int32Array(W * H);
  const boxes = [];
  let compSeq = 0;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const start = y * W + x;
      if (!fg[start] || visited[start]) continue;

      compSeq++;
      let head = 0;
      let tail = 0;
      visited[start] = compSeq;
      queue[tail++] = start;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;

      while (head < tail) {
        const idx = queue[head++];
        const cx = idx % W;
        const cy = (idx - cx) / W;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        if (cx > 0 && fg[idx - 1] && !visited[idx - 1]) {
          visited[idx - 1] = compSeq;
          queue[tail++] = idx - 1;
        }
        if (cx + 1 < W && fg[idx + 1] && !visited[idx + 1]) {
          visited[idx + 1] = compSeq;
          queue[tail++] = idx + 1;
        }
        if (cy > 0 && fg[idx - W] && !visited[idx - W]) {
          visited[idx - W] = compSeq;
          queue[tail++] = idx - W;
        }
        if (cy + 1 < H && fg[idx + W] && !visited[idx + W]) {
          visited[idx + W] = compSeq;
          queue[tail++] = idx + W;
        }
      }

      if (area > 4000) {
        boxes.push({
          compId: compSeq,
          minX,
          maxX,
          minY,
          maxY,
          cx: (minX + maxX) / 2,
          cy: (minY + maxY) / 2,
          area,
        });
      }
    }
  }

  console.log(`[Sheet ${path.basename(sheetPath)}] ${W}x${H} -> detected ${boxes.length} buildings (expected ${rows * cols})`);

  const extractMaskedCrop = async (box) => {
    const left = Math.max(0, box.minX);
    const top = Math.max(0, box.minY);
    const width = Math.min(W - left, box.maxX - box.minX + 1);
    const height = Math.min(H - top, box.maxY - box.minY + 1);
    const buf = Buffer.alloc(width * height * 4);
    const bgR = bgMode === 'black' ? 0 : 255;
    const bgG = 0;
    const bgB = bgMode === 'black' ? 0 : 255;

    for (let ry = 0; ry < height; ry++) {
      for (let rx = 0; rx < width; rx++) {
        const srcIdx = (top + ry) * W + (left + rx);
        const dstO = (ry * width + rx) * 4;
        if (!box.compId || visited[srcIdx] === box.compId || !fg[srcIdx]) {
          const srcO = srcIdx * 4;
          buf[dstO] = data[srcO];
          buf[dstO + 1] = data[srcO + 1];
          buf[dstO + 2] = data[srcO + 2];
          buf[dstO + 3] = 255;
        } else {
          // Outro componente vizinho na mesma bbox -> pintar com cor de fundo para zero vazamento!
          buf[dstO] = bgR;
          buf[dstO + 1] = bgG;
          buf[dstO + 2] = bgB;
          buf[dstO + 3] = 255;
        }
      }
    }
    return sharp(buf, { raw: { width, height, channels: 4 } }).png().toBuffer();
  };

  if (boxes.length !== rows * cols) {
    const cellW = Math.floor(W / cols);
    const cellH = Math.floor(H / rows);
    const grid = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push({
          compId: 0,
          minX: c * cellW,
          maxX: Math.min(W - 1, (c + 1) * cellW - 1),
          minY: r * cellH,
          maxY: Math.min(H - 1, (r + 1) * cellH - 1),
        });
      }
      grid.push(row);
    }
    return { W, H, grid, extractMaskedCrop };
  }

  boxes.sort((a, b) => a.cy - b.cy);
  const grid = [];
  for (let r = 0; r < rows; r++) {
    grid.push(boxes.slice(r * cols, (r + 1) * cols).sort((a, b) => a.cx - b.cx));
  }
  return { W, H, grid, extractMaskedCrop };
}

async function extractServices() {
  const { grid, extractMaskedCrop } = await detectSheetGrid(SERVICES_SHEET, 'black', 2, 4);

  const specs = [
    { r: 0, c: 0, id: 'service_police', mirror: false },
    { r: 0, c: 1, id: 'service_fire', mirror: false },
    { r: 0, c: 2, id: 'service_hospital', mirror: false },
    { r: 0, c: 3, id: 'service_city_hall', mirror: true },
    { r: 1, c: 0, id: 'service_school', mirror: false },
    { r: 1, c: 1, id: 'service_samu', mirror: false },
    { r: 1, c: 2, id: 'service_civil_defense', mirror: true },
    { r: 1, c: 3, id: 'service_security_center', mirror: true },
  ];

  for (const s of specs) {
    const crop = await extractMaskedCrop(grid[s.r][s.c]);
    const buf = await cutBlackBuilding(crop, s.mirror, 360);
    fs.writeFileSync(path.join(SERVICES_DIR, `${s.id}.png`), buf);

    if (['service_police', 'service_fire', 'service_hospital', 'service_school'].includes(s.id)) {
      fs.writeFileSync(path.join(BASE_DIR, `${s.id}.png`), buf);
    }
    const meta = await sharp(buf).metadata();
    console.log(`  [OK] Serviço Público -> services/${s.id}.png (${meta.width}x${meta.height})`);
  }
}

async function extractApartments() {
  const sheetA = await detectSheetGrid(APT_SHEET_A, 'magenta', 3, 6);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const crop = await sheetA.extractMaskedCrop(sheetA.grid[r][c]);
      const buf = await cutMagentaBuilding(crop, true, 320);
      fs.writeFileSync(path.join(APTS_DIR, `a_r${r}_c${c}.png`), buf);
    }
  }
  console.log('  [OK] Extraídos 18 apartamentos distintos da Folha A -> sprites/apts/a_*.png');

  const sheetB = await detectSheetGrid(APT_SHEET_B, 'magenta', 3, 5);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      const crop = await sheetB.extractMaskedCrop(sheetB.grid[r][c]);
      const buf = await cutMagentaBuilding(crop, true, 340);
      fs.writeFileSync(path.join(APTS_DIR, `b_r${r}_c${c}.png`), buf);
    }
  }
  console.log('  [OK] Extraídos 15 edifícios/torres distintos da Folha B -> sprites/apts/b_*.png');
}

async function main() {
  await extractServices();
  await extractApartments();
  console.log('EXTRAÇÃO CONCLUÍDA (8 Serviços + 33 Apartamentos/Torres)!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
