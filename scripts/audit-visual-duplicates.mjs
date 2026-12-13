import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Parse all primary sprite paths used by BUILDINGS
const bTxt = fs.readFileSync(path.join(ROOT, 'src', 'data', 'buildings.ts'), 'utf8');

// Extract pairs for all categories
const groups = [
  { label: 'Casas Populares', dir: 'public/sprites/res', prefix: 'pop_', suffix: '_s1.png' },
  { label: 'Padrão Médio', dir: 'public/sprites/res', prefix: 'med_', suffix: '_s1.png' },
  { label: 'Alto Padrão', dir: 'public/sprites/res', prefix: 'high_', suffix: '_s1.png' },
  { label: 'Mansões de Luxo', dir: 'public/sprites/res', prefix: 'man_', suffix: '_s1.png' },
];

async function getThumb(filePath) {
  const { data } = await sharp(filePath)
    .resize(16, 16, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data;
}

function diffScore(a, b) {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    const aAlpha = a[i + 3];
    const bAlpha = b[i + 3];
    if (aAlpha < 20 && bAlpha < 20) continue;
    // Structure + luminance diff
    const lumA = 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2];
    const lumB = 0.3 * b[i] + 0.59 * b[i + 1] + 0.11 * b[i + 2];
    sum += Math.abs(lumA - lumB) + Math.abs(aAlpha - bAlpha) * 0.5;
    count++;
  }
  return count > 0 ? sum / count : 999;
}

function colorDiffScore(a, b) {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 20 && b[i + 3] < 20) continue;
    sum +=
      Math.abs(a[i] - b[i]) +
      Math.abs(a[i + 1] - b[i + 1]) +
      Math.abs(a[i + 2] - b[i + 2]) +
      Math.abs(a[i + 3] - b[i + 3]);
    count++;
  }
  return count > 0 ? sum / (count * 4) : 999;
}

for (const grp of groups) {
  const fullDir = path.join(ROOT, grp.dir);
  const files = fs
    .readdirSync(fullDir)
    .filter((f) => f.startsWith(grp.prefix) && f.endsWith(grp.suffix))
    .sort();

  const thumbs = [];
  for (const f of files) {
    const fp = path.join(fullDir, f);
    const meta = await sharp(fp).metadata();
    thumbs.push({ f, buf: await getThumb(fp), w: meta.width, h: meta.height });
  }

  console.log(`\n=== ${grp.label} (${files.length} models) ===`);
  for (let i = 0; i < thumbs.length; i++) {
    for (let j = i + 1; j < thumbs.length; j++) {
      const lumD = diffScore(thumbs[i].buf, thumbs[j].buf);
      const colD = colorDiffScore(thumbs[i].buf, thumbs[j].buf);
      if (lumD < 24 || colD < 24) {
        console.log(
          `  [SIMILAR/DUPLICATE] ${thumbs[i].f} <-> ${thumbs[j].f} | lumDiff=${lumD.toFixed(1)}, colDiff=${colD.toFixed(1)}`
        );
      }
    }
  }
}

// Also check ALL primary spritePaths across ALL buildings in buildings.ts
const primaryMatches = [...bTxt.matchAll(/spritePath:\s*'([^']+)'/g)].map((m) => m[1]);
const counts = new Map();
for (const p of primaryMatches) counts.set(p, (counts.get(p) ?? 0) + 1);
console.log('\n=== DUPLICATE EXPLICIT spritePath IN buildings.ts ===');
for (const [p, c] of counts.entries()) {
  if (c > 1) console.log(`  ${p} used ${c} times`);
}
