import type { SaveDataV1 } from '../types/game';
import { BUILDING_MAP } from '../data/buildings';
import { applyCityXpGain } from '../data/economyCatalog';
import { getExpansionSectors, getStarterSectorIds, inferUnlockedSectorsForLegacySave, migrateUnlockedParcels, usesLandParcels } from './territorialExpansion';

const legacyKey = 'dominio_dos_distritos_save_v1';
const prefix = legacyKey + ':';
export const MULTIPLAYER_SESSION_TERRITORY = 'Sessão multiplayer';
type CityFile = SaveDataV1 & {
  createdAt?: string;
  lastAccess?: string;
  territory?: string;
  thumbnail?: string;
};
type SavedTile = SaveDataV1['tiles'][number];
type CompactTile = [number, number, SavedTile['terrain'], string, boolean, number, number?, number?];
type PackedTiles = { encoding: 'grid-f64-v1'; districts: string[]; data: string };
type StoredCity = Omit<CityFile, 'tiles'> & { tiles: SavedTile[] | CompactTile[] | PackedTiles };

export interface CitySummary {
  id: string;
  name: string;
  created?: string;
  access?: string;
  saved: string;
  territory: string;
  size: number;
  count: number;
  free: boolean;
  cityMode?: SaveDataV1['cityMode'];
  population: number;
  level: number;
  xp: number;
  day?: number;
  thumbnail?: string;
  money: number;
  happiness?: number;
  unlockedSectors: number;
  totalSectors: number;
  unlockedSectorIds: string[];
  residentialUnits: number;
  jobs: number;
  services: number;
  roads: number;
  energyUnits: number;
  waterUnits: number;
  landTiles: number;
  waterTiles: number;
  alerts: { power: number; water: number; road: number };
}
let active: string | null = null;
const pendingSlots = new Set<string>();
let pendingTerritoryName = 'Vale Verde';
let thumbnailProvider: (() => string | null) | null = null;

export function registerThumbnailProvider(fn: (() => string | null) | null) {
  thumbnailProvider = fn;
}

export function setPendingTerritory(name: string) {
  pendingTerritoryName = name || 'Vale Verde';
}

const TERRAIN_CODES = ['grass', 'water', 'fertile', 'sand'] as const;
const PACKED_TILE_BYTES = 19;

function packTiles(tiles: SavedTile[], size: number): PackedTiles | undefined {
  if (tiles.length !== size * size) return undefined;
  const districts = [...new Set(tiles.map(tile => tile.districtId))];
  if (districts.length > 256) return undefined;
  const districtCodes = new Map(districts.map((district, index) => [district, index]));
  const bytes = new Uint8Array(tiles.length * PACKED_TILE_BYTES);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i];
    const terrain = TERRAIN_CODES.indexOf(tile.terrain);
    if (tile.x !== i % size || tile.y !== Math.floor(i / size) || terrain < 0 ||
        (tile.treeSpecies !== undefined && (!Number.isInteger(tile.treeSpecies) || tile.treeSpecies < 0 || tile.treeSpecies >= 255))) return undefined;
    const offset = i * PACKED_TILE_BYTES;
    bytes[offset] = terrain | (tile.hasNaturalTree ? 4 : 0);
    bytes[offset + 1] = districtCodes.get(tile.districtId)!;
    bytes[offset + 2] = tile.treeSpecies ?? 255;
    view.setFloat64(offset + 3, tile.treeSeed, true);
    view.setFloat64(offset + 11, tile.elevationNoise ?? NaN, true);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return { encoding: 'grid-f64-v1', districts, data: btoa(binary) };
}

function unpackTiles(packed: PackedTiles, size: number): SavedTile[] {
  if (packed.encoding !== 'grid-f64-v1' || !Array.isArray(packed.districts) || typeof packed.data !== 'string') {
    throw new Error('Formato de terreno inválido.');
  }
  const binary = atob(packed.data);
  if (binary.length !== size * size * PACKED_TILE_BYTES) throw new Error('Terreno salvo incompleto.');
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return Array.from({ length: size * size }, (_, i) => {
    const offset = i * PACKED_TILE_BYTES;
    const flags = bytes[offset];
    const districtId = packed.districts[bytes[offset + 1]];
    if (districtId === undefined || flags > 7) throw new Error('Lote salvo inválido.');
    const elevation = view.getFloat64(offset + 11, true);
    return {
      x: i % size, y: Math.floor(i / size), terrain: TERRAIN_CODES[flags & 3], districtId,
      hasNaturalTree: Boolean(flags & 4), treeSpecies: bytes[offset + 2] === 255 ? undefined : bytes[offset + 2],
      treeSeed: view.getFloat64(offset + 3, true), elevationNoise: Number.isNaN(elevation) ? undefined : elevation,
    };
  });
}

function decodeCity(raw: string | null | undefined): CityFile | null {
  if (!raw) return null;
  try {
    const city = JSON.parse(raw) as StoredCity;
    if (city.version !== 1 || !city.tiles || !Array.isArray(city.buildings) ||
        typeof city.cityName !== 'string' || typeof city.savedAt !== 'string' ||
        !Number.isSafeInteger(city.mapSize) || city.mapSize <= 0 ||
        city.buildings.some(b => !b || typeof b.defId !== 'string')) return null;
    const tiles = !Array.isArray(city.tiles) ? unpackTiles(city.tiles, city.mapSize) : city.tiles.map((tile): SavedTile => {
      if (!Array.isArray(tile)) return tile;
      const [x, y, terrain, districtId, hasNaturalTree, treeSeed, treeSpecies, elevationNoise] = tile;
      return { x, y, terrain, districtId, hasNaturalTree, treeSeed, treeSpecies: treeSpecies ?? undefined, elevationNoise: elevationNoise ?? undefined };
    });
    if (tiles.length !== city.mapSize * city.mapSize || tiles.some(tile =>
      !tile || typeof tile.x !== 'number' || typeof tile.y !== 'number' ||
      !TERRAIN_CODES.includes(tile.terrain) || typeof tile.districtId !== 'string')) return null;
    return { ...city, tiles };
  } catch { return null; }
}

function encodeCity(city: CityFile): string {
  const tiles = city.mapSize >= 144
    ? packTiles(city.tiles, city.mapSize) ?? city.tiles.map((tile): CompactTile => [
        tile.x, tile.y, tile.terrain, tile.districtId, tile.hasNaturalTree,
        tile.treeSeed, tile.treeSpecies, tile.elevationNoise,
      ])
    : city.tiles;
  return JSON.stringify({ ...city, tiles });
}

interface CityIndexEntry extends CitySummary {
  greenUnits: number;
  completedUnits: number;
  claimedChallenges: string[];
  summaryVersion: number;
}

function summarize(id: string, city: CityFile): CityIndexEntry {
  let greenUnits = 0;
  let residentialUnits = 0;
  let population = 0;
  let jobs = 0, services = 0, roads = 0, energyUnits = 0, waterUnits = 0, completedUnits = 0;
  const alerts = { power: 0, water: 0, road: 0 };
  const free = city.cityMode ? city.cityMode === 'free' : city.sandboxMode !== false && !city.economicTestMode;
  for (const b of city.buildings) {
    population += Number(b.residents) || 0;
    jobs += Number(b.workers) || 0;
    const def = BUILDING_MAP[b.defId];
    if (!def || b.uid?.startsWith('entry_') || b.level < 1 || b.workMode === 'new') continue;
    completedUnits++;
    if (def.isRoad) roads++;
    if (def.category === 'services') services++;
    if (def.powerDelta > 0) energyUnits++;
    if (def.waterDelta > 0) waterUnits++;
    if (city.cityMode || city.urbanNeedsEnabled) {
      if (def.powerDelta < 0 && b.powered === false) alerts.power++;
      if (def.waterDelta < 0 && b.watered === false) alerts.water++;
      if (!def.isRoad && def.category !== 'leisure' && def.category !== 'decoration' && b.roadConnected === false) alerts.road++;
    }
    if (
      def.category === 'decoration' || def.leisureSubcategory === 'parks' || b.defId.startsWith('park_') ||
      b.defId === 'infra_solar' || b.defId === 'infra_wind' ||
      b.defId === 'infra_recycling' || b.defId === 'infra_sanitation'
    ) greenUnits++;
    if (
      def.category === 'residential' || (def.category === 'megastructures' && def.populationCap > 0)
    ) residentialUnits++;
  }
  const sectors = getExpansionSectors(city.mapSize);
  const validSectorIds = new Set(sectors.map(sector => sector.id));
  const buildings = Object.fromEntries(city.buildings.filter(b => typeof b.uid === 'string' && Number.isFinite(b.x) && Number.isFinite(b.y)).map(b => [b.uid, b]));
  const savedSectors = Array.isArray(city.unlockedSectorIds) ? city.unlockedSectorIds.filter(id => typeof id === 'string') : undefined;
  const purchasedSectors = Array.isArray(city.propertyAssets) ? city.propertyAssets.filter(a => a?.assetKind === 'land').map(a => a.refId) : [];
  const customTileKeys = Array.isArray(city.customDistricts) ? city.customDistricts.flatMap(d => Array.isArray(d?.tileKeys) ? d.tileKeys.filter(k => typeof k === 'string') : []) : [];
  const unlockedSectorIds = usesLandParcels(city.mapSize)
    ? migrateUnlockedParcels(city.mapSize, savedSectors, free, purchasedSectors, buildings,
      [...customTileKeys, ...Object.values(city.utilityNetworks ?? {}).flatMap(n => Object.keys(n ?? {}))])
    : city.cityMode === 'free' || (!city.cityMode && !city.economicTestMode && city.mapPresetId === 'monumental_coast')
      ? [...validSectorIds]
      : (savedSectors?.length ? [...new Set(savedSectors)] : inferUnlockedSectorsForLegacySave(buildings, city.mapSize)).filter(id => validSectorIds.has(id));
  const waterTiles = city.tiles.reduce((total, tile) => total + Number(tile.terrain === 'water'), 0);
  return {
    id, name: city.cityName, saved: city.savedAt, created: city.createdAt, access: city.lastAccess,
    territory: city.territory ?? 'Território original', size: city.mapSize, count: city.buildings.length,
    free, cityMode: city.cityMode, population,
    level: city.cityLevel ?? 1, xp: city.cityXp ?? 0, day: city.day, thumbnail: city.thumbnail,
    money: Number.isFinite(city.money) ? city.money : 0,
    happiness: Number.isFinite(city.lastSatisfactionPct) && (city.populationSimEnabled || city.cityMode) ? city.lastSatisfactionPct : undefined,
    unlockedSectors: unlockedSectorIds.length, totalSectors: sectors.length, unlockedSectorIds,
    greenUnits, residentialUnits, jobs, services, roads, energyUnits, waterUnits, completedUnits, alerts,
    landTiles: city.tiles.length - waterTiles, waterTiles,
    claimedChallenges: Array.isArray(city.claimedMissionIds) ? city.claimedMissionIds.filter(id => typeof id === 'string' && id.startsWith('central_')) : [],
    summaryVersion: 2,
  };
}

const DATABASE_NAME = 'dominio_dos_distritos_cities';
const CITY_STORE = 'cities';
const INDEX_STORE = 'index';
const cityIndex = new Map<string, CityIndexEntry>();
let initialization: Promise<void> | undefined;
let database: IDBDatabase | undefined;
let channel: BroadcastChannel | undefined;
let operations: Promise<unknown> = Promise.resolve();

function legacyKeys(): string[] {
  try {
    const keys = typeof localStorage.key === 'function'
      ? Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      : Object.keys(localStorage);
    return keys.filter((key): key is string => !!key && (key === legacyKey || key.startsWith(prefix)));
  } catch { return []; }
}

function getLegacyRaw(id: string): string | null {
  try { return localStorage.getItem(id); } catch { return null; }
}

function refreshLegacyIndex(): void {
  cityIndex.clear();
  for (const id of legacyKeys()) {
    const city = decodeCity(getLegacyRaw(id));
    if (city) cityIndex.set(id, summarize(id, city));
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CITY_STORE)) db.createObjectStore(CITY_STORE);
      if (!db.objectStoreNames.contains(INDEX_STORE)) db.createObjectStore(INDEX_STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Não foi possível abrir o armazenamento das cidades.'));
    request.onblocked = () => reject(new Error('Feche outras abas do jogo e tente novamente.'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Falha de leitura das cidades.'));
  });
}

function refreshNotice(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('storage'));
}

function notifyMutation(): void {
  refreshNotice();
  channel?.postMessage('changed');
}

async function refreshDatabaseIndex(db: IDBDatabase): Promise<void> {
  const readIndex = () => requestResult<CityIndexEntry[]>(db.transaction(INDEX_STORE, 'readonly').objectStore(INDEX_STORE).getAll());
  let summaries = await readIndex();
  // Atualiza apenas metadados desatualizados. Nenhum arquivo de cidade é regravado nesta migração.
  const outdated = summaries.filter(entry => entry.summaryVersion !== 2);
  for (const entry of outdated) {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([CITY_STORE, INDEX_STORE], 'readwrite');
      const request = tx.objectStore(CITY_STORE).get(entry.id);
      request.onsuccess = () => {
        const city = decodeCity(request.result);
        if (!city) return;
        try { tx.objectStore(INDEX_STORE).put(summarize(entry.id, city)); }
        catch { /* O registro antigo permanece intacto quando não puder ser resumido. */ }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Não foi possível atualizar o resumo das cidades.'));
    });
  }
  if (outdated.length) summaries = await readIndex();
  cityIndex.clear();
  for (const entry of summaries) cityIndex.set(entry.id, entry.summaryVersion === 2 ? entry : {
    ...entry, money: 0, jobs: 0, services: 0, roads: 0, energyUnits: 0, waterUnits: 0, landTiles: 0, waterTiles: 0,
    unlockedSectors: 0, totalSectors: getExpansionSectors(entry.size).length, unlockedSectorIds: [], completedUnits: 0,
    alerts: { power: 0, water: 0, road: 0 }, claimedChallenges: [],
  });
}

async function readRaw(db: IDBDatabase, id: string): Promise<string | undefined> {
  return requestResult<string | undefined>(db.transaction(CITY_STORE, 'readonly').objectStore(CITY_STORE).get(id));
}

/** Migra apenas cópias realmente confirmadas no IndexedDB; entradas inválidas permanecem intactas. */
async function migrateLegacy(db: IDBDatabase): Promise<void> {
  for (const id of legacyKeys()) {
    const raw = getLegacyRaw(id);
    const city = decodeCity(raw);
    if (!raw || !city) continue;
    const summary = summarize(id, city);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([CITY_STORE, INDEX_STORE], 'readwrite');
      const cities = tx.objectStore(CITY_STORE);
      const request = cities.get(id);
      request.onsuccess = () => {
        if (request.result === undefined) {
          cities.put(raw, id);
          tx.objectStore(INDEX_STORE).put(summary);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('A migração da cidade não foi confirmada.'));
    });
    if (await readRaw(db, id) === raw && getLegacyRaw(id) === raw) {
      try { localStorage.removeItem(id); } catch { /* A cópia já está confirmada. */ }
    }
  }
}

export function initializeCityStorage(): Promise<void> {
  if (!initialization) {
    initialization = (async () => {
      if (typeof indexedDB === 'undefined') {
        refreshLegacyIndex();
        return;
      }
      const db = await openDatabase();
      try {
        await migrateLegacy(db);
        await refreshDatabaseIndex(db);
      } catch (error) {
        db.close();
        throw error;
      }
      database = db;
      db.onversionchange = () => {
        db.close();
        database = undefined;
        initialization = undefined;
        channel?.close();
        channel = undefined;
      };
      if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(DATABASE_NAME);
        channel.onmessage = () => {
          // Ordena a nova leitura após as operações locais, sem alterar a cidade ativa.
          void enqueue(async () => {
            await refreshDatabaseIndex(db);
            refreshNotice();
          }).catch(() => {});
        };
      }
    })().catch(error => {
      initialization = undefined;
      throw error;
    });
  }
  return initialization;
}

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const next = operations.then(operation, operation);
  operations = next.catch(() => {});
  return next;
}

async function readCity(id: string): Promise<CityFile | null> {
  return decodeCity(database ? await readRaw(database, id) : getLegacyRaw(id));
}

/** A leitura e a atualização usam uma única transação para não recriar cidades apagadas em outra aba. */
async function mutateCity(id: string, update: (previous: CityFile | null) => CityFile | null): Promise<void> {
  if (!database) {
    const result = update(decodeCity(getLegacyRaw(id)));
    if (result) {
      localStorage.setItem(id, encodeCity(result));
      cityIndex.set(id, summarize(id, result));
    } else {
      localStorage.removeItem(id);
      cityIndex.delete(id);
    }
    notifyMutation();
    return;
  }
  const db = database;
  let summary: CityIndexEntry | undefined;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([CITY_STORE, INDEX_STORE], 'readwrite');
    const cities = tx.objectStore(CITY_STORE);
    const index = tx.objectStore(INDEX_STORE);
    const request = cities.get(id);
    let failure: unknown;
    request.onsuccess = () => {
      try {
        const result = update(decodeCity(request.result));
        if (result) {
          summary = summarize(id, result);
          cities.put(encodeCity(result), id);
          index.put(summary);
        } else {
          cities.delete(id);
          index.delete(id);
        }
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Não foi possível concluir o salvamento.'));
  });
  if (summary) cityIndex.set(id, summary);
  else cityIndex.delete(id);
  notifyMutation();
}

export function listCities(): CitySummary[] {
  if (typeof indexedDB === 'undefined') refreshLegacyIndex();
  return [...cityIndex.values()].sort((a,b) => (b.access ?? b.saved).localeCompare(a.access ?? a.saved));
}

export async function openSlot(id?: string): Promise<void> {
  await initializeCityStorage();
  if (id && !await readCity(id)) throw new Error('A cidade salva não está disponível.');
  active = id ?? prefix + crypto.randomUUID();
  if (!id) pendingSlots.add(active);
}

export function markAccess(): Promise<void> {
  const id = active;
  if (!id) return Promise.resolve();
  return enqueue(async () => {
    await initializeCityStorage();
    await mutateCity(id, city => {
      if (!city) throw new Error('Esta cidade já foi excluída.');
      return { ...city, lastAccess: new Date().toISOString() };
    });
  });
}

export function closeSlot() { active = null; }

export function renameCity(id: string, name: string): Promise<void> {
  return enqueue(async () => {
    await initializeCityStorage();
    await mutateCity(id, city => {
      if (!city) throw new Error('Esta cidade já foi excluída.');
      return { ...city, cityName: name.trim() };
    });
  });
}

export function removeCity(id: string): Promise<void> {
  return enqueue(async () => {
    await initializeCityStorage();
    await mutateCity(id, () => null);
    pendingSlots.delete(id);
    // Uma exclusão solicitada pelo jogador também remove eventual versão antiga.
    try { localStorage.removeItem(id); } catch { /* O registro principal já foi removido. */ }
  });
}

/** Arquivo JSON portável, compatível inclusive com o importador dentro da cidade. */
export function exportCityBackup(id: string): Promise<string> {
  return enqueue(async () => {
    await initializeCityStorage();
    const city = await readCity(id);
    if (!city) throw new Error('Não foi possível encontrar a cidade para exportação.');
    return JSON.stringify(city);
  });
}

function validateBackup(raw: string): CityFile {
  const invalid = () => { throw new Error('Arquivo inválido ou incompatível com esta versão do jogo.'); };
  if (typeof raw !== 'string' || raw.length > 50_000_000) throw new Error('O arquivo deve conter uma cidade JSON de até 50 MB.');
  let parsed: Partial<StoredCity>;
  try { parsed = JSON.parse(raw); } catch { return invalid(); }
  if (!parsed || parsed.version !== 1 || !Number.isInteger(parsed.mapSize) || parsed.mapSize! < 3 || parsed.mapSize! > 240) return invalid();
  const city = decodeCity(raw);
  if (!city) return invalid();
  const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
  const quantity = (value: unknown) => finite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
  const sensibleKey = (key: unknown): key is string => typeof key === 'string' && key.length > 0 && key.length <= 200 && !['__proto__', 'constructor', 'prototype'].includes(key);
  const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
  const stringList = (value: unknown): value is string[] => Array.isArray(value) && value.every(sensibleKey);
  const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const coord = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < city.mapSize;
  const tileKey = (key: unknown) => typeof key === 'string' && /^\d+,\d+$/.test(key) && key.split(',').map(Number).every(coord);
  if (!city.cityName.trim() || city.cityName.length > 32 || !date(city.savedAt) || !finite(city.money) || Math.abs(city.money) > Number.MAX_SAFE_INTEGER || !quantity(city.tick) || !quantity(city.day)) return invalid();
  if (city.cityId !== undefined && !sensibleKey(city.cityId)) return invalid();
  if (city.cityMode !== undefined && city.cityMode !== 'free' && city.cityMode !== 'survival') return invalid();
  if (city.mapPresetId !== undefined && !['green_plains','mountain_valley','coastal_city','monumental_coast','tropical_island','rural_region','great_rivers','desert_oasis'].includes(city.mapPresetId)) return invalid();
  for (const key of ['sandboxMode','economicTestMode','populationSimEnabled','urbanNeedsEnabled','showBuildingAlerts','reached100PopXp'] as const) {
    if (city[key] !== undefined && typeof city[key] !== 'boolean') return invalid();
  }
  for (const key of ['cityLevel','cityXp','timeOfDayMinutes','lastSatisfactionPct','regionalLayoutVersion'] as const) {
    if (city[key] !== undefined && !quantity(city[key])) return invalid();
  }
  if (!city.tiles.every((tile, i) => tile.x === i % city.mapSize && tile.y === Math.floor(i / city.mapSize) && sensibleKey(tile.districtId) &&
    typeof tile.hasNaturalTree === 'boolean' && finite(tile.treeSeed) && (tile.treeSpecies === undefined || (quantity(tile.treeSpecies) && tile.treeSpecies < 255 && Number.isInteger(tile.treeSpecies))) &&
    (tile.elevationNoise === undefined || finite(tile.elevationNoise)))) return invalid();
  const buildingUids = new Set<string>();
  if (city.buildings.length > city.tiles.length) return invalid();
  for (const b of city.buildings) {
    if (!sensibleKey(b.uid) || buildingUids.has(b.uid) || !sensibleKey(b.defId) || !Object.hasOwn(BUILDING_MAP, b.defId) || !coord(b.x) || !coord(b.y) || !quantity(b.level) || !quantity(b.residents) || !quantity(b.builtAtTick) || !finite(b.variantSeed) || !finite(b.health)) return invalid();
    if (b.rotation !== undefined && ![0,1,2,3].includes(b.rotation)) return invalid();
    if (b.workers !== undefined && !quantity(b.workers)) return invalid();
    if (![b.powered,b.watered,b.roadConnected].every(value => typeof value === 'boolean')) return invalid();
    if (b.workMode != null && b.workMode !== 'new' && b.workMode !== 'upgrade') return invalid();
    for (const key of ['upgradeStartedAt','upgradeDurationMs','upgradeTargetLevel','workElapsedMs'] as const) if (b[key] != null && !quantity(b[key])) return invalid();
    buildingUids.add(b.uid);
  }
  if (city.districtFactions !== undefined && (!record(city.districtFactions) || !Object.entries(city.districtFactions).every(([k,v]) => sensibleKey(k) && ['player','neutral','rival_north','rival_east'].includes(String(v))))) return invalid();
  if (city.districtNames !== undefined && (!record(city.districtNames) || !Object.entries(city.districtNames).every(([k,v]) => sensibleKey(k) && typeof v === 'string' && v.length <= 200))) return invalid();
  for (const key of ['unlockedSectorIds','claimedMissionIds','claimedPopulationMilestones'] as const) if (city[key] !== undefined && !stringList(city[key])) return invalid();
  if (city.claimedLevelRewards !== undefined && (!Array.isArray(city.claimedLevelRewards) || !city.claimedLevelRewards.every(quantity))) return invalid();
  if (city.taxRates !== undefined && (!record(city.taxRates) || !['residential','commercial','industrial'].every(k => finite((city.taxRates as unknown as Record<string, unknown>)[k])))) return invalid();
  if (city.customDistricts !== undefined && (!Array.isArray(city.customDistricts) || !city.customDistricts.every(d => d && sensibleKey(d.id) && sensibleKey(d.name) && Array.isArray(d.tileKeys) && d.tileKeys.every(tileKey)))) return invalid();
  if (city.utilityNetworks !== undefined) {
    if (!record(city.utilityNetworks)) return invalid();
    const permitted = { power: ['pole','tower','cable','underground','substation'], water:[true], sewage:[true], internet:['fiber','antenna'] };
    for (const [kind, network] of Object.entries(city.utilityNetworks)) {
      if (!Object.hasOwn(permitted,kind) || !record(network) || !Object.entries(network).every(([key,value]) => tileKey(key) && (permitted[kind as keyof typeof permitted] as unknown[]).includes(value))) return invalid();
    }
  }
  if (city.propertyAssets !== undefined && (!Array.isArray(city.propertyAssets) || !city.propertyAssets.every(a => a && sensibleKey(a.id) && sensibleKey(a.refId) && ['building','land'].includes(a.assetKind) && sensibleKey(a.cityId) && typeof a.label === 'string' && [a.originalPrice,a.upgradesInvested,a.estimatedValue,a.virtualDay,a.currentLevel].every(quantity) && date(a.acquiredAt)))) return invalid();
  if (city.financialHistory !== undefined && (!Array.isArray(city.financialHistory) || !city.financialHistory.every(tx => tx && sensibleKey(tx.id) && date(tx.timestamp) && finite(tx.amount) && finite(tx.balanceAfter) && quantity(tx.virtualDay) && typeof tx.description === 'string' && typeof tx.category === 'string'))) return invalid();
  if (city.busLines !== undefined && (!Array.isArray(city.busLines) || !city.busLines.every(l => l && sensibleKey(l.id) && sensibleKey(l.name) && stringList(l.stopUids) && typeof l.color === 'string'))) return invalid();
  if (city.cityHistory !== undefined && (!Array.isArray(city.cityHistory) || !city.cityHistory.every(point => point && ['day','population','powerProduced','powerConsumed','waterProduced','waterConsumed','sewageProduced','sewageConsumed','avgPollution','avgLandValue'].every(k => finite((point as unknown as Record<string,unknown>)[k]))))) return invalid();
  // Não aceita URLs externas ou SVG para a imagem de um backup de terceiros.
  if (typeof city.thumbnail !== 'string' || city.thumbnail.length >= 65_000 || !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(city.thumbnail)) city.thumbnail = undefined;
  return city;
}

export function importCityBackup(json: string): Promise<CitySummary> {
  return enqueue(async () => {
    await initializeCityStorage();
    const city = validateBackup(json);
    const id = prefix + crypto.randomUUID();
    const newCityId = `city_${crypto.randomUUID()}`;
    const assetIds = new Map<string,string>();
    const now = new Date().toISOString();
    const copy: CityFile = {
      ...city, cityId: newCityId, createdAt: now, savedAt: now, lastAccess: now,
      territory: typeof city.territory === 'string' && city.territory !== MULTIPLAYER_SESSION_TERRITORY ? city.territory.slice(0, 80) : 'Vale Verde',
      propertyAssets: city.propertyAssets?.map(asset => {
        const newId = asset.assetKind === 'land' ? `land_${newCityId}_${asset.refId}` : asset.id;
        assetIds.set(asset.id, newId);
        return { ...asset, cityId: newCityId, id: newId };
      }),
      financialHistory: city.financialHistory?.map(tx => ({ ...tx, refId: tx.refId ? assetIds.get(tx.refId) ?? tx.refId : undefined })),
    };
    await mutateCity(id, previous => {
      if (previous) throw new Error('Identificador de cidade em uso. Tente importar novamente.');
      return copy;
    });
    return summarize(id, copy);
  });
}

type ChallengeKind = 'daily' | 'event';
export interface CityChallenge {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  reward: number;
  xpReward: number;
  claimed: boolean;
  available: boolean;
  kind: ChallengeKind;
}
const challengeSpecs = [
  { key:'bairro', kind:'daily', title:'Bairro em funcionamento', description:'Mantenha 3 moradias construídas.', target:3, reward:1500, measure:(s:CityIndexEntry)=>s.residentialUnits },
  { key:'energia', kind:'daily', title:'Serviços essenciais', description:'Mantenha uma fonte de energia e uma de água construídas.', target:2, reward:2000, measure:(s:CityIndexEntry)=>Number(s.energyUnits>0)+Number(s.waterUnits>0) },
  { key:'populacao', kind:'daily', title:'Cidade acolhedora', description:'Alcance pelo menos 50 habitantes na sua cidade.', target:50, reward:3000, measure:(s:CityIndexEntry)=>s.population },
  { key:'verde', kind:'event', title:'Semana da Cidade Verde', description:'Mantenha 5 parques, decorações ou instalações sustentáveis.', target:5, reward:7500, measure:(s:CityIndexEntry)=>s.greenUnits },
  { key:'territorio', kind:'event', title:'Festival de Expansão', description:'Libere 3 áreas além das iniciais do mapa.', target:3, reward:10000, measure:(s:CityIndexEntry)=>Math.max(0,s.unlockedSectors-getStarterSectorIds(s.size).length) },
] as const;

function periodKey(kind: ChallengeKind, now: Date): string {
  const date = new Date(now);
  if (kind === 'event') date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}

function challengesFor(summary: CityIndexEntry, now = new Date()): CityChallenge[] {
  return challengeSpecs.map(def => {
    const id = `central_${def.kind}_${def.key}_${periodKey(def.kind,now)}`;
    const claimed = summary.claimedChallenges.includes(id);
    const current = Math.min(def.target, def.measure(summary));
    return { id, title: def.title, description: def.description, target: def.target, reward: def.reward, xpReward: Math.round(def.reward / 20), kind: def.kind, current, claimed, available: current >= def.target && !claimed };
  });
}

export function getCityChallenges(cityId: string): CityChallenge[] {
  if (typeof indexedDB === 'undefined') refreshLegacyIndex();
  const summary = cityIndex.get(cityId);
  return summary && summary.territory !== MULTIPLAYER_SESSION_TERRITORY ? challengesFor(summary) : [];
}

export function claimCityChallenge(cityId: string, challengeId: string): Promise<CitySummary> {
  return enqueue(async () => {
    await initializeCityStorage();
    if (cityId === active) throw new Error('Volte à Central e salve a cidade antes de resgatar a recompensa.');
    await mutateCity(cityId, previous => {
      if (!previous || previous.territory === MULTIPLAYER_SESSION_TERRITORY) throw new Error('Cidade não encontrada.');
      const challenge = challengesFor(summarize(cityId,previous)).find(c=>c.id===challengeId);
      if (!challenge?.available) throw new Error('Desafio indisponível, incompleto ou já resgatado.');
      const now = new Date().toISOString();
      return { ...applyCentralReward(previous, challenge.id, challenge.title, challenge.reward, now), savedAt: now };
    });
    return cityIndex.get(cityId)!;
  });
}

function applyCentralReward<T extends SaveDataV1>(data: T, id: string, title: string, reward: number, now: string): T {
  const progress = applyCityXpGain(data.cityLevel ?? 1, data.cityXp ?? 0, Math.round(reward / 20), data.claimedLevelRewards ?? []);
  let money = data.money + reward;
  const history = [...(data.financialHistory ?? [])];
  if (!history.some(tx => tx.id === id)) history.push({ id, virtualDay: data.day, timestamp: now, amount: reward, balanceAfter: money, description: `Recompensa da Central: ${title}`, category: 'level_reward' });
  for (const entry of progress.newRewards) {
    money += entry.amount;
    history.push({ id: `${id}_nivel_${entry.level}`, virtualDay: data.day, timestamp: now, amount: entry.amount, balanceAfter: money, description: `Recompensa de marco — Nível ${entry.level}`, category: 'level_reward' });
  }
  return { ...data, money, cityLevel: progress.level, cityXp: progress.xp, claimedLevelRewards: [...(data.claimedLevelRewards ?? []), ...progress.newRewards.map(r => r.level)], claimedMissionIds: [...new Set([...(data.claimedMissionIds ?? []), id])], financialHistory: history.slice(-250) };
}

/** Não duplica nem perde créditos resgatados em outra aba enquanto uma cidade estava aberta. */
function preserveCentralRewards(data: SaveDataV1, previous: CityFile | null): SaveDataV1 {
  if (!previous) return data;
  const received = new Set(data.claimedMissionIds ?? []);
  const missing = (previous.claimedMissionIds ?? []).filter(id => typeof id === 'string' && id.startsWith('central_') && !received.has(id));
  if (!missing.length) return data;
  let result = data;
  for (const id of new Set(missing)) {
    const def = challengeSpecs.find(spec => id.startsWith(`central_${spec.kind}_${spec.key}_`) && /_\d{4}-\d{2}-\d{2}$/.test(id));
    if (!def) continue;
    result = applyCentralReward(result, id, def.title, def.reward, previous.savedAt);
  }
  return result;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  unlocked: boolean;
}

export function computeAchievements(): AchievementItem[] {
  if (typeof indexedDB === 'undefined') refreshLegacyIndex();
  const files = [...cityIndex.values()];
  const cityCount = files.length;
  let maxBuildings = 0;
  let totalBuildings = 0;
  let maxMapSize = 0;
  let maxGreenUnits = 0;
  let maxResUnits = 0;

  for (const city of files) {
    totalBuildings += city.count;
    maxBuildings = Math.max(maxBuildings, city.count);
    maxMapSize = Math.max(maxMapSize, city.size);
    maxGreenUnits = Math.max(maxGreenUnits, city.greenUnits);
    maxResUnits = Math.max(maxResUnits, city.residentialUnits);
  }

  return [
    {
      id: 'first_city',
      title: 'Minha primeira cidade',
      description: 'Fundar sua primeira cidade no Domínio dos Distritos.',
      current: Math.min(1, cityCount),
      target: 1,
      unlocked: cityCount >= 1,
    },
    {
      id: 'first_neighborhood',
      title: 'Primeiro bairro',
      description: 'Construir pelo menos 10 obras ou vias em uma única cidade.',
      current: Math.min(10, maxBuildings),
      target: 10,
      unlocked: maxBuildings >= 10,
    },
    {
      id: 'metropolis',
      title: 'Grande metrópole',
      description: 'Alcançar 15 empreendimentos residenciais ou megaconstruções em uma cidade.',
      current: Math.min(15, maxResUnits),
      target: 15,
      unlocked: maxResUnits >= 15,
    },
    {
      id: 'sustainable_city',
      title: 'Cidade sustentável',
      description: 'Instalar 3 parques, decorações verdes, energia limpa ou reciclagem.',
      current: Math.min(3, maxGreenUnits),
      target: 3,
      unlocked: maxGreenUnits >= 3,
    },
    {
      id: 'real_estate_empire',
      title: 'Império imobiliário',
      description: 'Somar 25 construções em todas as suas cidades salvas.',
      current: Math.min(25, totalBuildings),
      target: 25,
      unlocked: totalBuildings >= 25,
    },
    {
      id: 'district_master',
      title: 'Mestre dos distritos',
      description: 'Criar 2 cidades diferentes ou iniciar um território Médio/Grande (48×48+).',
      current: Math.min(2, maxMapSize >= 48 ? 2 : cityCount),
      target: 2,
      unlocked: cityCount >= 2 || maxMapSize >= 48,
    },
  ];
}

export const cityStorage = {
  async save(data: SaveDataV1) {
    const id = active;
    const territory = pendingTerritoryName;
    if (!id) return;
    let snapshot: string | undefined;
    if (!pendingSlots.has(id) && thumbnailProvider) {
      try {
        const captured = thumbnailProvider();
        if (captured && captured.length < 65_000) snapshot = captured;
      } catch { /* A miniatura é opcional. */ }
    }
    return enqueue(async () => {
      await initializeCityStorage();
      await mutateCity(id, previous => {
        const fresh = pendingSlots.has(id);
        if (!previous && !fresh) throw new Error('Esta cidade foi excluída em outra aba.');
        return {
          ...preserveCentralRewards(data, previous),
          createdAt: previous?.createdAt ?? (fresh ? data.savedAt : undefined),
          lastAccess: previous?.lastAccess ?? data.savedAt,
          territory: previous?.territory ?? (fresh ? territory : 'Território original'),
          thumbnail: snapshot ?? previous?.thumbnail,
        };
      });
      pendingSlots.delete(id);
    });
  },
  async load() {
    const id = active;
    if (!id) return null;
    return enqueue(async () => {
      await initializeCityStorage();
      return readCity(id);
    });
  },
  async clear() {
    const id = active;
    if (!id || pendingSlots.has(id)) return;
    await enqueue(async () => {
      await initializeCityStorage();
      await mutateCity(id, () => null);
      try { localStorage.removeItem(id); } catch { /* Registro principal removido. */ }
      // Limpar a cidade ativa significa começar novamente no mesmo slot.
      pendingSlots.add(id);
    });
  },
  hasSave() { return !!active && cityIndex.has(active); },
};
