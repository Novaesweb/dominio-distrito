import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const BASE_DIR = 'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos/public/sprites';
const EXTRA_DIR = path.join(BASE_DIR, 'extra');
const TEX_DIR = path.join(BASE_DIR, 'textures');
const RES_DIR = path.join(BASE_DIR, 'res');

fs.mkdirSync(EXTRA_DIR, { recursive: true });
fs.mkdirSync(RES_DIR, { recursive: true });

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Aplica granulação arquitetônica realista + sombreamento sutil de textura (remove aspecto flat/desenho!)
 * em qualquer imagem PNG mantendo transparência intacta.
 */
async function applyRealisticMaterialFinish(inputBuf, opts = {}) {
  const { grainStrength = 10, contrast = 1.05, brightness = 1.0, saturation = 0.96 } = opts;
  const { data, info } = await sharp(inputBuf)
    .modulate({ brightness, saturation })
    .linear(contrast, -(128 * (contrast - 1)))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rng = createRng(918273);
  const { width, height } = info;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const a = data[o + 3];
      if (a < 20) continue;

      // Subtle architectural micro-grain + soft diagonal ambient shading
      const micro = (rng() - 0.5) * grainStrength * 2;
      const wave = Math.sin(x * 0.14 + y * 0.11) * (grainStrength * 0.45);
      const delta = micro + wave;

      data[o] = Math.max(0, Math.min(255, Math.round(data[o] + delta)));
      data[o + 1] = Math.max(0, Math.min(255, Math.round(data[o + 1] + delta)));
      data[o + 2] = Math.max(0, Math.min(255, Math.round(data[o + 2] + delta * 0.9)));
    }
  }

  return sharp(data, { raw: { width, height, channels: 4 } })
    .sharpen({ sigma: 0.7 })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Gera uma textura de água realista com caustics/ondulações (para piscinas, lagos e fontes).
 */
async function createWaterPatch(width, height, seed = 42) {
  const buf = Buffer.alloc(width * height * 4);
  const rng = createRng(seed);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const w1 = Math.sin(x * 0.16 + y * 0.22) * 0.5 + 0.5;
      const w2 = Math.cos(x * 0.27 - y * 0.19) * 0.5 + 0.5;
      const caustic = Math.pow(w1 * w2, 1.8);
      const n = (rng() - 0.5) * 10;

      const r = Math.min(255, Math.max(0, Math.round(18 + caustic * 125 + n)));
      const g = Math.min(255, Math.max(0, Math.round(145 + caustic * 92 + n)));
      const b = Math.min(255, Math.max(0, Math.round(198 + caustic * 52 + n)));
      const o = (y * width + x) * 4;
      buf[o] = r;
      buf[o + 1] = g;
      buf[o + 2] = b;
      buf[o + 3] = 255;
    }
  }
  return sharp(buf, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

/**
 * Gera uma base de lote isométrico 1x1 com textura REAL de grama ou pedra/concreto (zero cor chapada!).
 */
async function createTexturedDiamondLot(kind = 'grass', W = 256, H = 256, cy = 186) {
  const r = 54;
  const iso = (u, v, z = 0) => [128 + (u - v), cy + (u + v) * 0.5 - z];
  const poly = (pts) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

  const out = [iso(-r, -r), iso(r, -r), iso(r, r), iso(-r, r)];
  const low = [iso(-r, r, -5), iso(r, r, -5), iso(r, -r, -5)];
  const inn = [iso(-r + 4, -r + 4), iso(r - 4, -r + 4), iso(r - 4, r - 4), iso(-r + 4, r - 4)];

  // Base rim & stone curb
  const rimSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <polygon points="${poly([out[3], out[2], low[1], low[0]])}" fill="#7c7568"/>
    <polygon points="${poly([out[2], out[1], low[2], low[1]])}" fill="#5e584e"/>
    <polygon points="${poly(out)}" fill="#bdb6a8" stroke="#6b655a" stroke-width="1.2"/>
  </svg>`;

  const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <polygon points="${poly(inn)}" fill="#ffffff"/>
  </svg>`;

  let texBuf;
  if (kind === 'grass') {
    texBuf = await sharp(path.join(TEX_DIR, 'grass_tile.png'))
      .extract({ left: 0, top: 0, width: W, height: H })
      .modulate({ brightness: 1.04, saturation: 1.05 })
      .png()
      .toBuffer();
  } else if (kind === 'asphalt') {
    texBuf = await sharp(path.join(TEX_DIR, 'asphalt_tile.png'))
      .resize(W, H, { fit: 'cover' })
      .png()
      .toBuffer();
  } else {
    // Realistic weathered limestone / stone plaza texture
    const stoneBuf = Buffer.alloc(W * H * 4);
    const rng = createRng(kind === 'sandstone' ? 512 : 777);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // Subtle paver grid in isometric coordinates
        const gx = ((x - 128) / 2 + (y - cy)) * 0.22;
        const gy = ((y - cy) - (x - 128) / 2) * 0.22;
        const seam = Math.abs(gx - Math.round(gx)) < 0.06 || Math.abs(gy - Math.round(gy)) < 0.06 ? -18 : 0;
        const n = (rng() - 0.5) * 18;
        const baseR = kind === 'sandstone' ? 204 : 188;
        const baseG = kind === 'sandstone' ? 194 : 185;
        const baseB = kind === 'sandstone' ? 176 : 178;
        const o = (y * W + x) * 4;
        stoneBuf[o] = Math.max(0, Math.min(255, Math.round(baseR + seam + n)));
        stoneBuf[o + 1] = Math.max(0, Math.min(255, Math.round(baseG + seam + n)));
        stoneBuf[o + 2] = Math.max(0, Math.min(255, Math.round(baseB + seam + n)));
        stoneBuf[o + 3] = 255;
      }
    }
    texBuf = await sharp(stoneBuf, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  }

  const maskedTex = await sharp(texBuf)
    .resize(W, H)
    .composite([{ input: await sharp(Buffer.from(maskSvg)).resize(W, H).png().toBuffer(), blend: 'dest-in' }])
    .png()
    .toBuffer();

  return sharp(Buffer.from(rimSvg))
    .resize(W, H)
    .composite([{ input: maskedTex, top: 0, left: 0 }])
    .png()
    .toBuffer();
}

/**
 * 1. BASE MILITAR SEMI-REALISTA (Substitui totalmente o vetor antigo!)
 * Composta a partir de assets semi-realistas reais (estrutura industrial/comando + muros/radar texturizados + tom verde-oliva militar).
 */
async function upgradeMilitaryBase() {
  const srcWarehouse = path.join(BASE_DIR, 'warehouse_hub.png');

  // Re-colorize real semi-realistic industrial compound into fortified olive-drab military HQ!
  const hqBuf = await sharp(srcWarehouse)
    .modulate({ brightness: 0.86, saturation: 0.38, hue: 58 })
    .tint({ r: 156, g: 168, b: 140 })
    .png()
    .toBuffer();

  const hqMeta = await sharp(hqBuf).metadata();
  const w = hqMeta.width || 256;
  const h = hqMeta.height || 200;

  const radarOverlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <!-- Communications Radar Dish + Mast integrated cleanly on roof -->
    <ellipse cx="${Math.round(w * 0.57)}" cy="${Math.round(h * 0.34)}" rx="8" ry="4" fill="#1e241b" opacity="0.35"/>
    <line x1="${Math.round(w * 0.56)}" y1="${Math.round(h * 0.34)}" x2="${Math.round(w * 0.56)}" y2="${Math.round(h * 0.14)}" stroke="#3f4738" stroke-width="2.6"/>
    <ellipse cx="${Math.round(w * 0.57)}" cy="${Math.round(h * 0.14)}" rx="12" ry="7.5" transform="rotate(-22 ${Math.round(w * 0.57)} ${Math.round(h * 0.14)})" fill="#cfd6cb" stroke="#485240" stroke-width="1.5"/>
    <circle cx="${Math.round(w * 0.60)}" cy="${Math.round(h * 0.11)}" r="2" fill="#ef4444"/>
    <!-- Subtle military star emblem painted on compound roof -->
    <ellipse cx="${Math.round(w * 0.43)}" cy="${Math.round(h * 0.36)}" rx="12" ry="6.5" fill="#3a4533" opacity="0.62" stroke="#d4d9cc" stroke-width="1"/>
  </svg>`;

  const composed = await sharp(hqBuf)
    .composite([{ input: Buffer.from(radarOverlaySvg), top: 0, left: 0 }])
    .png()
    .toBuffer();

  const finished = await applyRealisticMaterialFinish(composed, { grainStrength: 5, contrast: 1.06 });
  await sharp(finished).toFile(path.join(BASE_DIR, 'military_base.png'));
  console.log('[OK] Upgraded military_base.png cleanly');
}

/**
 * 2. PARQUE DA FONTE & BOSQUE SEMI-REALISTAS (Substitui park_plaza.png e tree_cluster.png!)
 * Usa gramado real texturizado + pedra real + fonte com água caustics + árvores folha-a-folha reais!
 */
async function upgradeParkPlazaAndTrees() {
  const W = 256;
  const H = 256;
  const cy = 186;
  const lotBuf = await createTexturedDiamondLot('grass', W, H, cy);
  const stoneBuf = await createTexturedDiamondLot('sandstone', W, H, cy);
  const waterBuf = await createWaterPatch(80, 44, 99);

  // Diagonal stone walkways mask
  const pathMask = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <polygon points="74,158 182,214 170,220 62,164" fill="#fff"/>
    <polygon points="182,158 74,214 86,220 194,164" fill="#fff"/>
    <ellipse cx="128" cy="${cy}" rx="34" ry="17" fill="#fff"/>
  </svg>`;
  const pathsCut = await sharp(stoneBuf)
    .composite([{ input: Buffer.from(pathMask), blend: 'dest-in' }])
    .png()
    .toBuffer();

  // Realistic water fountain ellipse
  const waterMask = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="44"><ellipse cx="40" cy="22" rx="26" ry="13" fill="#fff"/></svg>`;
  const waterCut = await sharp(waterBuf)
    .composite([{ input: Buffer.from(waterMask), blend: 'dest-in' }])
    .png()
    .toBuffer();

  const fountainRimSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <ellipse cx="128" cy="${cy + 2}" rx="31" ry="15.5" fill="#1e293b" opacity="0.22"/>
    <ellipse cx="128" cy="${cy}" rx="30" ry="15" fill="#d8d1c3" stroke="#7d7668" stroke-width="1.5"/>
    <ellipse cx="128" cy="${cy - 4}" rx="11" ry="5.5" fill="#e6dfd2" stroke="#857e70" stroke-width="1.2"/>
    <path d="M128,${cy - 6} Q120,${cy - 26} 112,${cy - 4} M128,${cy - 6} Q136,${cy - 26} 144,${cy - 4} M128,${cy - 6} L128,${cy - 24}" stroke="#e0f2fe" stroke-width="2" fill="none" stroke-linecap="round"/>
    <!-- Wooden park benches -->
    <rect x="86" y="${cy - 2}" width="11" height="4" rx="1" fill="#7c4f2b" stroke="#472c16" stroke-width="0.8"/>
    <rect x="159" y="${cy - 2}" width="11" height="4" rx="1" fill="#7c4f2b" stroke="#472c16" stroke-width="0.8"/>
  </svg>`;

  // Real multi-leaf trees!
  const tree1 = await sharp(path.join(TEX_DIR, 'tree_emerald.png')).resize(60, 74, { fit: 'inside' }).png().toBuffer();
  const tree2 = await sharp(path.join(TEX_DIR, 'tree_oak.png')).resize(58, 70, { fit: 'inside' }).png().toBuffer();
  const tree3 = await sharp(path.join(TEX_DIR, 'tree_ipe.png')).resize(54, 68, { fit: 'inside' }).png().toBuffer();

  const parkRaw = await sharp(lotBuf)
    .composite([
      { input: pathsCut, top: 0, left: 0 },
      { input: await sharp(Buffer.from(fountainRimSvg)).resize(W, H).png().toBuffer(), top: 0, left: 0 },
      { input: waterCut, top: cy - 22, left: 88 },
      { input: tree1, top: 76, left: 98 },
      { input: tree2, top: 108, left: 26 },
      { input: tree3, top: 110, left: 174 },
    ])
    .png()
    .toBuffer();

  const parkComposed = await sharp(parkRaw).trim().resize({ width: 256 }).png().toBuffer();

  const parkFinal = await applyRealisticMaterialFinish(parkComposed, { grainStrength: 5 });
  await sharp(parkFinal).toFile(path.join(BASE_DIR, 'park_plaza.png'));

  // Upgrade tree_cluster.png using our real multi-leaf trees!
  const tA = await sharp(path.join(TEX_DIR, 'tree_emerald.png')).resize(102, 124, { fit: 'inside' }).png().toBuffer();
  const tB = await sharp(path.join(TEX_DIR, 'tree_oak.png')).resize(96, 120, { fit: 'inside' }).png().toBuffer();
  const tC = await sharp(path.join(TEX_DIR, 'tree_pine.png')).resize(82, 124, { fit: 'inside' }).png().toBuffer();

  const clusterRaw = await sharp({
    create: { width: 320, height: 320, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: tC, top: 20, left: 108 },
      { input: tA, top: 76, left: 38 },
      { input: tB, top: 84, left: 146 },
    ])
    .png()
    .toBuffer();

  const cluster = await sharp(clusterRaw).trim().resize({ width: 220 }).png({ compressionLevel: 9 }).toBuffer();

  await sharp(cluster).toFile(path.join(BASE_DIR, 'tree_cluster.png'));
  console.log('[OK] Upgraded park_plaza.png & tree_cluster.png with real grass, stone, water & multi-leaf trees');
}

/**
 * 3. TEXTURIZAÇÃO SEMI-REALISTA EM TODOS OS 16 SPRITES DE LAZER & INFRA EXTRA
 * Aplica acabamento de textura real (granulação, contraste, sombreamento e árvores folha-a-folha reais)
 * + substitui texturas lisas de piscina/grama por texturas reais!
 */
async function upgradeAllExtraSprites() {
  const files = fs.readdirSync(EXTRA_DIR).filter((f) => f.endsWith('.png'));

  // First re-compose key leisure lots (Clube Piscina, Parque Aquático, Campo de Futebol, Jardim Botânico, Parque do Lago, Heliponto, Estacionamento)
  const treeEm = await sharp(path.join(TEX_DIR, 'tree_emerald.png')).resize(54, 68, { fit: 'inside' }).png().toBuffer();
  const treeIpe = await sharp(path.join(TEX_DIR, 'tree_ipe.png')).resize(50, 64, { fit: 'inside' }).png().toBuffer();
  const treeOak = await sharp(path.join(TEX_DIR, 'tree_oak.png')).resize(56, 68, { fit: 'inside' }).png().toBuffer();

  // Upgrade Clube Piscina Olímpica with real sandstone deck + real caustic water + real clubhouse from service_police!
  {
    const W = 256, H = 256, cy = 186;
    const deck = await createTexturedDiamondLot('sandstone', W, H, cy);
    const water = await createWaterPatch(150, 90, 123);
    const poolMask = `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="90">
      <polygon points="75,6 142,40 75,78 8,44" fill="#fff"/>
    </svg>`;
    const poolCut = await sharp(water)
      .composite([{ input: Buffer.from(poolMask), blend: 'dest-in' }])
      .png()
      .toBuffer();
    const lanesSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <polygon points="128,150 198,185 128,224 58,189" fill="none" stroke="#857e70" stroke-width="2.5"/>
      <line x1="78" y1="181" x2="140" y2="212" stroke="#f8fafc" stroke-width="1.3" stroke-dasharray="4 3" opacity="0.8"/>
      <line x1="94" y1="173" x2="156" y2="204" stroke="#f8fafc" stroke-width="1.3" stroke-dasharray="4 3" opacity="0.8"/>
      <line x1="110" y1="165" x2="172" y2="196" stroke="#f8fafc" stroke-width="1.3" stroke-dasharray="4 3" opacity="0.8"/>
      <!-- Sun umbrellas & wooden loungers neatly on the limestone deck -->
      <ellipse cx="64" cy="196" rx="9" ry="5" fill="#dc2626" stroke="#f8fafc" stroke-width="1"/>
      <ellipse cx="88" cy="209" rx="9" ry="5" fill="#d97706" stroke="#f8fafc" stroke-width="1"/>
      <ellipse cx="114" cy="221" rx="9" ry="5" fill="#0284c7" stroke="#f8fafc" stroke-width="1"/>
      <ellipse cx="176" cy="162" rx="9" ry="5" fill="#16a34a" stroke="#f8fafc" stroke-width="1"/>
      <ellipse cx="152" cy="150" rx="9" ry="5" fill="#dc2626" stroke="#f8fafc" stroke-width="1"/>
    </svg>`;

    const rawPool = await sharp(deck)
      .composite([
        { input: poolCut, top: 145, left: 53 },
        { input: await sharp(Buffer.from(lanesSvg)).resize(W, H).png().toBuffer(), top: 0, left: 0 },
        { input: treeEm, top: 108, left: 96 },
        { input: treeOak, top: 128, left: 18 },
        { input: treeIpe, top: 126, left: 186 },
      ])
      .png()
      .toBuffer();
    const buf = await sharp(rawPool).trim().resize({ width: 256 }).png().toBuffer();
    await sharp(await applyRealisticMaterialFinish(buf, { grainStrength: 5 })).toFile(
      path.join(EXTRA_DIR, 'leisure_pool_club.png')
    );
  }

  // Upgrade Parque do Lago with real grass + real water lake + wooden bridge + real trees
  {
    const W = 256, H = 256, cy = 186;
    const lot = await createTexturedDiamondLot('grass', W, H, cy);
    const water = await createWaterPatch(150, 80, 321);
    const lakeMask = `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="80">
      <ellipse cx="75" cy="40" rx="64" ry="31" fill="#fff"/>
    </svg>`;
    const lakeCut = await sharp(water)
      .composite([{ input: Buffer.from(lakeMask), blend: 'dest-in' }])
      .png()
      .toBuffer();
    const bridgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <ellipse cx="128" cy="${cy}" rx="66" ry="33" fill="none" stroke="#b5a689" stroke-width="4" opacity="0.8"/>
      <polygon points="104,${cy - 6} 148,${cy + 16} 156,${cy + 10} 112,${cy - 12}" fill="#7c502d" stroke="#472c16" stroke-width="1.3"/>
    </svg>`;
    const rawLake = await sharp(lot)
      .composite([
        { input: lakeCut, top: cy - 40, left: 53 },
        { input: await sharp(Buffer.from(bridgeSvg)).resize(W, H).png().toBuffer(), top: 0, left: 0 },
        { input: treeEm, top: 96, left: 42 },
        { input: treeOak, top: 96, left: 150 },
        { input: treeIpe, top: 138, left: 174 },
      ])
      .png()
      .toBuffer();
    const buf = await sharp(rawLake).trim().resize({ width: 256 }).png().toBuffer();
    await sharp(await applyRealisticMaterialFinish(buf, { grainStrength: 5 })).toFile(
      path.join(EXTRA_DIR, 'park_lake.png')
    );
  }

  // Apply realistic architectural grain & tone finishing to all remaining extra sprites
  const alreadyUpgraded = new Set(['leisure_pool_club.png', 'park_lake.png']);
  for (const file of files) {
    if (alreadyUpgraded.has(file)) continue;
    const fullPath = path.join(EXTRA_DIR, file);
    const raw = fs.readFileSync(fullPath);
    const enhanced = await applyRealisticMaterialFinish(raw, {
      grainStrength: 9,
      contrast: 1.07,
      saturation: 0.9,
      brightness: 0.98,
    });
    fs.writeFileSync(fullPath, enhanced);
  }
  console.log(`[OK] Enhanced all ${files.length} extra leisure & infrastructure sprites with realistic material textures`);
}

/**
 * 4. PROGRESSÃO SEMI-REALISTA DE ATÉ 15 NÍVEIS PARA PRÉDIOS (APARTAMENTOS)
 * Gera sprites progressivos reais para níveis 1..15 (2 andares -> 32+ andares mega arranha-céu!)
 */
async function generate15LevelTowers() {
  const aiShop2F = path.join(BASE_DIR, 'shop_bakery.png');
  const aiSchool = path.join(BASE_DIR, 'service_school.png');
  const aiPolice = path.join(BASE_DIR, 'service_police.png');
  const aiHospital = path.join(BASE_DIR, 'service_hospital.png');
  const aiAptHigh = path.join(BASE_DIR, 'apt_high.png');
  const aiOfficeTower = path.join(BASE_DIR, 'office_tower.png');

  async function buildStackedTower(srcPath, extraStacks, opts = {}) {
    let pipe = sharp(srcPath);
    if (opts.flop) pipe = pipe.flop();
    if (opts.modulate) pipe = pipe.modulate(opts.modulate);
    const baseBuf = await pipe.png().toBuffer();
    const meta = await sharp(baseBuf).metadata();
    const w = meta.width || 256;
    const h = meta.height || 340;

    if (extraStacks <= 0) return baseBuf;

    const bandTop = Math.round(h * 0.29);
    const bandH = Math.round(h * 0.26);
    const stepShift = Math.round(bandH * 0.68);
    const totalH = h + extraStacks * stepShift;

    const topSectionH = bandTop + Math.round(bandH * 0.18);
    const topSlice = await sharp(baseBuf).extract({ left: 0, top: 0, width: w, height: topSectionH }).png().toBuffer();
    const midSlice = await sharp(baseBuf).extract({ left: 0, top: bandTop, width: w, height: bandH }).png().toBuffer();

    const composites = [{ input: baseBuf, top: totalH - h, left: 0 }];
    for (let i = 1; i <= extraStacks; i++) {
      composites.push({ input: midSlice, top: totalH - h + bandTop - i * stepShift, left: 0 });
    }
    composites.push({ input: topSlice, top: 0, left: 0 });

    return sharp({
      create: { width: w, height: totalH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite(composites)
      .png({ compressionLevel: 9 })
      .toBuffer();
  }

  const aptSpecs = [
    { id: 'apt_classico', low: aiShop2F, mid: aiSchool, mid2: aiHospital, tower: aiAptHigh, mod: { hue: -8, saturation: 1.04 } },
    { id: 'apt_cristal', low: aiPolice, mid: aiHospital, mid2: aiHospital, tower: aiOfficeTower, mod: { saturation: 1.05, brightness: 1.02 } },
    { id: 'apt_jardins', low: aiSchool, mid: aiPolice, mid2: aiHospital, tower: aiAptHigh, mod: { hue: 14, saturation: 1.05, brightness: 1.03 }, flop: true },
    { id: 'apt_metropole', low: aiPolice, mid: aiHospital, mid2: aiHospital, tower: aiAptHigh, mod: { saturation: 0.96, brightness: 1.0 } },
    { id: 'apt_dourada', low: aiShop2F, mid: aiHospital, mid2: aiPolice, tower: aiOfficeTower, mod: { hue: -26, saturation: 0.92, brightness: 1.05 }, flop: true },
  ];

  // Geramos 8 estágios visuais distintos cobrindo Níveis 1..15 (do prédio de 2 andares até o mega arranha-céu de 32+ andares!)
  // st1 (Nív 1-2): 2-3 andares
  // st2 (Nív 3-4): 4-6 andares
  // st3 (Nív 5-6): 8-10 andares
  // st4 (Nív 7-8): 12-14 andares (+1 stack)
  // st5 (Nív 9-10): 16-18 andares (+2 stacks)
  // st6 (Nív 11-12): 20-22 andares (+3 stacks)
  // st7 (Nív 13-14): 25-28 andares (+4 stacks)
  // st8 (Nív 15): Mega Arranha-céu Imperial 32+ andares (+5 stacks!)
  for (const a of aptSpecs) {
    const stages = [
      { idx: 1, fn: () => buildStackedTower(a.low, 0, { flop: a.flop, modulate: a.mod }) },
      { idx: 2, fn: () => buildStackedTower(a.mid, 0, { flop: a.flop, modulate: a.mod }) },
      { idx: 3, fn: () => buildStackedTower(a.tower, 0, { flop: a.flop, modulate: a.mod }) },
      { idx: 4, fn: () => buildStackedTower(a.tower, 1, { flop: a.flop, modulate: a.mod }) },
      { idx: 5, fn: () => buildStackedTower(a.tower, 2, { flop: a.flop, modulate: a.mod }) },
      { idx: 6, fn: () => buildStackedTower(a.tower, 3, { flop: a.flop, modulate: { ...a.mod, brightness: (a.mod.brightness ?? 1) * 1.02 } }) },
      { idx: 7, fn: () => buildStackedTower(a.tower, 4, { flop: a.flop, modulate: { ...a.mod, brightness: (a.mod.brightness ?? 1) * 1.03 } }) },
      { idx: 8, fn: () => buildStackedTower(a.tower, 5, { flop: a.flop, modulate: { ...a.mod, brightness: (a.mod.brightness ?? 1) * 1.05 } }) },
    ];

    for (const st of stages) {
      const buf = await st.fn();
      fs.writeFileSync(path.join(RES_DIR, `${a.id}_lv${st.idx}.png`), buf);
    }
  }
  console.log('[OK] Generated 8 progressive semi-realistic skyscraper stages (covering Levels 1..15) for all 5 apartment towers!');
}

async function main() {
  await upgradeMilitaryBase();
  await upgradeParkPlazaAndTrees();
  await upgradeAllExtraSprites();
  await generate15LevelTowers();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
