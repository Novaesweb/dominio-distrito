import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

/**
 * Helper geométrico isométrico exato 2:1 dentro de um viewBox 512x420.
 * Origem do terreno no vértice Sul: (256, 396).
 * Eixo U (para NE): (+224, -112) | Eixo V (para NW): (-224, -112)
 */
const CX = 256;
const BY = 396;
const HALF_W = 224;
const HALF_H = 112;

function iso(u, v, z = 0) {
  // u in [0,1] from South to East; v in [0,1] from South to West
  const x = CX + (u - v) * HALF_W;
  const y = BY - (u + v) * HALF_H - z;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

function pts(list) {
  return list.map(([x, y]) => `${x},${y}`).join(' ');
}

function slabBase(topCol = '#d7dce2', sideL = '#9aa5b1', sideR = '#7b8794', thickness = 11) {
  const s = iso(0, 0, 0);
  const e = iso(1, 0, 0);
  const _n = iso(1, 1, 0);
  const w = iso(0, 1, 0);
  const st = iso(0, 0, thickness);
  const et = iso(1, 0, thickness);
  const nt = iso(1, 1, thickness);
  const wt = iso(0, 1, thickness);
  return `
    <polygon points="${pts([w, s, st, wt])}" fill="${sideL}" stroke="#475569" stroke-width="1"/>
    <polygon points="${pts([s, e, et, st])}" fill="${sideR}" stroke="#334155" stroke-width="1"/>
    <polygon points="${pts([nt, et, st, wt])}" fill="${topCol}" stroke="#cbd5e1" stroke-width="1.2"/>
  `;
}

function grassLot(pad = 0.05, z = 11, col = '#5a8f49') {
  const p = pad;
  return `<polygon points="${pts([
    iso(1 - p, 1 - p, z),
    iso(1 - p, p, z),
    iso(p, p, z),
    iso(p, 1 - p, z),
  ])}" fill="${col}" stroke="#447336" stroke-width="1"/>`;
}

function box(u0, v0, u1, v1, z0, z1, topCol, leftCol, rightCol, stroke = '#1e293b') {
  // Visible faces in our projection:
  // Front-left face: u = u0 (v from v0 to v1) -> faces SW
  // Front-right face: v = v0 (u from u0 to u1) -> faces SE
  // Top face: z = z1
  const a0 = iso(u0, v0, z0);
  const b0 = iso(u1, v0, z0);
  const d0 = iso(u0, v1, z0);
  const a1 = iso(u0, v0, z1);
  const b1 = iso(u1, v0, z1);
  const c1 = iso(u1, v1, z1);
  const d1 = iso(u0, v1, z1);
  return `
    <polygon points="${pts([d0, a0, a1, d1])}" fill="${leftCol}" stroke="${stroke}" stroke-width="1.1" stroke-linejoin="round"/>
    <polygon points="${pts([a0, b0, b1, a1])}" fill="${rightCol}" stroke="${stroke}" stroke-width="1.1" stroke-linejoin="round"/>
    <polygon points="${pts([c1, b1, a1, d1])}" fill="${topCol}" stroke="${stroke}" stroke-width="1.1" stroke-linejoin="round"/>
  `;
}

function gabledRoof(u0, v0, u1, v1, zBase, zPeak, colL, colR, stroke = '#5c2414') {
  const um = (u0 + u1) / 2;
  const a = iso(u0, v0, zBase);
  const b = iso(u1, v0, zBase);
  const c = iso(u1, v1, zBase);
  const d = iso(u0, v1, zBase);
  const p0 = iso(um, v0, zPeak);
  const p1 = iso(um, v1, zPeak);
  return `
    <polygon points="${pts([d, a, p0, p1])}" fill="${colL}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="${pts([a, b, p0])}" fill="${colR}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="${pts([p0, b, c, p1])}" fill="${colR}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>
  `;
}

function bush(u, v, z = 11, r = 14, col = '#2f7a38') {
  const [x, y] = iso(u, v, z);
  return `
    <ellipse cx="${x + 2}" cy="${y + 3}" rx="${r}" ry="${r * 0.5}" fill="#0f172a" opacity="0.22"/>
    <circle cx="${x}" cy="${y - r * 0.45}" r="${r * 0.82}" fill="${col}"/>
    <circle cx="${x - r * 0.3}" cy="${y - r * 0.68}" r="${r * 0.55}" fill="#46a049"/>
  `;
}

function windowGridRight(u0, u1, v, z0, z1, cols, rows, fill = '#38bdf8') {
  let out = '';
  const du = (u1 - u0) / (cols * 1.45);
  const dz = (z1 - z0) / (rows * 1.45);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cu0 = u0 + c * du * 1.45 + du * 0.2;
      const cu1 = cu0 + du;
      const cz0 = z0 + r * dz * 1.45 + dz * 0.2;
      const cz1 = cz0 + dz;
      out += `<polygon points="${pts([
        iso(cu0, v, cz0),
        iso(cu1, v, cz0),
        iso(cu1, v, cz1),
        iso(cu0, v, cz1),
      ])}" fill="${fill}" stroke="#1e293b" stroke-width="0.9"/>`;
    }
  }
  return out;
}

function windowGridLeft(u, v0, v1, z0, z1, cols, rows, fill = '#7dd3fc') {
  let out = '';
  const dv = (v1 - v0) / (cols * 1.45);
  const dz = (z1 - z0) / (rows * 1.45);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cv0 = v0 + c * dv * 1.45 + dv * 0.2;
      const cv1 = cv0 + dv;
      const cz0 = z0 + r * dz * 1.45 + dz * 0.2;
      const cz1 = cz0 + dz;
      out += `<polygon points="${pts([
        iso(u, cv0, cz0),
        iso(u, cv1, cz0),
        iso(u, cv1, cz1),
        iso(u, cv0, cz1),
      ])}" fill="${fill}" stroke="#1e293b" stroke-width="0.9"/>`;
    }
  }
  return out;
}

function wrapSvg(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="420" viewBox="0 0 512 420">${body}</svg>`;
}

const NEW_BUILDINGS = [
  // ================= COMÉRCIO (4 novos modelos brasileiros HD) =================
  {
    out: 'public/sprites/extra/shop_pharmacy.png',
    svg: wrapSvg(`
      ${slabBase('#e2e8f0', '#94a3b8', '#7c8b9c', 11)}
      ${box(0.16, 0.16, 0.86, 0.86, 11, 108, '#f1f5f9', '#e2e8f0', '#cbd5e1')}
      ${box(0.14, 0.14, 0.88, 0.88, 104, 126, '#0f766e', '#0d9488', '#115e59')}
      ${box(0.12, 0.22, 0.17, 0.78, 52, 60, '#14b8a6', '#0d9488', '#0f766e')}
      ${box(0.22, 0.12, 0.78, 0.17, 52, 60, '#14b8a6', '#0d9488', '#0f766e')}
      ${windowGridLeft(0.158, 0.22, 0.78, 18, 50, 3, 1, '#93c5fd')}
      ${windowGridRight(0.24, 0.78, 0.158, 18, 50, 3, 1, '#60a5fa')}
      ${windowGridLeft(0.158, 0.24, 0.76, 68, 96, 3, 1, '#bae6fd')}
      ${windowGridRight(0.24, 0.76, 0.158, 68, 96, 3, 1, '#7dd3fc')}
      <!-- Cruz verde luminosa no frontão -->
      ${box(0.42, 0.11, 0.58, 0.16, 110, 146, '#ffffff', '#e2e8f0', '#f8fafc')}
      <polygon points="${pts([iso(0.47, 0.105, 118), iso(0.53, 0.105, 118), iso(0.53, 0.105, 138), iso(0.47, 0.105, 138)])}" fill="#10b981"/>
      <polygon points="${pts([iso(0.44, 0.105, 125), iso(0.56, 0.105, 125), iso(0.56, 0.105, 131), iso(0.44, 0.105, 131)])}" fill="#10b981"/>
      ${bush(0.08, 0.22, 11, 11, '#228b22')}
      ${bush(0.08, 0.78, 11, 11, '#2e7d32')}
    `),
  },
  {
    out: 'public/sprites/extra/shop_cafe.png',
    svg: wrapSvg(`
      ${slabBase('#e7dfd3', '#b3a392', '#91806f', 11)}
      ${box(0.2, 0.22, 0.86, 0.86, 11, 102, '#e9dcc9', '#d4a373', '#bc8a5f')}
      ${gabledRoof(0.16, 0.18, 0.90, 0.90, 100, 145, '#c2410c', '#9a3412')}
      ${windowGridLeft(0.198, 0.28, 0.80, 22, 62, 3, 1, '#fde68a')}
      ${windowGridRight(0.28, 0.80, 0.218, 22, 62, 3, 1, '#fcd34d')}
      <!-- Toldo listrado aconchegante -->
      ${box(0.12, 0.24, 0.22, 0.82, 58, 66, '#dc2626', '#b91c1c', '#991b1b')}
      ${box(0.24, 0.14, 0.82, 0.23, 58, 66, '#dc2626', '#b91c1c', '#991b1b')}
      <!-- Mesinhas com guarda-sol na calçada -->
      ${box(0.07, 0.08, 0.16, 0.16, 11, 20, '#fef3c7', '#d97706', '#b45309')}
      ${(() => {
        const [x, y] = iso(0.11, 0.12, 42);
        return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 24}" stroke="#78350f" stroke-width="2.2"/>
                <ellipse cx="${x}" cy="${y}" rx="20" ry="11" fill="#f59e0b" stroke="#92400e" stroke-width="1.2"/>`;
      })()}
      ${bush(0.09, 0.84, 11, 12, '#3b7a3c')}
      ${bush(0.84, 0.09, 11, 12, '#2d6a31')}
    `),
  },
  {
    out: 'public/sprites/extra/shop_gas_station.png',
    svg: wrapSvg(`
      ${slabBase('#64748b', '#475569', '#334155', 11)}
      <!-- Pista de abastecimento asfaltada -->
      <polygon points="${pts([iso(0.94, 0.94, 11.5), iso(0.94, 0.06, 11.5), iso(0.06, 0.06, 11.5), iso(0.06, 0.94, 11.5)])}" fill="#334155"/>
      <!-- Loja de conveniência ao fundo -->
      ${box(0.56, 0.56, 0.92, 0.92, 11, 76, '#f8fafc', '#e2e8f0', '#cbd5e1')}
      ${box(0.54, 0.54, 0.93, 0.93, 72, 84, '#16a34a', '#15803d', '#166534')}
      ${windowGridLeft(0.558, 0.60, 0.88, 22, 60, 2, 1, '#7dd3fc')}
      ${windowGridRight(0.60, 0.88, 0.558, 22, 60, 2, 1, '#38bdf8')}
      <!-- Bombas de combustível -->
      ${box(0.24, 0.34, 0.34, 0.42, 12, 42, '#facc15', '#eab308', '#ca8a04')}
      ${box(0.42, 0.20, 0.52, 0.28, 12, 42, '#facc15', '#eab308', '#ca8a04')}
      <!-- Pilares da cobertura -->
      ${box(0.26, 0.54, 0.31, 0.59, 12, 92, '#e2e8f0', '#cbd5e1', '#94a3b8')}
      ${box(0.52, 0.28, 0.57, 0.33, 12, 92, '#e2e8f0', '#cbd5e1', '#94a3b8')}
      <!-- Cobertura moderna verde e amarela -->
      ${box(0.14, 0.14, 0.68, 0.68, 92, 106, '#f8fafc', '#16a34a', '#15803d')}
      ${box(0.135, 0.135, 0.685, 0.685, 96, 102, '#facc15', '#facc15', '#eab308')}
      ${bush(0.08, 0.86, 11, 13, '#2f7a38')}
      ${bush(0.86, 0.08, 11, 13, '#2f7a38')}
    `),
  },
  {
    out: 'public/sprites/extra/shop_gallery.png',
    svg: wrapSvg(`
      ${slabBase('#d8dee6', '#94a3b8', '#7a8a9c', 11)}
      ${box(0.12, 0.12, 0.88, 0.88, 11, 78, '#f1f5f9', '#e2e8f0', '#cbd5e1')}
      ${box(0.16, 0.16, 0.84, 0.84, 78, 148, '#e2e8f0', '#1e3a5f', '#0f2744')}
      ${box(0.14, 0.14, 0.86, 0.86, 146, 158, '#cbd5e1', '#94a3b8', '#64748b')}
      <!-- Vitrines térreas e brises de madeira -->
      ${windowGridLeft(0.118, 0.18, 0.82, 20, 62, 4, 1, '#fef08a')}
      ${windowGridRight(0.18, 0.82, 0.118, 20, 62, 4, 1, '#fde047')}
      ${windowGridLeft(0.158, 0.22, 0.78, 86, 136, 4, 2, '#7dd3fc')}
      ${windowGridRight(0.22, 0.78, 0.158, 86, 136, 4, 2, '#38bdf8')}
      ${box(0.38, 0.08, 0.62, 0.14, 62, 74, '#b45309', '#92400e', '#78350f')}
      ${bush(0.06, 0.45, 11, 12, '#357a38')}
      ${bush(0.45, 0.06, 11, 12, '#2d6a31')}
    `),
  },

  // ================= INDÚSTRIAS (3 novos modelos HD) =================
  {
    out: 'public/sprites/extra/ind_tech_park.png',
    svg: wrapSvg(`
      ${slabBase('#cbd5e1', '#94a3b8', '#64748b', 11)}
      ${grassLot(0.04, 11.5, '#588c48')}
      ${box(0.14, 0.16, 0.88, 0.86, 12, 92, '#f8fafc', '#e2e8f0', '#cbd5e1')}
      ${box(0.14, 0.16, 0.88, 0.86, 86, 95, '#0284c7', '#0369a1', '#075985')}
      ${windowGridLeft(0.138, 0.22, 0.80, 26, 74, 4, 2, '#38bdf8')}
      ${windowGridRight(0.22, 0.82, 0.158, 26, 74, 4, 2, '#0ea5e9')}
      <!-- Painéis solares na cobertura -->
      ${box(0.24, 0.26, 0.46, 0.76, 95, 102, '#1e3a8a', '#172554', '#1e40af')}
      ${box(0.54, 0.26, 0.76, 0.76, 95, 102, '#1e3a8a', '#172554', '#1e40af')}
      ${bush(0.08, 0.14, 12, 13, '#2f7a38')}
      ${bush(0.08, 0.88, 12, 13, '#3c8c42')}
      ${bush(0.88, 0.08, 12, 13, '#2f7a38')}
    `),
  },
  {
    out: 'public/sprites/extra/ind_silo.png',
    svg: wrapSvg(`
      ${slabBase('#cbd5e1', '#94a3b8', '#64748b', 11)}
      <polygon points="${pts([iso(0.94, 0.94, 11.5), iso(0.94, 0.06, 11.5), iso(0.06, 0.06, 11.5), iso(0.06, 0.94, 11.5)])}" fill="#94a3b8"/>
      <!-- Galpão de carga -->
      ${box(0.14, 0.14, 0.48, 0.78, 12, 66, '#d97706', '#b45309', '#92400e')}
      <!-- 3 Silos metálicos -->
      ${[
        [0.64, 0.72],
        [0.64, 0.46],
        [0.64, 0.20],
      ]
        .map(([u, v]) => {
          const [bx, by] = iso(u, v, 12);
          const [tx, ty] = iso(u, v, 142);
          return `
            <ellipse cx="${bx}" cy="${by}" rx="34" ry="17" fill="#64748b"/>
            <rect x="${bx - 34}" y="${ty}" width="68" height="${by - ty}" fill="url(#siloGrad)"/>
            <ellipse cx="${tx}" cy="${ty}" rx="34" ry="17" fill="#e2e8f0" stroke="#475569" stroke-width="1.2"/>
            <polygon points="${tx - 34},${ty} ${tx},${ty - 22} ${tx + 34},${ty}" fill="#cbd5e1" stroke="#475569" stroke-width="1"/>
          `;
        })
        .join('')}
      <defs>
        <linearGradient id="siloGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#e2e8f0"/>
          <stop offset="55%" stop-color="#cbd5e1"/>
          <stop offset="100%" stop-color="#64748b"/>
        </linearGradient>
      </defs>
      <!-- Passarela superior -->
      ${box(0.58, 0.16, 0.68, 0.78, 152, 162, '#f59e0b', '#d97706', '#b45309')}
    `),
  },
  {
    out: 'public/sprites/extra/ind_logistics.png',
    svg: wrapSvg(`
      ${slabBase('#94a3b8', '#64748b', '#475569', 11)}
      <polygon points="${pts([iso(0.95, 0.95, 11.5), iso(0.95, 0.05, 11.5), iso(0.05, 0.05, 11.5), iso(0.05, 0.95, 11.5)])}" fill="#475569"/>
      <!-- Grande armazém -->
      ${box(0.36, 0.14, 0.92, 0.88, 12, 86, '#e2e8f0', '#cbd5e1', '#94a3b8')}
      ${box(0.35, 0.13, 0.93, 0.89, 82, 92, '#2563eb', '#1d4ed8', '#1e40af')}
      <!-- Docas de carga -->
      ${windowGridLeft(0.358, 0.20, 0.82, 14, 46, 4, 1, '#1e293b')}
      <!-- Contêineres no pátio -->
      ${box(0.10, 0.52, 0.26, 0.82, 12, 42, '#ef4444', '#dc2626', '#991b1b')}
      ${box(0.10, 0.18, 0.26, 0.46, 12, 42, '#0284c7', '#0369a1', '#075985')}
      ${box(0.10, 0.52, 0.26, 0.82, 42, 70, '#f59e0b', '#d97706', '#b45309')}
    `),
  },

  // ================= INFRAESTRUTURA (2 novos modelos essenciais) =================
  {
    out: 'public/sprites/extra/infra_recycling.png',
    svg: wrapSvg(`
      ${slabBase('#cbd5e1', '#94a3b8', '#64748b', 11)}
      <polygon points="${pts([iso(0.94, 0.94, 11.5), iso(0.94, 0.06, 11.5), iso(0.06, 0.06, 11.5), iso(0.06, 0.94, 11.5)])}" fill="#64748b"/>
      <!-- Galpão ecológico -->
      ${box(0.36, 0.20, 0.90, 0.86, 12, 86, '#ecfdf5', '#d1fae5', '#a7f3d0')}
      ${box(0.34, 0.18, 0.92, 0.88, 82, 96, '#10b981', '#059669', '#047857')}
      ${windowGridLeft(0.358, 0.28, 0.78, 16, 56, 2, 1, '#1e293b')}
      <!-- 4 Caçambas de coleta seletiva (azul, amarela, verde, vermelha) -->
      ${box(0.10, 0.68, 0.24, 0.84, 12, 38, '#3b82f6', '#2563eb', '#1d4ed8')}
      ${box(0.10, 0.48, 0.24, 0.64, 12, 38, '#facc15', '#eab308', '#ca8a04')}
      ${box(0.10, 0.28, 0.24, 0.44, 12, 38, '#22c55e', '#16a34a', '#15803d')}
      ${box(0.10, 0.08, 0.24, 0.24, 12, 38, '#ef4444', '#dc2626', '#b91c1c')}
      ${bush(0.86, 0.08, 12, 13, '#2e7d32')}
    `),
  },
  {
    out: 'public/sprites/extra/infra_solar.png',
    svg: wrapSvg(`
      ${slabBase('#cbd5e1', '#94a3b8', '#64748b', 11)}
      ${grassLot(0.04, 11.5, '#68934e')}
      <!-- Subestação inversora -->
      ${box(0.72, 0.72, 0.90, 0.90, 12, 54, '#f8fafc', '#e2e8f0', '#cbd5e1')}
      ${box(0.72, 0.72, 0.90, 0.90, 50, 56, '#f59e0b', '#d97706', '#b45309')}
      <!-- Fileiras de painéis fotovoltaicos -->
      ${[0.14, 0.38, 0.62]
        .flatMap((u) =>
          [0.12, 0.44].map((v) =>
            u > 0.55 && v > 0.4
              ? ''
              : box(u, v, u + 0.18, v + 0.26, 22, 34, '#1d4ed8', '#1e3a8a', '#172554', '#60a5fa')
          )
        )
        .join('')}
      ${bush(0.08, 0.88, 12, 11, '#2f7a38')}
      ${bush(0.88, 0.08, 12, 11, '#2f7a38')}
    `),
  },

  // ================= DECORAÇÃO (5 modelos 100% exclusivos!) =================
  {
    out: 'public/sprites/extra/deco_quiosque.png',
    svg: wrapSvg(`
      ${slabBase('#e2d9cb', '#b5a898', '#968877', 11)}
      ${grassLot(0.06, 11.5, '#599447')}
      <!-- Base de pedra do coreto/quiosque -->
      ${box(0.24, 0.24, 0.76, 0.76, 12, 26, '#e7e5e4', '#d6d3d1', '#a8a29e')}
      <!-- Colunas de madeira -->
      ${box(0.27, 0.27, 0.33, 0.33, 26, 86, '#92400e', '#78350f', '#451a03')}
      ${box(0.67, 0.27, 0.73, 0.33, 26, 86, '#92400e', '#78350f', '#451a03')}
      ${box(0.27, 0.67, 0.33, 0.73, 26, 86, '#92400e', '#78350f', '#451a03')}
      ${box(0.67, 0.67, 0.73, 0.73, 26, 86, '#92400e', '#78350f', '#451a03')}
      <!-- Telhado cerâmico piramidal -->
      ${gabledRoof(0.18, 0.18, 0.82, 0.82, 84, 134, '#d9532f', '#a83c1d')}
      ${bush(0.12, 0.14, 12, 13, '#2f7a38')}
      ${bush(0.86, 0.14, 12, 13, '#3b8c42')}
      ${bush(0.14, 0.86, 12, 13, '#2f7a38')}
    `),
  },
  {
    out: 'public/sprites/extra/deco_portal_bairro.png',
    svg: wrapSvg(`
      ${slabBase('#d8dee6', '#94a3b8', '#7c8b9c', 11)}
      ${grassLot(0.08, 11.5, '#5c9649')}
      <!-- Caminho central -->
      <polygon points="${pts([iso(0.92, 0.62, 12), iso(0.92, 0.38, 12), iso(0.08, 0.38, 12), iso(0.08, 0.62, 12)])}" fill="#cbd5e1"/>
      <!-- Pilares do portal -->
      ${box(0.40, 0.14, 0.58, 0.30, 12, 122, '#f8fafc', '#e2e8f0', '#cbd5e1')}
      ${box(0.40, 0.70, 0.58, 0.86, 12, 122, '#f8fafc', '#e2e8f0', '#cbd5e1')}
      <!-- Viga superior com detalhe dourado -->
      ${box(0.38, 0.10, 0.60, 0.90, 120, 146, '#0f2744', '#1e3a5f', '#0a1c33')}
      ${box(0.37, 0.16, 0.61, 0.84, 129, 137, '#f59e0b', '#eab308', '#ca8a04')}
      ${bush(0.22, 0.20, 12, 13, '#2f7a38')}
      ${bush(0.22, 0.80, 12, 13, '#3d8f44')}
    `),
  },
  {
    out: 'public/sprites/extra/deco_iluminacao.png',
    svg: wrapSvg(`
      ${slabBase('#d8dee6', '#94a3b8', '#7c8b9c', 11)}
      <polygon points="${pts([iso(0.92, 0.92, 11.5), iso(0.92, 0.08, 11.5), iso(0.08, 0.08, 11.5), iso(0.08, 0.92, 11.5)])}" fill="#cbd5e1"/>
      <!-- Canteiro central arborizado -->
      ${box(0.34, 0.34, 0.66, 0.66, 12, 22, '#4d8a3f', '#94a3b8', '#64748b')}
      ${bush(0.50, 0.50, 22, 22, '#357a38')}
      <!-- 4 Postes ornamentais com globo luminoso -->
      ${[
        [0.18, 0.18],
        [0.82, 0.18],
        [0.18, 0.82],
        [0.82, 0.82],
      ]
        .map(([u, v]) => {
          const [bx, by] = iso(u, v, 12);
          const [tx, ty] = iso(u, v, 86);
          return `
            <line x1="${bx}" y1="${by}" x2="${tx}" y2="${ty}" stroke="#1e293b" stroke-width="4.5" stroke-linecap="round"/>
            <circle cx="${tx}" cy="${ty - 4}" r="11" fill="#fde68a" opacity="0.45"/>
            <circle cx="${tx}" cy="${ty - 4}" r="6.5" fill="#fef9c3" stroke="#d97706" stroke-width="1.2"/>
          `;
        })
        .join('')}
    `),
  },
  {
    out: 'public/sprites/extra/deco_canteiro_flores.png',
    svg: wrapSvg(`
      ${slabBase('#e2d9cb', '#b5a898', '#968877', 11)}
      ${grassLot(0.05, 11.5, '#4e8a3e')}
      ${box(0.18, 0.18, 0.82, 0.82, 12, 24, '#3d7632', '#cbd5e1', '#94a3b8')}
      <!-- Flores tropicais coloridas -->
      ${[
        [0.32, 0.32, '#f43f5e'],
        [0.50, 0.30, '#facc15'],
        [0.68, 0.32, '#ec4899'],
        [0.32, 0.50, '#fb923c'],
        [0.50, 0.50, '#a855f7'],
        [0.68, 0.50, '#f43f5e'],
        [0.32, 0.68, '#facc15'],
        [0.50, 0.68, '#ec4899'],
        [0.68, 0.68, '#fb923c'],
      ]
        .map(([u, v, c]) => {
          const [x, y] = iso(u, v, 28);
          return `<circle cx="${x}" cy="${y}" r="12" fill="#2d6a31"/>
                  <circle cx="${x - 3}" cy="${y - 4}" r="5" fill="${c}"/>
                  <circle cx="${x + 4}" cy="${y - 2}" r="4.5" fill="${c}"/>`;
        })
        .join('')}
    `),
  },
  {
    out: 'public/sprites/extra/deco_chafariz.png',
    svg: wrapSvg(`
      ${slabBase('#e2e8f0', '#94a3b8', '#7c8b9c', 11)}
      ${box(0.14, 0.14, 0.86, 0.86, 11, 26, '#38bdf8', '#cbd5e1', '#94a3b8')}
      <polygon points="${pts([iso(0.80, 0.80, 26.5), iso(0.80, 0.20, 26.5), iso(0.20, 0.20, 26.5), iso(0.20, 0.80, 26.5)])}" fill="#0ea5e9"/>
      <!-- Torre da fonte em 2 níveis -->
      ${box(0.40, 0.40, 0.60, 0.60, 26, 62, '#f1f5f9', '#e2e8f0', '#cbd5e1')}
      ${box(0.45, 0.45, 0.55, 0.55, 62, 92, '#f8fafc', '#e2e8f0', '#cbd5e1')}
      ${(() => {
        const [x, y] = iso(0.5, 0.5, 96);
        return `
          <path d="M ${x} ${y} Q ${x - 24} ${y - 30} ${x - 38} ${y + 38}" fill="none" stroke="#bae6fd" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M ${x} ${y} Q ${x + 24} ${y - 30} ${x + 38} ${y + 38}" fill="none" stroke="#bae6fd" stroke-width="3.2" stroke-linecap="round"/>
          <ellipse cx="${x}" cy="${y + 44}" rx="42" ry="20" fill="none" stroke="#e0f2fe" stroke-width="2" opacity="0.75"/>
        `;
      })()}
      ${bush(0.08, 0.50, 11, 11, '#2f7a38')}
      ${bush(0.50, 0.08, 11, 11, '#2f7a38')}
    `),
  },

  // ================= MILITAR (3 sprites faltantes de 0KB corrigidos!) =================
  {
    out: 'public/sprites/extra/military_barracks.png',
    svg: wrapSvg(`
      ${slabBase('#94a3b8', '#64748b', '#475569', 11)}
      ${box(0.14, 0.16, 0.86, 0.84, 11, 92, '#4d5d43', '#5f7153', '#3f4d36')}
      ${box(0.12, 0.14, 0.88, 0.86, 88, 100, '#36412f', '#43503b', '#2c3626')}
      ${windowGridLeft(0.138, 0.24, 0.78, 28, 74, 3, 2, '#94a3b8')}
      ${windowGridRight(0.24, 0.78, 0.158, 28, 74, 3, 2, '#64748b')}
      ${bush(0.08, 0.84, 11, 11, '#365314')}
    `),
  },
  {
    out: 'public/sprites/extra/military_wall.png',
    svg: wrapSvg(`
      ${slabBase('#94a3b8', '#64748b', '#475569', 11)}
      ${box(0.10, 0.34, 0.90, 0.66, 11, 96, '#9ca3af', '#7c8591', '#5c6470')}
      ${box(0.12, 0.34, 0.26, 0.66, 96, 114, '#cbd5e1', '#94a3b8', '#64748b')}
      ${box(0.42, 0.34, 0.58, 0.66, 96, 114, '#cbd5e1', '#94a3b8', '#64748b')}
      ${box(0.74, 0.34, 0.88, 0.66, 96, 114, '#cbd5e1', '#94a3b8', '#64748b')}
    `),
  },
  {
    out: 'public/sprites/extra/military_tower.png',
    svg: wrapSvg(`
      ${slabBase('#94a3b8', '#64748b', '#475569', 11)}
      ${box(0.28, 0.28, 0.72, 0.72, 11, 148, '#7c8591', '#6b7280', '#4b5563')}
      ${box(0.20, 0.20, 0.80, 0.80, 148, 178, '#4d5d43', '#5f7153', '#3f4d36')}
      ${windowGridLeft(0.198, 0.28, 0.72, 156, 172, 2, 1, '#bae6fd')}
      ${windowGridRight(0.28, 0.72, 0.198, 156, 172, 2, 1, '#7dd3fc')}
      ${box(0.22, 0.22, 0.78, 0.78, 178, 188, '#36412f', '#43503b', '#2c3626')}
    `),
  },
];

function measureSprite(rgba, width, height) {
  const colMaxY = new Int32Array(width).fill(-1);
  let minX = width;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] > 100) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (y > colMaxY[x]) colMaxY[x] = y;
      }
    }
  }
  let sumBotX = 0;
  let cntBot = 0;
  for (let x = minX; x <= maxX; x++) {
    if (colMaxY[x] >= maxY - 2) {
      sumBotX += x;
      cntBot++;
    }
  }
  const botX = cntBot > 0 ? sumBotX / cntBot : width / 2;
  return {
    anchorX: Number((botX / width).toFixed(4)),
    anchorY: Number((maxY / height).toFixed(4)),
    lotRatio: Number(((maxX - minX) / width).toFixed(4)),
  };
}

const newMetrics = {};

// 1. Render all 17 brand-new 512px isometric sprites
for (const item of NEW_BUILDINGS) {
  const outAbs = path.join(ROOT, item.out);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  const pngBuf = await sharp(Buffer.from(item.svg), { density: 180 })
    .trim({ threshold: 4 })
    .resize({ width: 512, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.45 })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(outAbs, pngBuf);

  const raw = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = measureSprite(raw.data, raw.info.width, raw.info.height);
  const webPath = '/' + item.out.replace(/^public\//, '').replace(/\\/g, '/');
  newMetrics[webPath] = m;
  console.log(`[NEW] ${webPath} -> ${raw.info.width}x${raw.info.height} anchor=(${m.anchorX}, ${m.anchorY})`);
}

// 2. Upscale & crisp-sharpen legacy 256px Commerce, Industry, Infra, Leisure & Military sprites to 512px
const LEGACY_UPGRADES = [
  'public/sprites/shop_bakery.png',
  'public/sprites/market_super.png',
  'public/sprites/office_tower.png',
  'public/sprites/factory_main.png',
  'public/sprites/warehouse_hub.png',
  'public/sprites/infra_power.png',
  'public/sprites/infra_water.png',
  'public/sprites/park_plaza.png',
  'public/sprites/military_base.png',
  'public/sprites/extra/park_botanical.png',
  'public/sprites/extra/park_lake.png',
  'public/sprites/extra/park_flowers.png',
  'public/sprites/extra/leisure_pool_club.png',
  'public/sprites/extra/leisure_aquapark.png',
  'public/sprites/extra/leisure_soccer.png',
  'public/sprites/extra/leisure_tennis.png',
  'public/sprites/extra/leisure_skate.png',
  'public/sprites/extra/monument_obelisk.png',
  'public/sprites/extra/monument_fountain.png',
  'public/sprites/extra/monument_clock.png',
  'public/sprites/extra/monument_amphitheater.png',
  'public/sprites/extra/infra_parking.png',
  'public/sprites/extra/infra_bus_stop.png',
  'public/sprites/extra/infra_wind.png',
  'public/sprites/extra/infra_heliport.png',
];

for (const rel of LEGACY_UPGRADES) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) continue;
  const meta = await sharp(abs).metadata();
  if ((meta.width ?? 0) >= 480) continue; // already HD
  const upgraded = await sharp(abs)
    .resize({ width: 512, kernel: sharp.kernel.lanczos3 })
    .modulate({ saturation: 1.06, brightness: 1.02 })
    .sharpen({ sigma: 0.7, m1: 0.5, m2: 1.3 })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(abs, upgraded);
  const raw = await sharp(upgraded).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = measureSprite(raw.data, raw.info.width, raw.info.height);
  const webPath = '/' + rel.replace(/^public\//, '').replace(/\\/g, '/');
  newMetrics[webPath] = m;
  console.log(`[HD-UP] ${webPath}: ${meta.width}px -> ${raw.info.width}x${raw.info.height}`);
}

// Update spriteMetrics.ts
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
console.log('Updated src/data/spriteMetrics.ts with', Object.keys(newMetrics).length, 'entries.');
