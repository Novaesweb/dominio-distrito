import { MAP_SIZE, getDistrictIdForCoord } from '../data/districts';
import type { MapPresetId, PlacedBuilding, TerrainType, TileData } from '../types/game';

/**
 * Gerador pseudo-aleatório determinístico (Mulberry32) para mapas consistentes.
 */
function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ruído suave 2D multi-oitava (sem padrão xadrez repetitivo) para manchas naturais de grama e relevo.
 */
export function organicNoise(x: number, y: number): number {
  const n1 = Math.sin(x * 0.24 + 1.3) * Math.cos(y * 0.21 + 0.7);
  const n2 = Math.sin((x + y) * 0.17 - 0.5) * 0.6;
  const n3 = Math.cos((x - y) * 0.31 + 2.1) * 0.35;
  const n4 = Math.sin(x * 0.63) * Math.sin(y * 0.57) * 0.2;
  const raw = (n1 + n2 + n3 + n4) / 2.15; // ~ -1..1
  return Math.max(0, Math.min(1, (raw + 1) * 0.5));
}

function getTropicalTerrain(nx: number, ny: number, noise: number): TerrainType {
  const dx = (nx - 0.49) / 0.45;
  const dy = (ny - 0.49) / 0.43;
  const angle = Math.atan2(dy, dx);
  const shoreline =
    Math.hypot(dx, dy) -
    0.078 * Math.cos(3 * angle + 0.65) -
    0.044 * Math.sin(5 * angle - 0.4) -
    0.022 * Math.cos(7 * angle + 1.1) +
    (noise - 0.5) * 0.06;

  // Duas baías naturais abertas ao oceano + pequenas enseadas orgânicas
  const bay = 1 - Math.hypot((nx - 0.83) / 0.155, (ny - 0.82) / 0.19);
  const inlet = 1 - Math.hypot((nx - 0.34) / 0.072, (ny - 0.09) / 0.148);
  const coast = Math.max(shoreline - 0.98, bay * 0.55, inlet * 0.5);
  if (coast > 0) return 'water';

  // Rio sinuoso natural nascendo nas encostas oeste/noroeste e desaguando na enseada norte (fora do miolo central!)
  if (ny >= 0.08 && ny <= 0.34 && nx >= 0.14 && nx <= 0.42) {
    const riverX = 0.24 + (0.34 - ny) * 0.36 + Math.sin(ny * 26) * 0.026;
    const distR = Math.abs(nx - riverX);
    if (distR <= 0.013) return 'water';
    if (distR <= 0.032) return 'fertile';
  }

  // Lago cristalino natural no setor nordeste (longe do centro construtível, 100% editável pelo jogador)
  const lakeDist =
    Math.hypot((nx - 0.72) / 0.044, (ny - 0.31) / 0.036) + (noise - 0.5) * 0.22;
  if (lakeDist < 0.78) return 'water';
  if (lakeDist < 1.35) return 'fertile';

  // Pequeno córrego / lagoa serena no sudoeste
  const pondDist =
    Math.hypot((nx - 0.26) / 0.034, (ny - 0.72) / 0.028) + (noise - 0.5) * 0.2;
  if (pondDist < 0.72) return 'water';
  if (pondDist < 1.25) return 'fertile';

  // A margem oeste é verde e rochosa; a faixa de areia dourada envolve organicamente as praias e baías
  const rockyCoast = nx < 0.28 && ny > 0.26 && ny < 0.68;
  if (!rockyCoast && coast > -0.062) return 'sand';
  if (coast > -0.18 || (noise > 0.66 && coast < -0.22)) return 'fertile';
  return 'grass';
}

// Geometria da ilha monumental usada apenas na geração de mapas novos de 240×240 ou maiores.
// Uma costa radial contínua preserva grandes planícies e permite traçar um anel viário fechado.
const ISLAND_CENTER_X = 0.50;
const ISLAND_CENTER_Y = 0.49;
const ISLAND_RADIUS_X = 0.435;
const ISLAND_RADIUS_Y = 0.425;

function monumentalIslandRadius(angle: number): number {
  const bay = (center: number, width: number) => {
    const distance = Math.atan2(Math.sin(angle - center), Math.cos(angle - center));
    return Math.exp(-((distance / width) ** 2));
  };
  return 1
    + 0.055 * Math.cos(angle * 3 + 0.6)
    + 0.035 * Math.sin(angle * 5 - 0.4)
    + 0.021 * Math.cos(angle * 7 + 1.3)
    - 0.13 * bay(0.72, 0.32)
    - 0.10 * bay(-2.19, 0.28);
}

function monumentalIslandPoint(angle: number, inset: number, mapSize: number): { x: number; y: number } {
  const radius = monumentalIslandRadius(angle) - inset;
  return {
    x: Math.round((ISLAND_CENTER_X + Math.cos(angle) * radius * ISLAND_RADIUS_X) * mapSize),
    y: Math.round((ISLAND_CENTER_Y + Math.sin(angle) * radius * ISLAND_RADIUS_Y) * mapSize),
  };
}

function getMonumentalIslandTerrain(nx: number, ny: number, noise: number): TerrainType {
  const dx = (nx - ISLAND_CENTER_X) / ISLAND_RADIUS_X;
  const dy = (ny - ISLAND_CENTER_Y) / ISLAND_RADIUS_Y;
  const angle = Math.atan2(dy, dx);
  const inlandDistance = monumentalIslandRadius(angle) - Math.hypot(dx, dy) + (noise - 0.5) * 0.025;
  if (inlandDistance < 0) return 'water';

  // Rio de nascente nas encostas ao norte, descendo pelo lado leste até o oceano.
  // As curvas têm largura suficiente para embarcações maiores sem consumir a planície ocidental.
  if (ny >= 0.215) {
    const t = (ny - 0.215) / 0.74;
    const riverX = 0.67 + Math.sin(t * Math.PI * 2 + 0.2) * 0.07 + Math.sin(t * Math.PI * 4 - 0.5) * 0.016;
    const widen = Math.max(0, Math.min(1, (ny - 0.72) / 0.18));
    const halfWidth = 0.019 + 0.004 * Math.sin(t * 7.2) ** 2 + widen * widen * 0.026;
    const riverDistance = Math.abs(nx - riverX);
    if (riverDistance < halfWidth) return 'water';
    if (riverDistance < halfWidth + 0.011 && inlandDistance >= 0.105) return 'fertile';
  }

  // Praia larga ao redor de toda a ilha, inclusive nas enseadas. Sua borda interna serve de fundação para a muralha.
  const beachWidth = 0.094 + 0.012 * Math.sin(angle * 4 + 0.6);
  if (inlandDistance < beachWidth) return 'sand';
  if (inlandDistance < 0.18 || (ny < 0.28 && noise > 0.42) || noise > 0.67) return 'fertile';
  return 'grass';
}

/**
 * Expande terra ao redor da ilha central. A costa original e o rio ficam intocados;
 * um canal navegável separa a planície das terras regionais e se abre ao sul.
 */
export function extendRegionalLand(tiles: TileData[], size: number, protectedLots: ReadonlySet<number> = new Set()): void {
  if (size < 240 || tiles.length !== size * size) return;
  const distance = new Uint8Array(tiles.length);
  distance.fill(255);
  const queue = new Int32Array(tiles.length);
  let tail = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i].terrain !== 'water' || tiles[i].buildingUid || protectedLots.has(i)) {
      distance[i] = 0;
      queue[tail++] = i;
    }
  }
  for (let head = 0; head < tail; head++) {
    const index = queue[head];
    const d = distance[index];
    if (d >= 10) continue;
    const x = index % size;
    const y = Math.floor(index / size);
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const ni = ny * size + nx;
      if (distance[ni] !== 255) continue;
      distance[ni] = d + 1;
      queue[tail++] = ni;
    }
  }

  const converted: number[] = [];
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i];
    if (tile.terrain !== 'water' || tile.buildingUid || protectedLots.has(i) || distance[i] < 8) continue;
    const nx = tile.x / size;
    const ny = tile.y / size;
    const radial = Math.hypot((nx - ISLAND_CENTER_X) / ISLAND_RADIUS_X, (ny - ISLAND_CENTER_Y) / ISLAND_RADIUS_Y);
    if (radial < 1.02) continue; // protege rio, baías e litoral central
    const outlet = ny > 0.70 && nx > 0.37 && nx < 0.74;
    if (outlet) continue; // saída oceânica ao sul, conectada ao sistema hídrico
    const margin = Math.min(nx, 1-nx, ny, 1-ny);
    if (margin > 0.25) continue;
    const noise = tile.elevationNoise ?? organicNoise(tile.x,tile.y);
    tile.terrain = noise > 0.54 ? 'fertile' : 'grass';
    tile.hasNaturalTree = tile.treeSeed < (margin < 0.07 ? 0.50 : 0.16) && noise > 0.39;
    if (tile.hasNaturalTree) tile.treeSpecies = tile.treeSeed < 0.05 ? 3 : Math.min(2,Math.floor(tile.treeSeed * 9));
    converted.push(i);
  }
  // Faixa de areia de 1 lote na margem das novas terras, suavizando o contato com o canal.
  for (const index of converted) {
    const tile = tiles[index];
    const neighbors = [[tile.x+1,tile.y],[tile.x-1,tile.y],[tile.x,tile.y+1],[tile.x,tile.y-1]];
    if (neighbors.some(([x,y])=>x>=0&&y>=0&&x<size&&y<size&&tiles[y*size+x].terrain==='water')) {
      tile.terrain = 'sand';
      tile.hasNaturalTree = false;
    }
  }
}

export interface CoastalWallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  landX: number;
  landY: number;
  beachX: number;
  beachY: number;
}

/** Contorno costeiro em coordenadas da grade, seguindo praias de fato conectadas ao mar. */
export function getCoastalWallSegments(tiles: TileData[], mapSize: number): CoastalWallSegment[] {
  const reachable = new Uint8Array(mapSize * mapSize);
  const queue = new Int32Array(mapSize * mapSize);
  let head = 0;
  let tail = 0;
  const visit = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= mapSize || y >= mapSize) return;
    const index = y * mapSize + x;
    if (reachable[index]) return;
    const terrain = tiles[index]?.terrain;
    if (terrain !== 'sand' && terrain !== 'water') return;
    reachable[index] = 1;
    queue[tail++] = index;
  };
  for (let position = 0; position < mapSize; position++) {
    visit(position, 0);
    visit(position, mapSize - 1);
    visit(0, position);
    visit(mapSize - 1, position);
  }
  const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
  while (head < tail) {
    const index = queue[head++];
    const x = index % mapSize;
    const y = Math.floor(index / mapSize);
    for (const [dx, dy] of directions) visit(x + dx, y + dy);
  }

  const segments: CoastalWallSegment[] = [];
  for (const tile of tiles) {
    if (tile.terrain === 'water' || tile.terrain === 'sand' || tile.buildingUid) continue;
    for (const [dx, dy] of directions) {
      const beachX = tile.x + dx;
      const beachY = tile.y + dy;
      if (beachX < 0 || beachY < 0 || beachX >= mapSize || beachY >= mapSize) continue;
      const index = beachY * mapSize + beachX;
      const beach = tiles[index];
      if (!reachable[index] || beach?.terrain !== 'sand' || beach.buildingUid) continue;
      const centerX = tile.x + dx * 0.5;
      const centerY = tile.y + dy * 0.5;
      segments.push({
        x1: centerX + dy * 0.5,
        y1: centerY - dx * 0.5,
        x2: centerX - dy * 0.5,
        y2: centerY + dx * 0.5,
        landX: tile.x,
        landY: tile.y,
        beachX,
        beachY,
      });
    }
  }
  return segments;
}

/**
 * Gera um terreno natural parametrizado por tipo de território (6 biomas) e tamanho do mapa,
 * mantendo 100% de compatibilidade com mapas salvos anteriores (green_plains 36×36).
 */
export function generateInitialMap(
  seed = 202604,
  preset: MapPresetId = 'green_plains',
  mapSize = MAP_SIZE
): TileData[] {
  const rng = createRng(seed);
  const tiles: TileData[] = [];
  const half = mapSize / 2;

  for (let y = 0; y < mapSize; y++) {
    const ny = y / mapSize;
    const riverEast = mapSize * 0.735 + Math.sin(y * 0.22) * (mapSize * 0.062);
    const riverWest = mapSize * 0.28 + Math.cos(y * 0.19 + 0.8) * (mapSize * 0.055);
    const coastLine = mapSize * 0.81 + Math.sin(y * 0.17) * 1.9;

    for (let x = 0; x < mapSize; x++) {
      const nx = x / mapSize;
      let terrain: TerrainType = 'grass';
      const elevationNoise = organicNoise(x, y);

      if (preset === 'green_plains') {
        if (Math.abs(x - riverEast) <= 1.05) terrain = 'water';
        else if (Math.abs(x - riverEast) <= 2.9) terrain = 'fertile';
      } else if (preset === 'mountain_valley') {
        const creek = mapSize * 0.64 + Math.sin(y * 0.25 + 0.5) * 2.4;
        if (Math.abs(x - creek) <= 0.85) terrain = 'water';
        else if (Math.abs(x - creek) <= 2.4) terrain = 'fertile';
      } else if (preset === 'coastal_city') {
        if (x >= coastLine) terrain = 'water';
        else if (x >= coastLine - 2.4) terrain = 'sand';
        else if (x >= coastLine - 4.2) terrain = 'fertile';
      } else if (preset === 'monumental_coast') {
        // 1. Linha costeira orgânica cercando toda a direita (leste) e a borda inferior (sul),
        // maximizando a terra construtível enquanto mantém oceano amplo para navios, marinas e plataformas
        const eastCoast =
          mapSize * 0.81 +
          Math.sin(ny * Math.PI * 2.1 - 0.5) * (mapSize * 0.045) +
          Math.cos(ny * Math.PI * 4.3) * (mapSize * 0.015);
        const southCoast =
          mapSize * 0.83 +
          Math.sin(nx * Math.PI * 2.3 + 0.4) * (mapSize * 0.042) +
          Math.cos(nx * Math.PI * 3.8) * (mapSize * 0.014);
        // Curva suave unindo costa leste + costa sul (borda oceânica contínua à direita e embaixo)
        const dxSea = Math.max(0, x - (eastCoast - mapSize * 0.1));
        const dySea = Math.max(0, y - (southCoast - mapSize * 0.1));
        const cornerCurve = Math.hypot(dxSea, dySea);
        const isOcean = x >= eastCoast || y >= southCoast || cornerCurve >= mapSize * 0.115;

        // 2. Ilhotas offshore desabitadas no mar aberto (rochedos e bancos de areia naturais)
        const islet1 = Math.hypot((x - mapSize * 0.92) / 2.6, (y - mapSize * 0.34) / 2.2);
        const islet2 = Math.hypot((x - mapSize * 0.90) / 3.0, (y - mapSize * 0.82) / 2.4);
        const islet3 = Math.hypot((x - mapSize * 0.46) / 2.8, (y - mapSize * 0.93) / 2.0);
        const onIsletCore = islet1 < 0.72 || islet2 < 0.74 || islet3 < 0.7;
        const onIsletSand = islet1 < 1.15 || islet2 < 1.18 || islet3 < 1.1;

        // 3. Rio sinuoso nascendo nas gargantas da cordilheira (topo-esquerda) e abrindo em delta no oceano
        const riverCenterX =
          mapSize * (0.28 + ny * 0.36) +
          Math.sin(ny * Math.PI * 2.6 + 0.4) * (mapSize * 0.06) +
          Math.cos(ny * Math.PI * 5.2) * (mapSize * 0.014);
        const deltaFactor = Math.max(0, (ny - 0.62) / 0.22);
        const riverHalfW = Math.max(1.0, mapSize * (0.019 + deltaFactor * deltaFactor * 0.048));
        const distRiver = Math.abs(x - riverCenterX);
        // Pequena ilha arenosa no meio da foz do delta para efeito visual realista
        const onDeltaBar =
          ny > 0.70 &&
          ny < 0.82 &&
          Math.hypot((x - riverCenterX) / 1.5, (y - mapSize * 0.76) / 2.2) < 0.95;

        // 4. Cabo rochoso (promontório) no canto nordeste costeiro (grama/pedra direto até o mar sem areia)
        const isRockyHeadland = ny < 0.22 && x > eastCoast - 4;

        if (isOcean) {
          if (onIsletCore) terrain = 'grass';
          else if (onIsletSand) terrain = 'sand';
          else terrain = 'water';
        } else if (distRiver <= riverHalfW && !onDeltaBar) {
          terrain = 'water';
        } else if (onDeltaBar) {
          terrain = 'sand';
        } else if (
          !isRockyHeadland &&
          (x >= eastCoast - 2.8 || y >= southCoast - 2.6 || cornerCurve >= mapSize * 0.105)
        ) {
          terrain = 'sand';
        } else if (
          distRiver <= riverHalfW + 3.4 ||
          x >= eastCoast - 5.2 ||
          y >= southCoast - 4.8 ||
          (ny < 0.16 && elevationNoise > 0.48)
        ) {
          terrain = 'fertile';
        }
      } else if (preset === 'tropical_island') {
        terrain = mapSize >= 240
          ? getMonumentalIslandTerrain(nx, ny, elevationNoise)
          : getTropicalTerrain(nx, ny, elevationNoise);
      } else if (preset === 'rural_region') {
        const stream = mapSize * 0.78 + Math.sin(y * 0.18) * 2.0;
        if (Math.abs(x - stream) <= 0.75) terrain = 'water';
        else if (Math.abs(x - stream) <= 3.1 || elevationNoise > 0.68) terrain = 'fertile';
      } else if (preset === 'great_rivers') {
        if (Math.abs(x - riverEast) <= 1.1 || Math.abs(x - riverWest) <= 1.0) {
          terrain = 'water';
        } else if (Math.abs(x - riverEast) <= 2.6 || Math.abs(x - riverWest) <= 2.5) {
          terrain = 'fertile';
        }
      } else if (preset === 'desert_oasis') {
        const odx = (x - half * 1.12) / (mapSize * 0.16);
        const ody = (y - half * 0.92) / (mapSize * 0.14);
        const oasisDist = Math.hypot(odx, ody) + (elevationNoise - 0.5) * 0.25;
        const oasis2Dist =
          Math.hypot((x - half * 0.45) / (mapSize * 0.11), (y - half * 1.4) / (mapSize * 0.11)) +
          (elevationNoise - 0.5) * 0.2;
        if (oasisDist < 0.52 || oasis2Dist < 0.45) terrain = 'water';
        else if (oasisDist < 1.15 || oasis2Dist < 1.0) terrain = 'fertile';
        else if (oasisDist < 1.55 || elevationNoise > 0.72) terrain = 'grass';
        else terrain = 'sand';
      }

      const distFromCenter = Math.hypot(x - (half - 1), y - (half - 1));
      let hasNaturalTree = false;
      const treeSeed = rng();
      // 4 espécies: 0 = Mangueira/Esmeralda, 1 = Acácia/Carvalho, 2 = Araucária/Pinheiro, 3 = Ipê Amarelo
      const spRoll = rng();
      let treeSpecies =
        preset === 'mountain_valley'
          ? spRoll < 0.28
            ? 0
            : spRoll < 0.52
            ? 1
            : spRoll < 0.9
            ? 2
            : 3
          : spRoll < 0.42
          ? 0
          : spRoll < 0.72
          ? 1
          : spRoll < 0.9
          ? 2
          : 3;

      const treeThreshold =
        preset === 'mountain_valley'
          ? 0.82
          : preset === 'monumental_coast'
          ? ny < 0.16 || nx < 0.13
            ? 0.56
            : terrain === 'sand'
            ? 1.65
            : 1.18
          : preset === 'desert_oasis'
          ? terrain === 'sand'
            ? 1.55
            : 0.72
          : preset === 'rural_region'
          ? 1.08
          : preset === 'tropical_island'
          ? terrain === 'fertile' ? 0.55 : 0.83
          : 0.98;
      const clearRadius =
        preset === 'monumental_coast'
          ? mapSize * 0.26
          : preset === 'tropical_island'
          ? mapSize * 0.25
          : mapSize * 0.18;

      if (terrain !== 'water' && distFromCenter > clearRadius) {
        // Frequências e fases diferentes criam clareiras, bosques densos e árvores isoladas.
        const grove =
          Math.sin(x * 0.14 + 0.8) * Math.cos(y * 0.16 - 0.4) * 0.55 +
          Math.sin((x - y) * 0.21 + 1.2) * 0.30 +
          Math.sin((x + y) * 0.083) * 0.25 +
          rng() * 0.72;
        if (preset === 'tropical_island' && terrain === 'sand') {
          // Palmeiras esparsas nas praias, deixando largos corredores de areia livres.
          hasNaturalTree = grove > 0.92 && treeSeed < 0.23;
          treeSpecies = 4;
        } else {
          hasNaturalTree = grove > treeThreshold * 0.88;
          if (preset === 'tropical_island' && terrain === 'fertile' && spRoll > 0.82) {
            treeSpecies = 4;
          }
        }
      }

      // Escala as coordenadas para a tabela de distritos padrão (36×36) mantendo compatibilidade
      const normX = Math.min(MAP_SIZE - 1, Math.floor(nx * MAP_SIZE));
      const normY = Math.min(MAP_SIZE - 1, Math.floor(ny * MAP_SIZE));

      tiles.push({
        x,
        y,
        terrain,
        districtId: getDistrictIdForCoord(normX, normY),
        hasNaturalTree,
        treeSeed,
        treeSpecies,
        elevationNoise,
        buildingUid: null,
      });
    }
  }

  if (preset === 'tropical_island' && mapSize >= 240) extendRegionalLand(tiles, mapSize);
  return tiles;
}

/** Acesso externo funcional para novos mapas da Ilha Tropical, sem ocupar o centro da cidade. */
export function generateIslandEntrance(tiles: TileData[], mapSize: number): { tiles: TileData[]; buildings: Record<string, PlacedBuilding> } {
  const nextTiles = tiles.map(tile => ({ ...tile }));
  const buildings: Record<string, PlacedBuilding> = {};
  const placeRoad = (x: number, y: number, roadType: string) => {
    if (x < 0 || y < 0 || x >= mapSize || y >= mapSize) return;
    const tile = nextTiles[getTileIndex(x, y, mapSize)];
    if (!tile || tile.buildingUid) return;
    const defId = tile.terrain === 'water' ? 'road_bridge' : roadType;
    const uid = 'entry_' + x + '_' + y;
    buildings[uid] = {
      uid, defId, x, y, rotation: 0, level: 1, residents: 0, workers: 0,
      powered: true, watered: true, roadConnected: true, builtAtTick: 0,
      variantSeed: (x * 31 + y * 17) % 100, health: 100,
      upgradeStartedAt: null, upgradeDurationMs: null, upgradeTargetLevel: null,
    };
    tile.buildingUid = uid;
    tile.hasNaturalTree = false;
  };

  const entryX = Math.floor(mapSize * 0.52);
  const endY = mapSize === 240 ? 101 : Math.floor(mapSize / 3) + 1;
  for (let y = 0; y <= endY; y++) {
    placeRoad(entryX, y, y === endY ? 'road_connector' : 'road_highway');
  }

  if (mapSize >= 240) {
    // Percorre uma curva contínua pela faixa interna do litoral, conectando células pelos quatro lados.
    const connectRoad = (from: { x: number; y: number }, to: { x: number; y: number }, roadType: string) => {
      let x = from.x;
      let y = from.y;
      placeRoad(x, y, roadType);
      while (x !== to.x || y !== to.y) {
        if (Math.abs(to.x - x) >= Math.abs(to.y - y) && x !== to.x) x += Math.sign(to.x - x);
        else y += Math.sign(to.y - y);
        placeRoad(x, y, roadType);
      }
    };
    const ringInset = 0.145;
    const sampleCount = mapSize * 4;
    const start = monumentalIslandPoint(0, ringInset, mapSize);
    let previous = start;
    for (let i = 1; i < sampleCount; i++) {
      const next = monumentalIslandPoint(i / sampleCount * Math.PI * 2, ringInset, mapSize);
      connectRoad(previous, next, 'road_avenue');
      previous = next;
    }
    connectRoad(previous, start, 'road_avenue');

    // Acessos públicos da avenida às praias. Os corredores ocupados interrompem a muralha.
    for (let i = 0; i < 16; i++) {
      const angle = (i + 0.5) / 16 * Math.PI * 2;
      const entrance = monumentalIslandPoint(angle, ringInset, mapSize);
      const beach = monumentalIslandPoint(angle, 0.035, mapSize);
      const startTile = nextTiles[getTileIndex(entrance.x, entrance.y, mapSize)];
      const endTile = nextTiles[getTileIndex(beach.x, beach.y, mapSize)];
      if (startTile?.terrain === 'water' || endTile?.terrain !== 'sand') continue;
      // Na foz, evita estender uma via sobre a água só por causa de uma diagonal.
      const checks = Math.max(Math.abs(beach.x - entrance.x), Math.abs(beach.y - entrance.y));
      let clear = true;
      for (let step = 0; step <= checks; step++) {
        const x = Math.round(entrance.x + (beach.x - entrance.x) * step / Math.max(1, checks));
        const y = Math.round(entrance.y + (beach.y - entrance.y) * step / Math.max(1, checks));
        if (nextTiles[getTileIndex(x, y, mapSize)]?.terrain === 'water') {
          clear = false;
          break;
        }
      }
      if (clear) connectRoad(entrance, beach, 'road_street');
    }
  }
  return { tiles: nextTiles, buildings };
}

export function getTileIndex(x: number, y: number, mapSize = MAP_SIZE): number {
  return y * mapSize + x;
}

/**
 * Gera uma malha viária macro-escala 100% VAZIA (ZERO casas, ZERO comércios, ZERO prédios),
 * com rodovias, avenidas duplas arborizadas, rotatória central, pontes sobre o rio, quarteirões
 * subdivididos prontos para construção, calçadão costeiro e píer vazio na baía.
 */
export function generatePreUrbanizedInfrastructure(
  tiles: TileData[],
  mapSize: number
): { tiles: TileData[]; buildings: Record<string, PlacedBuilding> } {
  const nextTiles = tiles.map((t) => ({ ...t }));
  const buildings: Record<string, PlacedBuilding> = {};
  let seq = 1;

  const isInBounds = (x: number, y: number) => x >= 1 && y >= 1 && x < mapSize - 1 && y < mapSize - 1;
  const tileAt = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < mapSize && y < mapSize ? nextTiles[getTileIndex(x, y, mapSize)] : undefined;

  const placeItem = (x: number, y: number, defId: string, allowWater = false, overwriteRoad = false) => {
    if (!isInBounds(x, y)) return;
    const t = tileAt(x, y);
    if (!t) return;
    if (t.terrain === 'water' && !allowWater) return;
    if (t.terrain !== 'water' && defId === 'road_bridge') return;
    if (t.buildingUid) {
      if (!overwriteRoad) return;
      delete buildings[t.buildingUid];
      t.buildingUid = null;
    }
    const uid = `pre_${defId}_${seq++}`;
    buildings[uid] = {
      uid,
      defId,
      x,
      y,
      rotation: 0,
      level: 1,
      residents: 0,
      workers: 0,
      powered: true,
      watered: true,
      roadConnected: true,
      builtAtTick: 0,
      variantSeed: (x * 31 + y * 17) % 100,
      health: 100,
      upgradeStartedAt: null,
      upgradeDurationMs: null,
      upgradeTargetLevel: null,
    };
    t.buildingUid = uid;
    t.hasNaturalTree = false;
  };

  // Traça via contínua (automaticamente coloca ponte ao atravessar rios/água rasa até 8 tiles)
  const placeRoadTile = (x: number, y: number, roadDefId: string, allowBridge = true) => {
    const t = tileAt(x, y);
    if (!t) return;
    if (t.terrain === 'water') {
      if (!allowBridge) return;
      // Evita construir pontes em mar aberto infinito (só atravessa se houver terra firme adiante na mesma linha/coluna)
      let landAhead = false;
      for (let step = 1; step <= 9; step++) {
        const tx1 = tileAt(x + step, y);
        const ty1 = tileAt(x, y + step);
        if ((tx1 && tx1.terrain !== 'water') || (ty1 && ty1.terrain !== 'water')) {
          landAhead = true;
          break;
        }
      }
      if (!landAhead) return;
      placeItem(x, y, 'road_bridge', true, false);
    } else {
      placeItem(x, y, roadDefId, false, roadDefId === 'road_highway' || roadDefId === 'road_dual_avenue');
    }
  };

  // Limites seguros de terra firme para os grandes eixos
  const maxLandX = Math.floor(mapSize * 0.72);
  const maxLandY = Math.floor(mapSize * 0.74);

  // 1. GRANDES EIXOS ARTERIAIS (Rodovia Norte-Sul + Rodovia Leste-Oeste com pontes sobre o rio)
  const hwyX = Math.floor(mapSize * 0.24);
  const hwyY1 = Math.floor(mapSize * 0.22);
  const hwyY2 = Math.floor(mapSize * 0.54);

  for (let y = 4; y <= maxLandY - 2; y++) {
    placeRoadTile(hwyX, y, 'road_highway', true);
  }
  for (let x = 4; x <= maxLandX - 2; x++) {
    placeRoadTile(x, hwyY1, 'road_highway', true);
    placeRoadTile(x, hwyY2, 'road_dual_avenue', true);
  }

  // 2. AVENIDA LITORÂNEA (Boulevard duplo acompanhando a praia com calçadão iluminado)
  const coastalPts: Array<{ x: number; y: number }> = [];
  for (let y = 5; y <= maxLandY - 3; y++) {
    let beachX = -1;
    for (let x = maxLandX + 6; x >= 8; x--) {
      const t = tileAt(x, y);
      if (t && t.terrain !== 'water' && t.terrain !== 'sand') {
        beachX = x - 1;
        break;
      }
    }
    if (beachX >= 10) {
      coastalPts.push({ x: beachX, y });
    }
  }
  for (let i = 0; i < coastalPts.length; i++) {
    const p = coastalPts[i];
    placeRoadTile(p.x, p.y, 'road_dual_avenue', false);
    // Conecta eventuais desvios diagonais de 1 tile da orla
    if (i > 0 && Math.abs(coastalPts[i - 1].x - p.x) >= 1) {
      const minX = Math.min(coastalPts[i - 1].x, p.x);
      const maxX = Math.max(coastalPts[i - 1].x, p.x);
      for (let cx = minX; cx <= maxX; cx++) {
        placeRoadTile(cx, p.y, 'road_dual_avenue', false);
      }
    }
    // Iluminação decorativa ao longo do calçadão costeiro (a cada 4 tiles, lado praia)
    if (i % 4 === 0) {
      const lampTile = tileAt(p.x + 1, p.y);
      if (lampTile && lampTile.terrain !== 'water' && !lampTile.buildingUid) {
        placeItem(p.x + 1, p.y, 'deco_iluminacao', false, false);
      }
    }
  }

  // Orla Sul (Boulevard sul acompanhando a praia inferior)
  for (let x = 6; x <= maxLandX - 4; x++) {
    let beachY = -1;
    for (let y = maxLandY + 6; y >= 10; y--) {
      const t = tileAt(x, y);
      if (t && t.terrain !== 'water' && t.terrain !== 'sand') {
        beachY = y - 1;
        break;
      }
    }
    if (beachY >= 12) {
      placeRoadTile(x, beachY, 'road_avenue', true);
    }
  }

  // 3. QUARTEIRÕES MODULARES SUBDIVIDIDOS (centenas de lotes vazios em malha regular limpa)
  const blockStep = mapSize >= 60 ? 7 : 6;
  const startGrid = 6;

  for (let gx = startGrid; gx <= maxLandX - 4; gx += blockStep) {
    for (let y = 6; y <= maxLandY - 4; y++) {
      const t = tileAt(gx, y);
      if (!t || t.terrain === 'sand') continue;
      if (t.terrain === 'water') {
        // Apenas avenidas principais cruzam o rio com ponte; ruas secundárias param na margem
        if ((gx - startGrid) % (blockStep * 2) === 0) {
          placeRoadTile(gx, y, 'road_avenue', true);
        }
        continue;
      }
      const roadType = (gx - startGrid) % (blockStep * 2) === 0 ? 'road_avenue' : 'road_street';
      if (!t.buildingUid) placeRoadTile(gx, y, roadType, false);
    }
  }

  for (let gy = startGrid; gy <= maxLandY - 4; gy += blockStep) {
    for (let x = 6; x <= maxLandX - 4; x++) {
      const t = tileAt(x, gy);
      if (!t || t.terrain === 'sand') continue;
      if (t.terrain === 'water') {
        if ((gy - startGrid) % (blockStep * 2) === 0) {
          placeRoadTile(x, gy, 'road_avenue', true);
        }
        continue;
      }
      const roadType = (gy - startGrid) % (blockStep * 2) === 0 ? 'road_avenue' : 'road_street';
      if (!t.buildingUid) placeRoadTile(x, gy, roadType, false);
    }
  }

  // 4. ROTATÓRIA / PRAÇA CENTRAL VAZIA COM CHAFARIZ (no cruzamento principal, 100% sem prédios)
  const plazaPositions: Array<[number, number]> = [
    [hwyX, hwyY1],
    [hwyX, hwyY2],
    [Math.floor(mapSize * 0.48), hwyY1],
  ];
  for (const [px, py] of plazaPositions) {
    const centerTile = tileAt(px, py);
    if (!centerTile || centerTile.terrain === 'water') continue;
    // Anel viário 3×3 ao redor da fonte central
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = px + dx;
        const ty = py + dy;
        if (dx === 0 && dy === 0) {
          placeItem(tx, ty, 'deco_chafariz', false, true);
        } else {
          placeRoadTile(tx, ty, 'road_avenue', false);
        }
      }
    }
  }

  // 5. PÍER / MOLHE COSTEIRO VAZIO (avançando 5 tiles na baía calma, pronto para barcos e marinas)
  const pierY = Math.floor(mapSize * 0.44);
  let pierStartX = -1;
  for (let x = maxLandX - 4; x < mapSize - 6; x++) {
    const t = tileAt(x, pierY);
    if (t && t.terrain === 'water') {
      pierStartX = x;
      break;
    }
  }
  if (pierStartX > 0) {
    // Liga o calçadão até a beira d'água pela praia
    for (let x = pierStartX - 3; x < pierStartX; x++) {
      const t = tileAt(x, pierY);
      if (t && t.terrain !== 'water') {
        placeItem(x, pierY, 'road_residential', false, false);
      }
    }
    // Estende o píer vazio 5 tiles sobre a água com extremidade em "T"
    for (let s = 0; s < 5; s++) {
      placeItem(pierStartX + s, pierY, 'road_bridge', true, false);
    }
    placeItem(pierStartX + 4, pierY - 1, 'road_bridge', true, false);
    placeItem(pierStartX + 4, pierY + 1, 'road_bridge', true, false);
  }

  // Limpa árvores dentro das quadras urbanizadas para destacar os lotes vazios
  for (let y = 5; y <= maxLandY - 3; y++) {
    for (let x = 5; x <= maxLandX - 3; x++) {
      const t = tileAt(x, y);
      if (t && !t.buildingUid && t.terrain !== 'water' && x > mapSize * 0.14 && y > mapSize * 0.14) {
        t.hasNaturalTree = false;
      }
    }
  }

  return { tiles: nextTiles, buildings };
}
