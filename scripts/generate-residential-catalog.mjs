import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR =
  'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos/public/sprites/res';

fs.mkdirSync(OUT_DIR, { recursive: true });

// Helpers de cor
function shadeHex(hex, factor) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

// Projeção isométrica 2:1 dentro de um canvas SVG (largura 256, altura variável conforme altura do edifício)
// Origem do lote no centro da base (cx = 128, cy = baseY)
// Eixo +u vai para sudeste (+1, +0.5), eixo +v vai para sudoeste (-1, +0.5), eixo +z vai para cima (0, -1)
function isoPt(cx, cy, u, v, z = 0) {
  const x = cx + (u - v);
  const y = cy + (u + v) * 0.5 - z;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

function polyStr(pts) {
  return pts.map((p) => `${p[0]},${p[1]}`).join(' ');
}

/**
 * Desenha um prisma/volume arquitetônico 3D isométrico com sombreamento realista (sol topo-esquerda),
 * bordas sutis, janelas e sacadas opcionais.
 */
function drawIsoBox(cx, cy, u0, v0, u1, v1, z0, z1, opts = {}) {
  const {
    wallL = '#ece4d5',
    wallR = '#cfc3ae',
    roof = '#b8b2a6',
    stroke = '#47423a',
    strokeW = 1.1,
    roofRim = true,
  } = opts;

  // Face esquerda-frontal (u = u0..u1, v = v1) -> recebe mais luz!
  const fL = [
    isoPt(cx, cy, u0, v1, z0),
    isoPt(cx, cy, u1, v1, z0),
    isoPt(cx, cy, u1, v1, z1),
    isoPt(cx, cy, u0, v1, z1),
  ];
  // Face direita-frontal (u = u1, v = v0..v1) -> sombra suave!
  const fR = [
    isoPt(cx, cy, u1, v1, z0),
    isoPt(cx, cy, u1, v0, z0),
    isoPt(cx, cy, u1, v0, z1),
    isoPt(cx, cy, u1, v1, z1),
  ];
  // Topo (z = z1)
  const top = [
    isoPt(cx, cy, u0, v0, z1),
    isoPt(cx, cy, u1, v0, z1),
    isoPt(cx, cy, u1, v1, z1),
    isoPt(cx, cy, u0, v1, z1),
  ];

  let svg = `
    <polygon points="${polyStr(fL)}" fill="${wallL}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>
    <polygon points="${polyStr(fR)}" fill="${wallR}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>
    <polygon points="${polyStr(top)}" fill="${roof}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>
  `;

  if (roofRim) {
    const innerTop = [
      isoPt(cx, cy, u0 + 3, v0 + 3, z1),
      isoPt(cx, cy, u1 - 3, v0 + 3, z1),
      isoPt(cx, cy, u1 - 3, v1 - 3, z1),
      isoPt(cx, cy, u0 + 3, v1 - 3, z1),
    ];
    svg += `<polygon points="${polyStr(innerTop)}" fill="${shadeHex(roof, 0.86)}" opacity="0.65"/>`;
  }
  return svg;
}

/**
 * Desenha telhado cerâmico de duas águas ou quatro águas (hipped/gabled) com linhas de telhas!
 */
function drawPitchedRoof(cx, cy, u0, v0, u1, v1, zBase, ridgeH, roofColor = '#c86234') {
  const pad = 4;
  const au0 = u0 - pad;
  const av0 = v0 - pad;
  const au1 = u1 + pad;
  const av1 = v1 + pad;
  const _um = (u0 + u1) * 0.5;
  const vm = (v0 + v1) * 0.5;

  // Cumeeira ao longo do eixo u
  const r0 = isoPt(cx, cy, u0 + 5, vm, zBase + ridgeH);
  const r1 = isoPt(cx, cy, u1 - 5, vm, zBase + ridgeH);
  const c00 = isoPt(cx, cy, au0, av0, zBase);
  const c10 = isoPt(cx, cy, au1, av0, zBase);
  const c11 = isoPt(cx, cy, au1, av1, zBase);
  const c01 = isoPt(cx, cy, au0, av1, zBase);

  const frontCol = shadeHex(roofColor, 1.06);
  const sideCol = shadeHex(roofColor, 0.78);
  const backCol = shadeHex(roofColor, 0.92);
  const darkStroke = shadeHex(roofColor, 0.5);

  let tilesLines = '';
  const steps = 6;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const u = au0 + (au1 - au0) * t;
    const pTop = isoPt(cx, cy, Math.max(u0 + 5, Math.min(u1 - 5, u)), vm, zBase + ridgeH);
    const pBot = isoPt(cx, cy, u, av1, zBase);
    tilesLines += `<line x1="${pTop[0]}" y1="${pTop[1]}" x2="${pBot[0]}" y2="${pBot[1]}" stroke="${darkStroke}" stroke-width="1" opacity="0.42"/>`;
  }
  // Horizontal tile courses on front slope
  for (let j = 1; j <= 3; j++) {
    const f = j / 4;
    const pL = [r0[0] + (c01[0] - r0[0]) * f, r0[1] + (c01[1] - r0[1]) * f];
    const pR = [r1[0] + (c11[0] - r1[0]) * f, r1[1] + (c11[1] - r1[1]) * f];
    tilesLines += `<line x1="${pL[0].toFixed(1)}" y1="${pL[1].toFixed(1)}" x2="${pR[0].toFixed(1)}" y2="${pR[1].toFixed(1)}" stroke="${darkStroke}" stroke-width="0.9" opacity="0.35"/>`;
  }

  return `
    <polygon points="${polyStr([c00, c10, r1, r0])}" fill="${backCol}" stroke="${darkStroke}" stroke-width="1.1"/>
    <polygon points="${polyStr([c01, c11, r1, r0])}" fill="${frontCol}" stroke="${darkStroke}" stroke-width="1.2"/>
    <polygon points="${polyStr([c11, c10, r1])}" fill="${sideCol}" stroke="${darkStroke}" stroke-width="1.2"/>
    ${tilesLines}
    <line x1="${r0[0]}" y1="${r0[1]}" x2="${r1[0]}" y2="${r1[1]}" stroke="${shadeHex(roofColor, 1.25)}" stroke-width="2" stroke-linecap="round"/>
  `;
}

/**
 * Desenha janelas/portas alinhadas na face esquerda (v = v1) ou direita (u = u1).
 */
function drawFacadeWindow(cx, cy, face, fixedCoord, a0, a1, z0, z1, glassColor = '#4c7594', frame = '#f8f4ec') {
  const pts =
    face === 'L'
      ? [
          isoPt(cx, cy, a0, fixedCoord, z0),
          isoPt(cx, cy, a1, fixedCoord, z0),
          isoPt(cx, cy, a1, fixedCoord, z1),
          isoPt(cx, cy, a0, fixedCoord, z1),
        ]
      : [
          isoPt(cx, cy, fixedCoord, a1, z0),
          isoPt(cx, cy, fixedCoord, a0, z0),
          isoPt(cx, cy, fixedCoord, a0, z1),
          isoPt(cx, cy, fixedCoord, a1, z1),
        ];

  const sheen =
    face === 'L'
      ? [
          isoPt(cx, cy, a0 + 1, fixedCoord, z0 + (z1 - z0) * 0.45),
          isoPt(cx, cy, a0 + (a1 - a0) * 0.55, fixedCoord, z1 - 1),
          isoPt(cx, cy, a0 + 1, fixedCoord, z1 - 1),
        ]
      : [
          isoPt(cx, cy, fixedCoord, a1 - 1, z0 + (z1 - z0) * 0.45),
          isoPt(cx, cy, fixedCoord, a1 - (a1 - a0) * 0.55, z1 - 1),
          isoPt(cx, cy, fixedCoord, a1 - 1, z1 - 1),
        ];

  return `
    <polygon points="${polyStr(pts)}" fill="${glassColor}" stroke="${frame}" stroke-width="1.15"/>
    <polygon points="${polyStr(sheen)}" fill="#bae6fd" opacity="0.28"/>
  `;
}

/**
 * Desenha uma árvore/arbusto isométrico no terreno da casa ou terraço.
 */
function drawMiniTree(cx, cy, u, v, z = 0, radius = 9, color = '#438436') {
  const p = isoPt(cx, cy, u, v, z);
  return `
    <ellipse cx="${p[0] + 2}" cy="${p[1] + 1}" rx="${radius * 0.9}" ry="${radius * 0.48}" fill="#0f172a" opacity="0.2"/>
    <rect x="${p[0] - 1.5}" y="${p[1] - radius * 0.9}" width="3" height="${radius * 0.95}" fill="#6b4b32"/>
    <circle cx="${p[0]}" cy="${p[1] - radius * 1.15}" r="${radius}" fill="${shadeHex(color, 0.85)}"/>
    <circle cx="${p[0] - radius * 0.3}" cy="${p[1] - radius * 1.35}" r="${radius * 0.72}" fill="${color}"/>
    <circle cx="${p[0] - radius * 0.4}" cy="${p[1] - radius * 1.5}" r="${radius * 0.42}" fill="${shadeHex(color, 1.2)}" opacity="0.75"/>
  `;
}

/**
 * Desenha piscina turquesa com borda de mármore e reflexo de água (para mansões e alto padrão).
 */
function drawPool(cx, cy, u0, v0, u1, v1, z = 1) {
  const border = [
    isoPt(cx, cy, u0 - 3, v0 - 3, z),
    isoPt(cx, cy, u1 + 3, v0 - 3, z),
    isoPt(cx, cy, u1 + 3, v1 + 3, z),
    isoPt(cx, cy, u0 - 3, v1 + 3, z),
  ];
  const water = [
    isoPt(cx, cy, u0, v0, z + 0.5),
    isoPt(cx, cy, u1, v0, z + 0.5),
    isoPt(cx, cy, u1, v1, z + 0.5),
    isoPt(cx, cy, u0, v1, z + 0.5),
  ];
  const p1 = isoPt(cx, cy, u0 + 3, v0 + 5, z + 1);
  const p2 = isoPt(cx, cy, u1 - 4, v0 + 5, z + 1);
  const p3 = isoPt(cx, cy, u0 + 5, v1 - 5, z + 1);
  const p4 = isoPt(cx, cy, u1 - 6, v1 - 5, z + 1);
  return `
    <polygon points="${polyStr(border)}" fill="#e5dfd3" stroke="#a8a092" stroke-width="1"/>
    <polygon points="${polyStr(water)}" fill="#22b8cf" stroke="#0c8599" stroke-width="1"/>
    <line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="#a5f3fc" stroke-width="1.3" opacity="0.65"/>
    <line x1="${p3[0]}" y1="${p3[1]}" x2="${p4[0]}" y2="${p4[1]}" stroke="#cffafe" stroke-width="1.1" opacity="0.5"/>
  `;
}

/**
 * Base do lote isométrico com calçada de pedra, gramado e caminho de entrada.
 */
function drawLotBase(cx, cy, opts = {}) {
  const {
    lawnColor = '#669948',
    curbColor = '#d2ccc0',
    pavingColor = '#bfb8ab',
    hasDriveway = false,
    hasWall = false,
  } = opts;
  const lotR = 54;
  const outer = [
    isoPt(cx, cy, -lotR, -lotR, 0),
    isoPt(cx, cy, lotR, -lotR, 0),
    isoPt(cx, cy, lotR, lotR, 0),
    isoPt(cx, cy, -lotR, lotR, 0),
  ];
  const outerLow = [
    isoPt(cx, cy, -lotR, lotR, -4),
    isoPt(cx, cy, lotR, lotR, -4),
    isoPt(cx, cy, lotR, -lotR, -4),
  ];
  const inner = [
    isoPt(cx, cy, -lotR + 5, -lotR + 5, 0.5),
    isoPt(cx, cy, lotR - 5, -lotR + 5, 0.5),
    isoPt(cx, cy, lotR - 5, lotR - 5, 0.5),
    isoPt(cx, cy, -lotR + 5, lotR - 5, 0.5),
  ];

  let extra = '';
  if (hasDriveway) {
    const drive = [
      isoPt(cx, cy, -24, 16, 1),
      isoPt(cx, cy, 4, 16, 1),
      isoPt(cx, cy, 4, lotR - 3, 1),
      isoPt(cx, cy, -24, lotR - 3, 1),
    ];
    extra += `<polygon points="${polyStr(drive)}" fill="${pavingColor}" stroke="#8f887b" stroke-width="0.8"/>`;
  } else {
    const walk = [
      isoPt(cx, cy, -8, 18, 1),
      isoPt(cx, cy, 8, 18, 1),
      isoPt(cx, cy, 8, lotR - 3, 1),
      isoPt(cx, cy, -8, lotR - 3, 1),
    ];
    extra += `<polygon points="${polyStr(walk)}" fill="${pavingColor}"/>`;
  }

  if (hasWall) {
    const wallL = [
      isoPt(cx, cy, -lotR + 5, lotR - 5, 0),
      isoPt(cx, cy, -10, lotR - 5, 0),
      isoPt(cx, cy, -10, lotR - 5, 7),
      isoPt(cx, cy, -lotR + 5, lotR - 5, 7),
    ];
    const wallL2 = [
      isoPt(cx, cy, 10, lotR - 5, 0),
      isoPt(cx, cy, lotR - 5, lotR - 5, 0),
      isoPt(cx, cy, lotR - 5, lotR - 5, 7),
      isoPt(cx, cy, 10, lotR - 5, 7),
    ];
    extra += `
      <polygon points="${polyStr(wallL)}" fill="#e5dccb" stroke="#998f7d" stroke-width="1"/>
      <polygon points="${polyStr(wallL2)}" fill="#e5dccb" stroke="#998f7d" stroke-width="1"/>
    `;
  }

  return `
    <polygon points="${polyStr([outer[3], outer[2], outerLow[1], outerLow[0]])}" fill="#a69f92"/>
    <polygon points="${polyStr([outer[2], outer[1], outerLow[2], outerLow[1]])}" fill="#857e72"/>
    <polygon points="${polyStr(outer)}" fill="${curbColor}" stroke="#878073" stroke-width="1.2"/>
    <polygon points="${polyStr(inner)}" fill="${lawnColor}"/>
    ${extra}
  `;
}

// =========================================================================
// GERADOR DE CASAS (Populares, Padrão Médio, Alto Padrão, Mansões de Luxo)
// =========================================================================
function buildHouseSvg(spec, stage) {
  // stage: 1..3 (representando evolução visual: 1=base [nív 1-2], 2=ampliado [nív 3-4], 3=premium [nív 5-6])
  const W = 256;
  const H = 264;
  const cx = 128;
  const cy = 196;

  let body = drawLotBase(cx, cy, {
    lawnColor: spec.lawn || '#669948',
    hasDriveway: spec.tier !== 'popular' || stage >= 2,
    hasWall: spec.tier === 'popular' || spec.tier === 'mansion',
  });

  const wL = spec.wall;
  const wR = shadeHex(spec.wall, 0.85);
  const wL2 = spec.accent || shadeHex(spec.wall, 0.94);
  const wR2 = shadeHex(wL2, 0.84);
  const roofCol = spec.roof;
  const modern = Boolean(spec.modern);

  // Sombra da construção no lote
  const shadow = [
    isoPt(cx, cy, -32, -32, 1),
    isoPt(cx, cy, 44, -26, 1),
    isoPt(cx, cy, 44, 34, 1),
    isoPt(cx, cy, -22, 34, 1),
  ];
  body += `<polygon points="${polyStr(shadow)}" fill="#0f172a" opacity="0.16"/>`;

  // Árvores do fundo (desenhadas ANTES da casa para nunca sobrepor telhados/janelas)
  if (spec.tier === 'mansion' || stage >= 2) {
    body += drawMiniTree(cx, cy, -42, -36, 1, 9, '#4e963f');
  }
  if (spec.tier === 'mansion') {
    body += drawMiniTree(cx, cy, 42, -32, 1, 9, '#2f722d');
  }

  // Garagem lateral (desenhada antes do volume principal para depth order correto)
  const uMin = spec.tier === 'mansion' ? -32 : -28;
  const uMax = spec.tier === 'mansion' ? 38 : 30;
  const vMin = -34;
  const vMax = spec.tier === 'mansion' ? 12 : 18;
  const z1 = spec.tier === 'popular' ? 24 : spec.tier === 'medium' ? 26 : 28;

  if (spec.tier !== 'popular' || stage >= 2) {
    body += drawIsoBox(cx, cy, -46, -24, uMin + 2, 6, 0, 19, {
      wallL: wL2,
      wallR: wR2,
      roof: modern ? '#94a3b8' : roofCol,
    });
    body += drawFacadeWindow(cx, cy, 'L', 6, -42, -31, 1, 14, '#475569', '#cbd5e1');
  }

  // Piscina para Mansões (sempre) ou Alto Padrão nos níveis evoluídos
  if (spec.tier === 'mansion' || (spec.tier === 'high' && stage >= 2)) {
    body += drawPool(cx, cy, -42, 16, -8, 42, 1);
  }

  // Volume principal (Térreo)
  body += drawIsoBox(cx, cy, uMin, vMin, uMax, vMax, 0, z1, {
    wallL: wL,
    wallR: wR,
    roof: modern ? '#cbd5e1' : '#b5aa9c',
  });

  // Porta principal e janelas do térreo
  body += drawFacadeWindow(cx, cy, 'L', vMax, -4, 8, 2, 17, '#6b4428', '#e7decb'); // Porta
  body += drawFacadeWindow(cx, cy, 'L', vMax, -24, -10, 8, 19, spec.glass || '#4a7496');
  body += drawFacadeWindow(cx, cy, 'L', vMax, 14, 26, 8, 19, spec.glass || '#4a7496');
  body += drawFacadeWindow(cx, cy, 'R', uMax, -22, -8, 8, 19, shadeHex(spec.glass || '#4a7496', 0.82));
  body += drawFacadeWindow(cx, cy, 'R', uMax, 0, 12, 8, 19, shadeHex(spec.glass || '#4a7496', 0.82));

  // 2º Pavimento (Sobrado / Alto Padrão / Mansão / Popular ou Média evoluída)
  const hasSecondFloor =
    spec.tier === 'high' ||
    spec.tier === 'mansion' ||
    spec.twoStory ||
    stage >= 2;

  let topZ = z1;
  if (hasSecondFloor) {
    const z2 = z1 + (spec.tier === 'mansion' ? 28 : 24);
    topZ = z2;
    const su0 = spec.tier === 'mansion' ? -30 : -22;
    const su1 = spec.tier === 'mansion' ? 34 : 28;
    const sv0 = -30;
    const sv1 = spec.tier === 'mansion' ? 14 : 16;

    // Volume em balanço / sacada moderna
    body += drawIsoBox(cx, cy, su0, sv0, su1, sv1, z1, z2, {
      wallL: wL2,
      wallR: wR2,
      roof: modern ? '#dbe3ec' : '#b5aa9c',
    });

    // Sacada com vidro na fachada
    const balc = [
      isoPt(cx, cy, su0 + 4, sv1 + 6, z1),
      isoPt(cx, cy, su1 - 6, sv1 + 6, z1),
      isoPt(cx, cy, su1 - 6, sv1 + 6, z1 + 7),
      isoPt(cx, cy, su0 + 4, sv1 + 6, z1 + 7),
    ];
    body += `<polygon points="${polyStr(balc)}" fill="#7dd3fc" opacity="0.45" stroke="#334155" stroke-width="1.2"/>`;

    // Janelas panorâmicas do 2º pavimento
    body += drawFacadeWindow(cx, cy, 'L', sv1, su0 + 6, su0 + 22, z1 + 6, z2 - 5, spec.glass || '#3b739c');
    body += drawFacadeWindow(cx, cy, 'L', sv1, su1 - 24, su1 - 6, z1 + 6, z2 - 5, spec.glass || '#3b739c');
    body += drawFacadeWindow(cx, cy, 'R', su1, sv0 + 6, sv0 + 20, z1 + 6, z2 - 5, shadeHex(spec.glass || '#3b739c', 0.8));

    // 3º Pavimento / Cobertura Penthouse em Mansões ou Estágio 3 (Nível 5-6)
    if (stage >= 3 || (spec.tier === 'mansion' && stage >= 2)) {
      const z3 = z2 + 22;
      topZ = z3;
      body += drawIsoBox(cx, cy, -14, -24, 24, 6, z2, z3, {
        wallL: wL,
        wallR: wR,
        roof: modern ? '#e2e8f0' : roofCol,
      });
      body += drawFacadeWindow(cx, cy, 'L', 6, -8, 18, z2 + 5, z3 - 4, '#38bdf8', '#f8fafc');
      if (!modern) {
        body += drawPitchedRoof(cx, cy, -14, -24, 24, 6, z3, 14, roofCol);
      } else {
        // Pergolado / jardim suspenso na cobertura moderna
        body += drawMiniTree(cx, cy, -22, -6, z2 + 1, 7, '#4d9440');
      }
    } else if (!modern) {
      body += drawPitchedRoof(cx, cy, su0, sv0, su1, sv1, z2, 18, roofCol);
    }
  } else {
    // Casa térrea com telhado cerâmico detalhado
    if (!modern) {
      body += drawPitchedRoof(cx, cy, uMin, vMin, uMax, vMax, z1, 18, roofCol);
    }
  }

  // Paisagismo frontal (árvore na frente do lote, nunca tampando o telhado)
  body += drawMiniTree(cx, cy, 36, 32, 1, spec.tier === 'mansion' ? 10 : 8, '#3f8234');

  // Evita aviso de variável não usada
  void topZ;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

// =========================================================================
// GERADOR DE APARTAMENTOS — EVOLUÇÃO REAL DE 6 NÍVEIS (2 -> 4 -> 6 -> 10 -> 15 -> ARRANHA-CÉU)
// =========================================================================
function buildApartmentSvg(spec, level) {
  // Altura real progressiva por nível:
  // Lv1: 2 andares | Lv2: 4 andares | Lv3: 6 andares | Lv4: 10 andares | Lv5: 15 andares | Lv6: Arranha-céu de luxo (20+ visual)
  const floorConfigs = {
    1: { floors: 2, floorH: 15, W: 256, H: 250, cy: 185, uR: 34, vR: 28 },
    2: { floors: 4, floorH: 14, W: 256, H: 276, cy: 212, uR: 35, vR: 30 },
    3: { floors: 6, floorH: 13, W: 256, H: 310, cy: 244, uR: 36, vR: 31 },
    4: { floors: 10, floorH: 12, W: 256, H: 356, cy: 290, uR: 36, vR: 32 },
    5: { floors: 14, floorH: 11.5, W: 256, H: 406, cy: 340, uR: 36, vR: 32 },
    6: { floors: 18, floorH: 11.5, W: 256, H: 458, cy: 392, uR: 37, vR: 33 },
  };

  const cfg = floorConfigs[level];
  const { W, H, cy, floors, floorH, uR, vR } = cfg;
  const cx = 128;

  let svg = drawLotBase(cx, cy, {
    lawnColor: level >= 4 ? '#5c8f43' : '#659648',
    curbColor: '#cfd4dc',
    pavingColor: '#b9c0ca',
    hasDriveway: false,
  });

  // Praça de entrada moderna nos níveis 3+
  if (level >= 3) {
    const plaza = [
      isoPt(cx, cy, -44, -44, 0.8),
      isoPt(cx, cy, 44, -44, 0.8),
      isoPt(cx, cy, 44, 44, 0.8),
      isoPt(cx, cy, -44, 44, 0.8),
    ];
    svg += `<polygon points="${polyStr(plaza)}" fill="#cbd1da" stroke="#9ca3af" stroke-width="0.9"/>`;
  }

  // Sombra da torre
  const shadow = [
    isoPt(cx, cy, -uR, -vR, 1),
    isoPt(cx, cy, uR + 14, -vR + 4, 1),
    isoPt(cx, cy, uR + 14, vR + 8, 1),
    isoPt(cx, cy, -uR + 6, vR + 8, 1),
  ];
  svg += `<polygon points="${polyStr(shadow)}" fill="#0f172a" opacity="0.22"/>`;

  const wL = spec.wall;
  const wR = shadeHex(spec.wall, 0.82);
  const trimCol = spec.trim;
  const glassL = spec.glass;
  const glassR = shadeHex(spec.glass, 0.78);

  // 1. Pódio / Térreo com lobby envidraçado (maior em torres altas)
  const podiumH = level >= 4 ? 22 : 17;
  svg += drawIsoBox(cx, cy, -uR, -vR, uR, vR, 0, podiumH, {
    wallL: shadeHex(wL, 0.9),
    wallR: shadeHex(wR, 0.9),
    roof: '#94a3b8',
  });
  // Lobby / Marquise
  svg += drawFacadeWindow(cx, cy, 'L', vR, -16, 16, 2, podiumH - 3, '#1e3a5f', trimCol);
  const canopy = [
    isoPt(cx, cy, -18, vR, podiumH - 2),
    isoPt(cx, cy, 18, vR, podiumH - 2),
    isoPt(cx, cy, 18, vR + 10, podiumH - 2),
    isoPt(cx, cy, -18, vR + 10, podiumH - 2),
  ];
  svg += `<polygon points="${polyStr(canopy)}" fill="${trimCol}" stroke="#334155" stroke-width="1"/>`;

  // 2. Corpo da Torre — com escalonamentos (setbacks) reais nos níveis 4, 5 e 6!
  let curZ = podiumH;
  const mainFloors = level === 6 ? 13 : level === 5 ? 11 : level === 4 ? 8 : floors;
  const bodyH = mainFloors * floorH;
  const buR = level >= 4 ? uR - 4 : uR - 1;
  const bvR = level >= 4 ? vR - 4 : vR - 1;

  svg += drawIsoBox(cx, cy, -buR, -bvR, buR, bvR, curZ, curZ + bodyH, {
    wallL: wL,
    wallR: wR,
    roof: '#9aa4b2',
  });

  // Lajes, janelas e varandas andar por andar!
  const colsL = 4;
  const colsR = 3;
  for (let f = 0; f < mainFloors; f++) {
    const fz0 = curZ + f * floorH;
    const fz1 = fz0 + floorH;

    // Friso de laje horizontal
    const p1 = isoPt(cx, cy, -buR, bvR, fz1);
    const p2 = isoPt(cx, cy, buR, bvR, fz1);
    const p3 = isoPt(cx, cy, buR, -bvR, fz1);
    svg += `<polyline points="${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]}" fill="none" stroke="${trimCol}" stroke-width="${level >= 4 ? 1.5 : 1.9}" opacity="0.85"/>`;

    // Janelas ou pele de vidro contínua
    if (spec.curtainGlass) {
      svg += drawFacadeWindow(cx, cy, 'L', bvR, -buR + 3, buR - 3, fz0 + 2, fz1 - 2, glassL, trimCol);
      svg += drawFacadeWindow(cx, cy, 'R', buR, -bvR + 3, bvR - 3, fz0 + 2, fz1 - 2, glassR, trimCol);
    } else {
      const spanL = (buR * 2 - 10) / colsL;
      for (let c = 0; c < colsL; c++) {
        const a0 = -buR + 5 + c * spanL + 1.5;
        const a1 = a0 + spanL - 3;
        svg += drawFacadeWindow(cx, cy, 'L', bvR, a0, a1, fz0 + 2.5, fz1 - 2.5, glassL, trimCol);
      }
      const spanR = (bvR * 2 - 10) / colsR;
      for (let c = 0; c < colsR; c++) {
        const a0 = -bvR + 5 + c * spanR + 1.5;
        const a1 = a0 + spanR - 3;
        svg += drawFacadeWindow(cx, cy, 'R', buR, a0, a1, fz0 + 2.5, fz1 - 2.5, glassR, trimCol);
      }
    }

    // Jardins suspensos verdes a cada 4 andares (para Torre Jardins Suspensos ou Nível 6!)
    if ((spec.skyGardens || level === 6) && f > 1 && f % 4 === 0) {
      const gPts = [
        isoPt(cx, cy, -buR + 4, bvR + 3, fz0 + 1),
        isoPt(cx, cy, buR - 4, bvR + 3, fz0 + 1),
        isoPt(cx, cy, buR - 4, bvR + 3, fz0 + 5),
        isoPt(cx, cy, -buR + 4, bvR + 3, fz0 + 5),
      ];
      svg += `<polygon points="${polyStr(gPts)}" fill="#3d8b37" stroke="#225720" stroke-width="0.9"/>`;
      svg += drawMiniTree(cx, cy, -buR + 10, bvR + 2, fz0 + 3, 5, '#4ca642');
      svg += drawMiniTree(cx, cy, buR - 10, bvR + 2, fz0 + 3, 5, '#3b8c34');
    }
  }

  curZ += bodyH;

  // 3. Módulo Superior / Escalonamento de Luxo (Níveis 4, 5 e 6)
  if (level >= 4) {
    const upperFloors = level === 6 ? 5 : level === 5 ? 3 : 2;
    const uH = upperFloors * floorH;
    const uuR = buR - 8;
    const uvR = bvR - 7;

    // Terraço verde / deck de lazer no setback!
    if (spec.skyGardens || level >= 5) {
      svg += drawMiniTree(cx, cy, -buR + 5, bvR - 4, curZ + 1, 6, '#489c3f');
      svg += drawMiniTree(cx, cy, buR - 5, bvR - 4, curZ + 1, 6, '#3f8a36');
    }

    svg += drawIsoBox(cx, cy, -uuR, -uvR, uuR, uvR, curZ, curZ + uH, {
      wallL: shadeHex(wL, 1.04),
      wallR: shadeHex(wR, 1.04),
      roof: '#cbd5e1',
    });

    for (let f = 0; f < upperFloors; f++) {
      const fz0 = curZ + f * floorH;
      const fz1 = fz0 + floorH;
      svg += drawFacadeWindow(cx, cy, 'L', uvR, -uuR + 3, uuR - 3, fz0 + 2, fz1 - 2, '#60a5fa', trimCol);
      svg += drawFacadeWindow(cx, cy, 'R', uuR, -uvR + 3, uvR - 3, fz0 + 2, fz1 - 2, '#3b82f6', trimCol);
    }

    curZ += uH;

    // 4. Cobertura Penthouse + Coroa Arquitetônica + Heliponto / Piscina no Nível 6 (Arranha-céu de Luxo!)
    if (level === 6) {
      const crownH = 22;
      svg += drawIsoBox(cx, cy, -uuR + 7, -uvR + 6, uuR - 7, uvR - 6, curZ, curZ + crownH, {
        wallL: '#38bdf8',
        wallR: '#0284c7',
        roof: '#e2e8f0',
      });
      // Piscina / Heliponto no topo
      if (spec.rooftopPool) {
        svg += drawPool(cx, cy, -10, -8, 10, 8, curZ + crownH + 0.5);
      } else {
        const heli = isoPt(cx, cy, 0, 0, curZ + crownH + 1);
        svg += `<ellipse cx="${heli[0]}" cy="${heli[1]}" rx="12" ry="6" fill="#475569" stroke="#f8fafc" stroke-width="1.3"/>`;
      }
      // Pináculo / Antena elegante de arranha-céu
      const spireBase = isoPt(cx, cy, 0, 0, curZ + crownH);
      svg += `<line x1="${spireBase[0]}" y1="${spireBase[1]}" x2="${spireBase[0]}" y2="${spireBase[1] - 28}" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>`;
      svg += `<circle cx="${spireBase[0]}" cy="${spireBase[1] - 29}" r="2.5" fill="#ef4444"/>`;
    } else if (level === 5) {
      // Penthouse mecânica + antena discreta
      svg += drawIsoBox(cx, cy, -12, -10, 12, 10, curZ, curZ + 12, {
        wallL: '#cbd5e1',
        wallR: '#94a3b8',
        roof: '#e2e8f0',
      });
      const ant = isoPt(cx, cy, 0, 0, curZ + 12);
      svg += `<line x1="${ant[0]}" y1="${ant[1]}" x2="${ant[0]}" y2="${ant[1] - 16}" stroke="#cbd5e1" stroke-width="1.8"/>`;
    }
  } else {
    // Detalhes de cobertura para Níveis 1..3
    svg += drawIsoBox(cx, cy, -12, -10, 10, 8, curZ, curZ + 9, {
      wallL: '#cbd5e1',
      wallR: '#94a3b8',
      roof: '#e2e8f0',
    });
    if (spec.skyGardens && level >= 2) {
      svg += drawMiniTree(cx, cy, 16, 12, curZ + 1, 6, '#489c3f');
    }
  }

  // Árvores na calçada
  svg += drawMiniTree(cx, cy, -44, 34, 1, 8, '#3f8434');
  svg += drawMiniTree(cx, cy, 44, -22, 1, 7, '#4c943e');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${svg}</svg>`;
}

// =========================================================================
// DEFINIÇÃO DOS 25 MODELOS RESIDENCIAIS (5 POR CATEGORIA)
// =========================================================================
const HOUSE_SPECS = [
  // --- 1. CASAS POPULARES (5 modelos) ---
  { id: 'pop_vila', tier: 'popular', wall: '#efe2c8', accent: '#e5d4b3', roof: '#c45b2c', glass: '#4c718c' },
  { id: 'pop_alvorada', tier: 'popular', wall: '#dceaf2', accent: '#c9dfec', roof: '#b5522a', glass: '#3f6885' },
  { id: 'pop_jardim', tier: 'popular', wall: '#f2dfb8', accent: '#e7ce9e', roof: '#a84d27', glass: '#477265' },
  { id: 'pop_geminada', tier: 'popular', wall: '#e8d8cd', accent: '#d8c2b4', roof: '#9a492e', glass: '#4c6d87' },
  { id: 'pop_varanda', tier: 'popular', wall: '#e5ecd8', accent: '#d2dec0', roof: '#c96532', glass: '#4a708a' },

  // --- 2. CASAS DE PADRÃO MÉDIO (5 modelos) ---
  { id: 'med_suburbana', tier: 'medium', wall: '#ece3d0', accent: '#dfd2b8', roof: '#bd592d', glass: '#467091' },
  { id: 'med_hortensia', tier: 'medium', wall: '#e6e8ec', accent: '#d2d8e0', roof: '#5a6878', glass: '#3c6e91' },
  { id: 'med_gourmet', tier: 'medium', wall: '#ecdcc7', accent: '#d9be9e', roof: '#a64d29', glass: '#497391' },
  { id: 'med_colonial', tier: 'medium', wall: '#f4ead5', accent: '#e6d4b3', roof: '#b84b27', glass: '#466f8c', twoStory: true },
  { id: 'med_prado', tier: 'medium', wall: '#e2e7df', accent: '#ccd4c7', roof: '#4a5568', glass: '#3e6d8a', modern: true },

  // --- 3. CASAS DE ALTO PADRÃO (5 modelos) ---
  { id: 'high_contemporanea', tier: 'high', wall: '#f1f3f5', accent: '#cbd5e1', roof: '#334155', glass: '#38bdf8', modern: true },
  { id: 'high_horizonte', tier: 'high', wall: '#ede8df', accent: '#c9a679', roof: '#475569', glass: '#2f82b5', modern: true },
  { id: 'high_terracos', tier: 'high', wall: '#e6e9ef', accent: '#94a3b8', roof: '#3b4a5e', glass: '#3b8ec2', modern: true },
  { id: 'high_neoclassica', tier: 'high', wall: '#f6f0e4', accent: '#e6dac5', roof: '#4b5563', glass: '#467499', modern: false },
  { id: 'high_bosque', tier: 'high', wall: '#e8dfd1', accent: '#b07d52', roof: '#3f4b44', glass: '#3885a8', modern: true },

  // --- 4. MANSÕES DE LUXO (5 modelos) ---
  { id: 'man_imperial', tier: 'mansion', wall: '#f7f2e8', accent: '#e8ddc8', roof: '#525f70', glass: '#38bdf8', modern: false },
  { id: 'man_resort', tier: 'mansion', wall: '#f8fafc', accent: '#cbd5e1', roof: '#334155', glass: '#22d3ee', modern: true },
  { id: 'man_mediterranea', tier: 'mansion', wall: '#f5e7cf', accent: '#e6cfa8', roof: '#bd5a2e', glass: '#3b82b6', modern: false },
  { id: 'man_belvedere', tier: 'mansion', wall: '#efeae2', accent: '#d6ccbc', roof: '#3f4959', glass: '#4682b4', modern: false },
  { id: 'man_mirante', tier: 'mansion', wall: '#f1f5f9', accent: '#d4b483', roof: '#1e293b', glass: '#38bdf8', modern: true },
];

const APARTMENT_SPECS = [
  // --- 5. APARTAMENTOS (5 modelos de torres x 6 níveis reais = 30 sprites!) ---
  { id: 'apt_classico', wall: '#d8a484', trim: '#f2e8d8', glass: '#456f91', curtainGlass: false, skyGardens: false, rooftopPool: false },
  { id: 'apt_cristal', wall: '#cbd5e1', trim: '#e2e8f0', glass: '#38bdf8', curtainGlass: true, skyGardens: false, rooftopPool: false },
  { id: 'apt_jardins', wall: '#e9e4d9', trim: '#cbd5e1', glass: '#3b8ec4', curtainGlass: false, skyGardens: true, rooftopPool: true },
  { id: 'apt_metropole', wall: '#94a3b8', trim: '#e2e8f0', glass: '#2f7db0', curtainGlass: true, skyGardens: false, rooftopPool: true },
  { id: 'apt_dourada', wall: '#d9c5a0', trim: '#f5e6c8', glass: '#1e4e79', curtainGlass: true, skyGardens: true, rooftopPool: true },
];

async function renderSvgToPng(svgStr, outPath) {
  await sharp(Buffer.from(svgStr), { density: 144 })
    .trim()
    .resize({ width: 256, withoutEnlargement: false })
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

async function main() {
  let count = 0;

  // Gerar 3 estágios evolutivos distintos para cada uma das 20 casas (60 sprites)
  for (const h of HOUSE_SPECS) {
    for (let stage = 1; stage <= 3; stage++) {
      const svg = buildHouseSvg(h, stage);
      const outPath = path.join(OUT_DIR, `${h.id}_s${stage}.png`);
      await renderSvgToPng(svg, outPath);
      count++;
    }
  }

  // Gerar TODOS os 6 níveis reais (2 -> 4 -> 6 -> 10 -> 15 -> Arranha-céu) para cada um dos 5 modelos de apartamento (30 sprites)
  for (const a of APARTMENT_SPECS) {
    for (let lv = 1; lv <= 6; lv++) {
      const svg = buildApartmentSvg(a, lv);
      const outPath = path.join(OUT_DIR, `${a.id}_lv${lv}.png`);
      await renderSvgToPng(svg, outPath);
      count++;
    }
  }

  console.log(`[OK] Generated ${count} residential isometric 2.5D sprites in public/sprites/res/!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
