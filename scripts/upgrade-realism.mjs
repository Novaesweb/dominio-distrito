import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const BASE_DIR = 'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos/public/sprites';
const TEX_DIR = path.join(BASE_DIR, 'textures');
const RES_DIR = path.join(BASE_DIR, 'res');
fs.mkdirSync(TEX_DIR, { recursive: true });
fs.mkdirSync(RES_DIR, { recursive: true });

// Deterministic RNG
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
 * 1. TEXTURA TILEABLE REALISTA DE GRAMA NATURAL (512x512)
 * Multi-scale organic noise + micro grass grain + subtle natural earth/sunlit variation
 */
async function generateGrassTexture() {
  const size = 512;
  const buf = Buffer.alloc(size * size * 4);
  const rng = createRng(104729);

  // Precompute tileable smooth noise via periodic sin/cos harmonics
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;

      const macro =
        Math.sin(nx * 2 + 0.4) * Math.cos(ny * 2 - 0.3) * 0.45 +
        Math.sin(nx * 3 - ny * 2 + 1.2) * 0.3 +
        Math.cos(nx * 5 + ny * 4 - 0.8) * 0.25;

      const med =
        Math.sin(nx * 11 + ny * 9) * 0.5 +
        Math.cos(nx * 17 - ny * 13 + 2.1) * 0.5;

      // Micro blade grain
      const micro = (rng() - 0.5) * 2.0;
      const blade = Math.sin(nx * 47 + Math.sin(ny * 19) * 2) * 0.35 + micro * 0.65;

      // Natural sunlit meadow palette (no neon green!)
      const r = Math.max(40, Math.min(160, Math.round(92 + macro * 13 + med * 6 + blade * 9)));
      const g = Math.max(60, Math.min(185, Math.round(134 + macro * 16 + med * 8 + blade * 12)));
      const b = Math.max(30, Math.min(120, Math.round(66 + macro * 9 + med * 4 + blade * 6)));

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
  console.log('[OK] Generated realistic grass_tile.png');
}

/**
 * 2. TEXTURA TILEABLE REALISTA DE ASFALTO GRANULADO (256x256)
 */
async function generateAsphaltTexture() {
  const size = 256;
  const buf = Buffer.alloc(size * size * 4);
  const rng = createRng(88213);

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;
      const wear = Math.sin(nx * 3 + ny * 2) * 4 + Math.cos(nx * 7 - ny * 5) * 3;
      const speckle = (rng() - 0.5) * 22;
      const pebble = rng() > 0.94 ? 14 : rng() < 0.05 ? -10 : 0;

      const base = Math.max(24, Math.min(92, Math.round(48 + wear + speckle + pebble)));
      const o = (y * size + x) * 4;
      buf[o] = base;
      buf[o + 1] = base + 3;
      buf[o + 2] = base + 8;
      buf[o + 3] = 255;
    }
  }

  await sharp(buf, { raw: { width: size, height: size, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(path.join(TEX_DIR, 'asphalt_tile.png'));
  console.log('[OK] Generated realistic asphalt_tile.png');
}

/**
 * 3. ÁRVORES SEMI-REALISTAS FOLHA-A-FOLHA (4 espécies detalhadas em PNG 256px)
 * Cada árvore é construída com centenas de tufos de folhas sombreados com luz solar topo-esquerda!
 */
async function generateRealisticTreeSpecies() {
  const speciesConfigs = [
    {
      name: 'tree_emerald',
      seed: 101,
      shape: 'round',
      trunkH: 48,
      colors: ['#1b431d', '#245824', '#31702c', '#458a36', '#5ea646', '#7bc25a'],
    },
    {
      name: 'tree_oak',
      seed: 202,
      shape: 'wide',
      trunkH: 44,
      colors: ['#2b471d', '#3a5e25', '#4c752d', '#628e39', '#7ba848', '#98bf5e'],
    },
    {
      name: 'tree_pine',
      seed: 303,
      shape: 'conifer',
      trunkH: 40,
      colors: ['#15361d', '#1d4727', '#265c32', '#337341', '#448a53', '#5ba368'],
    },
    {
      name: 'tree_ipe',
      seed: 404,
      shape: 'round',
      trunkH: 46,
      colors: ['#966210', '#ba7e14', '#d99a18', '#eab308', '#facc15', '#fef08a'],
    },
  ];

  for (const sp of speciesConfigs) {
    const rng = createRng(sp.seed);
    const W = 256;
    const H = 280;
    const cx = 128;
    const baseY = 236;

    let parts = '';

    // Soft cast shadow on ground
    parts += `<ellipse cx="${cx + 18}" cy="${baseY + 4}" rx="56" ry="24" fill="#0d1f0c" opacity="0.26"/>`;
    parts += `<ellipse cx="${cx + 12}" cy="${baseY + 2}" rx="38" ry="16" fill="#0d1f0c" opacity="0.22"/>`;

    // Textured bark trunk with roots & branches
    const topTrunkY = baseY - sp.trunkH;
    parts += `
      <path d="M${cx - 9},${baseY + 4} Q${cx - 5},${baseY - 12} ${cx - 5},${topTrunkY} L${cx + 5},${topTrunkY} Q${cx + 6},${baseY - 10} ${cx + 11},${baseY + 4} Z" fill="#543a26" stroke="#362417" stroke-width="1.2"/>
      <path d="M${cx - 4},${baseY} Q${cx - 2},${baseY - 18} ${cx - 2},${topTrunkY + 2}" fill="none" stroke="#755338" stroke-width="2.2" opacity="0.7"/>
      <line x1="${cx}" y1="${topTrunkY + 8}" x2="${cx - 18}" y2="${topTrunkY - 16}" stroke="#4a3220" stroke-width="4" stroke-linecap="round"/>
      <line x1="${cx}" y1="${topTrunkY + 6}" x2="${cx + 18}" y2="${topTrunkY - 14}" stroke="#4a3220" stroke-width="3.5" stroke-linecap="round"/>
    `;

    // Generate 220 layered organic foliage leaf clusters with top-left directional sunlight
    const clusters = [];
    const count = sp.shape === 'conifer' ? 240 : 210;

    for (let i = 0; i < count; i++) {
      let lx, ly, rx, ry;
      if (sp.shape === 'conifer') {
        const hNorm = rng(); // 0 bottom .. 1 tip
        const maxR = (1 - hNorm * 0.88) * 52;
        const ang = rng() * Math.PI * 2;
        const dist = Math.sqrt(rng()) * maxR;
        lx = cx + Math.cos(ang) * dist;
        ly = topTrunkY + 6 - hNorm * 142 + Math.sin(ang) * dist * 0.25;
        rx = 7 + (1 - hNorm) * 7 + rng() * 4;
        ry = 5 + (1 - hNorm) * 4 + rng() * 3;
      } else {
        const spreadX = sp.shape === 'wide' ? 68 : 54;
        const spreadY = sp.shape === 'wide' ? 46 : 52;
        const ang = rng() * Math.PI * 2;
        const dist = Math.pow(rng(), 0.58);
        lx = cx + Math.cos(ang) * dist * spreadX;
        ly = topTrunkY - 48 + Math.sin(ang) * dist * spreadY;
        rx = 8 + rng() * 9;
        ry = 6 + rng() * 7;
      }

      // Compute directional light from top-left (-0.7, -0.7)
      const dx = (lx - cx) / 60;
      const dy = (ly - (topTrunkY - 52)) / 60;
      const lightVal = Math.max(0, Math.min(1, 0.52 - dx * 0.38 - dy * 0.42 + (rng() - 0.5) * 0.22));
      const colIdx = Math.min(sp.colors.length - 1, Math.floor(lightVal * sp.colors.length));
      clusters.push({ lx, ly, rx, ry, col: sp.colors[colIdx], lightVal, sortKey: lightVal * 10 + ly * 0.02 });
    }

    // Draw darker/deeper clusters first, sunlit outer highlights last
    clusters.sort((a, b) => a.lightVal - b.lightVal);
    for (const c of clusters) {
      parts += `<ellipse cx="${c.lx.toFixed(1)}" cy="${c.ly.toFixed(1)}" rx="${c.rx.toFixed(1)}" ry="${c.ry.toFixed(1)}" fill="${c.col}" opacity="0.93"/>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts}</svg>`;
    await sharp(Buffer.from(svg))
      .trim()
      .resize({ width: 160 })
      .png({ compressionLevel: 9 })
      .toFile(path.join(TEX_DIR, `${sp.name}.png`));

    console.log(`[OK] Generated realistic multi-leaf tree -> ${sp.name}.png`);
  }
}

/**
 * 4. CRIAÇÃO DE VARIAÇÕES SEMI-REALISTAS REAIS PARA CASAS E TORRES
 * Usa as imagens semi-realistas de altíssima qualidade já presentes em public/sprites/
 * (telhas cerâmicas reais, fachadas com textura, janelas e sombras reais!) com
 * modulações cromáticas arquitetônicas naturais + composição multi-andar real para torres!
 */
async function generateSemiRealisticResidentialSprites() {
  const aiHouseSmall = path.join(BASE_DIR, 'house_small.png');
  const aiHouseMed = path.join(BASE_DIR, 'house_medium.png');
  const aiShop2F = path.join(BASE_DIR, 'shop_bakery.png');
  const aiSchoolVilla = path.join(BASE_DIR, 'service_school.png');
  const aiPoliceModern = path.join(BASE_DIR, 'service_police.png');
  const aiHospitalModern = path.join(BASE_DIR, 'service_hospital.png');
  const aiAptHigh = path.join(BASE_DIR, 'apt_high.png');
  const aiOfficeTower = path.join(BASE_DIR, 'office_tower.png');

  async function saveVariant(src, outName, opts = {}) {
    let pipe = sharp(src);
    if (opts.flop) pipe = pipe.flop();
    if (opts.modulate) pipe = pipe.modulate(opts.modulate);
    if (opts.tint) pipe = pipe.tint(opts.tint);
    if (opts.linear) pipe = pipe.linear(opts.linear[0], opts.linear[1]);
    await pipe.png({ compressionLevel: 9 }).toFile(path.join(RES_DIR, outName));
  }

  // --- 1. CASAS POPULARES (5 modelos semi-realistas com telha de cerâmica real!) ---
  const popularConfigs = [
    { id: 'pop_vila', s1: { src: aiHouseSmall }, s2: { src: aiHouseMed, modulate: { brightness: 1.0, saturation: 0.95 } }, s3: { src: aiShop2F, modulate: { saturation: 0.92 } } },
    { id: 'pop_alvorada', s1: { src: aiHouseSmall, flop: true, modulate: { hue: 14, saturation: 0.85, brightness: 1.04 } }, s2: { src: aiHouseMed, flop: true, modulate: { hue: 12, saturation: 0.85 } }, s3: { src: aiSchoolVilla, modulate: { hue: 10, saturation: 0.88 } } },
    { id: 'pop_jardim', s1: { src: aiHouseSmall, modulate: { hue: -8, saturation: 1.12, brightness: 1.02 } }, s2: { src: aiHouseMed, modulate: { hue: -6, saturation: 1.1 } }, s3: { src: aiShop2F, flop: true, modulate: { hue: -6, saturation: 1.06 } } },
    { id: 'pop_geminada', s1: { src: aiHouseSmall, flop: true, modulate: { hue: -14, saturation: 0.78, brightness: 0.97 } }, s2: { src: aiHouseMed, modulate: { hue: -12, saturation: 0.82 } }, s3: { src: aiSchoolVilla, flop: true, modulate: { hue: -10, saturation: 0.85 } } },
    { id: 'pop_varanda', s1: { src: aiHouseMed, modulate: { brightness: 1.02, saturation: 0.92 } }, s2: { src: aiHouseMed, flop: true, modulate: { hue: 8, saturation: 1.05 } }, s3: { src: aiSchoolVilla, modulate: { brightness: 1.03 } } },
  ];

  for (const c of popularConfigs) {
    await saveVariant(c.s1.src, `${c.id}_s1.png`, c.s1);
    await saveVariant(c.s2.src, `${c.id}_s2.png`, c.s2);
    await saveVariant(c.s3.src, `${c.id}_s3.png`, c.s3);
  }

  // --- 2. CASAS DE PADRÃO MÉDIO (5 modelos semi-realistas com varandas, garagens e telhas reais!) ---
  const medConfigs = [
    { id: 'med_suburbana', s1: { src: aiHouseMed }, s2: { src: aiSchoolVilla, modulate: { saturation: 0.95 } }, s3: { src: aiPoliceModern, modulate: { hue: -15, saturation: 0.85, brightness: 1.05 } } },
    { id: 'med_hortensia', s1: { src: aiHouseMed, flop: true, modulate: { hue: 18, saturation: 0.82, brightness: 1.04 } }, s2: { src: aiSchoolVilla, flop: true, modulate: { hue: 16, saturation: 0.85 } }, s3: { src: aiPoliceModern, flop: true, modulate: { brightness: 1.05 } } },
    { id: 'med_gourmet', s1: { src: aiHouseMed, modulate: { hue: -10, saturation: 1.12 } }, s2: { src: aiShop2F, modulate: { hue: -6, saturation: 1.06 } }, s3: { src: aiSchoolVilla, modulate: { hue: -8, saturation: 1.1 } } },
    { id: 'med_colonial', s1: { src: aiShop2F, modulate: { saturation: 0.98 } }, s2: { src: aiSchoolVilla, modulate: { saturation: 1.02 } }, s3: { src: aiSchoolVilla, flop: true, modulate: { hue: -6, brightness: 1.04 } } },
    { id: 'med_prado', s1: { src: aiHouseMed, flop: true, modulate: { hue: -18, saturation: 0.72, brightness: 1.02 } }, s2: { src: aiPoliceModern, modulate: { saturation: 0.75, brightness: 1.06 } }, s3: { src: aiHospitalModern, modulate: { saturation: 0.8, brightness: 1.03 } } },
  ];

  for (const c of medConfigs) {
    await saveVariant(c.s1.src, `${c.id}_s1.png`, c.s1);
    await saveVariant(c.s2.src, `${c.id}_s2.png`, c.s2);
    await saveVariant(c.s3.src, `${c.id}_s3.png`, c.s3);
  }

  // --- 3. CASAS DE ALTO PADRÃO (5 modelos contemporâneos semi-realistas!) ---
  const highConfigs = [
    { id: 'high_contemporanea', s1: { src: aiPoliceModern, modulate: { saturation: 0.75, brightness: 1.06 } }, s2: { src: aiHospitalModern, modulate: { saturation: 0.82, brightness: 1.05 } }, s3: { src: aiAptHigh, modulate: { brightness: 1.04 } } },
    { id: 'high_horizonte', s1: { src: aiSchoolVilla, modulate: { hue: 12, saturation: 0.88, brightness: 1.05 } }, s2: { src: aiPoliceModern, flop: true, modulate: { hue: -12, brightness: 1.05 } }, s3: { src: aiHospitalModern, flop: true, modulate: { hue: -10, brightness: 1.04 } } },
    { id: 'high_terracos', s1: { src: aiPoliceModern, flop: true, modulate: { hue: 10, saturation: 0.9, brightness: 1.04 } }, s2: { src: aiHospitalModern, modulate: { hue: 8, saturation: 0.9 } }, s3: { src: aiAptHigh, flop: true, modulate: { hue: 8, brightness: 1.04 } } },
    { id: 'high_neoclassica', s1: { src: aiSchoolVilla, flop: true, modulate: { hue: -6, saturation: 0.94, brightness: 1.06 } }, s2: { src: aiSchoolVilla, modulate: { saturation: 1.05, brightness: 1.04 } }, s3: { src: aiPoliceModern, modulate: { hue: -18, saturation: 0.7, brightness: 1.08 } } },
    { id: 'high_bosque', s1: { src: aiShop2F, flop: true, modulate: { hue: 14, saturation: 0.9, brightness: 1.04 } }, s2: { src: aiSchoolVilla, modulate: { hue: 18, saturation: 0.92 } }, s3: { src: aiHospitalModern, flop: true, modulate: { hue: 16, saturation: 0.85 } } },
  ];

  for (const c of highConfigs) {
    await saveVariant(c.s1.src, `${c.id}_s1.png`, c.s1);
    await saveVariant(c.s2.src, `${c.id}_s2.png`, c.s2);
    await saveVariant(c.s3.src, `${c.id}_s3.png`, c.s3);
  }

  // --- 4. MANSÕES DE LUXO (5 modelos semi-realistas com piscinas turquesas e grandes jardins!) ---
  // Composita uma piscina realista sobre o pátio frontal das villas semi-realistas para preservar 100% textura real!
  const poolOverlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <defs>
      <linearGradient id="pw" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0ea5e9"/><stop offset="50%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#0284c7"/></linearGradient>
    </defs>
    <polygon points="88,184 128,164 168,184 128,204" fill="#e5dfd3" stroke="#9e9588" stroke-width="1.5"/>
    <polygon points="94,184 128,167 162,184 128,201" fill="url(#pw)" stroke="#0369a1" stroke-width="1"/>
    <line x1="106" y1="181" x2="128" y2="171" stroke="#cffafe" stroke-width="1.3" opacity="0.65"/>
    <line x1="118" y1="189" x2="146" y2="177" stroke="#a5f3fc" stroke-width="1.1" opacity="0.55"/>
  </svg>`;
  const poolPng = await sharp(Buffer.from(poolOverlaySvg)).png().toBuffer();

  async function saveMansionVariant(src, outName, opts = {}) {
    const baseMeta = await sharp(src).metadata();
    const w = baseMeta.width || 256;
    const h = baseMeta.height || 220;
    let pipe = sharp(src);
    if (opts.flop) pipe = pipe.flop();
    if (opts.modulate) pipe = pipe.modulate(opts.modulate);
    const baseBuf = await pipe.png().toBuffer();

    const poolScaled = await sharp(poolPng)
      .resize(Math.round(w * 0.55), Math.round(w * 0.55))
      .png()
      .toBuffer();
    const pMeta = await sharp(poolScaled).metadata();
    const topPos = Math.max(0, h - (pMeta.height || 100) + 12);
    const leftPos = Math.max(0, Math.round((w - (pMeta.width || 100)) * (opts.poolLeft ?? 0.45)));

    await sharp(baseBuf)
      .composite([{ input: poolScaled, top: topPos, left: leftPos }])
      .png({ compressionLevel: 9 })
      .toFile(path.join(RES_DIR, outName));
  }

  const mansionConfigs = [
    { id: 'man_imperial', s1: { src: aiSchoolVilla, modulate: { brightness: 1.05, saturation: 1.02 } }, s2: { src: aiHospitalModern, modulate: { hue: -18, saturation: 0.85, brightness: 1.05 } }, s3: { src: aiPoliceModern, modulate: { hue: -10, brightness: 1.06 } } },
    { id: 'man_resort', s1: { src: aiPoliceModern, flop: true, modulate: { brightness: 1.07, saturation: 0.9 } }, s2: { src: aiHospitalModern, flop: true, modulate: { brightness: 1.06 } }, s3: { src: aiAptHigh, modulate: { brightness: 1.06, saturation: 1.08 } } },
    { id: 'man_mediterranea', s1: { src: aiSchoolVilla, flop: true, modulate: { hue: -8, saturation: 1.12, brightness: 1.03 } }, s2: { src: aiShop2F, modulate: { hue: -8, saturation: 1.1 } }, s3: { src: aiSchoolVilla, modulate: { hue: -12, saturation: 1.14 } } },
    { id: 'man_belvedere', s1: { src: aiHospitalModern, modulate: { hue: -22, saturation: 0.78, brightness: 1.06 } }, s2: { src: aiPoliceModern, modulate: { hue: -20, saturation: 0.78, brightness: 1.07 } }, s3: { src: aiAptHigh, flop: true, modulate: { hue: -12, saturation: 0.9, brightness: 1.05 } } },
    { id: 'man_mirante', s1: { src: aiPoliceModern, modulate: { hue: 14, saturation: 0.85, brightness: 1.08 } }, s2: { src: aiHospitalModern, flop: true, modulate: { hue: 14, saturation: 0.88, brightness: 1.07 } }, s3: { src: aiOfficeTower, modulate: { hue: -18, saturation: 0.9, brightness: 1.06 } } },
  ];

  for (const c of mansionConfigs) {
    await saveMansionVariant(c.s1.src, `${c.id}_s1.png`, c.s1);
    await saveMansionVariant(c.s2.src, `${c.id}_s2.png`, c.s2);
    await saveMansionVariant(c.s3.src, `${c.id}_s3.png`, c.s3);
  }

  // --- 5. APARTAMENTOS (5 modelos de torres x 6 níveis REAIS empilhando fachadas semi-realistas!) ---
  // Lv1 (2 andares): School/Shop/Police baixo
  // Lv2 (4 andares): Police/Hospital 3-4 andares
  // Lv3 (6 andares): Apt/Office médio
  // Lv4 (10 andares): Apt High / Office Tower completo
  // Lv5 (15 andares): Torre estendida semi-realista (composta empilhando seção de andares reais!)
  // Lv6 (Arranha-céu de luxo): Mega torre semi-realista estendida com coroamento!
  async function buildTallSemiRealisticTower(srcPath, extraMidStacks, opts = {}) {
    let pipe = sharp(srcPath);
    if (opts.flop) pipe = pipe.flop();
    if (opts.modulate) pipe = pipe.modulate(opts.modulate);
    const baseBuf = await pipe.png().toBuffer();
    const meta = await sharp(baseBuf).metadata();
    const w = meta.width || 256;
    const h = meta.height || 340;

    if (extraMidStacks <= 0) {
      return baseBuf;
    }

    // Extract middle floors band (from 26% to 62% of tower height) and stack cleanly!
    const bandTop = Math.round(h * 0.28);
    const bandH = Math.round(h * 0.28);
    const stepShift = Math.round(bandH * 0.72);
    const totalH = h + extraMidStacks * stepShift;

    const topSectionH = bandTop + Math.round(bandH * 0.2);
    const topSlice = await sharp(baseBuf)
      .extract({ left: 0, top: 0, width: w, height: topSectionH })
      .png()
      .toBuffer();

    const midSlice = await sharp(baseBuf)
      .extract({ left: 0, top: bandTop, width: w, height: bandH })
      .png()
      .toBuffer();

    const composites = [
      // Bottom original base sits at bottom of taller canvas
      { input: baseBuf, top: totalH - h, left: 0 },
    ];

    // Stack extra floor bands going upward
    for (let i = 1; i <= extraMidStacks; i++) {
      composites.push({
        input: midSlice,
        top: totalH - h + bandTop - i * stepShift,
        left: 0,
      });
    }

    // Cap with the real architectural roof/penthouse at the very top!
    composites.push({ input: topSlice, top: 0, left: 0 });

    return sharp({
      create: { width: w, height: totalH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite(composites)
      .png({ compressionLevel: 9 })
      .toBuffer();
  }

  const aptSpecs = [
    { id: 'apt_classico', low: aiShop2F, mid: aiSchoolVilla, tower: aiAptHigh, mod: { hue: -8, saturation: 1.05 } },
    { id: 'apt_cristal', low: aiPoliceModern, mid: aiHospitalModern, tower: aiOfficeTower, mod: { saturation: 1.05, brightness: 1.03 } },
    { id: 'apt_jardins', low: aiSchoolVilla, mid: aiPoliceModern, tower: aiAptHigh, mod: { hue: 14, saturation: 1.06, brightness: 1.04 }, flop: true },
    { id: 'apt_metropole', low: aiPoliceModern, mid: aiHospitalModern, tower: aiAptHigh, mod: { saturation: 0.96, brightness: 1.0 } },
    { id: 'apt_dourada', low: aiShop2F, mid: aiHospitalModern, tower: aiOfficeTower, mod: { hue: -28, saturation: 0.92, brightness: 1.06 }, flop: true },
  ];

  for (const a of aptSpecs) {
    // Lv1: 2 andares
    await saveVariant(a.low, `${a.id}_lv1.png`, { flop: a.flop, modulate: a.mod });
    // Lv2: 4 andares
    await saveVariant(a.mid, `${a.id}_lv2.png`, { flop: a.flop, modulate: a.mod });
    // Lv3: 6 andares (torre compactada levemente em altura)
    const lv3Base = await buildTallSemiRealisticTower(a.tower, 0, { flop: !a.flop, modulate: a.mod });
    const lv3Meta = await sharp(lv3Base).metadata();
    await sharp(lv3Base)
      .resize(lv3Meta.width, Math.round((lv3Meta.height || 300) * 0.82), { fit: 'fill' })
      .png({ compressionLevel: 9 })
      .toFile(path.join(RES_DIR, `${a.id}_lv3.png`));
    // Lv4: 10 andares (torre real completa)
    const lv4Buf = await buildTallSemiRealisticTower(a.tower, 0, { flop: a.flop, modulate: a.mod });
    fs.writeFileSync(path.join(RES_DIR, `${a.id}_lv4.png`), lv4Buf);
    // Lv5: 15 andares (torre estendida +1 seção de andares reais!)
    const lv5Buf = await buildTallSemiRealisticTower(a.tower, 1, { flop: a.flop, modulate: a.mod });
    fs.writeFileSync(path.join(RES_DIR, `${a.id}_lv5.png`), lv5Buf);
    // Lv6: Arranha-céu de luxo (+2 seções de andares reais!)
    const lv6Buf = await buildTallSemiRealisticTower(a.tower, 2, { flop: a.flop, modulate: { ...a.mod, brightness: (a.mod.brightness ?? 1) * 1.04 } });
    fs.writeFileSync(path.join(RES_DIR, `${a.id}_lv6.png`), lv6Buf);
  }

  console.log('[OK] Upgraded all 90 residential sprites to semi-realistic architectural photography-style assets!');
}

async function main() {
  await generateGrassTexture();
  await generateAsphaltTexture();
  await generateRealisticTreeSpecies();
  await generateSemiRealisticResidentialSprites();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
