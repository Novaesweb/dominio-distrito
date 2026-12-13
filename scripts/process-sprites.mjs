import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ARTIFACT_DIR = 'C:/Users/camil/.gemini/antigravity/brain/eae83368-c610-4255-9943-776df9341e38';
const OUTPUT_DIR = 'C:/Users/camil/.gemini/antigravity/scratch/dominio-dos-distritos/public/sprites';

fs.mkdirSync(OUTPUT_DIR, { recursive: true });

const GENERATED_MAP = {
  house_small: 'house_small_1796566349153.jpg',
  house_medium: 'house_medium_1796566360560.jpg',
  apt_high: 'apt_high_1796566383371.jpg',
  shop_bakery: 'shop_bakery_1796566360770.jpg',
  market_super: 'market_super_1796566377607.jpg',
  office_tower: 'office_tower_1796566387475.jpg',
  factory_main: 'factory_main_1796566396227.jpg',
  warehouse_hub: 'warehouse_hub_1796566405683.jpg',
  service_hospital: 'service_hospital_1796566352491.jpg',
  service_school: 'service_school_1796566361639.jpg',
  service_police: 'service_police_1796566372440.jpg',
  service_fire: 'service_fire_1796566382070.jpg',
  infra_power: 'infra_power_1796566391519.jpg',
  infra_water: 'infra_water_1796566401804.jpg',
};

/**
 * Remove pure white exterior background via BFS flood-fill from image borders,
 * preserving internal white walls/details, with 1px edge feathering.
 */
async function processGeneratedImage(name, filename) {
  const srcPath = path.join(ARTIFACT_DIR, filename);
  const outPath = path.join(OUTPUT_DIR, `${name}.png`);

  // Work at 512px max dimension for fast, accurate flood fill, then resize cleanly to 256px width
  const { data, info } = await sharp(srcPath)
    .resize(512, 512, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  const visited = new Uint8Array(width * height);
  const isBg = new Uint8Array(width * height);

  const isNearWhite = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r >= 232 && g >= 232 && b >= 232 && maxC - minC <= 18;
  };

  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const trySeed = (x, y) => {
    const idx = y * width + x;
    if (!visited[idx] && isNearWhite(idx)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) trySeed(x - 1, y);
    if (x < width - 1) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y < height - 1) trySeed(x, y + 1);
  }

  // Apply alpha=0 to background and soften 1px white fringe on immediate neighbors
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o = idx * 4;
      if (isBg[idx]) {
        data[o + 3] = 0;
      } else {
        // Check if adjacent to background for anti-halo feathering
        let adjBg = false;
        if (x > 0 && isBg[idx - 1]) adjBg = true;
        else if (x < width - 1 && isBg[idx + 1]) adjBg = true;
        else if (y > 0 && isBg[idx - width]) adjBg = true;
        else if (y < height - 1 && isBg[idx + width]) adjBg = true;

        if (adjBg) {
          const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
          if (lum > 215) {
            data[o + 3] = Math.max(0, Math.round((245 - lum) * 6));
          }
        }
      }
    }
  }

  // Trim bounding box manually
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const cropW = Math.max(1, maxX - minX + 1);
  const cropH = Math.max(1, maxY - minY + 1);

  await sharp(data, { raw: { width, height, channels: 4 } })
    .extract({ left: minX, top: minY, width: cropW, height: cropH })
    .resize({ width: 256, withoutEnlargement: false })
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  console.log(`[OK] Processed AI sprite -> ${name}.png (${cropW}x${cropH} trimmed)`);
}

// High-detail isometric vector fallback sprites for the 5 assets that hit image-gen quota
const FALLBACK_SVGS = {
  house_townhouse: `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <defs>
      <linearGradient id="roofL" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#d97742"/><stop offset="100%" stop-color="#a84824"/></linearGradient>
      <linearGradient id="roofR" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#b5512a"/><stop offset="100%" stop-color="#7c3116"/></linearGradient>
      <linearGradient id="wallL" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f3e8d2"/><stop offset="100%" stop-color="#dfd0b2"/></linearGradient>
      <linearGradient id="wallR" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d7c4a3"/><stop offset="100%" stop-color="#bfa884"/></linearGradient>
    </defs>
    <!-- Isometric Base Lot -->
    <polygon points="128,128 240,184 128,240 16,184" fill="#d6d0c4" stroke="#8a8174" stroke-width="2"/>
    <polygon points="128,132 232,184 128,234 24,184" fill="#6f9c4e"/>
    <!-- Paved driveway -->
    <polygon points="72,202 108,220 132,208 96,190" fill="#b9b2a6"/>
    <!-- House shadow -->
    <polygon points="128,144 218,189 194,202 104,157" fill="#000" opacity="0.18"/>
    <!-- Left Wall (2 stories) -->
    <polygon points="56,110 128,146 128,214 56,178" fill="url(#wallL)" stroke="#705d47" stroke-width="1.5"/>
    <!-- Right Wall -->
    <polygon points="128,146 198,111 198,179 128,214" fill="url(#wallR)" stroke="#705d47" stroke-width="1.5"/>
    <!-- Floor trim -->
    <polyline points="56,144 128,180 198,145" fill="none" stroke="#c8b594" stroke-width="3"/>
    <!-- Garage & Door -->
    <polygon points="70,158 96,171 96,198 70,185" fill="#6e543f" stroke="#453224" stroke-width="1.5"/>
    <polygon points="106,178 120,185 120,210 106,203" fill="#8b5a36" stroke="#4a2e1a" stroke-width="1.5"/>
    <!-- Upper Balcony -->
    <polygon points="64,132 106,153 114,149 72,128" fill="#8d8273"/>
    <polyline points="64,122 106,143 106,153 64,132 64,122" fill="none" stroke="#36393f" stroke-width="2"/>
    <!-- Windows Left -->
    <polygon points="74,116 98,128 98,144 74,132" fill="#466885" stroke="#ffffff" stroke-width="1.5"/>
    <polygon points="108,133 122,140 122,156 108,149" fill="#466885" stroke="#ffffff" stroke-width="1.5"/>
    <!-- Windows Right -->
    <polygon points="142,150 162,140 162,156 142,166" fill="#3a556e" stroke="#e8dfd0" stroke-width="1.5"/>
    <polygon points="172,135 188,127 188,143 172,151" fill="#3a556e" stroke="#e8dfd0" stroke-width="1.5"/>
    <polygon points="142,182 162,172 162,188 142,198" fill="#3a556e" stroke="#e8dfd0" stroke-width="1.5"/>
    <!-- Terracotta Gable Roof -->
    <polygon points="48,108 128,148 164,84 88,52" fill="url(#roofL)" stroke="#692a12" stroke-width="1.5"/>
    <polygon points="128,148 206,109 164,84" fill="url(#roofR)" stroke="#692a12" stroke-width="1.5"/>
    <!-- Roof tile ridges -->
    <line x1="66" y1="98" x2="104" y2="59" stroke="#8f3819" stroke-width="1.5" opacity="0.6"/>
    <line x1="86" y1="108" x2="124" y2="67" stroke="#8f3819" stroke-width="1.5" opacity="0.6"/>
    <line x1="106" y1="118" x2="144" y2="75" stroke="#8f3819" stroke-width="1.5" opacity="0.6"/>
    <line x1="126" y1="128" x2="160" y2="85" stroke="#8f3819" stroke-width="1.5" opacity="0.6"/>
    <!-- Shrubs -->
    <circle cx="48" cy="180" r="10" fill="#4f7c38"/><circle cx="56" cy="184" r="8" fill="#639647"/>
    <circle cx="206" cy="176" r="10" fill="#466f31"/><circle cx="198" cy="182" r="8" fill="#5c8e40"/>
  </svg>`,

  apt_mid: `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <defs>
      <linearGradient id="brickL" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d49370"/><stop offset="100%" stop-color="#b26f4e"/></linearGradient>
      <linearGradient id="brickR" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#b57454"/><stop offset="100%" stop-color="#8b5237"/></linearGradient>
    </defs>
    <!-- Base -->
    <polygon points="128,128 242,185 128,242 14,185" fill="#c9c3b8" stroke="#7d766b" stroke-width="2"/>
    <polygon points="128,134 232,185 128,236 24,185" fill="#aeb0aa"/>
    <!-- Left facade (4 stories) -->
    <polygon points="48,68 128,108 128,220 48,180" fill="url(#brickL)" stroke="#613926" stroke-width="1.5"/>
    <!-- Right facade -->
    <polygon points="128,108 208,68 208,180 128,220" fill="url(#brickR)" stroke="#613926" stroke-width="1.5"/>
    <!-- Cream plaster bands -->
    <polygon points="48,96 128,136 208,96 208,102 128,142 48,102" fill="#f0e5d1"/>
    <polygon points="48,124 128,164 208,124 208,130 128,170 48,130" fill="#f0e5d1"/>
    <polygon points="48,152 128,192 208,152 208,158 128,198 48,158" fill="#f0e5d1"/>
    <!-- Flat roof with parapet & HVAC -->
    <polygon points="128,28 208,68 128,108 48,68" fill="#a29f97" stroke="#615d55" stroke-width="2"/>
    <polygon points="128,36 196,68 128,100 60,68" fill="#82807a"/>
    <polygon points="116,54 146,69 146,82 116,67" fill="#c4c2bc" stroke="#5f5d57"/>
    <polygon points="146,69 162,61 162,74 146,82" fill="#9c9a94" stroke="#5f5d57"/>
    <polygon points="132,46 162,61 146,69 116,54" fill="#dcdad4" stroke="#5f5d57"/>
    <!-- Windows grid Left -->
    ${[0, 1, 2].map((r) => [0, 1, 2].map((c) => {
      const x = 58 + c * 22;
      const y = 80 + r * 28 + c * 11;
      return `<polygon points="${x},${y} ${x + 14},${y + 7} ${x + 14},${y + 21} ${x},${y + 14}" fill="#486d8a" stroke="#f5ebd8" stroke-width="1.3"/>`;
    }).join('')).join('')}
    <!-- Windows grid Right -->
    ${[0, 1, 2].map((r) => [0, 1, 2].map((c) => {
      const x = 138 + c * 22;
      const y = 113 + r * 28 - c * 11;
      return `<polygon points="${x},${y} ${x + 14},${y - 7} ${x + 14},${y + 7} ${x},${y + 14}" fill="#355169" stroke="#e2d6c0" stroke-width="1.3"/>`;
    }).join('')).join('')}
    <!-- Entrance Canopy -->
    <polygon points="94,186 122,200 122,216 94,202" fill="#2d3c47"/>
    <polygon points="88,182 124,200 132,196 96,178" fill="#52606d"/>
  </svg>`,

  park_plaza: `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <!-- Diamond Lot -->
    <polygon points="128,112 244,170 128,228 12,170" fill="#cfc9be" stroke="#857e73" stroke-width="2"/>
    <polygon points="128,117 235,170 128,223 21,170" fill="#6ca349"/>
    <!-- Stone Diagonal Paths -->
    <polygon points="68,146 188,206 176,212 56,152" fill="#d8d1c5"/>
    <polygon points="188,146 68,206 80,212 200,152" fill="#d8d1c5"/>
    <!-- Central Plaza Circle & Fountain -->
    <ellipse cx="128" cy="170" rx="34" ry="18" fill="#e5dfd5" stroke="#a39b8e" stroke-width="1.5"/>
    <ellipse cx="128" cy="168" rx="22" ry="12" fill="#54a8d9" stroke="#c8c2b7" stroke-width="3"/>
    <ellipse cx="128" cy="166" rx="10" ry="5" fill="#92d3f5"/>
    <path d="M128,166 Q124,148 118,158 M128,166 Q132,148 138,158" stroke="#e0f4ff" stroke-width="2" fill="none"/>
    <!-- Flower Beds -->
    <ellipse cx="76" cy="170" rx="12" ry="6" fill="#4f8233"/><circle cx="72" cy="169" r="3" fill="#f472b6"/><circle cx="79" cy="171" r="3" fill="#fbbf24"/>
    <ellipse cx="180" cy="170" rx="12" ry="6" fill="#4f8233"/><circle cx="176" cy="169" r="3" fill="#fb7185"/><circle cx="184" cy="170" r="3" fill="#facc15"/>
    <!-- Trees -->
    <ellipse cx="128" cy="134" rx="16" ry="9" fill="#000" opacity="0.16"/>
    <rect x="125" y="114" width="6" height="20" fill="#6b4b32"/>
    <circle cx="128" cy="100" r="20" fill="#3f7a32"/><circle cx="120" cy="96" r="15" fill="#549642"/><circle cx="136" cy="102" r="14" fill="#468437"/>

    <ellipse cx="62" cy="164" rx="14" ry="8" fill="#000" opacity="0.16"/>
    <rect x="59" y="146" width="5" height="18" fill="#6b4b32"/>
    <circle cx="62" cy="134" r="17" fill="#3a722d"/><circle cx="56" cy="130" r="12" fill="#50913e"/>

    <ellipse cx="194" cy="164" rx="14" ry="8" fill="#000" opacity="0.16"/>
    <rect x="191" y="146" width="5" height="18" fill="#6b4b32"/>
    <circle cx="194" cy="134" r="17" fill="#3d7630"/><circle cx="188" cy="130" r="12" fill="#569943"/>
  </svg>`,

  tree_cluster: `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <!-- Ground soft shadow -->
    <ellipse cx="128" cy="194" rx="68" ry="30" fill="#23401c" opacity="0.22"/>
    <!-- Back Tree -->
    <rect x="123" y="128" width="10" height="44" rx="2" fill="#6b4a30"/>
    <circle cx="128" cy="104" r="34" fill="#2f6627"/>
    <circle cx="114" cy="96" r="24" fill="#458737"/>
    <circle cx="142" cy="106" r="22" fill="#37732d"/>
    <circle cx="124" cy="84" r="18" fill="#58a146"/>
    <!-- Left Tree -->
    <rect x="76" y="152" width="9" height="36" rx="2" fill="#5e4028"/>
    <circle cx="80" cy="134" r="28" fill="#356e2b"/>
    <circle cx="69" cy="128" r="20" fill="#4d913c"/>
    <circle cx="92" cy="136" r="18" fill="#3f7d32"/>
    <!-- Right Tree -->
    <rect x="166" y="154" width="9" height="36" rx="2" fill="#5e4028"/>
    <circle cx="170" cy="136" r="27" fill="#2b5f24"/>
    <circle cx="160" cy="129" r="19" fill="#438535"/>
    <circle cx="182" cy="138" r="17" fill="#336e29"/>
    <!-- Bush -->
    <circle cx="126" cy="186" r="15" fill="#4b8c3b"/>
    <circle cx="114" cy="190" r="12" fill="#5ca149"/>
    <circle cx="140" cy="190" r="12" fill="#3e7830"/>
  </svg>`,

  military_base: `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <!-- Base Compound -->
    <polygon points="128,116 244,174 128,232 12,174" fill="#8b8e84" stroke="#4d5248" stroke-width="2"/>
    <polygon points="128,122 234,174 128,226 22,174" fill="#6f7369"/>
    <!-- Perimeter Concrete Walls -->
    <polygon points="22,162 128,215 128,226 22,173" fill="#9ea398" stroke="#4b5046" stroke-width="1.5"/>
    <polygon points="128,215 234,162 234,173 128,226" fill="#7c8276" stroke="#4b5046" stroke-width="1.5"/>
    <!-- Armored Gate -->
    <polygon points="62,182 88,195 88,206 62,193" fill="#3b4038" stroke="#d9a036" stroke-width="1.5"/>
    <!-- Main Olive Command HQ -->
    <polygon points="74,104 142,138 142,186 74,152" fill="#6c755d" stroke="#3c4233" stroke-width="1.5"/>
    <polygon points="142,138 198,110 198,158 142,186" fill="#535c47" stroke="#3c4233" stroke-width="1.5"/>
    <polygon points="130,76 198,110 142,138 74,104" fill="#848f74" stroke="#3c4233" stroke-width="1.5"/>
    <!-- Slit armored windows -->
    <polygon points="84,120 132,144 132,152 84,128" fill="#273238"/>
    <polygon points="150,144 188,125 188,133 150,152" fill="#1e272c"/>
    <!-- Radar Dish on Roof -->
    <line x1="140" y1="106" x2="140" y2="78" stroke="#3a3f36" stroke-width="4"/>
    <ellipse cx="144" cy="72" rx="16" ry="11" transform="rotate(-20 144 72)" fill="#cfd4cc" stroke="#53594f" stroke-width="2"/>
    <line x1="144" y1="72" x2="156" y2="64" stroke="#3a3f36" stroke-width="2"/>
    <!-- Watchtower -->
    <polygon points="44,122 60,130 60,168 44,160" fill="#8a9082" stroke="#454a40"/>
    <polygon points="60,130 74,123 74,161 60,168" fill="#697062" stroke="#454a40"/>
    <polygon points="58,115 74,123 60,130 44,122" fill="#9ea695" stroke="#454a40"/>
    <polygon points="46,125 58,131 58,138 46,132" fill="#263238"/>
  </svg>`,
};

async function main() {
  for (const [name, filename] of Object.entries(GENERATED_MAP)) {
    await processGeneratedImage(name, filename);
  }

  for (const [name, svg] of Object.entries(FALLBACK_SVGS)) {
    const outPath = path.join(OUTPUT_DIR, `${name}.png`);
    await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(outPath);
    console.log(`[OK] Rendered provisional vector sprite -> ${name}.png`);
  }

  console.log('All 19 sprites ready in public/sprites!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
