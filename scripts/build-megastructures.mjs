import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ARTIFACT_DIR = 'C:/Users/camil/.gemini/antigravity/brain/eae83368-c610-4255-9943-776df9341e38';
const BASE_DIR = 'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos/public/sprites';
const MEGA_DIR = path.join(BASE_DIR, 'mega');
const APTS_DIR = path.join(BASE_DIR, 'apts');
const SERVICES_DIR = path.join(BASE_DIR, 'services');
const HD_DIR = path.join(BASE_DIR, 'res_hd');
const TEX_DIR = path.join(BASE_DIR, 'textures');

fs.mkdirSync(MEGA_DIR, { recursive: true });

async function cutWhiteBg(inputPath, targetWidth) {
  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);

  const isBgPix = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    return (lum >= 238 && chroma <= 18) || (lum >= 198 && chroma <= 22 && b >= r - 2);
  };

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const seed = (x, y) => {
    const idx = y * w + x;
    if (!visited[idx] && isBgPix(idx)) {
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
    if (x > 0 && !visited[idx - 1] && isBgPix(idx - 1)) { visited[idx - 1] = 1; isBg[idx - 1] = 1; queue[tail++] = idx - 1; }
    if (x + 1 < w && !visited[idx + 1] && isBgPix(idx + 1)) { visited[idx + 1] = 1; isBg[idx + 1] = 1; queue[tail++] = idx + 1; }
    if (y > 0 && !visited[idx - w] && isBgPix(idx - w)) { visited[idx - w] = 1; isBg[idx - w] = 1; queue[tail++] = idx - w; }
    if (y + 1 < h && !visited[idx + w] && isBgPix(idx + w)) { visited[idx + w] = 1; isBg[idx + w] = 1; queue[tail++] = idx + w; }
  }

  for (let i = 0; i < total; i++) if (isBg[i]) data[i * 4 + 3] = 0;

  const rawPng = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  const trimmed = await sharp(rawPng).trim({ threshold: 8 }).png().toBuffer();
  return sharp(trimmed)
    .resize({ width: targetWidth, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.65, m1: 0.6, m2: 0.25 })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

function diamondBaseSvg(w, h, opts = {}) {
  const cx = w / 2;
  const baseTopY = h - w * 0.5;
  const baseMidY = h - w * 0.25;
  const baseBotY = h - 6;
  const fill = opts.fill || '#d9d4c7';
  const inner = opts.inner || '#4d8a34';
  const rim = opts.rim || '#94a3b8';
  const pool = opts.pool || '';
  const extra = opts.extra || '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <linearGradient id="poolG" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0284c7"/>
        <stop offset="50%" stop-color="#22d3ee"/>
        <stop offset="100%" stop-color="#0ea5e9"/>
      </linearGradient>
    </defs>
    <!-- Borda 3D do quarteirão -->
    <polygon points="8,${baseMidY} ${cx},${baseBotY} ${w - 8},${baseMidY} ${w - 8},${baseMidY + 5} ${cx},${baseBotY + 5} 8,${baseMidY + 5}" fill="#64748b"/>
    <!-- Calçada do quarteirão -->
    <polygon points="${cx},${baseTopY} ${w - 8},${baseMidY} ${cx},${baseBotY} 8,${baseMidY}" fill="${fill}" stroke="${rim}" stroke-width="2"/>
    <!-- Pátio interno ajardinado -->
    <polygon points="${cx},${baseTopY + 18} ${w - 42},${baseMidY} ${cx},${baseBotY - 18} 42,${baseMidY}" fill="${inner}" opacity="0.92"/>
    ${pool}
    ${extra}
  </svg>`;
}

async function finishComposite(svgStr, layers, outPath, finalWidth) {
  const merged = await sharp(Buffer.from(svgStr))
    .composite(layers)
    .png()
    .toBuffer();
  const trimmed = await sharp(merged).trim({ threshold: 6 }).png().toBuffer();
  await sharp(trimmed)
    .resize({ width: finalWidth, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.6, m1: 0.5, m2: 0.2 })
    .png({ compressionLevel: 9 })
    .toFile(outPath);
  const meta = await sharp(outPath).metadata();
  console.log(`  [OK] Megaconstrução -> ${path.basename(outPath)} (${meta.width}x${meta.height})`);
}

async function main() {
  // 1. TORRE RESIDENCIAL IMPERIAL (8x8) — Arte dedicada fotorealista 4 Torres + Piscinas + Tênis!
  const imperialRaw = path.join(ARTIFACT_DIR, 'mega_imperial_complex_1796590391451.jpg');
  const imperialBuf = await cutWhiteBg(imperialRaw, 760);
  fs.writeFileSync(path.join(MEGA_DIR, 'mega_imperial_complex.png'), imperialBuf);
  console.log('  [OK] Megaconstrução (IA Dedicada) -> mega_imperial_complex.png (760px)');

  const tree1 = await sharp(path.join(TEX_DIR, 'tree_emerald.png')).resize({ height: 92 }).png().toBuffer();
  const treeIpe = await sharp(path.join(TEX_DIR, 'tree_ipe.png')).resize({ height: 88 }).png().toBuffer();
  const treePine = await sharp(path.join(TEX_DIR, 'tree_pine.png')).resize({ height: 102 }).png().toBuffer();

  // 2. ARRANHA-CÉU GIGANTE (4x4) — Torre Suprema Metrópole com praça e jardins
  {
    const W = 640, H = 760;
    const tower = await sharp(path.join(HD_DIR, 'aptMega.png')).resize({ width: 390 }).png().toBuffer();
    const tm = await sharp(tower).metadata();
    const svg = diamondBaseSvg(W, H, {
      fill: '#cbd5e1',
      inner: '#3f7c2b',
      extra: `<polygon points="320,480 480,560 320,640 160,560" fill="#e2e8f0" opacity="0.88"/>
              <ellipse cx="320" cy="605" rx="68" ry="26" fill="url(#poolG)" stroke="#bae6fd" stroke-width="2"/>`,
    });
    await finishComposite(
      svg,
      [
        { input: treePine, left: 82, top: 470 },
        { input: treeIpe, left: 470, top: 475 },
        { input: tower, left: Math.round((W - (tm.width || 390)) / 2), top: H - (tm.height || 620) - 96 },
        { input: tree1, left: 140, top: 560 },
        { input: tree1, left: 420, top: 560 },
      ],
      path.join(MEGA_DIR, 'mega_skyscraper_giant.png'),
      560
    );
  }

  // 3. CONDOMÍNIO DE LUXO GIGANTE (6x6) — 3 Torres de Luxo + Piscina Cascata + Jardins
  {
    const W = 760, H = 740;
    const tNorth = await sharp(path.join(APTS_DIR, 'b_r2_c4.png')).resize({ width: 270 }).png().toBuffer();
    const tWest = await sharp(path.join(APTS_DIR, 'b_r2_c2.png')).resize({ width: 255 }).png().toBuffer();
    const tEast = await sharp(path.join(APTS_DIR, 'a_r2_c5.png')).resize({ width: 245 }).png().toBuffer();
    const svg = diamondBaseSvg(W, H, {
      fill: '#dfd7c8',
      inner: '#4b8d33',
      pool: `<polygon points="380,505 495,562 380,620 265,562" fill="#efe7d6" stroke="#b8ab96" stroke-width="2"/>
             <polygon points="380,516 480,562 380,608 280,562" fill="url(#poolG)" stroke="#0369a1" stroke-width="1.5"/>`,
    });
    await finishComposite(
      svg,
      [
        { input: tNorth, left: 245, top: 100 },
        { input: tWest, left: 95, top: 245 },
        { input: tEast, left: 420, top: 210 },
        { input: treeIpe, left: 60, top: 450 },
        { input: tree1, left: 590, top: 465 },
        { input: tree1, left: 325, top: 585 },
      ],
      path.join(MEGA_DIR, 'mega_condo_oasis.png'),
      660
    );
  }

  // 4. CENTRO EMPRESARIAL (6x6) — 3 Torres Corporativas Espelhadas + Praça Central
  {
    const W = 760, H = 780;
    const tMain = await sharp(path.join(HD_DIR, 'aptGlass.png')).resize({ width: 310 }).png().toBuffer();
    const tLeft = await sharp(path.join(BASE_DIR, 'office_tower.png')).resize({ width: 250 }).png().toBuffer();
    const tRight = await sharp(path.join(APTS_DIR, 'b_r0_c2.png')).resize({ width: 255 }).png().toBuffer();
    const svg = diamondBaseSvg(W, H, {
      fill: '#cbd5e1',
      inner: '#64748b',
      pool: `<polygon points="380,545 505,607 380,668 255,607" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
             <polygon points="380,558 484,607 380,656 276,607" fill="url(#poolG)" opacity="0.9"/>`,
    });
    await finishComposite(
      svg,
      [
        { input: tMain, left: 225, top: 65 },
        { input: tLeft, left: 95, top: 270 },
        { input: tRight, left: 425, top: 235 },
        { input: tree1, left: 85, top: 525 },
        { input: treeIpe, left: 575, top: 525 },
      ],
      path.join(MEGA_DIR, 'mega_business_hub.png'),
      660
    );
  }

  // 5. COMPLEXO HOSPITALAR METROPOLITANO (6x6) — 2 Alas Hospitalares + Base SAMU + Helipontos
  {
    const W = 760, H = 640;
    const hosp1 = await sharp(path.join(SERVICES_DIR, 'service_hospital.png')).resize({ width: 315 }).png().toBuffer();
    const hosp2 = await sharp(path.join(SERVICES_DIR, 'service_hospital.png')).flop().resize({ width: 275 }).png().toBuffer();
    const samu = await sharp(path.join(SERVICES_DIR, 'service_samu.png')).resize({ width: 250 }).png().toBuffer();
    const svg = diamondBaseSvg(W, H, {
      fill: '#dbe3ec',
      inner: '#4c8e36',
      extra: `<polygon points="380,380 570,475 380,570 190,475" fill="#cbd5e1" opacity="0.9"/>
              <ellipse cx="380" cy="545" rx="52" ry="24" fill="#334155" stroke="#facc15" stroke-width="2.5"/>
              <text x="380" y="553" text-anchor="middle" fill="#facc15" font-family="Arial" font-weight="900" font-size="24">H</text>`,
    });
    await finishComposite(
      svg,
      [
        { input: hosp1, left: 220, top: 105 },
        { input: hosp2, left: 410, top: 225 },
        { input: samu, left: 90, top: 235 },
        { input: tree1, left: 60, top: 410 },
        { input: tree1, left: 600, top: 410 },
      ],
      path.join(MEGA_DIR, 'mega_hospital_complex.png'),
      660
    );
  }

  // 6. UNIVERSIDADE FEDERAL (6x6) — Reitoria Neoclássica + Biblioteca + Escolas + Campus Arborizado
  {
    const W = 760, H = 640;
    const mainHall = await sharp(path.join(SERVICES_DIR, 'service_city_hall.png')).resize({ width: 320 }).png().toBuffer();
    const wingA = await sharp(path.join(SERVICES_DIR, 'service_school.png')).resize({ width: 255 }).png().toBuffer();
    const wingB = await sharp(path.join(APTS_DIR, 'b_r1_c2.png')).resize({ width: 240 }).png().toBuffer();
    const svg = diamondBaseSvg(W, H, {
      fill: '#e2d9c8',
      inner: '#488d32',
      extra: `<polygon points="380,445 480,495 380,545 280,495" fill="#dfd5c0" stroke="#a89d86" stroke-width="2"/>
              <ellipse cx="380" cy="495" rx="34" ry="17" fill="url(#poolG)" stroke="#e2e8f0" stroke-width="2"/>`,
    });
    await finishComposite(
      svg,
      [
        { input: mainHall, left: 220, top: 105 },
        { input: wingB, left: 435, top: 205 },
        { input: wingA, left: 85, top: 265 },
        { input: treeIpe, left: 255, top: 430 },
        { input: treePine, left: 445, top: 425 },
        { input: tree1, left: 340, top: 510 },
      ],
      path.join(MEGA_DIR, 'mega_university.png'),
      660
    );
  }

  // 7. SHOPPING CENTER GIGANTE (6x6) — Cúpulas envidraçadas, alas comerciais, praça e estacionamento
  {
    const W = 760, H = 640;
    const domeCenter = await sharp(path.join(APTS_DIR, 'b_r1_c2.png')).resize({ width: 320 }).png().toBuffer();
    const wingL = await sharp(path.join(BASE_DIR, 'market_super.png')).resize({ width: 270 }).png().toBuffer();
    const wingR = await sharp(path.join(APTS_DIR, 'b_r0_c4.png')).resize({ width: 250 }).png().toBuffer();
    const svg = diamondBaseSvg(W, H, {
      fill: '#d8dee9',
      inner: '#94a3b8',
      extra: `<polygon points="380,350 645,482 380,614 115,482" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
              <ellipse cx="380" cy="540" rx="60" ry="26" fill="url(#poolG)" stroke="#f8fafc" stroke-width="2.5"/>`,
    });
    await finishComposite(
      svg,
      [
        { input: domeCenter, left: 220, top: 115 },
        { input: wingR, left: 435, top: 195 },
        { input: wingL, left: 90, top: 280 },
        { input: tree1, left: 160, top: 465 },
        { input: treeIpe, left: 525, top: 465 },
      ],
      path.join(MEGA_DIR, 'mega_shopping.png'),
      660
    );
  }

  // 8. ESTÁDIO ARENA METROPOLITANA (8x8) — Arena oval arquitetônica em 2.5D com cobertura branca, gramado e refletores
  {
    const W = 760, H = 560;
    const cx = W / 2;
    const cy = 310;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="bowlWall" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#94a3b8"/>
          <stop offset="45%" stop-color="#f1f5f9"/>
          <stop offset="100%" stop-color="#64748b"/>
        </linearGradient>
        <linearGradient id="roofTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="100%" stop-color="#cbd5e1"/>
        </linearGradient>
        <linearGradient id="pitchG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#22c55e"/>
          <stop offset="50%" stop-color="#16a34a"/>
          <stop offset="100%" stop-color="#15803d"/>
        </linearGradient>
      </defs>
      <!-- Quarteirão e praça olímpica -->
      <polygon points="${cx},158 ${W - 14},345 ${cx},536 14,345" fill="#d6d3c8" stroke="#94a3b8" stroke-width="2.5"/>
      <polygon points="${cx},176 ${W - 46},345 ${cx},518 46,345" fill="#4b8d33"/>
      <polygon points="${cx},202 ${W - 96},345 ${cx},490 96,345" fill="#cbd5e1" opacity="0.92"/>
      <!-- Sombra projetada da arena -->
      <ellipse cx="${cx + 16}" cy="${cy + 46}" rx="270" ry="136" fill="#0f172a" opacity="0.28"/>
      <!-- Corpo externo arquitetônico do estádio -->
      <path d="M ${cx - 255},${cy - 20} L ${cx - 255},${cy + 34} A 255 128 0 0 0 ${cx + 255},${cy + 34} L ${cx + 255},${cy - 20} Z" fill="url(#bowlWall)" stroke="#475569" stroke-width="2"/>
      <!-- Pilares radiais na fachada -->
      ${Array.from({ length: 19 }, (_, i) => {
        const ang = (i / 18) * Math.PI;
        const px = cx - Math.cos(ang) * 246;
        const py = cy + 30 + Math.sin(ang) * 122;
        return `<line x1="${px.toFixed(1)}" y1="${(py - 54).toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#334155" stroke-width="3" opacity="0.55"/>`;
      }).join('')}
      <!-- Anel da cobertura escultural branca -->
      <ellipse cx="${cx}" cy="${cy - 22}" rx="262" ry="132" fill="url(#roofTop)" stroke="#64748b" stroke-width="2.5"/>
      <!-- Arquibancada interna -->
      <ellipse cx="${cx}" cy="${cy - 18}" rx="200" ry="96" fill="#1e3a5f" stroke="#94a3b8" stroke-width="2"/>
      <ellipse cx="${cx}" cy="${cy - 14}" rx="176" ry="82" fill="#2563eb" opacity="0.65"/>
      <ellipse cx="${cx}" cy="${cy - 10}" rx="154" ry="70" fill="#1e293b"/>
      <!-- Gramado profissional com faixas e marcações -->
      <polygon points="${cx},${cy - 68} ${cx + 130},${cy - 4} ${cx},${cy + 58} ${cx - 130},${cy - 4}" fill="url(#pitchG)" stroke="#f8fafc" stroke-width="2.5"/>
      <line x1="${cx - 65}" y1="${cy - 36}" x2="${cx + 65}" y2="${cy + 28}" stroke="#ffffff" stroke-width="2" opacity="0.9"/>
      <ellipse cx="${cx}" cy="${cy - 5}" rx="24" ry="12" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.9"/>
      <!-- 4 Torres de refletores -->
      <g stroke="#e2e8f0" stroke-width="4">
        <line x1="210" y1="220" x2="188" y2="155"/><rect x="172" y="142" width="32" height="14" rx="3" fill="#fef08a" stroke="#475569" stroke-width="1.5"/>
        <line x1="550" y1="220" x2="572" y2="155"/><rect x="556" y="142" width="32" height="14" rx="3" fill="#fef08a" stroke="#475569" stroke-width="1.5"/>
        <line x1="210" y1="380" x2="188" y2="315"/><rect x="172" y="302" width="32" height="14" rx="3" fill="#fef08a" stroke="#475569" stroke-width="1.5"/>
        <line x1="550" y1="380" x2="572" y2="315"/><rect x="556" y="302" width="32" height="14" rx="3" fill="#fef08a" stroke="#475569" stroke-width="1.5"/>
      </g>
    </svg>`;
    await finishComposite(
      svg,
      [
        { input: tree1, left: 68, top: 280 },
        { input: treeIpe, left: 600, top: 280 },
        { input: tree1, left: 335, top: 430 },
      ],
      path.join(MEGA_DIR, 'mega_stadium.png'),
      720
    );
  }

  // 9. PARQUE DE DIVERSÕES METROPOLITANO (10x10) — Roda-Gigante, Montanha-Russa, Lago, Carrossel e Árvores
  {
    const W = 820, H = 680;
    const cx = W / 2;
    const wheelCx = 305, wheelCy = 225, R = 112;
    const spokes = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const x2 = wheelCx + Math.cos(a) * R * 0.72;
      const y2 = wheelCy + Math.sin(a) * R;
      const col = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6'][i % 6];
      return `<line x1="${wheelCx}" y1="${wheelCy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#e2e8f0" stroke-width="2"/>
              <rect x="${(x2 - 8).toFixed(1)}" y="${(y2 - 5).toFixed(1)}" width="16" height="13" rx="4" fill="${col}" stroke="#1e293b" stroke-width="1.2"/>`;
    }).join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="lakeG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0284c7"/>
          <stop offset="50%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#0369a1"/>
        </linearGradient>
      </defs>
      <!-- Grande quarteirão verde do parque -->
      <polygon points="${cx},235 ${W - 14},440 ${cx},645 14,440" fill="#d9d1bf" stroke="#94a3b8" stroke-width="2.5"/>
      <polygon points="${cx},250 ${W - 44},440 ${cx},630 44,440" fill="#4f9937"/>
      <!-- Alamedas pavimentadas em cruz -->
      <polygon points="${cx},325 605,440 ${cx},555 215,440" fill="#efe7d6" opacity="0.9"/>
      <!-- Lago central com fonte -->
      <ellipse cx="${cx}" cy="445" rx="95" ry="44" fill="url(#lakeG)" stroke="#e2e8f0" stroke-width="3"/>
      <ellipse cx="${cx}" cy="442" rx="22" ry="11" fill="#e0f2fe" opacity="0.75"/>
      <!-- Montanha-russa vermelha e branca no lado leste -->
      <path d="M 435,380 C 480,240 540,240 575,355 C 610,270 675,285 695,410" fill="none" stroke="#ef4444" stroke-width="9" stroke-linecap="round"/>
      <path d="M 435,380 C 480,240 540,240 575,355 C 610,270 675,285 695,410" fill="none" stroke="#fef08a" stroke-width="3" stroke-dasharray="10 8"/>
      <g stroke="#cbd5e1" stroke-width="3">
        <line x1="485" y1="282" x2="485" y2="395"/>
        <line x1="535" y1="282" x2="535" y2="410"/>
        <line x1="620" y1="305" x2="620" y2="430"/>
        <line x1="665" y1="335" x2="665" y2="445"/>
      </g>
      <!-- Roda-Gigante panorâmica -->
      <line x1="${wheelCx}" y1="${wheelCy}" x2="${wheelCx - 55}" y2="375" stroke="#cbd5e1" stroke-width="7"/>
      <line x1="${wheelCx}" y1="${wheelCy}" x2="${wheelCx + 55}" y2="375" stroke="#cbd5e1" stroke-width="7"/>
      <ellipse cx="${wheelCx}" cy="${wheelCy}" rx="${Math.round(R * 0.72)}" ry="${R}" fill="none" stroke="#f8fafc" stroke-width="6"/>
      <ellipse cx="${wheelCx}" cy="${wheelCy}" rx="${Math.round(R * 0.56)}" ry="${Math.round(R * 0.78)}" fill="none" stroke="#38bdf8" stroke-width="3"/>
      ${spokes}
      <circle cx="${wheelCx}" cy="${wheelCy}" r="11" fill="#f59e0b" stroke="#ffffff" stroke-width="2.5"/>
      <!-- Pavilhão do Carrossel colorido -->
      <ellipse cx="470" cy="520" rx="54" ry="26" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
      <polygon points="470,452 526,496 414,496" fill="#ec4899" stroke="#ffffff" stroke-width="2"/>
      <polygon points="470,452 496,496 444,496" fill="#facc15"/>
      <circle cx="470" cy="450" r="6" fill="#facc15"/>
      <!-- Tenda de circo / teatro -->
      <polygon points="245,455 305,498 185,498" fill="#3b82f6" stroke="#ffffff" stroke-width="2"/>
      <polygon points="245,455 270,498 220,498" fill="#ef4444"/>
    </svg>`;
    await finishComposite(
      svg,
      [
        { input: treePine, left: 105, top: 340 },
        { input: treeIpe, left: 660, top: 365 },
        { input: tree1, left: 125, top: 445 },
        { input: treeIpe, left: 575, top: 470 },
        { input: tree1, left: 365, top: 530 },
      ],
      path.join(MEGA_DIR, 'mega_amusement_park.png'),
      740
    );
  }

  // 10. MEGAPROJETO ESPECIAL (12x12) — Distrito Monumental Imperial (Complexo 4 Torres + Torre Suprema + Jardins)
  {
    const W = 880, H = 820;
    const coreImperial = await sharp(imperialBuf).resize({ width: 520 }).png().toBuffer();
    const spire = await sharp(path.join(HD_DIR, 'aptMega.png')).resize({ width: 250 }).png().toBuffer();
    const wingL = await sharp(path.join(SERVICES_DIR, 'service_city_hall.png')).resize({ width: 220 }).png().toBuffer();
    const wingR = await sharp(path.join(APTS_DIR, 'b_r1_c2.png')).resize({ width: 215 }).png().toBuffer();
    const svg = diamondBaseSvg(W, H, {
      fill: '#e2d9c8',
      inner: '#43892e',
      pool: `<polygon points="440,565 605,648 440,730 275,648" fill="#efe7d6" stroke="#c2b499" stroke-width="2.5"/>
             <polygon points="440,580 580,648 440,715 300,648" fill="url(#poolG)" stroke="#e0f2fe" stroke-width="2"/>`,
    });
    await finishComposite(
      svg,
      [
        { input: coreImperial, left: 180, top: 125 },
        { input: spire, left: 315, top: 18 },
        { input: wingL, left: 72, top: 430 },
        { input: wingR, left: 595, top: 410 },
        { input: treeIpe, left: 215, top: 585 },
        { input: treeIpe, left: 580, top: 585 },
        { input: treePine, left: 400, top: 655 },
      ],
      path.join(MEGA_DIR, 'mega_monumental_project.png'),
      780
    );
  }

  console.log('TODAS AS 10 MEGACONSTRUÇÕES CRIADAS COM SUCESSO!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
