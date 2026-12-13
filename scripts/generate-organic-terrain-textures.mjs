import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const outputDirectory = new URL('../public/sprites/textures/', import.meta.url);
await mkdir(outputDirectory, { recursive: true });

function hash(x, y, seed) {
  let n = Math.imul(x + seed, 374761393) ^ Math.imul(y + seed, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function fade(t) { return t * t * (3 - 2 * t); }
function mix(a, b, t) { return a + (b - a) * t; }
function periodicNoise(x, y, frequency, seed) {
  const gx = x * frequency;
  const gy = y * frequency;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const wrap = (n) => ((n % frequency) + frequency) % frequency;
  const u = fade(gx - ix);
  const v = fade(gy - iy);
  return mix(
    mix(hash(wrap(ix), wrap(iy), seed), hash(wrap(ix + 1), wrap(iy), seed), u),
    mix(hash(wrap(ix), wrap(iy + 1), seed), hash(wrap(ix + 1), wrap(iy + 1), seed), u),
    v
  );
}
async function writeTexture(fileName, size, sample) {
  const data = Buffer.alloc(size * size * 3);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const rgb = sample(px / size, py / size, px, py);
      const i = (py * size + px) * 3;
      rgb.forEach((n, channel) => data[i + channel] = Math.round(Math.max(0, Math.min(255, n))));
    }
  }
  await sharp(data, { raw: { width: size, height: size, channels: 3 } })
    .png({ compressionLevel: 9, palette: true, colours: 256, dither: 0.65 })
    .toFile(new URL(fileName, outputDirectory).pathname.replace(/^\/(\w:)/, '$1'));
}

await writeTexture('ground_organic.png', 1024, (x, y, px, py) => {
  const broad = periodicNoise(x, y, 5, 3);
  const meadow = periodicNoise(x, y, 17, 28);
  const patches = periodicNoise(x, y, 42, 82);
  const blades = periodicNoise(x, y, 180, 21);
  const grain = hash(px, py, 88);
  const variation = (broad - 0.5) * 30 + (meadow - 0.5) * 33 + (patches - 0.5) * 16;
  const speckle = (blades - 0.5) * 19 + (grain - 0.5) * 14;
  const dry = Math.max(0, broad * 0.40 + meadow * 0.35 + patches * 0.25 - 0.53) * 2.5;
  return [
    100 + variation + speckle + dry * 28,
    145 + variation * 0.68 + speckle * 0.8 - dry * 6,
    49 + variation * 0.39 + speckle * 0.5 - dry * 5,
  ];
});

await writeTexture('sand_organic.png', 512, (x, y, px, py) => {
  const detail = (periodicNoise(x, y, 11, 7) - 0.5) * 22 + (periodicNoise(x, y, 85, 93) - 0.5) * 21;
  const grain = (hash(px, py, 11) - 0.5) * 21;
  return [237 + detail + grain, 222 + detail * 1.1 + grain, 183 + detail + grain];
});

await writeTexture('water_organic.png', 512, (x, y, px, py) => {
  const n = periodicNoise(x, y, 10, 62);
  const ripples = periodicNoise(x, y, 26, 37);
  const bend = periodicNoise(x, y, 6, 71);
  const shortWave = 0.5 + 0.5 * Math.sin(2 * Math.PI * (y * 23 + x * 9 + bend * 1.2));
  const surface = 225 + (n - 0.5) * 24 + (ripples - 0.5) * 12 + shortWave ** 8 * 24;
  const highlight = hash(px, py, 12) > 0.99 ? 5 : 0;
  return [surface + highlight, surface + highlight, surface + 3 + highlight];
});
