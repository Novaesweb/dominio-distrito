import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR =
  'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos/public/sprites/extra';
fs.mkdirSync(OUT_DIR, { recursive: true });

function isoPt(cx, cy, u, v, z = 0) {
  return [Number((cx + (u - v)).toFixed(1)), Number((cy + (u + v) * 0.5 - z).toFixed(1))];
}
function polyStr(pts) {
  return pts.map((p) => `${p[0]},${p[1]}`).join(' ');
}
function shadeHex(hex, factor) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function drawIsoBox(cx, cy, u0, v0, u1, v1, z0, z1, opts = {}) {
  const { wallL = '#ece4d5', wallR = '#cfc3ae', roof = '#b8b2a6', stroke = '#47423a', strokeW = 1.1 } = opts;
  const fL = [isoPt(cx, cy, u0, v1, z0), isoPt(cx, cy, u1, v1, z0), isoPt(cx, cy, u1, v1, z1), isoPt(cx, cy, u0, v1, z1)];
  const fR = [isoPt(cx, cy, u1, v1, z0), isoPt(cx, cy, u1, v0, z0), isoPt(cx, cy, u1, v0, z1), isoPt(cx, cy, u1, v1, z1)];
  const top = [isoPt(cx, cy, u0, v0, z1), isoPt(cx, cy, u1, v0, z1), isoPt(cx, cy, u1, v1, z1), isoPt(cx, cy, u0, v1, z1)];
  return `
    <polygon points="${polyStr(fL)}" fill="${wallL}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>
    <polygon points="${polyStr(fR)}" fill="${wallR}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>
    <polygon points="${polyStr(top)}" fill="${roof}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>
  `;
}

function drawLot(cx, cy, lawn = '#629647', curb = '#d2ccc0') {
  const r = 54;
  const out = [isoPt(cx, cy, -r, -r, 0), isoPt(cx, cy, r, -r, 0), isoPt(cx, cy, r, r, 0), isoPt(cx, cy, -r, r, 0)];
  const low = [isoPt(cx, cy, -r, r, -4), isoPt(cx, cy, r, r, -4), isoPt(cx, cy, r, -r, -4)];
  const inn = [isoPt(cx, cy, -r + 5, -r + 5, 0.5), isoPt(cx, cy, r - 5, -r + 5, 0.5), isoPt(cx, cy, r - 5, r - 5, 0.5), isoPt(cx, cy, -r + 5, r - 5, 0.5)];
  return `
    <polygon points="${polyStr([out[3], out[2], low[1], low[0]])}" fill="#a69f92"/>
    <polygon points="${polyStr([out[2], out[1], low[2], low[1]])}" fill="#857e72"/>
    <polygon points="${polyStr(out)}" fill="${curb}" stroke="#878073" stroke-width="1.2"/>
    <polygon points="${polyStr(inn)}" fill="${lawn}"/>
  `;
}

function drawTree(cx, cy, u, v, z = 1, r = 9, col = '#3f8434') {
  const p = isoPt(cx, cy, u, v, z);
  return `
    <ellipse cx="${p[0] + 2}" cy="${p[1] + 1}" rx="${r * 0.9}" ry="${r * 0.48}" fill="#0f172a" opacity="0.2"/>
    <rect x="${p[0] - 1.5}" y="${p[1] - r * 0.9}" width="3" height="${r * 0.95}" fill="#6b4b32"/>
    <circle cx="${p[0]}" cy="${p[1] - r * 1.15}" r="${r}" fill="${shadeHex(col, 0.85)}"/>
    <circle cx="${p[0] - r * 0.3}" cy="${p[1] - r * 1.35}" r="${r * 0.72}" fill="${col}"/>
    <circle cx="${p[0] - r * 0.4}" cy="${p[1] - r * 1.5}" r="${r * 0.4}" fill="${shadeHex(col, 1.2)}" opacity="0.75"/>
  `;
}

function drawPoolRect(cx, cy, u0, v0, u1, v1, z = 1, lanes = false) {
  const border = [isoPt(cx, cy, u0 - 3, v0 - 3, z), isoPt(cx, cy, u1 + 3, v0 - 3, z), isoPt(cx, cy, u1 + 3, v1 + 3, z), isoPt(cx, cy, u0 - 3, v1 + 3, z)];
  const water = [isoPt(cx, cy, u0, v0, z + 0.5), isoPt(cx, cy, u1, v0, z + 0.5), isoPt(cx, cy, u1, v1, z + 0.5), isoPt(cx, cy, u0, v1, z + 0.5)];
  let lines = '';
  if (lanes) {
    for (let i = 1; i <= 4; i++) {
      const v = v0 + ((v1 - v0) * i) / 5;
      const a = isoPt(cx, cy, u0 + 2, v, z + 1);
      const b = isoPt(cx, cy, u1 - 2, v, z + 1);
      lines += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#f8fafc" stroke-width="1.1" stroke-dasharray="3 2" opacity="0.75"/>`;
    }
  } else {
    const a = isoPt(cx, cy, u0 + 4, v0 + 6, z + 1);
    const b = isoPt(cx, cy, u1 - 4, v0 + 6, z + 1);
    lines += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#a5f3fc" stroke-width="1.4" opacity="0.65"/>`;
  }
  return `
    <polygon points="${polyStr(border)}" fill="#e5dfd3" stroke="#9e9688" stroke-width="1"/>
    <polygon points="${polyStr(water)}" fill="#0ea5e9" stroke="#0369a1" stroke-width="1.1"/>
    ${lines}
  `;
}

function wrapSvg(body, H = 250) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="${H}" viewBox="0 0 256 ${H}">${body}</svg>`;
}

const SPRITES = {
  // ================= PARQUES & JARDINS =================
  park_botanical: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#5f9444');
    // Caminhos em cruz
    s += `<polygon points="${polyStr([isoPt(cx,cy,-46,-7,1),isoPt(cx,cy,46,-7,1),isoPt(cx,cy,46,7,1),isoPt(cx,cy,-46,7,1)])}" fill="#ddd6c7"/>`;
    s += `<polygon points="${polyStr([isoPt(cx,cy,-7,-46,1),isoPt(cx,cy,7,-46,1),isoPt(cx,cy,7,46,1),isoPt(cx,cy,-7,46,1)])}" fill="#ddd6c7"/>`;
    s += drawTree(cx, cy, -36, -34, 1, 9, '#3a8032');
    s += drawTree(cx, cy, 36, -34, 1, 9, '#4c963d');
    // Estufa de vidro central (domo envidraçado 2.5D)
    s += drawIsoBox(cx, cy, -24, -20, 24, 20, 1, 18, { wallL: '#bae6fd', wallR: '#7dd3fc', roof: '#e0f2fe', stroke: '#475569' });
    const d0 = isoPt(cx, cy, -20, 0, 18), d1 = isoPt(cx, cy, 20, 0, 18), peak = isoPt(cx, cy, 0, 0, 38);
    const dL = isoPt(cx, cy, 0, 18, 18), dR = isoPt(cx, cy, 0, -18, 18);
    s += `<polygon points="${polyStr([d0, dL, peak])}" fill="#e0f2fe" opacity="0.82" stroke="#64748b" stroke-width="1"/>`;
    s += `<polygon points="${polyStr([dL, d1, peak])}" fill="#bae6fd" opacity="0.82" stroke="#64748b" stroke-width="1"/>`;
    s += `<polygon points="${polyStr([d1, dR, peak])}" fill="#7dd3fc" opacity="0.82" stroke="#64748b" stroke-width="1"/>`;
    // Flores nos canteiros
    for (const [u, v, c] of [[-32, 26, '#f472b6'], [-24, 32, '#facc15'], [28, 28, '#fb7185'], [34, 22, '#c084fc']]) {
      const p = isoPt(cx, cy, u, v, 2);
      s += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${c}"/>`;
    }
    s += drawTree(cx, cy, 36, 34, 1, 8, '#3f8434');
    return wrapSvg(s);
  },

  park_lake: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#5b8f42');
    s += drawTree(cx, cy, -36, -34, 1, 10, '#2e6f2c');
    s += drawTree(cx, cy, 34, -34, 1, 9, '#4c943e');
    // Lago orgânico
    const pC = isoPt(cx, cy, 0, 0, 1);
    s += `<ellipse cx="${pC[0]}" cy="${pC[1]}" rx="58" ry="29" fill="#d4c7a9"/>`;
    s += `<ellipse cx="${pC[0]}" cy="${pC[1]}" rx="53" ry="26" fill="#2294c4" stroke="#0c6b94" stroke-width="1.2"/>`;
    s += `<ellipse cx="${pC[0] - 10}" cy="${pC[1] - 4}" rx="28" ry="12" fill="#38bdf8" opacity="0.45"/>`;
    // Ponte de madeira atravessando o lago
    const br = [isoPt(cx,cy,-22,-8,4), isoPt(cx,cy,22,-8,4), isoPt(cx,cy,22,8,4), isoPt(cx,cy,-22,8,4)];
    s += `<polygon points="${polyStr(br)}" fill="#9a6840" stroke="#5c3b20" stroke-width="1.2"/>`;
    s += drawTree(cx, cy, -34, 34, 1, 9, '#3d8233');
    s += drawTree(cx, cy, 38, 28, 1, 8, '#eab308'); // Ipê amarelo na margem!
    return wrapSvg(s);
  },

  park_flowers: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#679c4a');
    s += `<polygon points="${polyStr([isoPt(cx,cy,-48,-5,1),isoPt(cx,cy,48,-5,1),isoPt(cx,cy,48,5,1),isoPt(cx,cy,-48,5,1)])}" fill="#e2dcd0"/>`;
    s += `<polygon points="${polyStr([isoPt(cx,cy,-5,-48,1),isoPt(cx,cy,5,-48,1),isoPt(cx,cy,5,48,1),isoPt(cx,cy,-5,48,1)])}" fill="#e2dcd0"/>`;
    // 4 grandes canteiros floridos coloridos
    const beds = [
      [-36, -36, -12, -12, '#f43f5e', '#fda4af'],
      [12, -36, 36, -12, '#f59e0b', '#fde047'],
      [-36, 12, -12, 36, '#a855f7', '#e9d5ff'],
      [12, 12, 36, 36, '#ec4899', '#fbcfe8'],
    ];
    for (const [u0, v0, u1, v1, c1, c2] of beds) {
      const box = [isoPt(cx,cy,u0,v0,1), isoPt(cx,cy,u1,v0,1), isoPt(cx,cy,u1,v1,1), isoPt(cx,cy,u0,v1,1)];
      s += `<polygon points="${polyStr(box)}" fill="#477a32" stroke="#d4cdc0" stroke-width="1.5"/>`;
      for (let i = 0; i < 6; i++) {
        const p = isoPt(cx, cy, u0 + 4 + (i % 3) * 7, v0 + 6 + Math.floor(i / 3) * 10, 2);
        s += `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${i % 2 === 0 ? c1 : c2}"/>`;
      }
    }
    // Gazebo central branco
    const gP = isoPt(cx, cy, 0, 0, 2);
    s += `<ellipse cx="${gP[0]}" cy="${gP[1]}" rx="16" ry="8" fill="#f1ece3" stroke="#9e9587"/>`;
    for (const [du, dv] of [[-8,-8],[8,-8],[8,8],[-8,8]]) {
      const p1 = isoPt(cx,cy,du,dv,2), p2 = isoPt(cx,cy,du,dv,18);
      s += `<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="#f8fafc" stroke-width="2"/>`;
    }
    const gTop = isoPt(cx,cy,0,0,28);
    s += `<polygon points="${polyStr([isoPt(cx,cy,-12,-12,18),isoPt(cx,cy,12,-12,18),gTop])}" fill="#d97742"/>`;
    s += `<polygon points="${polyStr([isoPt(cx,cy,-12,12,18),isoPt(cx,cy,12,12,18),gTop])}" fill="#c45c2c"/>`;
    s += `<polygon points="${polyStr([isoPt(cx,cy,12,12,18),isoPt(cx,cy,12,-12,18),gTop])}" fill="#9e431c"/>`;
    return wrapSvg(s);
  },

  // ================= PISCINAS & ESPORTES =================
  leisure_pool_club: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#d9d3c7', '#c4bdb0');
    // Vestiário / sede do clube ao fundo
    s += drawIsoBox(cx, cy, -42, -44, 38, -22, 0, 18, { wallL: '#f8fafc', wallR: '#dbe3ec', roof: '#38bdf8' });
    // Piscina Olímpica com raias!
    s += drawPoolRect(cx, cy, -36, -12, 34, 28, 1, true);
    // Guarda-sóis coloridos no deck
    for (const [u, v, col] of [[-40, 36, '#ef4444'], [-12, 40, '#f59e0b'], [18, 40, '#0ea5e9'], [40, 16, '#10b981']]) {
      const p = isoPt(cx, cy, u, v, 8);
      s += `<line x1="${p[0]}" y1="${p[1]}" x2="${p[0]}" y2="${p[1] + 7}" stroke="#64748b" stroke-width="1.5"/>`;
      s += `<ellipse cx="${p[0]}" cy="${p[1]}" rx="7.5" ry="4.5" fill="${col}" stroke="#ffffff" stroke-width="0.9"/>`;
    }
    s += drawTree(cx, cy, 42, -34, 1, 8, '#3f8434');
    return wrapSvg(s);
  },

  leisure_aquapark: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#ddd5c5', '#c9c1b2');
    // Duas piscinas turquesas integradas
    s += drawPoolRect(cx, cy, -42, -26, 12, 36, 1, false);
    s += drawPoolRect(cx, cy, 16, 4, 42, 36, 1, false);
    // Torre do toboágua + escorregador azul e laranja!
    s += drawIsoBox(cx, cy, 18, -40, 38, -20, 0, 34, { wallL: '#fef3c7', wallR: '#fde68a', roof: '#f97316' });
    const t0 = isoPt(cx, cy, 18, -22, 30);
    const tMid = isoPt(cx, cy, -6, -14, 18);
    const tEnd = isoPt(cx, cy, -16, 8, 3);
    s += `<path d="M${t0[0]},${t0[1]} Q${tMid[0]},${tMid[1]} ${tEnd[0]},${tEnd[1]}" fill="none" stroke="#f97316" stroke-width="7" stroke-linecap="round"/>`;
    s += `<path d="M${t0[0]},${t0[1]} Q${tMid[0]},${tMid[1]} ${tEnd[0]},${tEnd[1]}" fill="none" stroke="#fed7aa" stroke-width="3.2" stroke-linecap="round"/>`;
    // Segundo toboágua azul
    const b0 = isoPt(cx, cy, 28, -20, 26);
    const bEnd = isoPt(cx, cy, 28, 12, 3);
    s += `<path d="M${b0[0]},${b0[1]} Q${b0[0] + 10},${b0[1] + 14} ${bEnd[0]},${bEnd[1]}" fill="none" stroke="#0284c7" stroke-width="6" stroke-linecap="round"/>`;
    s += drawTree(cx, cy, -42, -38, 1, 8, '#3f8434');
    return wrapSvg(s);
  },

  leisure_soccer: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#4f8239', '#b8b3a8');
    // Gramado listrado de futebol
    const field = [isoPt(cx,cy,-42,-28,1), isoPt(cx,cy,42,-28,1), isoPt(cx,cy,42,36,1), isoPt(cx,cy,-42,36,1)];
    s += `<polygon points="${polyStr(field)}" fill="#3e8e36" stroke="#f8fafc" stroke-width="1.6"/>`;
    // Linha do meio-campo e círculo central
    const m1 = isoPt(cx,cy,0,-28,1.2), m2 = isoPt(cx,cy,0,36,1.2), mc = isoPt(cx,cy,0,4,1.2);
    s += `<line x1="${m1[0]}" y1="${m1[1]}" x2="${m2[0]}" y2="${m2[1]}" stroke="#f8fafc" stroke-width="1.4"/>`;
    s += `<ellipse cx="${mc[0]}" cy="${mc[1]}" rx="13" ry="6.5" fill="none" stroke="#f8fafc" stroke-width="1.3"/>`;
    // Arquibancada coberta ao fundo
    s += drawIsoBox(cx, cy, -36, -46, 36, -32, 0, 14, { wallL: '#cbd5e1', wallR: '#94a3b8', roof: '#2563eb' });
    // 4 Refletores de estádio nos cantos
    for (const [u, v] of [[-44,-30],[44,-30],[44,38],[-44,38]]) {
      const p1 = isoPt(cx,cy,u,v,1), p2 = isoPt(cx,cy,u,v,28);
      s += `<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="#cbd5e1" stroke-width="2"/>`;
      s += `<rect x="${p2[0] - 4}" y="${p2[1] - 3}" width="8" height="4" fill="#fef08a" stroke="#334155" stroke-width="0.8"/>`;
    }
    return wrapSvg(s);
  },

  leisure_tennis: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#649446');
    // Quadra azul/laranja estilo US Open + saibro
    const q1 = [isoPt(cx,cy,-40,-34,1), isoPt(cx,cy,40,-34,1), isoPt(cx,cy,40,34,1), isoPt(cx,cy,-40,34,1)];
    const q2 = [isoPt(cx,cy,-30,-22,1.2), isoPt(cx,cy,30,-22,1.2), isoPt(cx,cy,30,22,1.2), isoPt(cx,cy,-30,22,1.2)];
    s += `<polygon points="${polyStr(q1)}" fill="#2e7d5b" stroke="#94a3b8" stroke-width="1.5"/>`;
    s += `<polygon points="${polyStr(q2)}" fill="#2563eb" stroke="#f8fafc" stroke-width="1.5"/>`;
    // Rede central
    const n1 = isoPt(cx,cy,0,-23,2), n2 = isoPt(cx,cy,0,23,2);
    const n1t = isoPt(cx,cy,0,-23,8), n2t = isoPt(cx,cy,0,23,8);
    s += `<polygon points="${polyStr([n1, n2, n2t, n1t])}" fill="#f8fafc" opacity="0.65" stroke="#e2e8f0" stroke-width="1"/>`;
    s += drawTree(cx, cy, -44, -40, 1, 7, '#3f8434');
    s += drawTree(cx, cy, 44, 38, 1, 7, '#4c963d');
    return wrapSvg(s);
  },

  leisure_skate: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#679949');
    const conc = [isoPt(cx,cy,-44,-40,1), isoPt(cx,cy,44,-40,1), isoPt(cx,cy,44,40,1), isoPt(cx,cy,-44,40,1)];
    s += `<polygon points="${polyStr(conc)}" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1.4"/>`;
    // Half-pipe / Bowl central
    const bC = isoPt(cx, cy, 0, 2, 1);
    s += `<ellipse cx="${bC[0]}" cy="${bC[1]}" rx="36" ry="18" fill="#94a3b8" stroke="#64748b" stroke-width="2"/>`;
    s += `<ellipse cx="${bC[0]}" cy="${bC[1] + 2}" rx="26" ry="12" fill="#64748b"/>`;
    // Rampas coloridas
    s += drawIsoBox(cx, cy, -36, -34, -14, -16, 1, 10, { wallL: '#f97316', wallR: '#ea580c', roof: '#94a3b8' });
    s += drawIsoBox(cx, cy, 18, -32, 36, -16, 1, 9, { wallL: '#38bdf8', wallR: '#0284c7', roof: '#94a3b8' });
    s += drawTree(cx, cy, -42, 36, 1, 8, '#3f8434');
    s += drawTree(cx, cy, 42, -38, 1, 8, '#4c943e');
    return wrapSvg(s);
  },

  // ================= MONUMENTOS & PRAÇAS =================
  monument_obelisk: () => {
    const cx = 128, cy = 220;
    let s = drawLot(cx, cy, '#5f9446', '#d8d2c5');
    // Espelho d'água quadrado + caminhos de mármore
    s += drawPoolRect(cx, cy, -32, -32, 32, 32, 1, false);
    // Pedestal escalonado
    s += drawIsoBox(cx, cy, -16, -16, 16, 16, 1, 10, { wallL: '#f1ece1', wallR: '#d8d0c0', roof: '#faf7f0' });
    s += drawIsoBox(cx, cy, -10, -10, 10, 10, 10, 18, { wallL: '#ece5d8', wallR: '#cfc5b2', roof: '#f8f5ee' });
    // Obelisco alto esguio com ponta dourada!
    const b0 = isoPt(cx,cy,-6,6,18), b1 = isoPt(cx,cy,6,6,18), b2 = isoPt(cx,cy,6,-6,18);
    const t0 = isoPt(cx,cy,-3,3,96), t1 = isoPt(cx,cy,3,3,96), t2 = isoPt(cx,cy,3,-3,96);
    const tip = isoPt(cx,cy,0,0,108);
    s += `<polygon points="${polyStr([b0,b1,t1,t0])}" fill="#f5f0e6" stroke="#78716c" stroke-width="1"/>`;
    s += `<polygon points="${polyStr([b1,b2,t2,t1])}" fill="#d6cec0" stroke="#78716c" stroke-width="1"/>`;
    s += `<polygon points="${polyStr([t0,t1,tip])}" fill="#facc15" stroke="#a16207" stroke-width="1"/>`;
    s += `<polygon points="${polyStr([t1,t2,tip])}" fill="#eab308" stroke="#a16207" stroke-width="1"/>`;
    s += drawTree(cx, cy, -42, -40, 1, 8, '#2f722d');
    s += drawTree(cx, cy, 42, 40, 1, 8, '#3f8434');
    return wrapSvg(s, 290);
  },

  monument_fountain: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#d8d2c7', '#bcb5a8');
    const c = isoPt(cx, cy, 0, 0, 1);
    s += `<ellipse cx="${c[0]}" cy="${c[1]}" rx="52" ry="26" fill="#ebe6dc" stroke="#9e9588" stroke-width="2"/>`;
    s += `<ellipse cx="${c[0]}" cy="${c[1] - 1}" rx="44" ry="22" fill="#0ea5e9" stroke="#cbd5e1" stroke-width="2"/>`;
    // Camadas da fonte imperial
    s += `<ellipse cx="${c[0]}" cy="${c[1] - 8}" rx="22" ry="11" fill="#f1ece3" stroke="#94a3b8" stroke-width="1.5"/>`;
    s += `<ellipse cx="${c[0]}" cy="${c[1] - 9}" rx="18" ry="8.5" fill="#38bdf8"/>`;
    s += `<ellipse cx="${c[0]}" cy="${c[1] - 18}" rx="10" ry="5" fill="#f8f5ef" stroke="#94a3b8" stroke-width="1.2"/>`;
    // Jatos d'água
    s += `<path d="M${c[0]},${c[1]-19} Q${c[0]-14},${c[1]-42} ${c[0]-26},${c[1]-6}" fill="none" stroke="#e0f2fe" stroke-width="2"/>`;
    s += `<path d="M${c[0]},${c[1]-19} Q${c[0]+14},${c[1]-42} ${c[0]+26},${c[1]-6}" fill="none" stroke="#e0f2fe" stroke-width="2"/>`;
    s += `<path d="M${c[0]},${c[1]-19} L${c[0]},${c[1]-40}" fill="none" stroke="#ffffff" stroke-width="2.4"/>`;
    s += drawTree(cx, cy, -42, -40, 1, 7, '#3f8434');
    s += drawTree(cx, cy, 42, -40, 1, 7, '#3f8434');
    s += drawTree(cx, cy, -42, 40, 1, 7, '#3f8434');
    s += drawTree(cx, cy, 42, 40, 1, 7, '#3f8434');
    return wrapSvg(s);
  },

  monument_clock: () => {
    const cx = 128, cy = 224;
    let s = drawLot(cx, cy, '#679949', '#cfc9be');
    const plaza = [isoPt(cx,cy,-36,-36,1), isoPt(cx,cy,36,-36,1), isoPt(cx,cy,36,36,1), isoPt(cx,cy,-36,36,1)];
    s += `<polygon points="${polyStr(plaza)}" fill="#ddd6c9" stroke="#a8a092"/>`;
    // Base e torre em tijolo + pedra
    s += drawIsoBox(cx, cy, -18, -18, 18, 18, 1, 22, { wallL: '#d4a373', wallR: '#b5835a', roof: '#e6ccb2' });
    s += drawIsoBox(cx, cy, -13, -13, 13, 13, 22, 80, { wallL: '#c98a5b', wallR: '#a66b41', roof: '#e6ccb2' });
    // Mostradores do relógio (esquerdo e direito)
    const clL = isoPt(cx, cy, 0, 13, 66);
    const clR = isoPt(cx, cy, 13, 0, 66);
    s += `<circle cx="${clL[0]}" cy="${clL[1]}" r="7.5" fill="#fef9c3" stroke="#78350f" stroke-width="1.5"/>`;
    s += `<line x1="${clL[0]}" y1="${clL[1]}" x2="${clL[0]}" y2="${clL[1]-4.5}" stroke="#1e293b" stroke-width="1.4"/>`;
    s += `<line x1="${clL[0]}" y1="${clL[1]}" x2="${clL[0]+3.5}" y2="${clL[1]+1}" stroke="#1e293b" stroke-width="1.3"/>`;
    s += `<circle cx="${clR[0]}" cy="${clR[1]}" r="7.5" fill="#fef3c7" stroke="#78350f" stroke-width="1.5"/>`;
    // Telhado piramidal verde cobre
    const tip = isoPt(cx, cy, 0, 0, 108);
    s += `<polygon points="${polyStr([isoPt(cx,cy,-15,15,80),isoPt(cx,cy,15,15,80),tip])}" fill="#2e7d6b" stroke="#1b4d42"/>`;
    s += `<polygon points="${polyStr([isoPt(cx,cy,15,15,80),isoPt(cx,cy,15,-15,80),tip])}" fill="#215e50" stroke="#1b4d42"/>`;
    s += drawTree(cx, cy, 38, 36, 1, 8, '#3f8434');
    return wrapSvg(s, 290);
  },

  monument_amphitheater: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#629647');
    const c = isoPt(cx, cy, 0, 4, 1);
    // Degraus semicirculares de pedra
    s += `<ellipse cx="${c[0]}" cy="${c[1]}" rx="52" ry="26" fill="#d6cfc2" stroke="#9e9688" stroke-width="1.5"/>`;
    s += `<ellipse cx="${c[0]}" cy="${c[1] + 2}" rx="42" ry="20" fill="#e5dfd3" stroke="#a8a092" stroke-width="1.2"/>`;
    s += `<ellipse cx="${c[0]}" cy="${c[1] + 4}" rx="32" ry="15" fill="#d6cfc2" stroke="#9e9688" stroke-width="1.2"/>`;
    // Palco central com concha acústica
    s += `<ellipse cx="${c[0]}" cy="${c[1] + 6}" rx="19" ry="9.5" fill="#9a6840" stroke="#5c3b20"/>`;
    s += drawIsoBox(cx, cy, -18, -28, 18, -14, 1, 20, { wallL: '#f8fafc', wallR: '#cbd5e1', roof: '#e2e8f0' });
    s += drawTree(cx, cy, -42, -38, 1, 9, '#3f8434');
    s += drawTree(cx, cy, 42, -38, 1, 9, '#4c943e');
    return wrapSvg(s);
  },

  // ================= INFRAESTRUTURA EXTRA =================
  infra_parking: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#3a424f', '#cbd5e1');
    // Linhas de vagas
    for (let u = -36; u <= 36; u += 18) {
      const a1 = isoPt(cx,cy,u,-42,1), b1 = isoPt(cx,cy,u,-16,1);
      const a2 = isoPt(cx,cy,u,16,1), b2 = isoPt(cx,cy,u,42,1);
      s += `<line x1="${a1[0]}" y1="${a1[1]}" x2="${b1[0]}" y2="${b1[1]}" stroke="#f8fafc" stroke-width="1.4" opacity="0.8"/>`;
      s += `<line x1="${a2[0]}" y1="${a2[1]}" x2="${b2[0]}" y2="${b2[1]}" stroke="#f8fafc" stroke-width="1.4" opacity="0.8"/>`;
    }
    // Carros estacionados 3D
    for (const [u, v, col] of [[-27,-28,'#ef4444'], [-9,-28,'#3b82f6'], [27,-28,'#f8fafc'], [-9,28,'#facc15'], [9,28,'#10b981']]) {
      s += drawIsoBox(cx, cy, u - 5, v - 9, u + 5, v + 9, 1, 8, { wallL: col, wallR: shadeHex(col, 0.78), roof: shadeHex(col, 1.08) });
    }
    // Guarita de entrada
    s += drawIsoBox(cx, cy, -44, -6, -30, 8, 1, 14, { wallL: '#e2e8f0', wallR: '#94a3b8', roof: '#0284c7' });
    return wrapSvg(s);
  },

  infra_bus_stop: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#475569', '#d1d7e0');
    // Plataforma coberta de embarque
    s += drawIsoBox(cx, cy, -38, -28, 38, -8, 1, 5, { wallL: '#e2e8f0', wallR: '#cbd5e1', roof: '#f1f5f9' });
    // Cobertura metálica azul moderna
    s += drawIsoBox(cx, cy, -40, -30, 40, -6, 18, 22, { wallL: '#0284c7', wallR: '#0369a1', roof: '#38bdf8' });
    // Ônibus estacionado na baia
    s += drawIsoBox(cx, cy, -24, 10, 26, 26, 1, 16, { wallL: '#16a34a', wallR: '#15803d', roof: '#f8fafc' });
    s += drawTree(cx, cy, -44, -40, 1, 7, '#3f8434');
    return wrapSvg(s);
  },

  infra_wind: () => {
    const cx = 128, cy = 236;
    let s = drawLot(cx, cy, '#619646');
    // Base de concreto
    s += drawIsoBox(cx, cy, -14, -14, 14, 14, 0, 8, { wallL: '#cbd5e1', wallR: '#94a3b8', roof: '#e2e8f0' });
    // Torre esguia branca
    const base = isoPt(cx, cy, 0, 0, 8);
    const hub = isoPt(cx, cy, 0, 0, 118);
    s += `<polygon points="${base[0]-7},${base[1]} ${base[0]+7},${base[1]} ${hub[0]+3},${hub[1]} ${hub[0]-3},${hub[1]}" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/>`;
    // Nacelle e 3 pás da turbina eólica
    s += `<ellipse cx="${hub[0]}" cy="${hub[1]}" rx="7" ry="4.5" fill="#e2e8f0" stroke="#64748b"/>`;
    const blades = [
      [hub[0], hub[1] - 46],
      [hub[0] + 40, hub[1] + 24],
      [hub[0] - 40, hub[1] + 20],
    ];
    for (const [bx, by] of blades) {
      s += `<line x1="${hub[0]}" y1="${hub[1]}" x2="${bx}" y2="${by}" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>`;
      s += `<line x1="${hub[0]}" y1="${hub[1]}" x2="${bx}" y2="${by}" stroke="#cbd5e1" stroke-width="1.2" stroke-linecap="round"/>`;
    }
    s += `<circle cx="${hub[0]}" cy="${hub[1]}" r="4" fill="#38bdf8" stroke="#0284c7"/>`;
    return wrapSvg(s, 300);
  },

  infra_heliport: () => {
    const cx = 128, cy = 186;
    let s = drawLot(cx, cy, '#475569', '#cbd5e1');
    const c = isoPt(cx, cy, 0, 0, 2);
    // Plataforma elevada octogonal / circular com H grande
    s += `<ellipse cx="${c[0]}" cy="${c[1]}" rx="52" ry="26" fill="#334155" stroke="#facc15" stroke-width="3"/>`;
    s += `<ellipse cx="${c[0]}" cy="${c[1]}" rx="42" ry="21" fill="#1e293b" stroke="#f8fafc" stroke-width="1.6"/>`;
    // Letra H amarela
    s += `<path d="M${c[0]-12},${c[1]-8} L${c[0]-12},${c[1]+8} M${c[0]+12},${c[1]-8} L${c[0]+12},${c[1]+8} M${c[0]-12},${c[1]} L${c[0]+12},${c[1]}" stroke="#facc15" stroke-width="4.5" stroke-linecap="round"/>`;
    // Luzes de balizamento nos 4 cantos
    for (const [u, v] of [[-42,-42],[42,-42],[42,42],[-42,42]]) {
      const p = isoPt(cx, cy, u, v, 3);
      s += `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="#22c55e" stroke="#0f172a" stroke-width="1"/>`;
    }
    // Pequena torre de controle lateral
    s += drawIsoBox(cx, cy, -46, -46, -30, -30, 1, 22, { wallL: '#e2e8f0', wallR: '#94a3b8', roof: '#38bdf8' });
    return wrapSvg(s);
  },
};

async function main() {
  let n = 0;
  for (const [id, fn] of Object.entries(SPRITES)) {
    const svg = fn();
    const outPath = path.join(OUT_DIR, `${id}.png`);
    await sharp(Buffer.from(svg), { density: 144 })
      .trim()
      .resize({ width: 256, withoutEnlargement: false })
      .png({ compressionLevel: 9 })
      .toFile(outPath);
    n++;
  }
  console.log(`[OK] Generated ${n} new leisure & infrastructure sprites in public/sprites/extra/!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
