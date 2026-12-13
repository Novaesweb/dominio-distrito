import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MODS_DIR = 'C:\\Users\\camil\\Documents\\Dominio-dos-Distritos\\mods';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const MODELS = [
  { id: 'mod_brownstone', file: 'brownstone-townhouse.glb', yawDeg: 45 },
  { id: 'mod_german_house', file: 'german-single-family-house.glb', yawDeg: 45 },
  { id: 'mod_modern_house', file: 'modern-house.glb', yawDeg: 45 },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.glb': 'model/gltf-binary',
};

const htmlPage = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <script type="importmap">
    {
      "imports": {
        "three": "/three/build/three.module.js",
        "three/addons/": "/three/examples/jsm/"
      }
    }
  </script>
</head>
<body style="margin:0;background:#111;color:#fff">
  <script type="module">
    import * as THREE from 'three';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

    const MODELS = ${JSON.stringify(MODELS)};
    const SIZE = 768;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(SIZE, SIZE);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.56;

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2d4a29, 0.72);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff3e0, 2.35);
    sun.position.set(-5.5, 9.5, 5.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0005;
    sun.shadow.camera.left = -2;
    sun.shadow.camera.right = 2;
    sun.shadow.camera.top = 2;
    sun.shadow.camera.bottom = -2;
    scene.add(sun);

    // Exact 2:1 orthographic isometric projection: elevation 30° (sin(30°) = 0.5)
    const elev = Math.PI / 6;
    const dist = 12;
    const ext = 1.08;
    const cam = new THREE.OrthographicCamera(-ext, ext, ext, -ext, 0.1, 100);
    cam.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist);
    cam.lookAt(0, 0.28, 0);

    // Base de lote quadrada exata rotacionada 45° (losango 2:1 perfeito!) com calçada e grama
    const padGroup = new THREE.Group();
    padGroup.rotation.y = Math.PI / 4;
    const concrete = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.06, 1.18),
      new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.9 })
    );
    concrete.position.y = -0.03;
    concrete.receiveShadow = true;
    padGroup.add(concrete);
    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.065, 1.06),
      new THREE.MeshStandardMaterial({ color: 0x487036, roughness: 0.94 })
    );
    lawn.position.y = -0.025;
    lawn.receiveShadow = true;
    padGroup.add(lawn);
    scene.add(padGroup);

    const loader = new GLTFLoader();
    const results = {};

    try {
      for (const m of MODELS) {
        const gltf = await loader.loadAsync('/mod/' + encodeURIComponent(m.file));
        const holder = new THREE.Group();
        const obj = gltf.scene;
        obj.traverse((c) => {
          if (c.isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxXZ = Math.max(size.x, size.z, 0.001);
        const sc = 0.88 / maxXZ;
        obj.scale.setScalar(sc);
        obj.position.set(-center.x * sc, -box.min.y * sc + 0.006, -center.z * sc);
        holder.add(obj);
        holder.rotation.y = (m.yawDeg * Math.PI) / 180;
        scene.add(holder);

        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(scene, cam);
        results[m.id] = renderer.domElement.toDataURL('image/png');
        scene.remove(holder);
      }

      await fetch('/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(results),
      });
    } catch (err) {
      await fetch('/error', { method: 'POST', body: String(err?.stack || err) });
    }
  </script>
</body>
</html>`;

let doneResolve;
let doneReject;
const finished = new Promise((res, rej) => {
  doneResolve = res;
  doneReject = rej;
});

let bakedData = null;

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/error') {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      res.writeHead(200);
      res.end('ok');
      doneReject(new Error(b));
    });
    return;
  }
  if (req.method === 'POST' && req.url === '/save') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      bakedData = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      res.writeHead(200);
      res.end('ok');
      doneResolve();
    });
    return;
  }
  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    res.end(htmlPage);
    return;
  }
  if (req.url?.startsWith('/mod/')) {
    const fname = decodeURIComponent(req.url.slice(5));
    const full = path.join(MODS_DIR, fname);
    if (fs.existsSync(full)) {
      res.writeHead(200, { 'Content-Type': MIME['.glb'] });
      fs.createReadStream(full).pipe(res);
      return;
    }
  }
  if (req.url?.startsWith('/three/')) {
    const rel = req.url.slice(7);
    const full = path.join(ROOT, 'node_modules', 'three', rel);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
      return;
    }
  }
  res.writeHead(404);
  res.end('not found');
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-modhouses-'));
const chrome = spawn(
  CHROME_PATH,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu-sandbox',
    '--use-gl=angle',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--window-size=800,800',
    `--user-data-dir=${tmpProfile}`,
    `http://127.0.0.1:${port}/`,
  ],
  { stdio: 'ignore' }
);

const timeout = setTimeout(() => doneReject(new Error('Mod house bake timed out')), 60_000);
try {
  await finished;
} finally {
  clearTimeout(timeout);
  chrome.kill();
  server.close();
  setTimeout(() => {
    try {
      fs.rmSync(tmpProfile, { recursive: true, force: true });
    } catch {}
  }, 500);
}

const outDir = path.join(ROOT, 'public', 'sprites', 'res');
fs.mkdirSync(outDir, { recursive: true });
const newMetrics = {};

for (const m of MODELS) {
  const b64 = bakedData[m.id].replace(/^data:image\/png;base64,/, '');
  const pngBuf = await sharp(Buffer.from(b64, 'base64'))
    .trim({ threshold: 4 })
    .resize({ width: 512, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.45 })
    .png({ compressionLevel: 9 })
    .toBuffer();

  const outAbs = path.join(outDir, `${m.id}.png`);
  fs.writeFileSync(outAbs, pngBuf);

  const raw = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = raw.info;
  const colMaxY = new Int32Array(width).fill(-1);
  let minX = width, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (raw.data[(y * width + x) * 4 + 3] > 100) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (y > colMaxY[x]) colMaxY[x] = y;
      }
    }
  }
  let sumBotX = 0, cntBot = 0;
  for (let x = minX; x <= maxX; x++) {
    if (colMaxY[x] >= maxY - 2) { sumBotX += x; cntBot++; }
  }
  const botX = cntBot > 0 ? sumBotX / cntBot : width / 2;
  const metric = {
    anchorX: Number((botX / width).toFixed(4)),
    anchorY: Number((maxY / height).toFixed(4)),
    lotRatio: Number(((maxX - minX) / width).toFixed(4)),
  };
  newMetrics[`/sprites/res/${m.id}.png`] = metric;
  console.log(`[MOD-OK] ${m.id}: ${width}x${height} anchor=(${metric.anchorX}, ${metric.anchorY}) lotRatio=${metric.lotRatio}`);
}

const metricsPath = path.join(ROOT, 'src', 'data', 'spriteMetrics.ts');
const metricsTxt = fs.readFileSync(metricsPath, 'utf8');
const jsonStart = metricsTxt.indexOf('{', metricsTxt.indexOf('SPRITE_METRICS'));
const jsonEnd = metricsTxt.lastIndexOf('}');
const parsed = JSON.parse(metricsTxt.slice(jsonStart, jsonEnd + 1));
Object.assign(parsed, newMetrics);
fs.writeFileSync(
  metricsPath,
  metricsTxt.slice(0, jsonStart) + JSON.stringify(parsed, null, 2) + metricsTxt.slice(jsonEnd + 1),
  'utf8'
);
console.log('Updated src/data/spriteMetrics.ts with 3 mod house entries.');
