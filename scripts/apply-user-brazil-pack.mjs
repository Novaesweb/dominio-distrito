import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const UPLOAD_DIR =
  'C:/Users/camil/.gemini/antigravity/brain/eae83368-c610-4255-9943-776df9341e38/.user_uploaded';
const BASE_DIR =
  'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos/public/sprites';
const TEX_DIR = path.join(BASE_DIR, 'textures');
const RES_DIR = path.join(BASE_DIR, 'res');
const BR_DIR = path.join(BASE_DIR, 'res_br');

fs.mkdirSync(TEX_DIR, { recursive: true });
fs.mkdirSync(RES_DIR, { recursive: true });
fs.mkdirSync(BR_DIR, { recursive: true });

const GRASS_SRC = path.join(UPLOAD_DIR, 'media_1796588680828_6e2ab236.jpg');
const TREES_SRC = path.join(UPLOAD_DIR, 'media_1796588680879_54d4a6ef.jpg');
const HOUSES_SRC = path.join(UPLOAD_DIR, 'media_1796588681138_54db400d.jpg');

/**
 * 1. PROCESSAR GRAMA REALISTA SEM EMENDAS (512x512 tileable)
 * Mantém a nitidez e vivacidade da grama enviada e aplica suavização de bordas
 * (seamless edge cross-fade) para repetir no mapa 36x36 sem qualquer costura!
 */
async function processGrassTexture() {
  const size = 512;
  const { data } = await sharp(GRASS_SRC)
    .resize(size, size, { kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Seamless offset-blend on a narrow 28px border band so edges wrap invisibly
  const out = Buffer.from(data);
  const blendBand = 28;
  const half = size >> 1;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dxEdge = Math.min(x, size - 1 - x);
      const dyEdge = Math.min(y, size - 1 - y);
      const dEdge = Math.min(dxEdge, dyEdge);
      if (dEdge < blendBand) {
        const t = dEdge / blendBand; // 0 at border -> 1 inside
        const smooth = t * t * (3 - 2 * t);
        // Sample opposite wrapped half-shifted interior pixel for natural continuity
        const sx = (x + half) % size;
        const sy = (y + half) % size;
        const o = (y * size + x) * 4;
        const so = (sy * size + sx) * 4;
        const w = 0.5 * (1 - smooth);
        out[o] = Math.round(data[o] * (1 - w) + data[so] * w);
        out[o + 1] = Math.round(data[o + 1] * (1 - w) + data[so + 1] * w);
        out[o + 2] = Math.round(data[o + 2] * (1 - w) + data[so + 2] * w);
        out[o + 3] = 255;
      }
    }
  }

  await sharp(out, { raw: { width: size, height: size, channels: 4 } })
    .sharpen({ sigma: 0.55, m1: 0.5, m2: 0.25 })
    .png({ compressionLevel: 9 })
    .toFile(path.join(TEX_DIR, 'grass_tile.png'));

  console.log('[OK] Nova textura de grama realista salva -> textures/grass_tile.png (512x512 seamless)');
}

/**
 * Remove fundo magenta (#FF00FF) de árvores com supressão completa de spill rosa
 * (funciona inclusive nos micro-vãos entre folhas e flores amarelas do Ipê!).
 */
async function cutMagentaTree(regionBuf, targetHeight) {
  const { data, info } = await sharp(regionBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;

  for (let i = 0; i < total; i++) {
    const o = i * 4;
    let r = data[o];
    let g = data[o + 1];
    let b = data[o + 2];

    // Excesso de magenta: pure #FF00FF => 255; folhas verdes => negativo; ipê amarelo => negativo
    const minRB = r < b ? r : b;
    const mag = minRB - g;
    // Para flores amarelas do Ipê misturadas com #FF00FF no JPEG, R fica alto, G médio e B sobe acima do normal
    const yellowPinkBleed = r > 170 && g > 80 && b > 65 && b > g * 0.62 && r > g + 25;

    if (mag >= 54) {
      data[o + 3] = 0;
    } else if (mag > 6 || yellowPinkBleed) {
      const effMag = Math.max(mag, yellowPinkBleed ? (b - g * 0.55) * 0.85 : 0);
      const alphaNorm = Math.max(0, Math.min(1, (54 - effMag) / 48));
      const smoothA = alphaNorm * alphaNorm * (3 - 2 * alphaNorm);
      data[o + 3] = Math.round(smoothA * 255);

      // Despill agressivo para matar qualquer aura rosa/salmão em folhas verdes ou flores amarelas
      if (g > 30) {
        b = Math.min(b, Math.round(g * 0.52));
      } else {
        b = Math.max(0, Math.round(b - effMag * 1.25));
      }
      if (r > g + 20 && g < 150) {
        r = Math.max(g, Math.round(r - effMag * 0.9));
      }
      data[o] = r;
      data[o + 2] = b;
    } else if (mag > -10 && b > g * 0.72 && r > g) {
      data[o + 2] = Math.round(g * 0.6);
    }
  }

  const rawPng = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();

  const trimmed = await sharp(rawPng).trim({ threshold: 10 }).png().toBuffer();
  const tMeta = await sharp(trimmed).metadata();
  const resized = await sharp(trimmed)
    .resize({ height: targetHeight, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.6, m1: 0.5, m2: 0.25 })
    .png()
    .toBuffer();
  const rMeta = await sharp(resized).metadata();
  const rw = rMeta.width || 220;
  const rh = rMeta.height || targetHeight;

  // Sombra suave com gradiente radial realista (sem disco duro!)
  const shadowPad = 14;
  const canvasH = rh + shadowPad;
  const shadowSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${rw}" height="${canvasH}">
    <defs>
      <radialGradient id="ts" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#071a05" stop-opacity="0.38"/>
        <stop offset="55%" stop-color="#0b2408" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#0b2408" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="${Math.round(rw * 0.52)}" cy="${rh - 1}" rx="${Math.round(rw * 0.36)}" ry="${Math.round(rw * 0.14)}" fill="url(#ts)"/>
  </svg>`;

  const finalBuf = await sharp(Buffer.from(shadowSvg))
    .composite([{ input: resized, top: 0, left: 0 }])
    .png({ compressionLevel: 9 })
    .toBuffer();

  return { buf: finalBuf, origTrim: `${tMeta.width}x${tMeta.height}`, finalSize: `${rw}x${canvasH}` };
}

/**
 * 2. PROCESSAR AS 4 ÁRVORES BRASILEIRAS + BOSQUE URBANO
 */
async function processBrazilianTrees() {
  const quads = [
    { name: 'tree_emerald', left: 0, top: 0, w: 512, h: 512, targetH: 250 }, // Mangueira / Frondosa
    { name: 'tree_oak', left: 512, top: 0, w: 512, h: 512, targetH: 250 }, // Acácia / Sibipiruna
    { name: 'tree_pine', left: 0, top: 512, w: 512, h: 512, targetH: 265 }, // Araucária
    { name: 'tree_ipe', left: 512, top: 512, w: 512, h: 512, targetH: 250 }, // Ipê Amarelo
  ];

  const treeBufs = {};
  for (const q of quads) {
    const crop = await sharp(TREES_SRC)
      .extract({ left: q.left, top: q.top, width: q.w, height: q.h })
      .png()
      .toBuffer();

    const res = await cutMagentaTree(crop, q.targetH);
    treeBufs[q.name] = res.buf;
    fs.writeFileSync(path.join(TEX_DIR, `${q.name}.png`), res.buf);
    console.log(`[OK] Árvore brasileira -> textures/${q.name}.png (${res.finalSize})`);
  }

  // Atualizar também Bosque Urbano (tree_cluster.png) usando um trio real das novas árvores!
  const t1 = await sharp(treeBufs.tree_emerald).resize({ height: 155 }).png().toBuffer();
  const t2 = await sharp(treeBufs.tree_pine).resize({ height: 170 }).png().toBuffer();
  const t3 = await sharp(treeBufs.tree_ipe).resize({ height: 145 }).png().toBuffer();
  const _m1 = await sharp(t1).metadata();
  const m2 = await sharp(t2).metadata();
  const m3 = await sharp(t3).metadata();

  const cw = 320;
  const ch = 250;
  const baseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}">
    <polygon points="160,148 308,222 160,248 12,222" fill="#3a6b24" opacity="0.32"/>
    <ellipse cx="160" cy="216" rx="110" ry="34" fill="#0d2409" opacity="0.24"/>
  </svg>`;

  const clusterRaw = await sharp(Buffer.from(baseSvg))
    .composite([
      { input: t2, left: Math.round(160 - (m2.width || 120) / 2), top: 28 },
      { input: t1, left: 26, top: 68 },
      { input: t3, left: Math.max(0, cw - (m3.width || 120) - 22), top: 76 },
    ])
    .png()
    .toBuffer();

  const clusterFinal = await sharp(clusterRaw)
    .trim({ threshold: 8 })
    .resize({ width: 300, kernel: sharp.kernel.lanczos3 })
    .png({ compressionLevel: 9 })
    .toFile(path.join(BASE_DIR, 'tree_cluster.png'));

  console.log(`[OK] Bosque Urbano atualizado -> tree_cluster.png (${clusterFinal.width}x${clusterFinal.height})`);
}

/**
 * Remove fundo magenta (#FF00FF) de uma casa preservando flores roxas/rosas internas
 * via BFS a partir das bordas + remoção de frestas puras #FF00FF + despill apenas nas bordas.
 */
async function cutMagentaHouse(cropBuf, mirrorToSW = true, targetWidth = 300) {
  const { data, info } = await sharp(cropBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);

  const magScore = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    return (r < b ? r : b) - g;
  };

  // BFS exterior para magenta >= 36 (não entra nas flores internas da casa)
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const seed = (x, y) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    if (magScore(idx) >= 36) {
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
    if (x > 0 && !visited[idx - 1] && magScore(idx - 1) >= 36) {
      visited[idx - 1] = 1;
      isBg[idx - 1] = 1;
      queue[tail++] = idx - 1;
    }
    if (x + 1 < w && !visited[idx + 1] && magScore(idx + 1) >= 36) {
      visited[idx + 1] = 1;
      isBg[idx + 1] = 1;
      queue[tail++] = idx + 1;
    }
    if (y > 0 && !visited[idx - w] && magScore(idx - w) >= 36) {
      visited[idx - w] = 1;
      isBg[idx - w] = 1;
      queue[tail++] = idx - w;
    }
    if (y + 1 < h && !visited[idx + w] && magScore(idx + w) >= 36) {
      visited[idx + w] = 1;
      isBg[idx + w] = 1;
      queue[tail++] = idx + w;
    }
  }

  // Também limpar frestas fechadas de magenta puro (ex: sob pergolado / entre folhas de palmeira)
  for (let i = 0; i < total; i++) {
    if (!isBg[i] && magScore(i) >= 92) {
      isBg[i] = 1;
    }
  }

  for (let i = 0; i < total; i++) {
    if (isBg[i]) data[i * 4 + 3] = 0;
  }

  // Anti-aliasing + despill rigoroso de 2px ao redor da borda para matar 100% da aura magenta
  const distToBg = new Uint8Array(total);
  distToBg.fill(99);
  for (let i = 0; i < total; i++) {
    if (isBg[i]) distToBg[i] = 0;
  }
  for (let pass = 1; pass <= 2; pass++) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (distToBg[idx] <= pass) continue;
        if (
          distToBg[idx - 1] === pass - 1 ||
          distToBg[idx + 1] === pass - 1 ||
          distToBg[idx - w] === pass - 1 ||
          distToBg[idx + w] === pass - 1
        ) {
          distToBg[idx] = pass;
        }
      }
    }
  }

  for (let i = 0; i < total; i++) {
    const d = distToBg[i];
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
  // Na folha enviada as fachadas olham para SE (direita-baixo); espelhamos para SW (esquerda-baixo)
  // para manter 100% de padrão com o auto-alinhamento às ruas do PixiCityEngine!
  if (mirrorToSW) {
    pipe = pipe.flop();
  }

  const finalBuf = await pipe
    .resize({ width: targetWidth, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.75, m1: 0.7, m2: 0.3 })
    .png({ compressionLevel: 9 })
    .toBuffer();

  return finalBuf;
}

/**
 * 3. DETECTAR AUTOMATICAMENTE AS 18 CASAS NA GRADE 6x3 E MAPEAR NO CATÁLOGO
 */
async function processBrazilianHousesSheet() {
  const { data, info } = await sharp(HOUSES_SRC)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = info.width; // 1024
  const H = info.height; // 512

  // Criar máscara binária de foreground (não-magenta)
  const fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const mag = (r < b ? r : b) - g;
    fg[i] = mag < 75 ? 1 : 0;
  }

  // Encontrar os 18 componentes conectados principais (6 colunas x 3 linhas)
  const visited = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  const boxes = [];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const start = y * W + x;
      if (!fg[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      visited[start] = 1;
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

        const neighbors = [
          cx > 0 ? idx - 1 : -1,
          cx + 1 < W ? idx + 1 : -1,
          cy > 0 ? idx - W : -1,
          cy + 1 < H ? idx + W : -1,
        ];
        for (const n of neighbors) {
          if (n >= 0 && fg[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      if (area > 2500) {
        boxes.push({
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

  console.log(`[INFO] Componentes de casas detectados na folha 6x3: ${boxes.length}`);
  if (boxes.length !== 18) {
    throw new Error(`Esperava 18 casas na folha 6x3, mas encontrei ${boxes.length}`);
  }

  // Agrupar em 3 linhas por cy e ordenar cada linha por cx (6 colunas)
  boxes.sort((a, b) => a.cy - b.cy);
  const grid = [[], [], []];
  for (let r = 0; r < 3; r++) {
    const row = boxes.slice(r * 6, (r + 1) * 6).sort((a, b) => a.cx - b.cx);
    grid[r] = row;
  }

  // Extrair e recortar cada uma das 18 casas exatamente na sua bounding box (sem vazar da linha acima!)
  const sprites = {}; // sprites['c0_r0'] .. sprites['c5_r2']
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const b = grid[r][c];
      const left = Math.max(0, b.minX);
      const top = Math.max(0, b.minY);
      const width = Math.min(W - left, b.maxX - b.minX + 1);
      const height = Math.min(H - top, b.maxY - b.minY + 1);

      const crop = await sharp(HOUSES_SRC)
        .extract({ left, top, width, height })
        .png()
        .toBuffer();

      const key = `c${c}_r${r}`;
      const cutBuf = await cutMagentaHouse(crop, true, 300);
      sprites[key] = cutBuf;
      fs.writeFileSync(path.join(BR_DIR, `${key}.png`), cutBuf);
    }
  }
  console.log('[OK] Todas as 18 casas brasileiras foram recortadas sem halo magenta -> sprites/res_br/');

  // --- MAPEAR NAS CATEGORIAS RESIDENCIAIS DO JOGO ---
  // 1) Casas Populares (5 modelos × 3 níveis REAIS da folha enviada!)
  const popularMap = [
    { id: 'pop_vila', col: 0 },      // Casa creme -> varanda churrasqueira -> sobrado sótão
    { id: 'pop_varanda', col: 1 },   // Casa verde-sálvia -> sobrado sacada -> sobrado amplo
    { id: 'pop_jardim', col: 2 },    // Casa ocre/amarela -> sobrado colonial -> villa colonial
    { id: 'pop_alvorada', col: 3 },  // Sobrado azul -> ampliado com varanda -> casarão 3 and.
    { id: 'pop_geminada', col: 4 },  // Geminada tijolo -> com varanda e sacadas -> 3 and.
  ];

  for (const p of popularMap) {
    fs.writeFileSync(path.join(RES_DIR, `${p.id}_s1.png`), sprites[`c${p.col}_r0`]);
    fs.writeFileSync(path.join(RES_DIR, `${p.id}_s2.png`), sprites[`c${p.col}_r1`]);
    fs.writeFileSync(path.join(RES_DIR, `${p.id}_s3.png`), sprites[`c${p.col}_r2`]);
  }
  // Atualizar house_small.png (usada pelo pop_vila Lv1 e saves legados)
  fs.writeFileSync(path.join(BASE_DIR, 'house_small.png'), sprites.c0_r0);

  // 2) Enriquecer também Padrão Médio colonial/gourmet com as evoluções mais amplas (Row 1 -> Row 2)
  fs.writeFileSync(path.join(RES_DIR, 'med_colonial_s1.png'), sprites.c2_r1);
  fs.writeFileSync(path.join(RES_DIR, 'med_colonial_s2.png'), sprites.c2_r2);
  fs.writeFileSync(path.join(RES_DIR, 'med_gourmet_s1.png'), sprites.c1_r1);
  fs.writeFileSync(path.join(RES_DIR, 'med_gourmet_s2.png'), sprites.c1_r2);

  // 3) Coluna 5 (Prédio Brasileiro 3 -> 4 -> 5 andares com caixa d'água e pergolado!)
  // Excelente para os níveis iniciais (Lv1..Lv3) dos nossos prédios residenciais!
  fs.writeFileSync(path.join(RES_DIR, 'apt_classico_lv1.png'), sprites.c5_r0);
  fs.writeFileSync(path.join(RES_DIR, 'apt_classico_lv2.png'), sprites.c5_r1);
  fs.writeFileSync(path.join(RES_DIR, 'apt_classico_lv3.png'), sprites.c5_r2);

  fs.writeFileSync(path.join(RES_DIR, 'apt_jardins_lv1.png'), sprites.c5_r0);
  fs.writeFileSync(path.join(RES_DIR, 'apt_jardins_lv2.png'), sprites.c5_r2);

  fs.writeFileSync(path.join(RES_DIR, 'apt_metropole_lv1.png'), sprites.c5_r1);
  fs.writeFileSync(path.join(RES_DIR, 'apt_metropole_lv2.png'), sprites.c5_r2);

  console.log('[OK] Casas Populares (5x3), Padrão Médio (Colonial/Gourmet) e Prédios iniciais integrados!');
}

async function main() {
  await processGrassTexture();
  await processBrazilianTrees();
  await processBrazilianHousesSheet();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
