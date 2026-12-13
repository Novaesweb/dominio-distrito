import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'public', 'sprites', 'infra_sanitation.png');

// Exata projeção isométrica 2:1 (512x410), base losango 2x2 perfeitamente calibrada
// Losango base: Norte (256, 152), Leste (496, 272), Sul (256, 392), Oeste (16, 272)
// Largura = 480px, Altura do losango = 240px (exatamente 2:1 -> slope = 0.500)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="410" viewBox="0 0 512 410">
  <defs>
    <linearGradient id="concreteTop" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#cfd8df"/>
      <stop offset="100%" stop-color="#aebbc5"/>
    </linearGradient>
    <linearGradient id="waterBasin" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0ea5e9"/>
      <stop offset="55%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#0369a1"/>
    </linearGradient>
    <linearGradient id="waterClean" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2dd4bf"/>
      <stop offset="60%" stop-color="#0d9488"/>
      <stop offset="100%" stop-color="#115e59"/>
    </linearGradient>
    <linearGradient id="wallLeft" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e2e8f0"/>
      <stop offset="100%" stop-color="#cbd5e1"/>
    </linearGradient>
    <linearGradient id="wallRight" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#94a3b8"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <linearGradient id="roofTop" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f1f5f9"/>
      <stop offset="100%" stop-color="#cbd5e1"/>
    </linearGradient>
    <linearGradient id="tankRim" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#cbd5e1"/>
      <stop offset="50%" stop-color="#94a3b8"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <filter id="softShadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.28"/>
    </filter>
  </defs>

  <!-- Sombra de contato natural -->
  <polygon points="256,158 502,281 256,404 10,281" fill="#0f172a" fill-opacity="0.22"/>

  <!-- Base de terreno industrial limpa com meio-fio 2:1 exato -->
  <polygon points="256,152 496,272 256,392 16,272" fill="#88a371"/>
  <!-- Borda / mureta sul-leste e sul-oeste -->
  <polygon points="16,272 256,392 256,400 16,280" fill="#7c8794"/>
  <polygon points="256,392 496,272 496,280 256,400" fill="#5b6673"/>

  <!-- Pátio interno concretado -->
  <polygon points="256,162 478,273 256,384 34,273" fill="url(#concreteTop)" stroke="#94a3b8" stroke-width="1.5"/>

  <!-- Faixas de circulação interna -->
  <polygon points="145,217 256,273 230,286 119,230" fill="#94a3b8" fill-opacity="0.45"/>
  <polygon points="256,273 367,217 393,230 282,286" fill="#94a3b8" fill-opacity="0.45"/>

  <!-- === TANQUE DECANTADOR 1 (Oeste - Aeração Azul) === -->
  <g filter="url(#softShadow)">
    <!-- Parede cilíndrica externa -->
    <path d="M 88,266 L 88,284 A 74,37 0 0,0 236,284 L 236,266 Z" fill="url(#tankRim)"/>
    <!-- Borda superior de concreto -->
    <ellipse cx="162" cy="266" rx="74" ry="37" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
    <!-- Água tratada -->
    <ellipse cx="162" cy="267" rx="64" ry="31" fill="url(#waterBasin)"/>
    <!-- Espuma/ondulação de oxigenação -->
    <ellipse cx="162" cy="267" rx="46" ry="22" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-dasharray="6,5" stroke-opacity="0.7"/>
    <ellipse cx="162" cy="267" rx="24" ry="11" fill="none" stroke="#bae6fd" stroke-width="1.8" stroke-opacity="0.75"/>
    <!-- Passarela raspadora -->
    <polygon points="154,234 170,234 170,271 154,271" fill="#64748b"/>
    <line x1="162" y1="234" x2="162" y2="269" stroke="#e2e8f0" stroke-width="3"/>
    <circle cx="162" cy="267" r="7" fill="#475569" stroke="#cbd5e1" stroke-width="1.5"/>
  </g>

  <!-- === TANQUE DECANTADOR 2 (Sul - Filtragem Bio-Verde) === -->
  <g filter="url(#softShadow)">
    <path d="M 192,318 L 192,336 A 70,35 0 0,0 332,336 L 332,318 Z" fill="url(#tankRim)"/>
    <ellipse cx="262" cy="318" rx="70" ry="35" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
    <ellipse cx="262" cy="319" rx="60" ry="29" fill="url(#waterClean)"/>
    <ellipse cx="262" cy="319" rx="40" ry="19" fill="none" stroke="#99f6e4" stroke-width="2" stroke-dasharray="7,5" stroke-opacity="0.75"/>
    <!-- Ponte raspadora diagonal -->
    <line x1="208" y1="305" x2="316" y2="333" stroke="#475569" stroke-width="6"/>
    <line x1="208" y1="305" x2="316" y2="333" stroke="#cbd5e1" stroke-width="2.5"/>
    <circle cx="262" cy="319" r="7" fill="#334155" stroke="#e2e8f0" stroke-width="1.5"/>
  </g>

  <!-- === TANQUES RETANGULARES DE BIOFILTRO (Leste) === -->
  <g filter="url(#softShadow)">
    <polygon points="354,234 432,273 376,301 298,262" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
    <polygon points="298,262 376,301 376,314 298,275" fill="#94a3b8"/>
    <polygon points="376,301 432,273 432,286 376,314" fill="#64748b"/>
    <!-- 2 canais de água limpa -->
    <polygon points="354,242 388,259 340,283 306,266" fill="url(#waterClean)"/>
    <polygon points="392,261 422,276 374,300 344,285" fill="url(#waterBasin)"/>
  </g>

  <!-- Tubulações industriais interligando tanques à casa de controle -->
  <path d="M 218,244 L 252,227 L 284,243" fill="none" stroke="#0ea5e9" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M 218,244 L 252,227 L 284,243" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M 304,296 L 328,284" fill="none" stroke="#14b8a6" stroke-width="5.5" stroke-linecap="round"/>

  <!-- === CASA DE CONTROLE E BOMBEAMENTO (Norte) === -->
  <g filter="url(#softShadow)">
    <!-- Fachada esquerda (SW) -->
    <polygon points="184,186 256,222 256,162 184,126" fill="url(#wallLeft)" stroke="#94a3b8" stroke-width="1"/>
    <!-- Fachada direita (SE) -->
    <polygon points="256,222 332,184 332,124 256,162" fill="url(#wallRight)" stroke="#64748b" stroke-width="1"/>
    <!-- Telhado plano 2:1 -->
    <polygon points="256,90 332,128 256,166 184,130" fill="url(#roofTop)" stroke="#94a3b8" stroke-width="1.2"/>
    <!-- Faixa azul-turquesa institucional (saneamento) -->
    <polygon points="184,138 256,174 256,184 184,148" fill="#0d9488"/>
    <polygon points="256,174 332,136 332,146 256,184" fill="#0f766e"/>
    <!-- Janelas de vidro -->
    <polygon points="196,158 218,169 218,186 196,175" fill="#38bdf8" stroke="#1e293b" stroke-width="1"/>
    <polygon points="226,173 248,184 248,201 226,190" fill="#38bdf8" stroke="#1e293b" stroke-width="1"/>
    <!-- Portão técnico na fachada direita -->
    <polygon points="274,174 312,155 312,193 274,212" fill="#334155" stroke="#1e293b" stroke-width="1.2"/>
    <line x1="274" y1="186" x2="312" y2="167" stroke="#475569" stroke-width="1.5"/>
    <line x1="274" y1="198" x2="312" y2="179" stroke="#475569" stroke-width="1.5"/>
    <!-- Painéis solares no telhado -->
    <polygon points="256,104 294,123 266,137 228,118" fill="#1e3a8a" stroke="#60a5fa" stroke-width="1.2"/>
    <line x1="242" y1="111" x2="280" y2="130" stroke="#3b82f6" stroke-width="0.9"/>
    <line x1="275" y1="114" x2="247" y2="128" stroke="#3b82f6" stroke-width="0.9"/>
    <!-- Unidade HVAC no telhado -->
    <polygon points="212,124 228,132 216,138 200,130" fill="#cbd5e1" stroke="#64748b" stroke-width="1"/>
  </g>

  <!-- Arbustos verdes decorativos nas bordas do lote -->
  <circle cx="64" cy="272" r="10" fill="#4d7c0f"/>
  <circle cx="72" cy="268" r="8" fill="#65a30d"/>
  <circle cx="448" cy="272" r="10" fill="#4d7c0f"/>
  <circle cx="440" cy="268" r="8" fill="#65a30d"/>
  <circle cx="256" cy="378" r="9" fill="#65a30d"/>
</svg>`;

await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(OUT);
console.log('Generated crisp 2:1 isometric sanitation station:', OUT);
