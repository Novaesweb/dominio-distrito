import sharp from 'sharp';

const files = [
  'public/sprites/res_hd/pop1.png',
  'public/sprites/res_hd/pop2.png',
  'public/sprites/res_hd/med1.png',
  'public/sprites/res_hd/med2.png',
  'public/sprites/res_hd/high1.png',
  'public/sprites/res_hd/high2.png',
  'public/sprites/res_hd/man1.png',
  'public/sprites/res_hd/man2.png',
  'public/sprites/res_hd/aptLow.png',
  'public/sprites/res_hd/aptMid.png',
  'public/sprites/res_hd/aptGlass.png',
  'public/sprites/res_hd/aptMega.png',
  'public/sprites/res_br/c0_r0.png',
  'public/sprites/res_br/c0_r1.png',
  'public/sprites/res_br/c1_r0.png',
  'public/sprites/res_br/c2_r0.png',
  'public/sprites/res_br/c5_r2.png',
  'public/sprites/apts/a_r0_c0.png',
  'public/sprites/apts/a_r0_c1.png',
  'public/sprites/apts/a_r1_c0.png',
  'public/sprites/apts/a_r2_c0.png',
  'public/sprites/apts/b_r0_c0.png',
  'public/sprites/apts/b_r0_c1.png',
  'public/sprites/apts/b_r2_c4.png',
  'public/sprites/services/service_police.png',
  'public/sprites/services/service_fire.png',
  'public/sprites/services/service_hospital.png',
  'public/sprites/services/service_city_hall.png',
  'public/sprites/mega/mega_imperial_complex.png',
];

async function main() {
  for (const f of files) {
    const { data, info } = await sharp(f)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const w = info.width;
    const h = info.height;
    let minX = w;
    let maxX = 0;
    let botY = 0;
    let botXs = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 128) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y > botY) {
            botY = y;
            botXs = [x];
          } else if (y === botY) {
            botXs.push(x);
          }
        }
      }
    }
    const botX = botXs.reduce((a, b) => a + b, 0) / botXs.length;
    const sampleBottom = (xf) => {
      const x = Math.round(minX + (maxX - minX) * xf);
      for (let y = h - 1; y >= 0; y--) {
        if (data[(y * w + x) * 4 + 3] > 128) return { x, y };
      }
      return { x, y: botY };
    };
    const pL1 = sampleBottom(0.15);
    const pL2 = sampleBottom(0.42);
    const pR1 = sampleBottom(0.58);
    const pR2 = sampleBottom(0.85);
    const slopeL = (pL2.y - pL1.y) / Math.max(1, pL2.x - pL1.x);
    const slopeR = (pR1.y - pR2.y) / Math.max(1, pR2.x - pR1.x);
    const avgSlope = (slopeL + slopeR) / 2;
    console.log(
      f.split('/').pop().padEnd(28),
      `${w}x${h}`.padEnd(9),
      `botX%=${(botX / w).toFixed(2)}`,
      `sL=${slopeL.toFixed(3)}`,
      `sR=${slopeR.toFixed(3)}`,
      `avg=${avgSlope.toFixed(3)}`,
      `needScaleY=${(0.5 / Math.max(0.25, avgSlope)).toFixed(3)}`
    );
  }
}

main();
