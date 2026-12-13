import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ARTIFACT_DIR = 'C:/Users/camil/.gemini/antigravity/brain/eae83368-c610-4255-9943-776df9341e38';
const BASE_DIR = 'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos/public/sprites';
const RES_DIR = path.join(BASE_DIR, 'res');
const HD_DIR = path.join(BASE_DIR, 'res_hd');

fs.mkdirSync(RES_DIR, { recursive: true });
fs.mkdirSync(HD_DIR, { recursive: true });

const RAW_SOURCES = {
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

/**
 * Remove fundo branco puro + sombras suaves cinza-azuladas externas conectadas às bordas
 * via BFS flood-fill (nunca fura paredes ou telhados brancos internos!).
 */
async function cutWhiteBackground(inputPath, targetWidth, isTower = false) {
  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);

  // Classify background pixel reachable from outside border:
  // 1) Pure/near white (R,G,B >= 236, low saturation)
  // 2) Pale cool exterior drop-shadow on white background (lum >= 202, low chroma, slightly cool B >= R-4)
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
    // Soft pale cool shadow cast onto white floor outside the diamond lot
    if (lum >= 198 && chroma <= 22 && b >= r - 2 && b >= g - 3) return true;
    if (lum >= 162 && chroma <= 28 && b >= r + 4 && b >= g) return true;
    return false;
  };

  // BFS queue using typed Int32Array for high speed on 1024x1024 images
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x, y) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    if (isBgCandidate(idx)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;

    if (x > 0) {
      const n = idx - 1;
      if (!visited[n] && isBgCandidate(n)) {
        visited[n] = 1;
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
    if (x + 1 < w) {
      const n = idx + 1;
      if (!visited[n] && isBgCandidate(n)) {
        visited[n] = 1;
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = idx - w;
      if (!visited[n] && isBgCandidate(n)) {
        visited[n] = 1;
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y + 1 < h) {
      const n = idx + w;
      if (!visited[n] && isBgCandidate(n)) {
        visited[n] = 1;
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  // Zero alpha on background pixels
  for (let i = 0; i < total; i++) {
    if (isBg[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // Soft 1px edge anti-aliasing & white halo decontamination along boundary pixels
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (isBg[idx]) continue;

      let bgNeighbors = 0;
      if (isBg[idx - 1]) bgNeighbors++;
      if (isBg[idx + 1]) bgNeighbors++;
      if (isBg[idx - w]) bgNeighbors++;
      if (isBg[idx + w]) bgNeighbors++;

      if (bgNeighbors > 0) {
        const o = idx * 4;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);

        // If fringe pixel is bright near-white, make it translucent or transparent
        if (lum >= 220 && chroma <= 24) {
          data[o + 3] = Math.round(Math.max(0, (242 - lum) * 7));
        } else if (bgNeighbors >= 2 && lum >= 195 && chroma <= 24) {
          data[o + 3] = 120;
        }
      }
    }
  }

  // Write cutout buffer, then trim cleanly, then resize with Lanczos3 + subtle crisp sharpen
  const rawPng = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();

  const trimmedBuf = await sharp(rawPng).trim({ threshold: 8 }).png().toBuffer();

  const finalBuf = await sharp(trimmedBuf)
    .resize({
      width: targetWidth,
      withoutEnlargement: false,
      kernel: sharp.kernel.lanczos3,
    })
    .sharpen({ sigma: isTower ? 0.65 : 0.75, m1: 0.6, m2: 0.3 })
    .png({ compressionLevel: 9 })
    .toBuffer();

  return finalBuf;
}

async function saveVariant(srcBuf, outPath, opts = {}) {
  let pipe = sharp(srcBuf);
  if (opts.modulate) pipe = pipe.modulate(opts.modulate);
  if (opts.linear) pipe = pipe.linear(opts.linear[0], opts.linear[1]);
  if (opts.scaleY && opts.scaleY !== 1) {
    const meta = await sharp(srcBuf).metadata();
    const w = meta.width || 320;
    const h = Math.round((meta.height || 320) * opts.scaleY);
    pipe = pipe.resize(w, h, { fit: 'fill', kernel: sharp.kernel.lanczos3 });
  }
  await pipe.png({ compressionLevel: 9 }).toFile(outPath);
}

/**
 * Empilha andares reais da faixa central de uma torre fotorealista para níveis 9..15
 * sem distorcer a cobertura ou o térreo!
 */
async function buildStackedTower(srcBuf, extraMidStacks, opts = {}) {
  let pipe = sharp(srcBuf);
  if (opts.modulate) pipe = pipe.modulate(opts.modulate);
  const baseBuf = await pipe.png().toBuffer();
  const meta = await sharp(baseBuf).metadata();
  const w = meta.width || 320;
  const h = meta.height || 460;

  if (extraMidStacks <= 0) return baseBuf;

  const bandTop = Math.round(h * 0.34);
  const bandH = Math.round(h * 0.24);
  const stepShift = Math.round(bandH * 0.68);
  const totalH = h + extraMidStacks * stepShift;

  const topSectionH = bandTop + Math.round(bandH * 0.16);
  const topSlice = await sharp(baseBuf)
    .extract({ left: 0, top: 0, width: w, height: topSectionH })
    .png()
    .toBuffer();

  const midSlice = await sharp(baseBuf)
    .extract({ left: 0, top: bandTop, width: w, height: bandH })
    .png()
    .toBuffer();

  const composites = [{ input: baseBuf, top: totalH - h, left: 0 }];
  for (let i = 1; i <= extraMidStacks; i++) {
    composites.push({
      input: midSlice,
      top: totalH - h + bandTop - i * stepShift,
      left: 0,
    });
  }
  composites.push({ input: topSlice, top: 0, left: 0 });

  const merged = await sharp({
    create: { width: w, height: totalH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toBuffer();

  return merged;
}

async function main() {
  console.log('1) Recortando fundos das 12 artes arquitetônicas fotorealistas...');
  const masters = {};
  for (const [key, filePath] of Object.entries(RAW_SOURCES)) {
    const isTower = key.startsWith('apt');
    const width = isTower ? 320 : 340;
    const buf = await cutWhiteBackground(filePath, width, isTower);
    masters[key] = buf;
    const outMaster = path.join(HD_DIR, `${key}.png`);
    fs.writeFileSync(outMaster, buf);
    const meta = await sharp(buf).metadata();
    console.log(`  [OK] ${key}.png (${meta.width}x${meta.height})`);
  }

  // Atualizar sprites raiz legados/padrão para o novo nível fotorealista
  fs.writeFileSync(path.join(BASE_DIR, 'house_small.png'), masters.pop1);
  fs.writeFileSync(path.join(BASE_DIR, 'house_medium.png'), masters.med1);
  fs.writeFileSync(path.join(BASE_DIR, 'house_townhouse.png'), masters.med2);
  fs.writeFileSync(path.join(BASE_DIR, 'apt_mid.png'), masters.aptMid);
  fs.writeFileSync(path.join(BASE_DIR, 'apt_high.png'), masters.aptGlass);
  console.log('2) Sprites raiz (house_small, house_medium, house_townhouse, apt_mid, apt_high) atualizados!');

  // --- 1. CASAS POPULARES (5 modelos, Nív. 1→3) ---
  const popularSpecs = [
    {
      id: 'pop_vila',
      s1: { buf: masters.pop1 },
      s2: { buf: masters.pop2, modulate: { hue: -16, saturation: 0.72, brightness: 1.03 } },
      s3: { buf: masters.med1 },
    },
    {
      id: 'pop_alvorada',
      s1: { buf: masters.pop2 },
      s2: { buf: masters.pop1, modulate: { hue: 12, saturation: 0.85, brightness: 1.03 } },
      s3: { buf: masters.med2, modulate: { hue: 8, saturation: 0.92 } },
    },
    {
      id: 'pop_jardim',
      s1: { buf: masters.pop1, modulate: { hue: -8, saturation: 1.15, brightness: 1.01 } },
      s2: { buf: masters.pop2, modulate: { hue: -28, saturation: 0.92, brightness: 1.02 } },
      s3: { buf: masters.med1, modulate: { hue: -8, saturation: 1.12 } },
    },
    {
      id: 'pop_geminada',
      s1: { buf: masters.pop1, modulate: { hue: 6, saturation: 0.78, brightness: 0.98 } },
      s2: { buf: masters.med1, modulate: { saturation: 0.84, brightness: 0.98 } },
      s3: { buf: masters.med2, modulate: { saturation: 0.88 } },
    },
    {
      id: 'pop_varanda',
      s1: { buf: masters.pop2, modulate: { hue: -38, saturation: 0.82, brightness: 1.02 } },
      s2: { buf: masters.pop1, modulate: { hue: 16, saturation: 0.86, brightness: 1.02 } },
      s3: { buf: masters.med1, modulate: { hue: 14, saturation: 0.88 } },
    },
  ];

  for (const c of popularSpecs) {
    await saveVariant(c.s1.buf, path.join(RES_DIR, `${c.id}_s1.png`), c.s1);
    await saveVariant(c.s2.buf, path.join(RES_DIR, `${c.id}_s2.png`), c.s2);
    await saveVariant(c.s3.buf, path.join(RES_DIR, `${c.id}_s3.png`), c.s3);
  }

  // --- 2. PADRÃO MÉDIO (5 modelos, Nív. 1→5) ---
  const mediumSpecs = [
    {
      id: 'med_suburbana',
      s1: { buf: masters.med1 },
      s2: { buf: masters.med2 },
      s3: { buf: masters.high1 },
    },
    {
      id: 'med_hortensia',
      s1: { buf: masters.med2 },
      s2: { buf: masters.high1, modulate: { brightness: 1.02 } },
      s3: { buf: masters.high2 },
    },
    {
      id: 'med_gourmet',
      s1: { buf: masters.med1, modulate: { hue: -6, saturation: 1.08, brightness: 1.02 } },
      s2: { buf: masters.high2, modulate: { hue: -5, saturation: 1.05 } },
      s3: { buf: masters.man2, modulate: { hue: -4, saturation: 1.04 } },
    },
    {
      id: 'med_colonial',
      s1: { buf: masters.med1, modulate: { hue: -10, saturation: 1.12 } },
      s2: { buf: masters.pop2, modulate: { hue: -24, saturation: 0.85, brightness: 1.03 } },
      s3: { buf: masters.man2 },
    },
    {
      id: 'med_prado',
      s1: { buf: masters.med2, modulate: { saturation: 0.9, brightness: 1.03 } },
      s2: { buf: masters.high1, modulate: { saturation: 0.94 } },
      s3: { buf: masters.high2, modulate: { saturation: 0.96 } },
    },
  ];

  for (const c of mediumSpecs) {
    await saveVariant(c.s1.buf, path.join(RES_DIR, `${c.id}_s1.png`), c.s1);
    await saveVariant(c.s2.buf, path.join(RES_DIR, `${c.id}_s2.png`), c.s2);
    await saveVariant(c.s3.buf, path.join(RES_DIR, `${c.id}_s3.png`), c.s3);
  }

  // --- 3. ALTO PADRÃO (5 modelos, Nív. 1→8) ---
  const highSpecs = [
    {
      id: 'high_contemporanea',
      s1: { buf: masters.high1 },
      s2: { buf: masters.high2 },
      s3: { buf: masters.man1 },
    },
    {
      id: 'high_horizonte',
      s1: { buf: masters.med2, modulate: { hue: -6, saturation: 1.08, brightness: 1.02 } },
      s2: { buf: masters.high1, modulate: { hue: -6, saturation: 1.08 } },
      s3: { buf: masters.man1, modulate: { hue: -5, saturation: 1.06 } },
    },
    {
      id: 'high_terracos',
      s1: { buf: masters.high2 },
      s2: { buf: masters.high1, modulate: { hue: 8, saturation: 0.92, brightness: 1.03 } },
      s3: { buf: masters.man1, modulate: { hue: 6, saturation: 0.96 } },
    },
    {
      id: 'high_neoclassica',
      s1: { buf: masters.med1, modulate: { saturation: 0.82, brightness: 1.04 } },
      s2: { buf: masters.man2, modulate: { saturation: 0.92, brightness: 1.03 } },
      s3: { buf: masters.man2, modulate: { saturation: 1.04, brightness: 1.05 } },
    },
    {
      id: 'high_bosque',
      s1: { buf: masters.high2, modulate: { hue: 5, saturation: 1.08 } },
      s2: { buf: masters.man1, modulate: { hue: 4, saturation: 1.08 } },
      s3: { buf: masters.man1, modulate: { brightness: 1.03, saturation: 1.1 } },
    },
  ];

  for (const c of highSpecs) {
    await saveVariant(c.s1.buf, path.join(RES_DIR, `${c.id}_s1.png`), c.s1);
    await saveVariant(c.s2.buf, path.join(RES_DIR, `${c.id}_s2.png`), c.s2);
    await saveVariant(c.s3.buf, path.join(RES_DIR, `${c.id}_s3.png`), c.s3);
  }

  // --- 4. MANSÕES DE LUXO (5 modelos com piscina REAL renderizada, Nív. 1→8) ---
  const mansionSpecs = [
    {
      id: 'man_imperial',
      s1: { buf: masters.high2, modulate: { brightness: 1.02 } },
      s2: { buf: masters.man1 },
      s3: { buf: masters.man2, modulate: { brightness: 1.03, saturation: 1.04 } },
    },
    {
      id: 'man_resort',
      s1: { buf: masters.high2, modulate: { hue: 4, saturation: 1.06, brightness: 1.03 } },
      s2: { buf: masters.man1, modulate: { brightness: 1.03 } },
      s3: { buf: masters.man1, modulate: { hue: 3, saturation: 1.08, brightness: 1.04 } },
    },
    {
      id: 'man_mediterranea',
      s1: { buf: masters.man2, modulate: { hue: -6, saturation: 1.08 } },
      s2: { buf: masters.man2, modulate: { hue: -3, saturation: 1.05, brightness: 1.02 } },
      s3: { buf: masters.man2, modulate: { saturation: 1.1, brightness: 1.04 } },
    },
    {
      id: 'man_belvedere',
      s1: { buf: masters.man2, modulate: { saturation: 0.86, brightness: 1.03 } },
      s2: { buf: masters.man1, modulate: { saturation: 0.9, brightness: 1.03 } },
      s3: { buf: masters.man2, modulate: { saturation: 0.96, brightness: 1.05 } },
    },
    {
      id: 'man_mirante',
      s1: { buf: masters.man1, modulate: { saturation: 0.92, brightness: 1.04 } },
      s2: { buf: masters.high2, modulate: { saturation: 0.95, brightness: 1.04 } },
      s3: { buf: masters.man1, modulate: { hue: -4, saturation: 1.05, brightness: 1.05 } },
    },
  ];

  for (const c of mansionSpecs) {
    await saveVariant(c.s1.buf, path.join(RES_DIR, `${c.id}_s1.png`), c.s1);
    await saveVariant(c.s2.buf, path.join(RES_DIR, `${c.id}_s2.png`), c.s2);
    await saveVariant(c.s3.buf, path.join(RES_DIR, `${c.id}_s3.png`), c.s3);
  }

  // --- 5. APARTAMENTOS & ARRANHA-CÉUS (5 modelos × 8 estágios REAIS para Nív. 1→15!) ---
  const aptSpecs = [
    {
      id: 'apt_classico',
      mod: { hue: -4, saturation: 1.04 },
      lv1: masters.aptLow,
      lv2: masters.aptMid,
      lv3: masters.aptMid,
      lv4: masters.aptGlass,
      lv5: masters.aptMega,
      tallSrc: masters.aptMega,
    },
    {
      id: 'apt_cristal',
      mod: { hue: 4, saturation: 1.05, brightness: 1.02 },
      lv1: masters.aptLow,
      lv2: masters.aptMid,
      lv3: masters.aptGlass,
      lv4: masters.aptGlass,
      lv5: masters.aptGlass,
      tallSrc: masters.aptGlass,
    },
    {
      id: 'apt_jardins',
      mod: { hue: 6, saturation: 1.06, brightness: 1.02 },
      lv1: masters.aptLow,
      lv2: masters.aptMid,
      lv3: masters.aptMid,
      lv4: masters.aptMega,
      lv5: masters.aptMega,
      tallSrc: masters.aptMega,
    },
    {
      id: 'apt_metropole',
      mod: { saturation: 0.98, brightness: 1.01 },
      lv1: masters.aptLow,
      lv2: masters.aptMid,
      lv3: masters.aptGlass,
      lv4: masters.aptGlass,
      lv5: masters.aptMega,
      tallSrc: masters.aptGlass,
    },
    {
      id: 'apt_dourada',
      mod: { hue: -6, saturation: 1.06, brightness: 1.03 },
      lv1: masters.aptLow,
      lv2: masters.aptMid,
      lv3: masters.aptMega,
      lv4: masters.aptMega,
      lv5: masters.aptMega,
      tallSrc: masters.aptMega,
    },
  ];

  for (const a of aptSpecs) {
    await saveVariant(a.lv1, path.join(RES_DIR, `${a.id}_lv1.png`), { modulate: a.mod });
    await saveVariant(a.lv2, path.join(RES_DIR, `${a.id}_lv2.png`), { modulate: a.mod, scaleY: 0.88 });
    await saveVariant(a.lv3, path.join(RES_DIR, `${a.id}_lv3.png`), { modulate: a.mod });
    const lv4Buf = await buildStackedTower(a.lv4, a.lv4 === a.lv3 ? 1 : 0, { modulate: a.mod });
    fs.writeFileSync(path.join(RES_DIR, `${a.id}_lv4.png`), lv4Buf);
    const lv5Buf = await buildStackedTower(a.lv5, a.lv5 === a.lv4 ? 1 : 0, { modulate: a.mod });
    fs.writeFileSync(path.join(RES_DIR, `${a.id}_lv5.png`), lv5Buf);
    const lv6Buf = await buildStackedTower(a.tallSrc, 1, { modulate: a.mod });
    fs.writeFileSync(path.join(RES_DIR, `${a.id}_lv6.png`), lv6Buf);
    const lv7Buf = await buildStackedTower(a.tallSrc, 2, { modulate: a.mod });
    fs.writeFileSync(path.join(RES_DIR, `${a.id}_lv7.png`), lv7Buf);
    const lv8Buf = await buildStackedTower(a.tallSrc, 3, {
      modulate: { ...a.mod, brightness: (a.mod.brightness ?? 1) * 1.03 },
    });
    fs.writeFileSync(path.join(RES_DIR, `${a.id}_lv8.png`), lv8Buf);
  }

  console.log('3) TODOS os 25 modelos residenciais (100+ sprites de níveis 1..15) foram atualizados com artes fotorealistas!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
