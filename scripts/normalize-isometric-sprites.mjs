import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = 'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos';
const ARTIFACT_DIR = 'C:/Users/camil/.gemini/antigravity/brain/eae83368-c610-4255-9943-776df9341e38';
const _UPLOAD_DIR = path.join(ARTIFACT_DIR, '.user_uploaded');
const BASE_DIR = path.join(ROOT, 'public/sprites');
const HD_DIR = path.join(BASE_DIR, 'res_hd');
const RES_DIR = path.join(BASE_DIR, 'res');
const BR_DIR = path.join(BASE_DIR, 'res_br');
const APTS_DIR = path.join(BASE_DIR, 'apts');
const SERVICES_DIR = path.join(BASE_DIR, 'services');
const MEGA_DIR = path.join(BASE_DIR, 'mega');
const TEX_DIR = path.join(BASE_DIR, 'textures');

/**
 * Mede o losango de base real de um sprite PNG recortado (ignorando árvores/beirais no alto):
 * - bottom vertex (botX, botY)
 * - slopes sL (esquerda-baixo) e sR (direita-baixo)
 * - largura efetiva da base do lote (lotSpanRatio)
 */
async function measureBaseGeometry(buf) {
  const { data, info } = await sharp(buf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  let minX = w;
  let maxX = 0;
  let botY = 0;
  let botXs = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 120) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y > botY) {
          botY = y;
          botXs = [x];
        } else if (y === botY) {
          botXs.push(x);
        }
      }
    }
  }

  const botX = botXs.length > 0 ? botXs.reduce((a, b) => a + b, 0) / botXs.length : w / 2;

  const sampleBottom = (x) => {
    const cx = Math.max(0, Math.min(w - 1, Math.round(x)));
    for (let y = h - 1; y >= 0; y--) {
      if (data[(y * w + cx) * 4 + 3] > 120) return { x: cx, y };
    }
    return { x: cx, y: botY };
  };

  // Medir inclinação nos segmentos reais à esquerda e à direita de botX
  const leftSpan = Math.max(10, botX - minX);
  const rightSpan = Math.max(10, maxX - botX);

  const pL1 = sampleBottom(minX + leftSpan * 0.2);
  const pL2 = sampleBottom(minX + leftSpan * 0.8);
  const pR1 = sampleBottom(botX + rightSpan * 0.2);
  const pR2 = sampleBottom(botX + rightSpan * 0.8);

  const sL = Math.max(0.15, Math.min(0.85, (pL2.y - pL1.y) / Math.max(1, pL2.x - pL1.x)));
  const sR = Math.max(0.15, Math.min(0.85, (pR1.y - pR2.y) / Math.max(1, pR2.x - pR1.x)));

  return { w, h, minX, maxX, botX, botY, sL, sR };
}

/**
 * Normaliza a perspectiva da base para o padrão exato isométrico 2:1 (slope = 0.500)
 * usando cisalhamento vertical puro (x' = x, y' = k*x + sy*y) que mantém TODAS as
 * paredes 100% verticais sem entortar telhados ou torres!
 */
async function rectifyToIso2to1(buf, opts = {}) {
  const m = await measureBaseGeometry(buf);
  const avgS = (m.sL + m.sR) / 2;

  // Limites seguros para nunca achatar nem esticar demais a arquitetura
  const sy = Math.max(opts.minSy ?? 0.83, Math.min(opts.maxSy ?? 1.15, 0.5 / Math.max(0.24, avgS)));
  const rawK = (sy * (m.sR - m.sL)) / 2;
  const k = Math.max(-0.18, Math.min(0.18, rawK));

  // Só aplica affine se realmente houver desvio perceptível da perspectiva 2:1
  let outBuf = buf;
  if (Math.abs(sy - 1) > 0.025 || Math.abs(k) > 0.025) {
    const transformed = await sharp(buf)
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
      .png()
      .toBuffer();

    outBuf = await sharp(transformed)
      .trim({ threshold: 8 })
      .sharpen({ sigma: 0.55, m1: 0.55, m2: 0.22 })
      .png({ compressionLevel: 9 })
      .toBuffer();
  }

  const m2 = await measureBaseGeometry(outBuf);

  // Calcular largura efetiva da base do terreno (evita que galhos/árvores na lateral encolham o lote!)
  const { data, info } = await sharp(outBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // No losango 2:1 real, as quinas laterais esquerda/direita ficam em y ≈ botY - (lotW/4)
  // Verificamos a extensão horizontal de pixels opacos na faixa inferior (últimos 48% da altura)
  const lowerStart = Math.floor(info.height * 0.45);
  let lowMinX = info.width;
  let lowMaxX = 0;
  for (let y = lowerStart; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 140) {
        if (x < lowMinX) lowMinX = x;
        if (x > lowMaxX) lowMaxX = x;
      }
    }
  }
  const lotWidth = Math.max(info.width * 0.72, lowMaxX - lowMinX + 1);
  const lotRatio = Math.max(0.75, Math.min(1.0, lotWidth / info.width));

  return {
    buf: outBuf,
    metrics: {
      anchorX: Number((m2.botX / m2.w).toFixed(4)),
      anchorY: Number(((m2.botY + 1) / m2.h).toFixed(4)),
      lotRatio: Number(lotRatio.toFixed(3)),
    },
    before: { sL: m.sL.toFixed(2), sR: m.sR.toFixed(2) },
    after: { sL: m2.sL.toFixed(2), sR: m2.sR.toFixed(2) },
  };
}

/**
 * Recorta fundo branco puro das 12 artes 1024x1024 em ALTA RESOLUÇÃO (512px) para zoom ultra-nítido!
 */
async function cutWhiteHighRes(inputPath, targetWidth) {
  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);

  const isBgCandidate = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum >= 238 && chroma <= 18) return true;
    if (lum >= 198 && chroma <= 22 && b >= r - 2 && b >= g - 3) return true;
    if (lum >= 162 && chroma <= 28 && b >= r + 4 && b >= g) return true;
    return false;
  };

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const seed = (x, y) => {
    const idx = y * w + x;
    if (!visited[idx] && isBgCandidate(idx)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };
  for (let x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1); }
  for (let y = 0; y < h; y++) { seed(0, y); seed(w - 1, y); }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0 && !visited[idx - 1] && isBgCandidate(idx - 1)) { visited[idx - 1] = 1; isBg[idx - 1] = 1; queue[tail++] = idx - 1; }
    if (x + 1 < w && !visited[idx + 1] && isBgCandidate(idx + 1)) { visited[idx + 1] = 1; isBg[idx + 1] = 1; queue[tail++] = idx + 1; }
    if (y > 0 && !visited[idx - w] && isBgCandidate(idx - w)) { visited[idx - w] = 1; isBg[idx - w] = 1; queue[tail++] = idx - w; }
    if (y + 1 < h && !visited[idx + w] && isBgCandidate(idx + w)) { visited[idx + w] = 1; isBg[idx + w] = 1; queue[tail++] = idx + w; }
  }

  for (let i = 0; i < total; i++) if (isBg[i]) data[i * 4 + 3] = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (isBg[idx]) continue;
      if (isBg[idx - 1] || isBg[idx + 1] || isBg[idx - w] || isBg[idx + w]) {
        const o = idx * 4;
        const lum = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
        const chroma = Math.max(data[o], data[o + 1], data[o + 2]) - Math.min(data[o], data[o + 1], data[o + 2]);
        if (lum >= 220 && chroma <= 24) {
          data[o + 3] = Math.round(Math.max(0, (242 - lum) * 7));
        }
      }
    }
  }

  const rawPng = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  const trimmed = await sharp(rawPng).trim({ threshold: 8 }).png().toBuffer();
  return sharp(trimmed)
    .resize({ width: targetWidth, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.6, m1: 0.6, m2: 0.25 })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Gera textura de grama natural orgânica em ALTA RESOLUÇÃO (1024x1024 seamless)
 * combinando tons naturais de prado/oliva com micro-fibras nítidas para não borrar no zoom!
 */
async function generateCrispOrganicGrass() {
  const size = 1024;
  const buf = Buffer.alloc(size * size * 4);
  let s = 314159 >>> 0;
  const rng = () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;
      const macro =
        Math.sin(nx * 2 + 0.4) * Math.cos(ny * 2 - 0.3) * 0.42 +
        Math.sin(nx * 3 - ny * 2 + 1.2) * 0.3 +
        Math.cos(nx * 5 + ny * 4 - 0.8) * 0.28;
      const med =
        Math.sin(nx * 13 + ny * 11) * 0.45 +
        Math.cos(nx * 23 - ny * 19 + 1.7) * 0.35 +
        Math.sin(nx * 37 + ny * 29) * 0.2;
      const micro = (rng() - 0.5) * 2.0;
      const blade = Math.sin(nx * 96 + Math.sin(ny * 32) * 2.2) * 0.32 + micro * 0.68;

      // Natural sunlit meadow palette (organic green/olive, crisp micro texture, never neon)
      const r = Math.max(46, Math.min(156, Math.round(90 + macro * 12 + med * 6 + blade * 10)));
      const g = Math.max(72, Math.min(182, Math.round(132 + macro * 15 + med * 8 + blade * 13)));
      const b = Math.max(36, Math.min(112, Math.round(64 + macro * 8 + med * 4 + blade * 7)));

      const o = (y * size + x) * 4;
      buf[o] = r;
      buf[o + 1] = g;
      buf[o + 2] = b;
      buf[o + 3] = 255;
    }
  }

  await sharp(buf, { raw: { width: size, height: size, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(path.join(TEX_DIR, 'grass_tile.png'));
  console.log('[OK] Grama natural orgânica HD (1024x1024 seamless) -> textures/grass_tile.png');
}

async function main() {
  const metricsMap = {};

  // 1) Gerar grama HD 1024x1024 natural (zero borrado no zoom)
  await generateCrispOrganicGrass();

  // 2) Reprocessar as 12 artes 1024x1024 (res_hd) em 512px HD + perspectiva 2:1 exata!
  const rawHd = {
    pop1: path.join(ARTIFACT_DIR, 'res_pop_1_1796585993783.jpg'),
    pop2: path.join(ARTIFACT_DIR, 'res_pop_2_1796586004254.jpg'),
    med1: path.join(ARTIFACT_DIR, 'res_med_1_1796586015980.jpg'),
    med2: path.join(ARTIFACT_DIR, 'res_med_2_1796586061867.jpg'),
    high1: path.join(ARTIFACT_DIR, 'res_high_1_1796585993665.jpg'),
    high2: path.join(ARTIFACT_DIR, 'res_high_2_1796586004230.jpg'),
    man1: path.join(ARTIFACT_DIR, 'res_mansion_1_1796586015344.jpg'),
    man2: path.join(ARTIFACT_DIR, 'res_mansion_2_1796586026313.jpg'),
    aptLow: path.join(ARTIFACT_DIR, 'res_apt_low_1796585996527.jpg'),
    aptMid: path.join(ARTIFACT_DIR, 'res_apt_mid_1796586007242.jpg'),
    aptGlass: path.join(ARTIFACT_DIR, 'res_apt_glass_1796586017563.jpg'),
    aptMega: path.join(ARTIFACT_DIR, 'res_apt_mega_1796586027871.jpg'),
  };

  console.log('Normalizando res_hd (512px HD + perspectiva 2:1 exata)...');
  const hdRectified = {};
  for (const [key, srcPath] of Object.entries(rawHd)) {
    const cut = await cutWhiteHighRes(srcPath, 512);
    const res = await rectifyToIso2to1(cut);
    hdRectified[key] = res;
    fs.writeFileSync(path.join(HD_DIR, `${key}.png`), res.buf);
    metricsMap[`/sprites/res_hd/${key}.png`] = res.metrics;
    console.log(`  [HD] ${key}: (${res.before.sL}/${res.before.sR}) -> (${res.after.sL}/${res.after.sR}) anchor=(${res.metrics.anchorX},${res.metrics.anchorY}) lot=${res.metrics.lotRatio}`);
  }

  // Reatualizar variações de Alto Padrão, Mansões e Padrão Médio em public/sprites/res/ a partir das bases 512px retificadas!
  async function saveMod(srcBuf, relPath, modulate) {
    let pipe = sharp(srcBuf);
    if (modulate) pipe = pipe.modulate(modulate);
    const outBuf = await pipe.png({ compressionLevel: 9 }).toBuffer();
    fs.writeFileSync(path.join(ROOT, 'public', relPath.slice(1)), outBuf);
    const m = await measureBaseGeometry(outBuf);
    metricsMap[relPath] = {
      anchorX: Number((m.botX / m.w).toFixed(4)),
      anchorY: Number(((m.botY + 1) / m.h).toFixed(4)),
      lotRatio: 0.96,
    };
  }

  // Atualizar house_medium, high_*, man_* com as versões 512px retificadas para 2:1 exato!
  fs.writeFileSync(path.join(BASE_DIR, 'house_medium.png'), hdRectified.med1.buf);
  metricsMap['/sprites/house_medium.png'] = hdRectified.med1.metrics;

  const medResMap = [
    ['med_suburbana', hdRectified.med1.buf, hdRectified.med2.buf, hdRectified.high1.buf, undefined],
    ['med_hortensia', hdRectified.med2.buf, hdRectified.high1.buf, hdRectified.high2.buf, undefined],
    ['med_prado', hdRectified.med2.buf, hdRectified.high1.buf, hdRectified.high2.buf, { saturation: 0.92, brightness: 1.02 }],
  ];
  for (const [id, b1, b2, b3, mod] of medResMap) {
    await saveMod(b1, `/sprites/res/${id}_s1.png`, mod);
    await saveMod(b2, `/sprites/res/${id}_s2.png`, mod);
    await saveMod(b3, `/sprites/res/${id}_s3.png`, mod);
  }

  const highResMap = [
    ['high_contemporanea', hdRectified.high1.buf, hdRectified.high2.buf, hdRectified.man1.buf, undefined],
    ['high_horizonte', hdRectified.med2.buf, hdRectified.high1.buf, hdRectified.man1.buf, { hue: -5, saturation: 1.06 }],
    ['high_terracos', hdRectified.high2.buf, hdRectified.high1.buf, hdRectified.man1.buf, { hue: 5, saturation: 0.96 }],
    ['high_neoclassica', hdRectified.med1.buf, hdRectified.man2.buf, hdRectified.man2.buf, { saturation: 0.9, brightness: 1.03 }],
    ['high_bosque', hdRectified.high2.buf, hdRectified.man1.buf, hdRectified.man1.buf, { hue: 4, saturation: 1.06 }],
  ];
  for (const [id, b1, b2, b3, mod] of highResMap) {
    await saveMod(b1, `/sprites/res/${id}_s1.png`, mod);
    await saveMod(b2, `/sprites/res/${id}_s2.png`, mod);
    await saveMod(b3, `/sprites/res/${id}_s3.png`, mod);
  }

  const manResMap = [
    ['man_imperial', hdRectified.high2.buf, hdRectified.man1.buf, hdRectified.man2.buf, undefined],
    ['man_resort', hdRectified.high2.buf, hdRectified.man1.buf, hdRectified.man1.buf, { hue: 3, brightness: 1.02 }],
    ['man_mediterranea', hdRectified.man2.buf, hdRectified.man2.buf, hdRectified.man2.buf, { hue: -4, saturation: 1.06 }],
    ['man_belvedere', hdRectified.man2.buf, hdRectified.man1.buf, hdRectified.man2.buf, { saturation: 0.9, brightness: 1.03 }],
    ['man_mirante', hdRectified.man1.buf, hdRectified.high2.buf, hdRectified.man1.buf, { saturation: 0.95, brightness: 1.04 }],
  ];
  for (const [id, b1, b2, b3, mod] of manResMap) {
    await saveMod(b1, `/sprites/res/${id}_s1.png`, mod);
    await saveMod(b2, `/sprites/res/${id}_s2.png`, mod);
    await saveMod(b3, `/sprites/res/${id}_s3.png`, mod);
  }

  // 3) Normalizar perspectiva 2:1 nas 18 casas brasileiras (res_br) e atualizar pop_* + med_colonial/gourmet!
  console.log('Normalizando casas brasileiras (res_br -> 2:1)...');
  const brFiles = fs.readdirSync(BR_DIR).filter((f) => f.endsWith('.png'));
  const brRectified = {};
  for (const f of brFiles) {
    const full = path.join(BR_DIR, f);
    const res = await rectifyToIso2to1(fs.readFileSync(full));
    fs.writeFileSync(full, res.buf);
    brRectified[f.replace('.png', '')] = res;
    metricsMap[`/sprites/res_br/${f}`] = res.metrics;
  }

  const popAssign = [
    ['pop_vila', 0],
    ['pop_varanda', 1],
    ['pop_jardim', 2],
    ['pop_alvorada', 3],
    ['pop_geminada', 4],
  ];
  for (const [id, col] of popAssign) {
    for (let s = 0; s < 3; s++) {
      const r = brRectified[`c${col}_r${s}`];
      if (!r) continue;
      const rel = `/sprites/res/${id}_s${s + 1}.png`;
      fs.writeFileSync(path.join(ROOT, 'public', rel.slice(1)), r.buf);
      metricsMap[rel] = r.metrics;
    }
  }
  fs.writeFileSync(path.join(BASE_DIR, 'house_small.png'), brRectified.c0_r0.buf);
  metricsMap['/sprites/house_small.png'] = brRectified.c0_r0.metrics;

  // med_colonial & med_gourmet
  fs.writeFileSync(path.join(RES_DIR, 'med_colonial_s1.png'), brRectified.c2_r1.buf);
  metricsMap['/sprites/res/med_colonial_s1.png'] = brRectified.c2_r1.metrics;
  fs.writeFileSync(path.join(RES_DIR, 'med_colonial_s2.png'), brRectified.c2_r2.buf);
  metricsMap['/sprites/res/med_colonial_s2.png'] = brRectified.c2_r2.metrics;
  fs.writeFileSync(path.join(RES_DIR, 'med_colonial_s3.png'), hdRectified.man2.buf);
  metricsMap['/sprites/res/med_colonial_s3.png'] = hdRectified.man2.metrics;

  fs.writeFileSync(path.join(RES_DIR, 'med_gourmet_s1.png'), brRectified.c1_r1.buf);
  metricsMap['/sprites/res/med_gourmet_s1.png'] = brRectified.c1_r1.metrics;
  fs.writeFileSync(path.join(RES_DIR, 'med_gourmet_s2.png'), brRectified.c1_r2.buf);
  metricsMap['/sprites/res/med_gourmet_s2.png'] = brRectified.c1_r2.metrics;
  fs.writeFileSync(path.join(RES_DIR, 'med_gourmet_s3.png'), hdRectified.high2.buf);
  metricsMap['/sprites/res/med_gourmet_s3.png'] = hdRectified.high2.metrics;

  // 4) Normalizar os 33 apartamentos (apts/*) para perspectiva 2:1 exata
  console.log('Normalizando 33 apartamentos (apts -> 2:1)...');
  for (const f of fs.readdirSync(APTS_DIR).filter((x) => x.endsWith('.png'))) {
    const full = path.join(APTS_DIR, f);
    const res = await rectifyToIso2to1(fs.readFileSync(full));
    fs.writeFileSync(full, res.buf);
    metricsMap[`/sprites/apts/${f}`] = res.metrics;
  }

  // 5) Normalizar os 8 Serviços Públicos (services/*) para perspectiva 2:1 exata
  console.log('Normalizando 8 serviços públicos (services -> 2:1)...');
  for (const f of fs.readdirSync(SERVICES_DIR).filter((x) => x.endsWith('.png'))) {
    const full = path.join(SERVICES_DIR, f);
    const res = await rectifyToIso2to1(fs.readFileSync(full));
    fs.writeFileSync(full, res.buf);
    metricsMap[`/sprites/services/${f}`] = res.metrics;
  }

  // 6) Re-retificar a Torre Residencial Imperial (8x8) em 820px HD + medir todas as Megaconstruções
  console.log('Normalizando Megaconstruções (mega -> 2:1)...');
  const impRaw = path.join(ARTIFACT_DIR, 'mega_imperial_complex_1796590391451.jpg');
  if (fs.existsSync(impRaw)) {
    const cutImp = await cutWhiteHighRes(impRaw, 820);
    const rectImp = await rectifyToIso2to1(cutImp, { minSy: 0.79, maxSy: 1.05 });
    fs.writeFileSync(path.join(MEGA_DIR, 'mega_imperial_complex.png'), rectImp.buf);
    metricsMap['/sprites/mega/mega_imperial_complex.png'] = rectImp.metrics;
    console.log(`  [MEGA] imperial: (${rectImp.before.sL}/${rectImp.before.sR}) -> (${rectImp.after.sL}/${rectImp.after.sR})`);
  }
  for (const f of fs.readdirSync(MEGA_DIR).filter((x) => x.endsWith('.png') && x !== 'mega_imperial_complex.png')) {
    const full = path.join(MEGA_DIR, f);
    const m = await measureBaseGeometry(fs.readFileSync(full));
    metricsMap[`/sprites/mega/${f}`] = {
      anchorX: Number((m.botX / m.w).toFixed(4)),
      anchorY: Number(((m.botY + 1) / m.h).toFixed(4)),
      lotRatio: 0.98,
    };
  }

  // 7) Medir também sprites comerciais/industriais/infra/lazer na raiz e extra/
  const extraScanDirs = [
    { dir: BASE_DIR, prefix: '/sprites/' },
    { dir: path.join(BASE_DIR, 'extra'), prefix: '/sprites/extra/' },
  ];
  for (const { dir, prefix } of extraScanDirs) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.png'))) {
      const rel = `${prefix}${f}`;
      if (metricsMap[rel]) continue;
      const m = await measureBaseGeometry(fs.readFileSync(path.join(dir, f)));
      metricsMap[rel] = {
        anchorX: Number((m.botX / m.w).toFixed(4)),
        anchorY: Number(((m.botY + 1) / m.h).toFixed(4)),
        lotRatio: 0.94,
      };
    }
  }

  // Exportar src/data/spriteMetrics.ts com tipagem TypeScript limpa!
  const tsOut = `// Gerado automaticamente por scripts/normalize-isometric-sprites.mjs
// Âncoras geométricas exatas do vértice sul (anchorX, anchorY) e proporção real da base do lote (lotRatio)

export interface SpriteMetric {
  anchorX: number;
  anchorY: number;
  lotRatio: number;
}

export const SPRITE_METRICS: Record<string, SpriteMetric> = ${JSON.stringify(metricsMap, null, 2)};
`;
  fs.writeFileSync(path.join(ROOT, 'src/data/spriteMetrics.ts'), tsOut);
  console.log(`[OK] Gerado src/data/spriteMetrics.ts com ${Object.keys(metricsMap).length} sprites calibrados!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
