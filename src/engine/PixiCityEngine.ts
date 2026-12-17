import { homeLights } from '../data/homeLights';
import { buildVesselPath } from './vesselNavigation';
import { MARITIME_TERMINAL_BY_VESSEL } from './maritimeEconomy';
import { renderCoastalWall } from './coastalWall';
import {
  Application,
  Assets,
  ColorMatrixFilter,
  Container,
  Graphics,
  GraphicsContext,
  Sprite,
  Text,
  TextStyle,
  Texture,
  TextureStyle,
  Ticker,
} from 'pixi.js';
import { BUILDING_MAP } from '../data/buildings';
import type { ActiveDisaster, PendingDisaster } from '../data/cityNews';
import { DISTRICT_TEMPLATES, MAP_SIZE } from '../data/districts';
import { SPRITE_METRICS } from '../data/spriteMetrics';
import { computeAutoRotation } from '../store/useGameStore';
import type {
  BuildingDefinition,
  BuildingRotation,
  BusLine,
  CameraState,
  CityInfraSimulation,
  CustomDistrict,
  DistrictData,
  GameSpeed,
  InfraBuildTool,
  InfraLayerView,
  MapPresetId,
  NeedKey,
  PlacedBuilding,
  PlacementCheck,
  RemotePeer,
  RoadVariant,
  TileData,
  ToolMode,
  UtilityNetworksState,
  WeatherType,
} from '../types/game';
import {
  HALF_H,
  HALF_W,
  TILE_HEIGHT,
  TILE_WIDTH,
  getIsoDepth,
  getTileDiamondPoints,
  gridToWorld,
  worldToGrid,
} from './isoMath';
import {
  getBuildingFootprint,
  getCenteredPlacementOrigin,
  getFootprintTiles,
  getFootprintPerimeterNeighbors,
} from './footprint';
import { chooseCitizenThought } from './citizenThoughts';
import { getTileIndex, organicNoise } from './mapGenerator';
import { getRailwayLayout, RAIL_TRACK_ID } from './railway';
import {
  getLayerWidth,
  getRoadStyle,
  getSharedEdgeWidth,
  roadsCanConnect,
  type RoadLayerKind,
} from './roadNetwork';
import { trafficPose, isFollowingVehicle } from './trafficMotion';
import { getServiceCoverageSpec } from './serviceCoverage';
import {
  getGraphicsSettings,
  getQualityResolution,
  getTextureAnisotropy,
  type GraphicsSettings,
} from './graphicsSettings';
import { ambientAudio } from './ambientAudio';
import { triggerHaptic } from './haptics';
import { playSound } from './soundEngine';
import { indexTreeTiles, shouldDrawTree, treeChunkBounds, treeRenderDensity } from './treeRenderIndex';
import { getBuildingWorkStatus } from './constructionStages';
import { CUSTOM_DISTRICT_TYPE_META } from './customDistricts';
import {
  getExpansionSectors,
  getSectorIdForTile,
  isTileInUnlockedSector,
} from './territorialExpansion';

export interface EngineCallbacks {
  onTileClick: (gx: number, gy: number) => void;
  onTileDragAction: (gx: number, gy: number) => void;
  onEyedropperPick?: (gx: number, gy: number) => void;
  onRoadPathCommit: (coords: Array<{ x: number; y: number }>, defId: string) => void;
  onInfraPathCommit?: (coords: Array<{ x: number; y: number }>) => void;
  onDragPathPreview?: (coords: Array<{ x: number; y: number }>) => void;
  onHoverChange: (gx: number | null, gy: number | null) => void;
  onCameraChange: (cam: CameraState) => void;
  onVehicleCountChange?: (count: number) => void;
  canPlaceCheck: (gx: number, gy: number, defId: string) => PlacementCheck;
  canMoveCheck: (gx: number, gy: number, uid: string) => PlacementCheck;
}

export interface EngineRenderSnapshot {
  mapSize?: number;
  mapPresetId?: MapPresetId;
  tiles: TileData[];
  buildings: Record<string, PlacedBuilding>;
  districts: Record<string, DistrictData>;
  toolMode: ToolMode;
  selectedBuildId: string | null;
  manualBuildRotation?: BuildingRotation | null;
  movingBuildingUid: string | null;
  selectedTile: { x: number; y: number } | null;
  showDistrictsOverlay: boolean;
  showOccupancyOverlay?: boolean;
  showCoverageOverlay?: boolean;
  customDistricts?: Record<string, CustomDistrict>;
  activeCustomDistrictId?: string | null;
  districtBrushSize?: 1 | 3;
  unlockedSectorIds?: string[];
  selectedLockedSectorId?: string | null;
  utilityNetworks?: UtilityNetworksState;
  infraSim?: CityInfraSimulation;
  activeInfraLayer?: InfraLayerView;
  activeInfraTool?: InfraBuildTool;
  showBuildingAlerts?: boolean;
  busLines?: BusLine[];
  isNightMode: boolean;
  timeOfDayMinutes?: number;
  weather?: WeatherType;
  speed: GameSpeed;
  population: number;
  remotePeers?: Record<string, RemotePeer>;
  terrainBrushSize?: 1 | 3 | 5;
  activeDisasters?: ActiveDisaster[];
  pendingDisasters?: PendingDisaster[];
  terrainVersion?: number;
}

type VehicleKind =
  | 'military_transport'
  | 'sedan'
  | 'suv'
  | 'taxi'
  | 'truck'
  | 'bus'
  | 'police'
  | 'fire'
  | 'ambulance'
  | 'works'
  | 'garbage';

interface SignalIntersection {
  x: number;
  y: number;
  key: string;
  phaseOffset: number;
}

interface TrafficVehicle {
  id: number;
  kind: VehicleKind;
  prevX: number;
  prevY: number;
  currX: number;
  currY: number;
  nextX: number;
  nextY: number;
  progress: number; // 0..1 along curr tile curve
  baseSpeed: number; // tiles per second (calm realistic speed)
  currentSpeed: number; // smoothly accelerated/braked speed
  color: number;
  accentColor: number;
  // Last computed world pos & heading for collision avoidance
  wx: number;
  wy: number;
  ux: number;
  uy: number;
  // Estado funcional para caminhões de coleta de lixo
  garbageLoad?: number;
  garbageMax?: number;
  homeX?: number;
  homeY?: number;
  returning?: boolean;
  blockedSeconds?: number;
}

interface TreeInstance {
  container: Container;
  canopy: Container;
  ground: Graphics;
  groundVariant: number;
  seed: number;
  species: number;
  phase: number;
  swayAmp: number;
}

interface SidewalkPedestrian {
  currX: number;
  currY: number;
  nextX: number;
  nextY: number;
  progress: number;
  side: 1 | -1;
  speed: number;
  shirtColor: number;
  pantsColor: number;
  phase: number;
  route?: Array<{ x: number; y: number }>;
  routeIdx?: number;
  pauseTimer?: number;
  headingHome?: boolean;
  homeKey?: string;
  visit?: { x: number; y: number; duration: number };
}

interface FerryService {
  path: Array<{ x: number; y: number }>;
  startedAt: number;
  seed: number;
}

const SIDEWALK_ROADS = new Set(['residential', 'street', 'avenue', 'dual_avenue', 'boardwalk']);
const PEDESTRIAN_SHIRTS = [0xf59e0b, 0x38bdf8, 0xec4899, 0xf8fafc, 0x2dd4bf, 0xe86b4c];

interface BusLineRunner {
  lineId: string;
  color: number;
  route: Array<{ x: number; y: number }>;
  idx: number;
  dir: 1 | -1;
  t: number;
  pauseTimer: number;
}

const SEDAN_COLORS = [0xe2e8f0, 0xdc2626, 0x2563eb, 0xf8fafc, 0x059669, 0x475569, 0xea580c, 0x7c3aed];
const SUV_COLORS = [0x334155, 0x1e3a5f, 0x991b1b, 0xf1f5f9, 0x0f766e, 0x52525b];
const TRUCK_CAB_COLORS = [0x1d4ed8, 0xdc2626, 0xd97706, 0x047857, 0x334155];
const BUS_COLORS = [0x0284c7, 0x16a34a, 0xd97706, 0x2563eb];

function shadeColor(hex: number, factor: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 0xff) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 0xff) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 0xff) * factor)));
  return (r << 16) | (g << 8) | b;
}

export const MIN_ZOOM = 0.24;
const TRAM_SPRITE_PATH = '/sprites/new-city/vlt-vermelho.webp';
// Quaternius Train Pack: each image is a real orthographic render of the same mesh.
// All four directions share the same ground pivot, so the wheels remain centered on rail turns.
const KIT_TRAIN_ANGLES = [0, 90, 180, 270] as const;
const KIT_TRAIN_TEXTURES = KIT_TRAIN_ANGLES.map((angle) => `/sprites/kits/quat-highspeed-front-${angle}.webp`);
const KIT_TRAIN_FLEETS = [
  {
    front: KIT_TRAIN_ANGLES.map((angle) => `/sprites/kits/quat-highspeed-front-${angle}.webp`),
    wagon: KIT_TRAIN_ANGLES.map((angle) => `/sprites/kits/quat-highspeed-wagon-${angle}.webp`),
  },
  {
    front: KIT_TRAIN_ANGLES.map((angle) => `/sprites/kits/quat-cargotrain-front-${angle}.webp`),
    wagon: KIT_TRAIN_ANGLES.map((angle) => `/sprites/kits/quat-cargotrain-container-${angle}.webp`),
  },
  {
    front: KIT_TRAIN_ANGLES.map((angle) => `/sprites/kits/quat-locomotive-front-${angle}.webp`),
    wagon: KIT_TRAIN_ANGLES.map((angle) => `/sprites/kits/quat-locomotive-wagon-${angle}.webp`),
  },
] as const;
const KIT_ALL_TRAIN_TEXTURES = KIT_TRAIN_FLEETS.flatMap((fleet) => [...fleet.front, ...fleet.wagon]);
const MECH_FOLD_FRAME_TEXTURES = Array.from(
  { length: 12 },
  (_, i) => `/sprites/kits/mech-robot-fold-${i}.webp`
);
const KIT_TRAIN_GROUND_ANCHOR = { x: 0.5, y: 0.6875 };
const KIT_TRAIN_LENGTH_PX = 208.65;
const KIT_STREETLIGHT_TEXTURE = '/sprites/kits/kenney-roads-light-square.webp';
// Ground contact midpoint and axis between the visible wheelsets in the tram texture.
const TRAM_WHEEL_ANCHOR = { x: 290 / 512, y: 236 / 355 };
const TRAM_WHEEL_ANGLE = Math.atan2(-150, 284);
const TRAM_TILES_PER_SECOND = 0.75;
export const INITIAL_ZOOM = 0.68;
export const MAX_ZOOM = 2.65;

function lerpColor(c1: number, c2: number, t: number): number {
  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;
  const r2 = (c2 >> 16) & 0xff;
  const g2 = (c2 >> 8) & 0xff;
  const b2 = c2 & 0xff;
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return (r << 16) | (g << 8) | b;
}

export class PixiCityEngine {
  private app: Application;
  private hostEl: HTMLElement;
  private callbacks: EngineCallbacks;

  private worldContainer = new Container();
  private terrainLayer = new Container();
  private occupancyLayer = new Container();
  private placementGridLayer = new Container();
  private districtLayer = new Container();
  private coverageLayer = new Container();
  private infraOverlayLayer = new Container();
  private expansionLayer = new Container();
  private expansionLabelsLayer = new Container();
  private districtLabelsLayer = new Container();
  private roadLayer = new Container();
  private wastePileLayer = new Container();
  private trafficLayer = new Container();
  private objectLayer = new Container();
  private lampLayer = new Container();
  private kitStreetlightLayer = new Container();
  private nightLayer = new Container();
  private lightGlowLayer = new Container();
  private progressLayer = new Container();
  private buildingAlertLabelsLayer = new Container();
  private overlayLayer = new Container();
  private remotePeersLayer = new Container();

  private terrainGfx = new Graphics();
  private regionalMountainLayer = new Container({ sortableChildren: true });
  private naturalDetailLayer = new Container({ sortableChildren: true });
  private naturalDetailChunks = new Map<string, Array<{ id: number; texturePath: string; x: number; y: number; width: number; seed: number }>>();
  private naturalDetailSprites = new Map<number, Sprite>();
  private naturalDetailSignature = '';
  private nextNaturalDetailId = 0;
  private waterFxGfx = new Graphics();
  private occupancyGfx = new Graphics();
  private placementGridGfx = new Graphics();
  private districtBorderGfx = new Graphics();
  private coverageGfx = new Graphics();
  private infraOverlayGfx = new Graphics();
  private surfaceUtilityGfx = new Graphics();
  private buildingAlertsGfx = new Graphics();
  private expansionGfx = new Graphics();
  private roadGfx = new Graphics();
  private wetRoadGfx = new Graphics();
  private wastePilesHash = '';
  private lastWasteSnapshot?: EngineRenderSnapshot;
  private wastePileChunks: Array<{ graphic: Graphics; x: number; y: number }> = [];
  private railwayGfx = new Graphics();
  private railwayTrafficLayer = new Container({ sortableChildren: true });
  private railwaySignature = '';
  private railwayTime = 0;
  private ferrySignature = '';
  private ferryTiles?: TileData[];
  private ferryServices: FerryService[] = [];
  private pedHomeNodes: Array<{ x: number; y: number }> = [];
  private homeEntrances = new Map<string, { x: number; y: number }>();
  private destinationEntrances = new Map<string, { x: number; y: number }>();
  private pedestrianDestinations = new Set<string>();
  private railServices: Array<{
    path: ReturnType<typeof gridToWorld>[];
    graphic: Graphics;
    cars: Sprite[];
    startedAt: number;
  }> = [];
  private lampGfx = new Graphics();
  private signalGfx = new Graphics();
  private trafficGfx = new Graphics();
  private nightTintGfx = new Graphics();
  private windowLightGfx = new Graphics();
  private lightGlowGfx = new Graphics();
  private carLightGfx = new Graphics();
  private buildFxGfx = new Graphics();
  private atmosphereGfx = new Graphics();
  private progressGfx = new Graphics();
  private placementHint = new Text({
    text: '',
    style: new TextStyle({
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 13,
      fontWeight: '700',
      fill: 0xffe4de,
      stroke: { color: 0x16161d, width: 5, join: 'round' },
      wordWrap: true,
      wordWrapWidth: 270,
    }),
  });
  private hoverGfx = new Graphics();
  private selectionGfx = new Graphics();
  private ghostSprite: Sprite | null = null;
  private districtLabels: Text[] = [];
  private waterWaypoints: Array<{ x: number; y: number }> = [];
  private waterShoreSegments: Array<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    nx: number;
    ny: number;
    isBeach: boolean;
    phase: number;
  }> = [];
  private waterSparklePts: Array<{ x: number; y: number; phase: number }> = [];
  private beachGuests: Array<{ sandX: number; sandY: number; swimX: number; swimY: number; seed: number; priority: number }> = [];
  private fireworks: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: number;
    age: number;
    life: number;
  }> = [];
  private meteorImpacts: Array<{
    x: number;
    y: number;
    progress: number;
    shockwave: number;
    dustSpawned: boolean;
  }> = [];
  private cameraShakeTime = 0;
  private cameraShakeOffsetX = 0;
  private cameraShakeOffsetY = 0;
  private onDisasterFx = (ev: Event) => {
    if (this.destroyed || !this.initialized) return;
    const detail = (ev as CustomEvent<ActiveDisaster>).detail;
    if (!detail) return;
    const pt = gridToWorld(detail.x, detail.y);
    if (detail.kind === 'meteor') {
      this.meteorImpacts.push({
        x: pt.x,
        y: pt.y,
        progress: 0,
        shockwave: 0,
        dustSpawned: false,
      });
    } else if (detail.kind === 'fire' || detail.kind === 'windstorm') {
      this.spawnBuildDust(pt.x, pt.y, 44);
    }
  };
  private onCityCelebration = () => {
    if (this.destroyed || !this.initialized) return;
    const cx = (this.app.screen.width / 2 - this.worldContainer.x) / this.zoom;
    const cy = (this.app.screen.height / 2 - this.worldContainer.y) / this.zoom;
    const palette = [0xfbbf24, 0x38bdf8, 0x34d399, 0xf472b6, 0xa78bfa, 0xfef08a];
    for (let burst = 0; burst < 4; burst++) {
      const bx = cx + (Math.random() - 0.5) * 420;
      const by = cy - 40 + (Math.random() - 0.5) * 220;
      const col = palette[burst % palette.length];
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * Math.PI * 2 + Math.random() * 0.25;
        const spd = 75 + Math.random() * 115;
        this.fireworks.push({
          x: bx,
          y: by,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          color: col,
          age: -burst * 0.28,
          life: 1.05 + Math.random() * 0.45,
        });
      }
    }
  };
  private graphicsSettings: GraphicsSettings = getGraphicsSettings();
  private atmosphereFilter = new ColorMatrixFilter({ resolution: 'inherit', antialias: 'inherit' });
  private adaptiveResFactor = 1.0;
  private adaptiveFpsAccum = 0;
  private adaptiveFpsFrames = 0;
  private adaptiveLastCheckMs = 0;
  private sunShadowPose = { offsetX: 0, scaleX: 1, scaleY: 1, skewX: 0, alpha: 1 };
  private applyRendererResolution(): void {
    if (!this.initialized || this.destroyed) return;
    const targetRes = getQualityResolution(
      this.graphicsSettings.quality,
      this.graphicsSettings.resolutionScale,
      this.graphicsSettings.adaptiveQuality ? this.adaptiveResFactor : 1.0
    );
    if (Math.abs(this.app.renderer.resolution - targetRes) >= 0.02) {
      this.app.renderer.resize(this.app.screen.width, this.app.screen.height, targetRes);
    }
  }
  private onGraphicsSettingsChanged = (ev: Event) => {
    const custom = ev as CustomEvent<GraphicsSettings>;
    const previous = this.graphicsSettings;
    this.graphicsSettings = custom.detail ?? getGraphicsSettings();
    if (!this.graphicsSettings.adaptiveQuality) {
      this.adaptiveResFactor = 1.0;
    }
    if (this.initialized && !this.destroyed) {
      this.app.ticker.maxFPS = this.graphicsSettings.maxFps;
    }
    const nextAniso = getTextureAnisotropy(this.graphicsSettings.textureQuality);
    TextureStyle.defaultOptions.scaleMode = 'linear';
    TextureStyle.defaultOptions.maxAnisotropy = nextAniso;
    if (previous.textureQuality !== this.graphicsSettings.textureQuality) {
      for (const tex of Object.values(this.textures)) {
        if (!tex?.source) continue;
        tex.source.maxAnisotropy = nextAniso;
        tex.source.style.update();
      }
    }
    this.applyGraphicsLayerVisibility();
    if (this.initialized && !this.destroyed && this.snapshot) {
      if (
        previous.quality !== this.graphicsSettings.quality ||
        previous.resolutionScale !== this.graphicsSettings.resolutionScale ||
        previous.adaptiveQuality !== this.graphicsSettings.adaptiveQuality
      ) {
        this.applyRendererResolution();
      }
      if (previous.quality !== this.graphicsSettings.quality) {
        this.renderTerrain(this.snapshot.tiles);
        this.updateNaturalTreeVisibility(this.getVisibleWorldBounds(180));
      }
      this.applyAtmosphereGrading(
        Boolean(this.snapshot.isNightMode),
        this.snapshot.timeOfDayMinutes,
        this.snapshot.weather ?? 'sunny'
      );
    }
  };
  private applyGraphicsLayerVisibility(): void {
    const fxOn = this.graphicsSettings.visualEffects;
    this.waterFxGfx.visible = this.graphicsSettings.waterEffects && fxOn;
    this.wetRoadGfx.visible = fxOn;
    this.naturalDetailLayer.visible = this.graphicsSettings.vegetationDetails;
    this.trafficLayer.visible = this.graphicsSettings.groundTraffic;
    this.railwayTrafficLayer.visible = this.graphicsSettings.groundTraffic;
    this.carLightGfx.visible = this.graphicsSettings.groundTraffic && this.graphicsSettings.lightingEffects;
    this.windowLightGfx.visible = this.graphicsSettings.lightingEffects;
    this.lightGlowGfx.visible = this.graphicsSettings.lightingEffects;
    for (const entry of this.objectSprites.values()) {
      const shadow = entry.container.children.find(child => child.label === 'building-shadow');
      if (shadow) shadow.visible = this.graphicsSettings.buildingShadows;
      const ao = entry.container.children.find(child => child.label === 'building-ao');
      if (ao) ao.visible = this.graphicsSettings.buildingShadows;
      const refl = entry.container.children.find(child => child.label === 'building-water-reflection');
      if (refl) refl.visible = this.graphicsSettings.waterEffects;
    }
  }
  private riverBoats: Array<{
    idx: number;
    t: number;
    dir: 1 | -1;
    speed: number;
    kind: 'yacht' | 'ferry' | 'speedboat';
    color: number;
    ux: number;
    uy: number;
  }> = [];
  private skyBirds: Array<{ x: number; y: number; vx: number; vy: number; phase: number; size: number }> = [];
  private skyAircraft: Array<{
    kind: 'airliner' | 'heli' | 'seaplane';
    x: number;
    y: number;
    vx: number;
    vy: number;
    alt: number;
    color: number;
    phase: number;
  }> = [];
  private lastAircraftSignature = '';
  private waterfallOrigin: { x: number; y: number } | null = null;
  private lighthousePos: { x: number; y: number } | null = null;
  private maritimeBuoys: Array<{ x: number; y: number; color: number; phase: number }> = [];
  private followMode: 'off' | 'cinematic' | 'car' | 'boat' | 'aircraft' = 'off';
  private cinematicTourPhase = 0;
  private cloudDrifts: Array<{ x: number; y: number; rx: number; ry: number; speed: number }> = [];
  private rainDrops: Array<{ x: number; y: number; len: number; speed: number }> = [];
  private buildPops = new Map<string, { container: Container; elapsed: number; duration: number }>();
  private dustPuffs: Array<{ x: number; y: number; vx: number; vy: number; r: number; age: number; life: number }> = [];
  private smokePuffs: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    age: number;
    life: number;
    color: number;
  }> = [];
  private fireworkSparks: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
    color: number;
    size: number;
  }> = [];
  private waterSplashes: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
    color: number;
  }> = [];
  private fallingPetals: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
    color: number;
    phase: number;
  }> = [];
  private fxSpawnTimer = 0;
  private fireworkTimer = 0;
  private hasSyncedBuildingsOnce = false;
  private lastDistrictNamesHash = '';
  private lastExpansionHash = '';
  private lastAtmosphereKey = '';
  private spatialAudioTimer = 0;

  private textures: Record<string, Texture> = {};
  private failedTextures = new Map<string, number>();
  private textureFrame = 0;
  private loadingTextures = new Set<string>();
  private objectSprites = new Map<
    string,
    {
      container: Container;
      defId: string;
      spriteKey: string;
      windows?: Graphics;
      spriteRef?: Sprite;
      baseScaleX: number;
      rotation: number;
      level: number;
      hasTexture: boolean;
      workStage: number;
      baseX: number;
      baseY: number;
      centerX: number;
      centerY: number;
      spanW: number;
      spanH: number;
      isAquatic: boolean;
      isFloatingVessel: boolean;
      canSail: boolean;
      sailPath: Array<{ x: number; y: number }>;
      sailTiles?: TileData[];
      sailTerminalSignature?: string;
      bobPhase: number;
    }
  >();
  private treeInstances = new Map<string, TreeInstance>();
  private treeChunks = new Map<string, TileData[]>();
  private treeChunkSignature = '';
  private treeGroundContexts = new Map<number, GraphicsContext>();

  // Traffic simulation state
  private roadAdjacency = new Map<string, Array<{ x: number; y: number }>>();
  private roadVariantByKey = new Map<string, string>();
  private signalIntersections = new Map<string, SignalIntersection>();
  private roadNodes: Array<{ x: number; y: number }> = [];
  private vehicles: TrafficVehicle[] = [];
  private trafficSpawnNodes: Array<{ x: number; y: number; wx: number; wy: number }> = [];
  private trafficBalanceTimer = 0;
  private citizenBubbles: Array<{ root: Container; art: Graphics; caption: Text }> = [];
  private thoughtSlots = 0;
  private thoughtTime = 0;
  private pedestrians: SidewalkPedestrian[] = [];
  private busRunners: BusLineRunner[] = [];
  private lastAlertsHash = '';
  private vehicleIdSeq = 1;
  private elapsedTime = 0;

  private snapshot: EngineRenderSnapshot | null = null;
  private hoverTile: { x: number; y: number } | null = null;

  // Camera state (zoom suave centralizado no cursor, inércia de arraste e pinça mobile)
  private zoom = INITIAL_ZOOM;
  private targetZoom = INITIAL_ZOOM;
  private zoomAnchorScreen: { x: number; y: number } | null = null;
  private targetFocusWorld: { x: number; y: number } | null = null;
  private panVelocity = { x: 0, y: 0 };
  private lastDragMoveTs = 0;
  private pressedPanKeys = new Set<string>();
  private isDragging = false;
  private isPainting = false;
  private isRoadDragging = false;
  private roadDragPath: Array<{ x: number; y: number }> = [];
  private dragMoved = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private lastPaintedKey = '';

  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private lastPinchMid = { x: 0, y: 0 };

  private destroyed = false;
  private initialized = false;
  private lastTilesRef: TileData[] | null = null;
  private lastTerrainVersion = -1;
  private lastPlacementGridMapSize = -1;
  private lastBuildingsRef: Record<string, PlacedBuilding> | null = null;
  private lastRoadStructureHash = '';
  private lastRoadSectorHash = '';
  private lastNightMode: boolean | null = null;

  constructor(hostEl: HTMLElement, callbacks: EngineCallbacks) {
    this.hostEl = hostEl;
    this.callbacks = callbacks;
    this.app = new Application();
  }

  private resizeObserver: ResizeObserver | null = null;

  public captureThumbnail(): string | null {
    if (this.destroyed || !this.initialized) return null;
    try {
      const src = this.app.canvas;
      if (!src || src.width === 0 || src.height === 0) return null;
      const outW = 360;
      const outH = 200;
      const tmp = document.createElement('canvas');
      tmp.width = outW;
      tmp.height = outH;
      const ctx = tmp.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#071523';
      ctx.fillRect(0, 0, outW, outH);
      const srcAspect = src.width / src.height;
      const dstAspect = outW / outH;
      let sx = 0;
      let sy = 0;
      let sw = src.width;
      let sh = src.height;
      if (srcAspect > dstAspect) {
        sw = src.height * dstAspect;
        sx = (src.width - sw) / 2;
      } else {
        sh = src.width / dstAspect;
        sy = (src.height - sh) / 2;
      }
      ctx.drawImage(src, sx, sy, sw, sh, 0, 0, outW, outH);
      return tmp.toDataURL('image/jpeg', 0.72);
    } catch {
      return null;
    }
  }

  async init(initialSnapshot: EngineRenderSnapshot, progress?: (value: number) => void): Promise<void> {
    this.snapshot = initialSnapshot;

    this.graphicsSettings = getGraphicsSettings();
    window.addEventListener('dd:graphics-settings-changed', this.onGraphicsSettingsChanged);
    window.addEventListener('dd:city-celebration', this.onCityCelebration);
    window.addEventListener('dd:disaster-fx', this.onDisasterFx);
    ambientAudio.start();

    // Configura defaults de textura ANTES do carregamento para ativar filtragem linear e anisotropia real na GPU
    TextureStyle.defaultOptions.scaleMode = 'linear';
    TextureStyle.defaultOptions.maxAnisotropy = getTextureAnisotropy(this.graphicsSettings.textureQuality);

    await this.app.init({
      resizeTo: this.hostEl,
      backgroundColor: 0x0b1523,
      antialias: this.graphicsSettings.antialias,
      autoDensity: true,
      resolution: getQualityResolution(
        this.graphicsSettings.quality,
        this.graphicsSettings.resolutionScale,
        this.adaptiveResFactor
      ),
      preference: 'webgl',
      preserveDrawingBuffer: true,
    });

    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }

    this.hostEl.appendChild(this.app.canvas);
    this.app.canvas.style.display = 'block';
    this.app.canvas.style.width = '100%';
    this.app.canvas.style.height = '100%';
    this.app.canvas.style.touchAction = 'none';

    this.objectLayer.sortableChildren = true;
    this.terrainLayer.addChild(this.terrainGfx, this.naturalDetailLayer, this.regionalMountainLayer, this.waterFxGfx);
    this.occupancyLayer.addChild(this.occupancyGfx);
    this.occupancyLayer.visible = false;
    this.placementGridLayer.addChild(this.placementGridGfx);
    this.districtLayer.addChild(this.districtBorderGfx);
    this.coverageLayer.addChild(this.coverageGfx);
    this.coverageLayer.visible = false;
    this.infraOverlayLayer.addChild(this.infraOverlayGfx);
    this.infraOverlayLayer.visible = false;
    this.expansionLayer.addChild(this.expansionGfx);
    this.wetRoadGfx.visible = false;
    this.roadLayer.addChild(this.roadGfx, this.wetRoadGfx, this.railwayGfx, this.wastePileLayer);
    this.trafficLayer.addChild(this.trafficGfx);
    this.lampLayer.addChild(this.kitStreetlightLayer, this.lampGfx, this.signalGfx, this.surfaceUtilityGfx, this.buildFxGfx);
    this.nightLayer.addChild(this.nightTintGfx);
    this.lightGlowLayer.blendMode = 'add';
    this.windowLightGfx.blendMode = 'add';
    this.lightGlowGfx.blendMode = 'add';
    this.carLightGfx.blendMode = 'add';
    this.lightGlowLayer.addChild(this.windowLightGfx, this.lightGlowGfx, this.carLightGfx);
    this.progressLayer.addChild(
      this.progressGfx,
      this.buildingAlertsGfx,
      this.buildingAlertLabelsLayer,
      this.atmosphereGfx
    );
    this.overlayLayer.addChild(this.selectionGfx, this.hoverGfx, this.remotePeersLayer);
    this.initLivingSkyEntities();

    this.worldContainer.addChild(
      this.terrainLayer,
      this.occupancyLayer,
      this.placementGridLayer,
      this.districtLayer,
      this.coverageLayer,
      this.roadLayer,
      this.trafficLayer,
      this.railwayTrafficLayer,
      this.objectLayer,
      this.lampLayer,
      this.nightLayer,
      this.lightGlowLayer,
      this.infraOverlayLayer,
      this.progressLayer,
      this.overlayLayer,
      this.expansionLayer,
      this.expansionLabelsLayer,
      this.districtLabelsLayer
    );
    this.placementHint.visible = false;
    this.app.stage.addChild(this.worldContainer, this.placementHint);
    this.applyGraphicsLayerVisibility();

    await this.preloadSprites(initialSnapshot, progress);
    if (this.destroyed) return;

    this.initialized = true;
    const initMapN = initialSnapshot.mapSize ?? MAP_SIZE;
    this.buildPlacementGrid(initMapN);
    this.buildDistrictOverlay();
    this.buildNightTint(false, initMapN);
    this.syncState(initialSnapshot, true);
    this.resetCameraView(true);
    this.bindInputEvents();

    this.app.ticker.maxFPS = this.graphicsSettings.maxFps;
    this.app.ticker.add(this.onTick);
    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.hostEl);
    }
  }

  private async preloadSprites(scene: EngineRenderSnapshot, progress?: (value: number) => void): Promise<void> {
    // Pré-carrega texturas realistas de terreno/asfalto/árvores + sprites base
    const paths = new Set<string>([
      '/sprites/textures/grass_tile.png',
      '/sprites/textures/ground_organic.png',
      '/sprites/textures/sand_organic.png',
      '/sprites/textures/aerial_rocks_organic.webp',
      '/sprites/textures/coast_sand_organic.webp',
      '/sprites/textures/rocky_terrain_organic.webp',
      '/sprites/textures/water_organic.png',
      '/sprites/textures/regional_mountain_ridge.webp',
      '/sprites/textures/natural_oak.webp',
      '/sprites/textures/natural_rock.webp',
      '/sprites/textures/natural_grass.webp',
      '/sprites/textures/natural_leaf.webp',
      '/sprites/textures/natural_ginger.webp',
      '/sprites/textures/asphalt_tile.png',
      '/sprites/textures/tree_coconut.png',
      '/sprites/textures/tree_emerald.png',
      '/sprites/textures/tree_oak.png',
      '/sprites/textures/tree_pine.png',
      '/sprites/textures/tree_ipe.png',
      '/sprites/textures/kit-tree-1.webp',
      '/sprites/textures/kit-tree-2.webp',
      '/sprites/textures/kit-tree-3.webp',
      '/sprites/textures/kit-tree-pine.webp',
      '/sprites/tree_cluster.png',
      TRAM_SPRITE_PATH,
      ...KIT_ALL_TRAIN_TEXTURES,
      ...MECH_FOLD_FRAME_TEXTURES,
      KIT_STREETLIGHT_TEXTURE,
    ]);
    // Natural props are also drawn outside the construction catalogue.
    for (const name of ['maple-1','birch-1','pine-1','palm-1','rock-1']) {
      paths.add('/sprites/kits/nat-' + name + '.webp');
    }
    paths.add('/sprites/new-city/ipe-amarelo.webp');
    paths.add('/sprites/new-city/sibipiruna.webp');
    for (const building of Object.values(scene.buildings)) {
      const path = this.getSpritePathForLevel(building.defId, building.workMode === 'upgrade'
        ? building.level + 1 : building.level);
      if (path) paths.add(path);
    }
    const queue = Array.from(paths);
    let completed = 0;
    const worker = async () => {
      while (!this.destroyed && queue.length) {
        const p = queue.shift()!;
        try {
          const url = p.includes('?') ? p : `${p}?v=hd17`;
          const tex = await Assets.load<Texture>(url);
          tex.source.autoGenerateMipmaps = true;
          tex.source.scaleMode = 'linear';
          tex.source.maxAnisotropy = getTextureAnisotropy(this.graphicsSettings.textureQuality);
          if (p.includes('grass_tile') || p.includes('asphalt_tile') || p.includes('_organic')) {
            tex.source.addressMode = 'repeat';
          }
          tex.source.style.update();
          tex.source.updateMipmaps();
          this.textures[p] = tex;
        } catch (err) {
          console.warn('[PixiCityEngine] Failed to load sprite:', p, err);
        }
        if (!this.destroyed) progress?.(65 + Math.round(30 * ++completed / paths.size));
      }
    };
    const parallel = this.graphicsSettings.quality === 'low' ? 4 : 8;
    await Promise.all(Array.from({ length: parallel }, worker));
  }

  private ensureTextureLoaded(spritePath: string): Texture | undefined {
    const existing = this.textures[spritePath];
    if (existing) return existing;
    if ((this.failedTextures.get(spritePath) ?? 0) > performance.now() || this.loadingTextures.has(spritePath)) return undefined;

    this.loadingTextures.add(spritePath);
    const url = spritePath.includes('?') ? spritePath : `${spritePath}?v=hd17`;
    void Assets.load<Texture>(url)
      .then((tex) => {
        tex.source.autoGenerateMipmaps = true;
        tex.source.scaleMode = 'linear';
        tex.source.maxAnisotropy = getTextureAnisotropy(this.graphicsSettings.textureQuality);
        tex.source.style.update();
        tex.source.updateMipmaps();
        this.textures[spritePath] = tex;
        this.loadingTextures.delete(spritePath);
        this.failedTextures.delete(spritePath);
        if (!this.destroyed && !this.textureFrame) {
          this.textureFrame = requestAnimationFrame(() => {
            this.textureFrame = 0;
            if (this.destroyed || !this.snapshot) return;
            this.syncBuildings(this.snapshot.buildings, this.snapshot.movingBuildingUid);
            this.renderHoverAndGhost();
          });
        }
      })
      .catch(() => {
        this.failedTextures.set(spritePath, performance.now() + 15000);
        this.loadingTextures.delete(spritePath);
      });
    return undefined;
  }

  private buildPlacementGrid(mapN = this.snapshot?.mapSize ?? MAP_SIZE): void {
    const g = this.placementGridGfx;
    g.clear();
    // Draw subtle grid lines ONLY shown during build/move placement
    for (let i = 0; i <= mapN; i++) {
      const a1 = gridToWorld(i, 0);
      const b1 = gridToWorld(i, mapN);
      g.moveTo(a1.x, a1.y - HALF_H)
        .lineTo(b1.x, b1.y - HALF_H)
        .stroke({ color: 0xffffff, width: 1, alpha: 0.16 });

      const a2 = gridToWorld(0, i);
      const b2 = gridToWorld(mapN, i);
      g.moveTo(a2.x, a2.y - HALF_H)
        .lineTo(b2.x, b2.y - HALF_H)
        .stroke({ color: 0xffffff, width: 1, alpha: 0.16 });
    }
  }

  private initLivingSkyEntities(): void {
    this.skyBirds = Array.from({ length: 7 }, (_, i) => ({
      x: -700 + i * 260,
      y: 260 + (i % 4) * 320,
      vx: 26 + (i % 3) * 8,
      vy: -6 + (i % 3) * 6,
      phase: i * 1.1,
      size: 4.5 + (i % 2) * 1.4,
    }));
    this.cloudDrifts = Array.from({ length: 8 }, (_, i) => ({
      x: -1100 + i * 380,
      y: 120 + (i % 4) * 420,
      rx: 190 + (i % 3) * 65,
      ry: 82 + (i % 3) * 28,
      speed: 14 + (i % 4) * 5,
    }));
    this.rainDrops = Array.from({ length: 120 }, (_, i) => ({
      x: ((i * 197) % 2400) - 1200,
      y: (i * 113) % 1600,
      len: 12 + (i % 4) * 4,
      speed: 440 + (i % 5) * 55,
    }));
  }

  private applyAtmosphereGrading(
    isNight: boolean,
    timeOfDayMinutes?: number,
    weather: WeatherType = 'sunny'
  ): void {
    const lightingEnabled =
      this.graphicsSettings.lightingEffects &&
      this.graphicsSettings.quality !== 'low';
    if (!lightingEnabled) {
      if (this.worldContainer.filters && this.worldContainer.filters.length > 0) {
        this.worldContainer.filters = [];
      }
      return;
    }

    const cm = this.atmosphereFilter;
    cm.resolution = 'inherit';
    cm.antialias = 'inherit';
    cm.reset();

    if (isNight) {
      cm.contrast(0.14, true);
      cm.saturate(0.12, true);
      cm.brightness(0.94, true);
    } else if (typeof timeOfDayMinutes === 'number') {
      const m = ((timeOfDayMinutes % 1440) + 1440) % 1440;
      if (m >= 330 && m < 450) {
        // Amanhecer cinematográfico quente
        cm.saturate(0.18, true);
        cm.contrast(0.06, true);
        cm.brightness(1.04, true);
      } else if (m >= 990 && m < 1140) {
        // Hora dourada / pôr do sol cinematográfico
        cm.saturate(0.22, true);
        cm.contrast(0.11, true);
        cm.brightness(1.02, true);
      } else {
        // Dia nítido, contrastado e vibrante
        cm.saturate(0.14, true);
        cm.contrast(0.08, true);
        cm.brightness(1.03, true);
      }
    }

    if (weather === 'rain') {
      cm.saturate(-0.18, true);
      cm.brightness(0.94, true);
      cm.contrast(0.05, true);
    } else if (weather === 'partly_cloudy') {
      cm.saturate(-0.04, true);
    }

    if (!this.worldContainer.filters || this.worldContainer.filters[0] !== cm) {
      this.worldContainer.filters = [cm];
    }
  }

  private updateSunShadows(isNight: boolean, timeOfDayMinutes?: number): void {
    if (isNight) {
      this.sunShadowPose = { offsetX: 0, scaleX: 0.94, scaleY: 0.94, skewX: 0, alpha: 0.62 };
    } else {
      const m = typeof timeOfDayMinutes === 'number' ? ((timeOfDayMinutes % 1440) + 1440) % 1440 : 720;
      // Fase solar de 06:00 (360) a 18:00 (1080) -> -1 (manhã) .. 0 (meio-dia) .. +1 (tarde)
      const sunPhase = Math.max(-1, Math.min(1, (m - 720) / 360));
      const stretch = 1 + Math.abs(sunPhase) * 0.28;
      this.sunShadowPose = {
        offsetX: sunPhase * 5.5,
        scaleX: stretch,
        scaleY: 0.95 + Math.abs(sunPhase) * 0.08,
        skewX: -sunPhase * 0.22,
        alpha: 0.95 - Math.abs(sunPhase) * 0.14,
      };
    }

    for (const entry of this.objectSprites.values()) {
      const shadow = entry.container.children.find((child) => child.label === 'building-shadow');
      if (!shadow) continue;
      shadow.x = this.sunShadowPose.offsetX;
      shadow.scale.set(this.sunShadowPose.scaleX, this.sunShadowPose.scaleY);
      shadow.skew.x = this.sunShadowPose.skewX;
      shadow.alpha = this.sunShadowPose.alpha;
    }
  }

  private updateBuildingVisibility(
    bounds: ReturnType<PixiCityEngine['getVisibleWorldBounds']>
  ): void {
    for (const entry of this.objectSprites.values()) {
      const c = entry.container;
      c.visible =
        c.x >= bounds.minX &&
        c.x <= bounds.maxX &&
        c.y >= bounds.minY &&
        c.y <= bounds.maxY;
    }
  }

  private buildNightTint(
    isNight = false,
    mapN = MAP_SIZE,
    timeOfDayMinutes?: number,
    weather: WeatherType = 'sunny'
  ): void {
    this.applyAtmosphereGrading(isNight, timeOfDayMinutes, weather);
    this.updateSunShadows(isNight, timeOfDayMinutes);
    const g = this.nightTintGfx;
    g.clear();

    // Calcula fase solar suave (Amanhecer 05:30-07:30, Dia 07:30-16:30, Pôr do Sol 16:30-19:00, Crepúsculo/Noite 19:00-05:30)
    let tintColor = 0x071226;
    let tintAlpha = 0;
    let glowAlpha = isNight ? 1 : 0;

    if (isNight) {
      const m = typeof timeOfDayMinutes === 'number' ? ((timeOfDayMinutes % 1440) + 1440) % 1440 : 1320;
      if (m >= 1140 && m < 1185) {
        // Anoitecer gradual (19:00 -> 19:45)
        const t = (m - 1140) / 45;
        tintColor = lerpColor(0x9a3412, 0x071226, t);
        tintAlpha = 0.16 + t * 0.21;
        glowAlpha = 0.35 + t * 0.65;
      } else if (m >= 315 && m < 360) {
        // Pré-amanhecer gradual (05:15 -> 06:00)
        const t = (m - 315) / 45;
        tintColor = lerpColor(0x071226, 0x7c2d12, t);
        tintAlpha = 0.37 - t * 0.20;
        glowAlpha = 1 - t * 0.65;
      } else {
        tintColor = 0x071226;
        tintAlpha = 0.37;
        glowAlpha = 1;
      }
    } else if (typeof timeOfDayMinutes === 'number') {
      const m = ((timeOfDayMinutes % 1440) + 1440) % 1440;
      if (m >= 330 && m < 450) {
        // Amanhecer rosa-dourado suave
        const p = 1 - Math.abs((m - 390) / 60);
        tintColor = 0xfb923c;
        tintAlpha = Math.max(0, p * 0.13);
      } else if (m >= 990 && m < 1140) {
        // Pôr do sol / Hora Dourada suave
        const p = 1 - Math.abs((m - 1065) / 75);
        tintColor = 0xea580c;
        tintAlpha = Math.max(0, p * 0.15);
      }
    }

    this.lightGlowLayer.alpha = glowAlpha;
    this.nightLayer.visible = tintAlpha > 0.01;
    if (tintAlpha <= 0.01) return;

    const pad = Math.max(36, Math.round(mapN * 0.72));
    const top = gridToWorld(-pad, -pad);
    const right = gridToWorld(mapN - 1 + pad, -pad);
    const bottom = gridToWorld(mapN - 1 + pad, mapN - 1 + pad);
    const left = gridToWorld(-pad, mapN - 1 + pad);

    g.poly([
      top.x,
      top.y - HALF_H - 360,
      right.x + HALF_W + 360,
      right.y,
      bottom.x,
      bottom.y + HALF_H + 360,
      left.x - HALF_W - 360,
      left.y,
    ]).fill({ color: tintColor, alpha: tintAlpha });
  }

  /**
   * Captura uma foto HD (PNG) diretamente do canvas WebGL da cidade com filtro cinematográfico
   * opcional e assinatura discreta no canto inferior direito.
   */
  public capturePhotoDataUrl(filterCss = 'none', watermarkText?: string): string | null {
    if (!this.initialized || this.destroyed || !this.app?.canvas) return null;
    try {
      // Garante frame fresco renderizado antes da captura
      this.app.renderer.render(this.app.stage);
      const src = this.app.canvas;
      const w = src.width;
      const h = src.height;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.filter = filterCss && filterCss !== 'none' ? filterCss : 'none';
      ctx.drawImage(src, 0, 0, w, h);
      ctx.filter = 'none';

      if (watermarkText && watermarkText.trim()) {
        const padX = Math.round(w * 0.022);
        const padY = Math.round(h * 0.024);
        const fontSize = Math.max(14, Math.round(w * 0.013));
        ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
        const label = watermarkText.trim();
        const metrics = ctx.measureText(label);
        const boxW = metrics.width + fontSize * 1.6;
        const boxH = fontSize * 2.05;
        const bx = w - boxW - padX;
        const by = h - boxH - padY;

        ctx.fillStyle = 'rgba(7, 18, 38, 0.72)';
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx + fontSize * 0.8, by + boxH / 2);
      }

      return out.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  /**
   * Calcula dinamicamente o limite mínimo de afastamento conforme a tela e o tamanho do mapa:
   * impede que o jogador veja o mapa inteiro de uma vez (sensação de mundo contínuo estilo SimCity)
   * e protege contra exposição das bordas artificiais da renderização.
   */
  public getSafeMinZoom(mapSizeOverride?: number): number {
    const w = Math.max(320, this.app?.screen?.width || window.innerWidth || 1280);
    const h = Math.max(320, this.app?.screen?.height || window.innerHeight || 720);
    const mapN = mapSizeOverride ?? this.snapshot?.mapSize ?? MAP_SIZE;
    // Mostra no máximo ~52% da largura e ~56% da altura útil do mapa de cada vez (nunca o território inteiro isolado)
    const island = this.snapshot?.mapPresetId === 'tropical_island';
    const spanW = Math.max(1, mapN * TILE_WIDTH * (island ? 1.30 : 0.54));
    const spanH = Math.max(1, mapN * TILE_HEIGHT * (island ? 1.30 : 0.58));
    const dynamicMin = Math.max(w / spanW, h / spanH);
    return Math.max(island ? 0.15 : MIN_ZOOM, Math.min(0.62, dynamicMin));
  }

  private clampCameraPosition(): void {
    if (!this.initialized || this.destroyed) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;

    // Garante zoom dentro dos limites seguros dinâmicos
    const safeMinZ = this.getSafeMinZoom(mapN);
    if (this.zoom < safeMinZ) {
      this.zoom = safeMinZ;
      this.targetZoom = Math.max(this.targetZoom, safeMinZ);
      this.worldContainer.scale.set(this.zoom);
    }

    // Limites integrados às barreiras naturais externas (montanhas, florestas e oceano estendido):
    // permite alcançar 100% da área jogável sem jamais revelar áreas vazias ou o fim da renderização
    const halfViewW = w / (2 * this.zoom);
    const halfViewH = h / (2 * this.zoom);
    const worldHalfW = mapN * HALF_W;
    const worldH = mapN * TILE_HEIGHT;
    const island = this.snapshot?.mapPresetId === 'tropical_island';
    const padX = Math.max(320, mapN * (island ? 30 : 14));
    const padTop = Math.max(260, mapN * (island ? 18 : 10));
    const padBot = padTop;

    const boundMinX = -worldHalfW - padX + halfViewW * 0.55;
    const boundMaxX = worldHalfW + padX - halfViewW * 0.55;
    const boundMinY = -HALF_H - padTop + halfViewH * 0.55;
    const boundMaxY = worldH + padBot - halfViewH * 0.55;

    const minWorldX = boundMinX <= boundMaxX ? boundMinX : 0;
    const maxWorldX = boundMinX <= boundMaxX ? boundMaxX : 0;
    const minWorldY = boundMinY <= boundMaxY ? boundMinY : worldH * 0.5;
    const maxWorldY = boundMinY <= boundMaxY ? boundMaxY : worldH * 0.5;

    const viewCenterWorldX = (w / 2 - this.worldContainer.x) / this.zoom;
    const viewCenterWorldY = (h / 2 - this.worldContainer.y) / this.zoom;

    const clampedX = Math.max(minWorldX, Math.min(maxWorldX, viewCenterWorldX));
    const clampedY = Math.max(minWorldY, Math.min(maxWorldY, viewCenterWorldY));

    this.worldContainer.x = w / 2 - clampedX * this.zoom;
    this.worldContainer.y = h / 2 - clampedY * this.zoom;
  }

  public centerCameraOnGrid(
    gx: number,
    gy: number,
    immediate = false,
    nextTargetZoom?: number
  ): void {
    if (!this.initialized) return;
    const worldPt = gridToWorld(gx, gy);
    this.panVelocity.x = 0;
    this.panVelocity.y = 0;

    if (typeof nextTargetZoom === 'number') {
      const safeMin = this.getSafeMinZoom();
      const clampedZoom = Math.max(safeMin, Math.min(MAX_ZOOM, nextTargetZoom));
      this.targetZoom = clampedZoom;
      if (immediate) {
        this.zoom = clampedZoom;
      }
    }

    if (immediate) {
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      this.targetFocusWorld = null;
      this.zoomAnchorScreen = null;
      this.worldContainer.scale.set(this.zoom);
      this.worldContainer.x = w / 2 - worldPt.x * this.zoom;
      this.worldContainer.y = h / 2 - worldPt.y * this.zoom;
      this.clampCameraPosition();
      this.updateDistrictLabelScales();
      this.emitCameraState();
    } else {
      this.zoomAnchorScreen = null;
      this.targetFocusWorld = { x: worldPt.x, y: worldPt.y };
    }
  }

  public resetCameraView(immediate = false): void {
    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
    const mid = Math.floor(mapN * .5);
    const homes = Object.values(this.snapshot?.buildings ?? {}).filter(b =>
      BUILDING_MAP[b.defId]?.category === 'residential');
    const focus = homes.length ? homes.reduce((p,b) => ({x:p.x+b.x,y:p.y+b.y}),{x:0,y:0}) : null;
    const compact = homes.length > 0 && homes.length <= 14;
    const fit = Math.min(this.app.screen.width / (TILE_WIDTH * 8.5), this.app.screen.height / (TILE_HEIGHT * 9));
    const target = compact ? Math.min(1.12,Math.max(.54,fit)) : INITIAL_ZOOM;
    this.centerCameraOnGrid(focus ? focus.x/homes.length : mid, focus ? focus.y/homes.length : mid,
      immediate,Math.max(this.getSafeMinZoom(mapN),target));
  }

  public setOverviewZoom(): void {
    if (!this.initialized) return;
    this.followMode = 'off';
    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
    this.zoomAnchorScreen = null;
    // Visão panorâmica ampla respeitando o limite inteligente (para visão 100% do mapa, o jogador usa o Minimapa)
    const minSafe = this.getSafeMinZoom(mapN);
    this.targetZoom = Math.max(minSafe, Math.min(MAX_ZOOM, minSafe * 1.08));
  }

  /**
   * Modo Passeio (#31): alterna entre Voo Cinematográfico sobre a cidade e seguir Carro, Barco ou Avião ao vivo.
   */
  public cycleFollowMode(): 'off' | 'cinematic' | 'car' | 'boat' | 'aircraft' {
    const order: Array<'off' | 'cinematic' | 'car' | 'boat' | 'aircraft'> = ['off', 'cinematic'];
    if (this.vehicles.length > 0) order.push('car');
    if (this.riverBoats.length > 0 && this.waterWaypoints.length >= 2) order.push('boat');
    if (this.skyAircraft.length > 0) order.push('aircraft');
    const curIdx = order.indexOf(this.followMode);
    const next = order[(curIdx + 1) % order.length];
    this.followMode = next;
    this.targetFocusWorld = null;
    this.panVelocity.x = 0;
    this.panVelocity.y = 0;
    this.zoomAnchorScreen = null;
    if (next === 'cinematic') {
      this.cinematicTourPhase = 0;
      this.targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, 0.80));
    } else if (next === 'car' || next === 'boat') {
      this.targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, 0.86));
    } else if (next === 'aircraft') {
      this.targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, 0.44));
    }
    return next;
  }

  public stopFollowMode(): void {
    this.followMode = 'off';
  }

  public syncState(next: EngineRenderSnapshot, forceFull = false): void {
    if (this.snapshot && (this.snapshot.toolMode !== next.toolMode || this.snapshot.selectedBuildId !== next.selectedBuildId || this.snapshot.activeInfraTool !== next.activeInfraTool)) {
      this.isRoadDragging = false;
      this.roadDragPath = [];
      this.isPainting = false;
      this.lastPaintedKey = '';
      this.infrastructureDraft = [];
    }
    this.snapshot = next;
    if (!this.initialized || this.destroyed) return;

    // Mostrar quadrados SOMENTE durante o posicionamento (build ou move)
    this.placementGridLayer.visible =
      next.toolMode === 'build' || next.toolMode === 'move';
    this.occupancyLayer.visible = Boolean(next.showOccupancyOverlay);
    this.coverageLayer.visible = Boolean(next.showCoverageOverlay);
    const districtsVisible = Boolean(next.showDistrictsOverlay || next.toolMode === 'district');
    this.districtLayer.visible = districtsVisible;
    this.districtLabelsLayer.visible = districtsVisible;
    const mapN = next.mapSize ?? MAP_SIZE;
    const tod = next.timeOfDayMinutes;
    const nightLit = Boolean(next.isNightMode);
    this.lightGlowLayer.visible = nightLit;

    const todBucket = typeof tod === 'number' ? Math.floor(tod / 15) : -1;
    const weatherKey = next.weather ?? 'sunny';
    const atmoKey = `${next.isNightMode ? 1 : 0}_${todBucket}_${mapN}_${weatherKey}`;
    if (forceFull || this.lastAtmosphereKey !== atmoKey) {
      this.buildNightTint(Boolean(next.isNightMode), mapN, tod, weatherKey);
      this.lastAtmosphereKey = atmoKey;
    }

    const customDistHash = Object.values(next.customDistricts ?? {})
      .map((cd) => `${cd.id}:${cd.name}:${cd.color}:${cd.type}:${cd.tileKeys.length}:${cd.tileKeys[cd.tileKeys.length - 1] ?? ''}`)
      .join('|');
    const districtNamesHash =
      Object.values(next.districts)
        .map((d) => `${d.id}:${d.name}`)
        .join('|') +
      '::' +
      customDistHash +
      '::' +
      (next.activeCustomDistrictId ?? '');
    if (forceFull || this.lastDistrictNamesHash !== districtNamesHash) {
      this.buildDistrictOverlay();
      this.lastDistrictNamesHash = districtNamesHash;
    }

    const expansionHash = `${next.toolMode}:${mapN}:${(next.unlockedSectorIds ?? []).slice().sort().join(',')}:${next.selectedLockedSectorId ?? ''}`;
    const expansionChanged = forceFull || this.lastExpansionHash !== expansionHash;
    if (expansionChanged) {
      this.renderExpansionOverlay();
      this.lastExpansionHash = expansionHash;
    }

    const tilesChanged = forceFull || this.lastTilesRef !== next.tiles;
    const terrainChanged =
      forceFull ||
      this.lastTerrainVersion !== (next.terrainVersion ?? 0) ||
      this.lastPlacementGridMapSize !== mapN;
    const buildingsChanged = forceFull || this.lastBuildingsRef !== next.buildings;
    const nightChanged = forceFull || this.lastNightMode !== nightLit;

    if (terrainChanged) {
      this.buildPlacementGrid(mapN);
      this.renderTerrain(next.tiles);
      this.rebuildWaterWaypoints(next.tiles);
      this.syncNaturalTrees(next.tiles);
      this.lastTerrainVersion = next.terrainVersion ?? 0;
      this.lastPlacementGridMapSize = mapN;
      this.lastTilesRef = next.tiles;
    } else if (tilesChanged) {
      // Construções/ruas não alteram o relevo nem a água — evita redesenhar 57.600 lotes!
      this.syncNaturalTrees(next.tiles);
      this.lastTilesRef = next.tiles;
    } else if (expansionChanged) {
      this.syncNaturalTrees(next.tiles);
    }

    if (next.showOccupancyOverlay && (tilesChanged || buildingsChanged || forceFull || this.occupancyGfx.bounds.isEmpty())) {
      this.renderOccupancyOverlay(next.tiles, next.buildings);
    }

    if (next.showCoverageOverlay && (tilesChanged || buildingsChanged || forceFull || this.coverageGfx.bounds.isEmpty())) {
      this.renderCoverageOverlay(next.buildings);
    }

    // A economia troca referências de edifícios a cada ciclo. A geometria viária
    // só muda quando uma construção é criada, removida, movida ou conclui uma obra.
    const roadSectorHash = (next.unlockedSectorIds ?? []).join('|');
    let structureChanged = forceFull || tilesChanged || this.lastRoadSectorHash !== roadSectorHash;
    if (buildingsChanged) {
      const signature = Object.values(next.buildings)
        .map(b => b.uid + ':' + b.defId + ':' + b.x + ',' + b.y + ':' + (b.workMode ?? '')).join('|');
      if (signature !== this.lastRoadStructureHash) structureChanged = true;
      this.lastRoadStructureHash = signature;
    }
    this.lastRoadSectorHash = roadSectorHash;
    if (structureChanged || nightChanged) this.renderRoadsAndLamps(next.tiles, next.buildings, nightLit);
    if (structureChanged) {
      this.rebuildRoadGraph(next.buildings);
      this.syncPedestrians();
      this.syncFerryRoutes(next.buildings, next.tiles, mapN);
    }
    if (structureChanged || nightChanged || (nightLit && buildingsChanged)) {
      this.renderNightWindowLights(next.buildings, nightLit);
      this.lastNightMode = nightLit;
    }

    if (buildingsChanged || tilesChanged || nightChanged) {
      this.syncRailway(next.buildings, mapN);
      this.syncBuildings(next.buildings, next.movingBuildingUid);
      this.lastBuildingsRef = next.buildings;
    } else {
      this.updateMovingHighlight(next.movingBuildingUid);
    }

    this.syncBusLineRunners(next.busLines ?? []);
    this.renderSurfaceUtilities();
    this.renderInfraOverlay();
    this.renderBuildingAlerts();
    this.renderWastePiles();
    this.renderSelection();
    this.renderHoverAndGhost();
    this.renderRemotePeers(next.remotePeers);
  }

  /**
   * Elementos físicos de superfície visíveis no modo normal da cidade:
   * - Postes elétricos, torres de transmissão, cabos aéreos, subestações compactas e antenas.
   * - Tubulações subterrâneas (água, esgoto, fibra e cabo subterrâneo) permanecem 100% INVISÍVEIS aqui!
   */
  private renderSurfaceUtilities(): void {
    const g = this.surfaceUtilityGfx;
    g.clear();
    const nets = this.snapshot?.utilityNetworks;
    if (!nets) return;

    const powerEntries = Object.entries(nets.power);
    for (const [key, variant] of powerEntries) {
      if (variant === 'underground') continue;
      const [xs, ys] = key.split(',');
      const x = Number(xs);
      const y = Number(ys);
      const c = gridToWorld(x, y);
      const energized = Boolean(this.snapshot?.infraSim?.energizedPowerKeys.has(key));

      if (variant === 'pole') {
        g.moveTo(c.x, c.y).lineTo(c.x, c.y - 20).stroke({ color: 0x64748b, width: 2.0 });
        g.moveTo(c.x - 6, c.y - 17).lineTo(c.x + 6, c.y - 17).stroke({ color: 0x94a3b8, width: 1.6 });
        g.circle(c.x, c.y - 20, 1.8).fill({ color: energized ? 0xfacc15 : 0x64748b });
      } else if (variant === 'tower') {
        g.moveTo(c.x - 6, c.y + 1).lineTo(c.x - 2, c.y - 30)
          .moveTo(c.x + 6, c.y + 1).lineTo(c.x + 2, c.y - 30)
          .moveTo(c.x - 10, c.y - 24).lineTo(c.x + 10, c.y - 24)
          .moveTo(c.x - 8, c.y - 16).lineTo(c.x + 8, c.y - 16)
          .stroke({ color: 0x94a3b8, width: 1.5 });
        g.circle(c.x, c.y - 31, 2.2).fill({ color: energized ? 0xfacc15 : 0xef4444 });
      } else if (variant === 'substation') {
        g.poly([c.x, c.y - 10, c.x + 14, c.y - 3, c.x, c.y + 4, c.x - 14, c.y - 3])
          .fill({ color: 0x475569 })
          .stroke({ color: energized ? 0xfacc15 : 0x94a3b8, width: 1.4 });
        g.rect(c.x - 5, c.y - 11, 10, 8).fill({ color: 0x94a3b8 });
      }

      // Fios aéreos finos conectando postes/torres/cabos vizinhos
      for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
        const nk = `${x + dx},${y + dy}`;
        const nv = nets.power[nk];
        if (!nv || nv === 'underground') continue;
        const nc = gridToWorld(x + dx, y + dy);
        const h1 = variant === 'tower' ? 24 : 17;
        const h2 = nv === 'tower' ? 24 : 17;
        g.moveTo(c.x, c.y - h1)
          .quadraticCurveTo((c.x + nc.x) * 0.5, (c.y + nc.y) * 0.5 - Math.min(h1, h2) + 4, nc.x, nc.y - h2)
          .stroke({ color: 0x334155, width: 1.0, alpha: 0.65 });
      }
    }

    // Antenas de internet (visíveis discretamente na superfície)
    for (const [key, kind] of Object.entries(nets.internet)) {
      if (kind !== 'antenna') continue;
      const [xs, ys] = key.split(',');
      const c = gridToWorld(Number(xs), Number(ys));
      g.moveTo(c.x - 4, c.y).lineTo(c.x, c.y - 26).lineTo(c.x + 4, c.y)
        .stroke({ color: 0xe2e8f0, width: 1.5 });
      g.circle(c.x, c.y - 27, 2.6).fill({ color: 0xf97316 });
    }
  }

  /**
   * Visualização dedicada da Central de Infraestrutura (Seções 4, 5, 6, 8, 13):
   * - Azul: tubulações subterrâneas de água
   * - Amarelo: rede elétrica (postes, torres, cabos e subterrâneo)
   * - Roxo: tubulações subterrâneas independentes de esgoto
   * - Laranja: fibra óptica subterrânea e cobertura de antenas
   * - Verde: coleta de lixo
   * - Serviços públicos: cobertura real + imóveis atendidos (verde) / sem atendimento (vermelho)
   */
  private renderInfraOverlay(): void {
    const g = this.infraOverlayGfx;
    g.clear();
    const snap = this.snapshot;
    const layer = snap?.activeInfraLayer ?? null;
    this.infraOverlayLayer.visible = Boolean(layer);
    if (!snap || !layer) return;

    const mapN = snap.mapSize ?? MAP_SIZE;
    const nets = snap.utilityNetworks;
    const sim = snap.infraSim;

    // Suave véu azulado/técnico no modo subterrâneo para destacar canos sob ruas e prédios
    if (layer === 'water' || layer === 'sewage' || layer === 'internet' || layer === 'power') {
      const n = gridToWorld(0, 0);
      const e = gridToWorld(mapN - 1, 0);
      const s = gridToWorld(mapN - 1, mapN - 1);
      const w = gridToWorld(0, mapN - 1);
      g.poly([n.x, n.y - HALF_H, e.x + HALF_W, e.y, s.x, s.y + HALF_H, w.x - HALF_W, w.y]).fill({
        color: 0x071324,
        alpha: 0.38,
      });
    }

    const drawPipeNetwork = (
      keys: string[],
      activeSet: Set<string> | undefined,
      activeColor: number,
      inactiveColor: number,
      offsetPxY = 0
    ) => {
      const keySet = new Set(keys);
      for (const key of keys) {
        const [xs, ys] = key.split(',');
        const x = Number(xs);
        const y = Number(ys);
        const c = gridToWorld(x, y);
        const isActive = Boolean(activeSet?.has(key));
        const col = isActive ? activeColor : inactiveColor;
        const alpha = isActive ? 0.95 : 0.55;

        // Nó de conexão (junção / cotovelo / cruzamento)
        g.circle(c.x, c.y + offsetPxY, isActive ? 4.8 : 3.8)
          .fill({ color: col, alpha })
          .stroke({ color: 0xffffff, width: 1.0, alpha: isActive ? 0.85 : 0.3 });

        for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
          const nk = `${x + dx},${y + dy}`;
          if (!keySet.has(nk)) continue;
          const nc = gridToWorld(x + dx, y + dy);
          g.moveTo(c.x, c.y + offsetPxY)
            .lineTo(nc.x, nc.y + offsetPxY)
            .stroke({ color: col, width: isActive ? 5.2 : 3.6, alpha });
          if (isActive) {
            g.moveTo(c.x, c.y + offsetPxY)
              .lineTo(nc.x, nc.y + offsetPxY)
              .stroke({ color: 0xffffff, width: 1.2, alpha: 0.45 });
          }
        }
      }
    };

    if (nets && layer === 'water') {
      drawPipeNetwork(Object.keys(nets.water), sim?.pressurizedWaterKeys, 0x38bdf8, 0x64748b, 0);
    } else if (nets && layer === 'sewage') {
      drawPipeNetwork(Object.keys(nets.sewage), sim?.activeSewageKeys, 0xc08457, 0x716158, 0);
    } else if (nets && layer === 'power') {
      drawPipeNetwork(Object.keys(nets.power), sim?.energizedPowerKeys, 0xfacc15, 0x64748b, 0);
    } else if (nets && layer === 'internet') {
      drawPipeNetwork(Object.keys(nets.internet), sim?.activeInternetKeys, 0xf97316, 0x64748b, 0);
      for (const [key, kind] of Object.entries(nets.internet)) {
        if (kind !== 'antenna') continue;
        const [xs, ys] = key.split(',');
        const c = gridToWorld(Number(xs), Number(ys));
        g.ellipse(c.x, c.y, 9 * HALF_W, 9 * HALF_H)
          .fill({ color: 0xf97316, alpha: 0.1 })
          .stroke({ color: 0xfb923c, width: 2.0, alpha: 0.72 });
      }
    }

    // Camadas analíticas de mapa de calor (Tráfego, Poluição, Valor do Solo) + Rotas de Ônibus
    if (sim && (layer === 'traffic' || layer === 'transit') && (snap.busLines?.length ?? 0) > 0) {
      for (const line of snap.busLines ?? []) {
        if (line.routeCoords.length < 2) continue;
        const lineCol = Number.parseInt(line.color.replace('#', ''), 16) || 0x38bdf8;
        for (let i = 0; i < line.routeCoords.length - 1; i++) {
          const a = gridToWorld(line.routeCoords[i].x, line.routeCoords[i].y);
          const b = gridToWorld(line.routeCoords[i + 1].x, line.routeCoords[i + 1].y);
          g.moveTo(a.x, a.y - 3)
            .lineTo(b.x, b.y - 3)
            .stroke({ color: lineCol, width: 5.5, alpha: 0.9 });
          g.moveTo(a.x, a.y - 3)
            .lineTo(b.x, b.y - 3)
            .stroke({ color: 0xffffff, width: 1.4, alpha: 0.55 });
        }
        for (const uid of line.stopUids) {
          const sb = snap.buildings[uid];
          if (!sb) continue;
          const sc = gridToWorld(sb.x, sb.y);
          g.circle(sc.x, sc.y - 4, 6.5)
            .fill({ color: lineCol, alpha: 0.95 })
            .stroke({ color: 0xffffff, width: 2 });
        }
      }
    }

    if (sim && layer === 'traffic') {
      for (const [rk, cong] of Object.entries(sim.roadCongestionByKey)) {
        const [xs, ys] = rk.split(',');
        const wc = gridToWorld(Number(xs), Number(ys));
        const pts = getTileDiamondPoints(wc.x, wc.y);
        const col = cong.ratio >= 0.8 ? 0xef4444 : cong.ratio >= 0.45 ? 0xf59e0b : 0x10b981;
        g.poly(pts)
          .fill({ color: col, alpha: cong.ratio >= 0.8 ? 0.42 : 0.28 })
          .stroke({ color: col, width: 1.6, alpha: 0.88 });
      }
      return;
    }

    if (sim && layer === 'pollution') {
      for (const [k, val] of Object.entries(sim.tilePollution)) {
        if (val < 6) continue;
        const [xs, ys] = k.split(',');
        const wc = gridToWorld(Number(xs), Number(ys));
        const pts = getTileDiamondPoints(wc.x, wc.y);
        const col = val >= 55 ? 0xdc2626 : val >= 28 ? 0xea580c : 0xd97706;
        const alpha = Math.min(0.55, 0.14 + (val / 100) * 0.45);
        g.poly(pts).fill({ color: col, alpha });
      }
      // Destaca áreas verdes e reciclagem que combatem poluição
      for (const b of Object.values(snap.buildings)) {
        const def = BUILDING_MAP[b.defId];
        if (!def || (def.category !== 'leisure' && def.id !== 'infra_recycling')) continue;
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        g.poly(geom.pts)
          .fill({ color: 0x22c55e, alpha: 0.28 })
          .stroke({ color: 0x4ade80, width: 1.8, alpha: 0.85 });
      }
      return;
    }

    if (sim && layer === 'land_value') {
      for (const [k, val] of Object.entries(sim.tileLandValue)) {
        const [xs, ys] = k.split(',');
        const wc = gridToWorld(Number(xs), Number(ys));
        const pts = getTileDiamondPoints(wc.x, wc.y);
        const col =
          val >= 72 ? 0xfbbf24 : val >= 56 ? 0x10b981 : val >= 42 ? 0x38bdf8 : 0x64748b;
        const alpha = val >= 72 ? 0.34 : val >= 56 ? 0.25 : val >= 42 ? 0.16 : 0.14;
        g.poly(pts).fill({ color: col, alpha });
      }
      return;
    }

    // Destaca cada construção como Atendida (verde), Parcial (amarelo) ou Sem atendimento (vermelho)
    const needMap: Partial<Record<Exclude<InfraLayerView, null>, NeedKey>> = {
      power: 'power',
      water: 'water',
      sewage: 'sewage',
      waste: 'waste',
      internet: 'internet',
      security: 'security',
      health: 'health',
      education: 'education',
      transit: 'transit',
    };
    const targetNeed = needMap[layer];
    if (!targetNeed) return;

    if (sim) {
      for (const b of Object.values(snap.buildings)) {
        const def = BUILDING_MAP[b.defId];
        if (!def || def.isRoad || def.category === 'decoration') continue;
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);

        // Destaca fornecedores/instalações da camada ativa com anel especial
        const isSourceForLayer =
          (layer === 'power' && ['infra_power', 'infra_solar', 'infra_wind', 'infra_substation'].includes(def.id)) ||
          (layer === 'water' && def.id === 'infra_water') ||
          (layer === 'sewage' && def.id === 'infra_sanitation') ||
          (layer === 'waste' && ['infra_recycling', 'infra_ecoponto', 'infra_landfill', 'infra_waste_company'].includes(def.id)) ||
          (layer === 'internet' && ['ind_tech_park', 'service_security_center', 'service_city_hall'].includes(def.id)) ||
          (layer === 'security' && ['service_police', 'service_security_center', 'service_fire', 'service_civil_defense'].includes(def.id)) ||
          (layer === 'health' && ['service_hospital', 'service_samu', 'mega_hospital_complex'].includes(def.id)) ||
          (layer === 'education' && ['service_school', 'mega_university'].includes(def.id)) ||
          (layer === 'transit' && ['infra_bus_stop', 'infra_heliport'].includes(def.id));

        if (isSourceForLayer) {
          const srcColor =
            layer === 'water'
              ? 0x38bdf8
              : layer === 'power'
              ? 0xfacc15
              : layer === 'sewage'
              ? 0xa855f7
              : layer === 'internet'
              ? 0xf97316
              : 0x22c55e;
          g.poly(geom.pts)
            .fill({ color: srcColor, alpha: 0.34 })
            .stroke({ color: 0xffffff, width: 2.6, alpha: 0.95 });
          if (layer === 'security' || layer === 'health' || layer === 'education' || layer === 'transit') {
            const rad = def.serviceRadius ?? 10;
            g.ellipse(geom.centerX, geom.centerY, rad * HALF_W, rad * HALF_H)
              .fill({ color: srcColor, alpha: 0.1 })
              .stroke({ color: srcColor, width: 1.8, alpha: 0.65 });
          }
          continue;
        }

        const rep = sim.reports[b.uid];
        const needItem = rep?.needs.find((n) => n.key === targetNeed);
        if (!needItem) continue;
        const col =
          needItem.status === 'met'
            ? 0x10b981
            : needItem.status === 'partial'
            ? 0xf59e0b
            : needItem.status === 'unmet'
            ? 0xef4444
            : 0x64748b;
        g.poly(geom.pts)
          .fill({ color: col, alpha: needItem.status === 'not_required' ? 0.08 : 0.24 })
          .stroke({ color: col, width: 1.8, alpha: needItem.status === 'not_required' ? 0.28 : 0.88 });
      }
    }
  }

  /**
   * Etiquetas flutuantes progressivas acima de cada construção com necessidade pendente:
   * Ex.: "Precisa de Rua" -> colocou rua -> muda automaticamente para "Sem Energia" -> "Sem Água" -> some!
   * Visível por padrão (controlável pelo botão "Avisos" na barra superior).
   */
  private renderBuildingAlerts(): void {
    const g = this.buildingAlertsGfx;
    g.clear();
    const snap = this.snapshot;
    if (!snap?.infraSim || snap.showBuildingAlerts === false) {
      if (this.buildingAlertLabelsLayer.children.length > 0) {
        const old = this.buildingAlertLabelsLayer.removeChildren();
        for (const c of old) c.destroy({ children: true });
      }
      this.lastAlertsHash = '';
      return;
    }

    const entries: Array<{
      uid: string;
      need: NeedKey;
      ix: number;
      iy: number;
    }> = [];

    for (const b of Object.values(snap.buildings)) {
      const rep = snap.infraSim.reports[b.uid];
      if (!rep || !rep.mostUrgentNeed) continue;
      const def = BUILDING_MAP[b.defId];
      if (!def || def.isRoad || def.category === 'decoration') continue;
      const { w, h } = getBuildingFootprint(def);
      const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
      entries.push({
        uid: b.uid,
        need: rep.mostUrgentNeed,
        ix: geom.centerX,
        iy: geom.centerY - TILE_HEIGHT * (1.1 + (h - 1) * 0.35),
      });
    }

    const hash = entries.map((e) => `${e.uid}:${e.need}:${Math.round(e.ix)}:${Math.round(e.iy)}`).join('|');
    if (hash === this.lastAlertsHash) return;
    this.lastAlertsHash = hash;

    const old = this.buildingAlertLabelsLayer.removeChildren();
    for (const c of old) c.destroy({ children: true });

    for (const item of entries) {
      const { need, ix, iy } = item;
      const bgCol =
        need === 'road'
          ? 0xef4444
          : need === 'power'
          ? 0xeab308
          : need === 'water'
          ? 0x0284c7
          : need === 'sewage'
          ? 0x9333ea
          : need === 'waste'
          ? 0x16a34a
          : need === 'internet'
          ? 0xea580c
          : need === 'security'
          ? 0x2563eb
          : need === 'transit'
          ? 0x0ea5e9
          : 0xe11d48;

      const badgeRoot = new Container();
      badgeRoot.position.set(ix, iy);

      // Ícone circular compacto (substitui faixas largas de texto sobre construções)
      const radius = 9.5;
      const midY = -radius - 4.5;
      const iconCx = 0;

      const pg = new Graphics();
      // Ponteiro triangular discreto apontando para o topo da construção
      pg.poly([-3.5, -5, 3.5, -5, 0, 0]).fill({ color: bgCol, alpha: 0.94 });
      pg.circle(iconCx, midY, radius)
        .fill({ color: 0x081326, alpha: 0.92 })
        .stroke({ color: bgCol, width: 1.8, alpha: 0.96 });
      pg.circle(iconCx, midY, 6.4).fill({ color: bgCol, alpha: 0.24 });

      if (need === 'road') {
        pg.moveTo(iconCx - 2.6, midY + 3.5).lineTo(iconCx - 1.1, midY - 3.5)
          .moveTo(iconCx + 2.6, midY + 3.5).lineTo(iconCx + 1.1, midY - 3.5)
          .stroke({ color: 0xfca5a5, width: 1.35 });
      } else if (need === 'power') {
        pg.poly([
          iconCx + 0.8, midY - 4.2,
          iconCx - 3, midY + 0.4,
          iconCx, midY + 0.4,
          iconCx - 1, midY + 4.2,
          iconCx + 3, midY - 0.6,
          iconCx, midY - 0.6,
        ]).fill({ color: 0xfef08a });
      } else if (need === 'water') {
        pg.poly([
          iconCx, midY - 4.2,
          iconCx + 3.2, midY + 0.8,
          iconCx, midY + 3.8,
          iconCx - 3.2, midY + 0.8,
        ]).fill({ color: 0x7dd3fc });
      } else if (need === 'sewage') {
        pg.moveTo(iconCx - 3.5, midY + 1).lineTo(iconCx + 0.8, midY + 1).lineTo(iconCx + 0.8, midY - 3.2)
          .stroke({ color: 0xd8b4fe, width: 2.0 });
      } else if (need === 'waste') {
        pg.rect(iconCx - 2.6, midY - 1.8, 5.2, 5.0).fill({ color: 0x86efac });
        pg.rect(iconCx - 3.4, midY - 3.4, 6.8, 1.4).fill({ color: 0x4ade80 });
      } else if (need === 'internet') {
        pg.circle(iconCx, midY + 2.6, 1.2).fill({ color: 0xfdba74 });
        pg.moveTo(iconCx - 2.8, midY + 0.2).quadraticCurveTo(iconCx, midY - 2, iconCx + 2.8, midY + 0.2)
          .moveTo(iconCx - 4, midY - 1.6).quadraticCurveTo(iconCx, midY - 4.5, iconCx + 4, midY - 1.6)
          .stroke({ color: 0xfdba74, width: 1.2 });
      } else if (need === 'security') {
        pg.poly([
          iconCx, midY - 3.8,
          iconCx + 3.4, midY - 1.8,
          iconCx + 2.6, midY + 2,
          iconCx, midY + 4,
          iconCx - 2.6, midY + 2,
          iconCx - 3.4, midY - 1.8,
        ]).fill({ color: 0x93c5fd });
      } else {
        pg.rect(iconCx - 1.2, midY - 3.6, 2.4, 7.2).fill({ color: 0xfda4af });
        pg.rect(iconCx - 3.6, midY - 1.2, 7.2, 2.4).fill({ color: 0xfda4af });
      }

      badgeRoot.addChild(pg);
      this.buildingAlertLabelsLayer.addChild(badgeRoot);
    }

    this.updateDistrictLabelScales();
  }

  /** Lixo físico na calçada, determinado pela cobertura real da coleta de cada imóvel. */
  private renderWastePiles(): void {
    const snap = this.snapshot;
    const previous = this.lastWasteSnapshot;
    if (previous && snap && previous.tiles === snap.tiles && previous.buildings === snap.buildings &&
        previous.infraSim?.reports === snap.infraSim?.reports) return;
    this.lastWasteSnapshot = snap ?? undefined;
    const sites = new Map<string, { x: number; y: number; severity: number }>();
    if (snap?.infraSim) {
      const size = snap.mapSize ?? MAP_SIZE;
      const directions = [[-1, 0], [0, -1], [1, 0], [0, 1]];
      for (const b of Object.values(snap.buildings)) {
        const report = snap.infraSim.reports[b.uid];
        if (!report || report.wasteGenerated <= 0 || report.wasteAccumulated <= 0) continue;
        const def = BUILDING_MAP[b.defId];
        if (!def || def.isRoad || def.category === 'decoration' ||
            snap.tiles[getTileIndex(b.x, b.y, size)]?.terrain === 'water' ||
            getBuildingWorkStatus(b, def)?.mode === 'new') continue;
        const { w, h } = getBuildingFootprint(def);
        const neighbors = getFootprintPerimeterNeighbors(b.x, b.y, w, h, size);
        // Prefere o acostamento mais próximo; imóveis sem rua usam um lote livre na frente.
        let site = neighbors.find((n) => this.roadVariantByKey.has(`${n.x},${n.y}`));
        const roadVariant = site ? this.roadVariantByKey.get(`${site.x},${site.y}`) : undefined;
        if (!site) {
          site = neighbors.find((n) => {
            const tile = snap.tiles[getTileIndex(n.x, n.y, size)];
            return tile && !tile.buildingUid && tile.terrain !== 'water';
          });
        }
        if (!site) continue;
        const [dx, dy] = directions[site.rot];
        const offset = roadVariant ? Math.min(0.44, getRoadStyle(roadVariant).curb + 0.025) : 0.28;
        const pos = gridToWorld(site.x + dx * offset, site.y + dy * offset);
        const key = `${site.x},${site.y},${site.rot}`;
        const severity = report.wasteAccumulated >= 75 ? 2 : 1;
        if ((sites.get(key)?.severity ?? 0) < severity) {
          sites.set(key, { x: pos.x, y: pos.y, severity });
        }
      }
    }
    const hash = Array.from(sites.values(), (site) =>
      `${site.x.toFixed(1)}:${site.y.toFixed(1)}:${site.severity}`
    ).join('|');
    if (hash === this.wastePilesHash) return;
    this.wastePilesHash = hash;
    for (const child of this.wastePileLayer.removeChildren()) child.destroy();
    this.wastePileChunks = [];

    const chunks = new Map<string, Graphics>();
    for (const { x, y, severity } of sites.values()) {
      const chunkX = Math.floor(x / 512) * 512;
      const chunkY = Math.floor(y / 512) * 512;
      const key = `${chunkX},${chunkY}`;
      let g = chunks.get(key);
      if (!g) {
        g = new Graphics();
        chunks.set(key, g);
        this.wastePileChunks.push({ graphic: g, x: chunkX, y: chunkY });
        this.wastePileLayer.addChild(g);
      }
      // Sombras, sacos amarrados, caixas de papelão e pequenos papéis espalhados.
      g.ellipse(x, y + 2, severity === 2 ? 18 : 10, 5.5).fill({ color: 0x171714, alpha: 0.4 });
      const bags = severity === 2 ? [[-8, 0], [0, -3], [7, 2]] : [[-3, 1], [4, -2]];
      for (const [ox, oy] of bags) {
        const bx = x + ox;
        const by = y + oy;
        g.ellipse(bx, by - 3, 4.7, 5).fill({ color: 0x242a25 });
        g.ellipse(bx - 1, by - 5, 2.5, 2.1).fill({ color: 0x596054, alpha: 0.85 });
        g.poly([bx - 2.3, by - 8, bx + 2.1, by - 8.8, bx, by - 5.6]).fill({ color: 0x2e322d });
      }
      if (severity === 2) {
        g.poly([x + 9, y - 5, x + 16, y - 8, x + 21, y - 5, x + 14, y - 2])
          .fill({ color: 0xcfa66a });
        g.poly([x + 9, y - 5, x + 14, y - 2, x + 14, y + 3, x + 9, y])
          .fill({ color: 0x89663e });
        g.poly([x + 14, y - 2, x + 21, y - 5, x + 21, y, x + 14, y + 3])
          .fill({ color: 0xaa8150 });
      }
      g.poly([x - 11, y + 3, x - 8, y + 2, x - 5, y + 5, x - 9, y + 6])
        .fill({ color: 0xe2ddd0 });
      if (severity === 2) {
        g.poly([x + 3, y + 5, x + 7, y + 4, x + 9, y + 6, x + 5, y + 8])
          .fill({ color: 0x9fbeb4 });
      }
    }
    this.updateWastePileVisibility(this.getVisibleWorldBounds(130));
  }

  private updateWastePileVisibility(bounds: ReturnType<PixiCityEngine['getVisibleWorldBounds']>): void {
    this.wastePileLayer.visible = this.zoom >= 0.42;
    if (!this.wastePileLayer.visible) return;
    for (const { graphic, x, y } of this.wastePileChunks) {
      graphic.visible = x + 544 >= bounds.minX && x - 32 <= bounds.maxX &&
        y + 544 >= bounds.minY && y - 32 <= bounds.maxY;
    }
  }

  private renderRemotePeers(peers?: Record<string, RemotePeer>): void {
    const oldChildren = this.remotePeersLayer.removeChildren();
    for (const c of oldChildren) {
      c.destroy({ children: true });
    }
    if (!peers) return;
    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;

    for (const peer of Object.values(peers)) {
      if (!peer.cursor) continue;
      const { x, y } = peer.cursor;
      if (x < 0 || y < 0 || x >= mapN || y >= mapN) continue;

      const colorHex = Number.parseInt(peer.color.replace('#', ''), 16) || 0x38bdf8;
      const center = gridToWorld(x, y);
      const pts = getTileDiamondPoints(center.x, center.y);

      const g = new Graphics();
      g.poly(pts)
        .fill({ color: colorHex, alpha: 0.18 })
        .stroke({ color: colorHex, width: 2.5, alpha: 0.95 });

      // Etiqueta flutuante com o nome do amigo
      const label = new Text({
        text: peer.name,
        style: new TextStyle({
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: 12,
          fontWeight: '700',
          fill: 0xffffff,
        }),
      });
      label.anchor.set(0.5, 0.5);
      const padX = 8;
      const pillW = label.width + padX * 2;
      const pillH = 20;
      const pillY = center.y - HALF_H - 18;

      g.roundRect(center.x - pillW / 2, pillY - pillH / 2, pillW, pillH, 6)
        .fill({ color: 0x0f172a, alpha: 0.88 })
        .stroke({ color: colorHex, width: 1.5, alpha: 0.95 });

      label.position.set(center.x, pillY);
      this.remotePeersLayer.addChild(g, label);
    }
  }

  private renderCoverageOverlay(buildings: Record<string, PlacedBuilding>): void {
    const g = this.coverageGfx;
    g.clear();

    const sources: Array<{ cx: number; cy: number; gx: number; gy: number; radius: number; color: number; stroke: number }> = [];
    for (const b of Object.values(buildings)) {
      const def = BUILDING_MAP[b.defId];
      const spec = getServiceCoverageSpec(def, b.level);
      if (!def || !spec) continue;
      const { w, h } = getBuildingFootprint(def);
      const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
      sources.push({
        cx: geom.centerX,
        cy: geom.centerY,
        gx: b.x + (w - 1) * 0.5,
        gy: b.y + (h - 1) * 0.5,
        radius: spec.radius,
        color: spec.color,
        stroke: spec.strokeColor,
      });

      // Halo principal de alcance isométrico 2:1
      g.ellipse(geom.centerX, geom.centerY, spec.radius * HALF_W, spec.radius * HALF_H)
        .fill({ color: spec.color, alpha: 0.13 })
        .stroke({ color: spec.strokeColor, width: 2.0, alpha: 0.72 });
      // Anel interno suave para leitura de profundidade
      g.ellipse(geom.centerX, geom.centerY, spec.radius * HALF_W * 0.55, spec.radius * HALF_H * 0.55)
        .stroke({ color: spec.strokeColor, width: 1.0, alpha: 0.28 });
    }

    // Destaque discreto em âmbar nas residências fora de qualquer raio de serviço/lazer
    for (const b of Object.values(buildings)) {
      const def = BUILDING_MAP[b.defId];
      if (!def || def.category !== 'residential') continue;
      const { w, h } = getBuildingFootprint(def);
      const bx = b.x + (w - 1) * 0.5;
      const by = b.y + (h - 1) * 0.5;
      const covered = sources.some((s) => Math.hypot(bx - s.gx, by - s.gy) <= s.radius);
      if (!covered) {
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        g.poly(geom.pts)
          .fill({ color: 0xf59e0b, alpha: 0.22 })
          .stroke({ color: 0xfbbf24, width: 1.6, alpha: 0.75 });
      }
    }
  }

  private renderOccupancyOverlay(
    tiles: TileData[],
    buildings: Record<string, PlacedBuilding>
  ): void {
    const g = this.occupancyGfx;
    g.clear();
    for (const tile of tiles) {
      const { x: cx, y: cy } = gridToWorld(tile.x, tile.y);
      const pts = getTileDiamondPoints(cx, cy);
      if (tile.terrain === 'water') {
        g.poly(pts)
          .fill({ color: 0x0ea5e9, alpha: 0.16 })
          .stroke({ color: 0x38bdf8, width: 0.8, alpha: 0.3 });
      } else if (tile.buildingUid) {
        const b = buildings[tile.buildingUid];
        const isRoad = Boolean(b && BUILDING_MAP[b.defId]?.isRoad);
        g.poly(pts)
          .fill({ color: isRoad ? 0x38bdf8 : 0xf59e0b, alpha: 0.24 })
          .stroke({ color: isRoad ? 0x7dd3fc : 0xfcd34d, width: 1.0, alpha: 0.65 });
      } else {
        g.poly(pts)
          .fill({ color: 0x10b981, alpha: 0.08 })
          .stroke({ color: 0x34d399, width: 0.65, alpha: 0.28 });
      }
    }
  }

  /**
   * Terreno orgânico sem padrão xadrez artificial + paisagem decorativa ao redor + rios curvos naturais:
   * - Paisagem externa contínua (campos suaves, colinas, montanhas distantes e bosques no horizonte)
   * - Fronteira elegante deixando 100% claro o território utilizável para construção
   * - Gramado natural com variações orgânicas, tufos, flores silvestres, pedras e pequenas colinas
   * - Rios com margens curvas suaves (areia/cascalho -> raso turquesa -> canal azul profundo + reflexos)
   */
  private renderTerrain(tiles: TileData[]): void {
    const g = this.terrainGfx;
    g.clear();
    for (const child of this.regionalMountainLayer.removeChildren()) child.destroy();
    for (const child of this.naturalDetailLayer.removeChildren()) child.destroy();
    this.naturalDetailChunks.clear();
    this.naturalDetailSprites.clear();
    this.naturalDetailSignature = '';
    this.nextNaturalDetailId = 0;

    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
    const northCorner = gridToWorld(0, 0);
    const southCorner = gridToWorld(mapN - 1, mapN - 1);
    const westCorner = gridToWorld(0, mapN - 1);
    const eastCorner = gridToWorld(mapN - 1, 0);
    const grassTex = this.textures['/sprites/textures/ground_organic.png'] ?? this.textures['/sprites/textures/grass_tile.png'];
    const sandTex = this.textures['/sprites/textures/sand_organic.png'];
    const rockyGroundTex = this.textures['/sprites/textures/rocky_terrain_organic.webp'];
    const coastRockTex = this.textures['/sprites/textures/coast_sand_organic.webp'];
    const aerialRockTex = this.textures['/sprites/textures/aerial_rocks_organic.webp'];
    const waterTex = this.textures['/sprites/textures/water_organic.png'];

    // 1. PAISAGEM DECORATIVA EXTERNA AO REDOR DO TERRITÓRIO (oceano infinito + cordilheira monumental!)
    const preset = this.snapshot?.mapPresetId ?? 'green_plains';
    const isTropicalIsland = preset === 'tropical_island';
    const tropicalDeepWater = 0x105477;
    const isMonumentalCoast = preset === 'monumental_coast';
    const isOceanBackdrop =
      isMonumentalCoast || preset === 'coastal_city' || preset === 'tropical_island';
    const pad = isMonumentalCoast ? Math.max(54, Math.round(mapN * 0.62)) : isOceanBackdrop ? 32 : 22;
    const outN = gridToWorld(-pad, -pad);
    const outE = gridToWorld(mapN - 1 + pad, -pad);
    const outS = gridToWorld(mapN - 1 + pad, mapN - 1 + pad);
    const outW = gridToWorld(-pad, mapN - 1 + pad);

    if (isTropicalIsland) {
      // Mar aberto contínuo em todas as direções, com ondulações fora da área de lotes.
      const oceanWidth = (mapN + 280) * TILE_WIDTH;
      const oceanHeight = (mapN + 280) * TILE_HEIGHT;
      g.rect(-oceanWidth / 2, (mapN * TILE_HEIGHT - oceanHeight) / 2, oceanWidth, oceanHeight)
        .fill(waterTex ? { texture: waterTex, textureSpace: 'global', color: tropicalDeepWater } : { color: tropicalDeepWater });
      for (let gy = -mapN; gy < mapN * 2; gy += 4) {
        for (let gx = -mapN; gx < mapN * 2; gx += 4) {
          if (gx >= 0 && gx < mapN && gy >= 0 && gy < mapN) continue;
          const seed = (Math.imul(gx + mapN, 73856093) ^ Math.imul(gy + mapN, 19349663)) >>> 0;
          const pos = gridToWorld(gx, gy);
          const x = pos.x + (seed % 79) - 39;
          const y = pos.y + ((seed >>> 8) % 45) - 22;
          const span = 22 + ((seed >>> 16) % 42);
          g.moveTo(x - span, y).quadraticCurveTo(x, y - 5, x + span, y - 2)
            .stroke({ color: 0x9adfed, width: 2.2, alpha: 0.09 + (seed % 4) * 0.015 });
        }
      }
      if (mapN >= 240) {
        // Continua as bordas terrestres em grandes faixas de continente, sem ilhotas flutuantes.
        const ridgeTexture = this.textures['/sprites/textures/regional_mountain_ridge.webp'];
        const extent = 54;
        const landAt = (x:number,y:number) => tiles[getTileIndex(x,y,mapN)]?.terrain !== 'water';
        const drawRegion = (x0:number,y0:number,x1:number,y1:number) => {
          const points=[gridToWorld(x0,y0),gridToWorld(x1,y0),gridToWorld(x1,y1),gridToWorld(x0,y1)];
          g.poly(points.flatMap(p=>[p.x,p.y])).fill(grassTex
            ? {texture:grassTex,textureSpace:'global',color:0x9aaa79}
            : {color:0x54733d});
        };
        const addRidge=(gx:number,gy:number,seed:number)=>{
          if(!ridgeTexture)return;
          const pos=gridToWorld(gx,gy);
          const sp=new Sprite(ridgeTexture);
          sp.anchor.set(.5,.82);
          const size=1380+(seed%5)*180;
          const scale=size/ridgeTexture.width;
          sp.scale.set(seed%2===0?scale:-scale,scale);
          sp.position.set(pos.x,pos.y);
          sp.tint=seed%4===0?0xe0e5ce:0xffffff;
          sp.zIndex=pos.y;
          this.regionalMountainLayer.addChild(sp);
        };
        // Cada faixa estende exclusivamente terras existentes na fronteira; as saídas de água ficam abertas.
        for (let side=0;side<4;side++) {
          const edge=(i:number)=>side===0?[i,0]:side===1?[mapN-1,i]:side===2?[i,mapN-1]:[0,i];
          for(let i=0;i<mapN;) {
            const [x,y]=edge(i);
            if(!landAt(x,y)){i++;continue;}
            const begin=i;
            while(i<mapN){const [ex,ey]=edge(i);if(!landAt(ex,ey))break;i++;}
            const end=i-0.5;
            const a=begin-0.5;
            if(side===0)drawRegion(a,-extent,end,-0.45);
            else if(side===1)drawRegion(mapN-0.55,a,mapN+extent,end);
            else if(side===2)drawRegion(a,mapN-0.55,end,mapN+extent);
            else drawRegion(-extent,a,-0.45,end);
            for(let k=begin+2;k<i;k+=7){
              const [rx,ry]=edge(k);
              const offset=5+(k%4)*.5;
              addRidge(rx+(side===1?offset:side===3?-offset:0),ry+(side===2?offset:side===0?-offset:0),side*mapN+k);
            }
          }
        }
        for(const [x,y] of [[0,0],[mapN-1,0],[0,mapN-1],[mapN-1,mapN-1]]){
          if(!landAt(x,y))continue;
          drawRegion(x===0?-extent:mapN-.5,y===0?-extent:mapN-.5,x===0?-.4:mapN+extent,y===0?-.4:mapN+extent);
        }
      }
    } else if (isOceanBackdrop) {
      // Oceano infinito estendido até as bordas do horizonte (azul profundo -> marinho -> turquesa costeiro)
      g.poly([
        outN.x,
        outN.y - HALF_H,
        outE.x + HALF_W,
        outE.y,
        outS.x,
        outS.y + HALF_H,
        outW.x - HALF_W,
        outW.y,
      ]).fill({ color: 0x0a395c });

      // Faixa oceânica intermediária azul-marinho brilhante
      const midPad = Math.round(pad * 0.55);
      const midN = gridToWorld(-midPad, -midPad);
      const midE = gridToWorld(mapN - 1 + midPad, -midPad);
      const midS = gridToWorld(mapN - 1 + midPad, mapN - 1 + midPad);
      const midW = gridToWorld(-midPad, mapN - 1 + midPad);
      g.poly([
        midN.x,
        midN.y - HALF_H,
        midE.x + HALF_W,
        midE.y,
        midS.x,
        midS.y + HALF_H,
        midW.x - HALF_W,
        midW.y,
      ]).fill({ color: 0x115a88, alpha: 0.78 });

      // Plataforma continental turquesa suave ao redor das bordas costeiras
      const shelfPad = isMonumentalCoast ? 13 : 8;
      const shN = gridToWorld(-shelfPad, -shelfPad);
      const shE = gridToWorld(mapN - 1 + shelfPad, -shelfPad);
      const shS = gridToWorld(mapN - 1 + shelfPad, mapN - 1 + shelfPad);
      const shW = gridToWorld(-shelfPad, mapN - 1 + shelfPad);
      g.poly([
        shN.x,
        shN.y - HALF_H,
        shE.x + HALF_W,
        shE.y,
        shS.x,
        shS.y + HALF_H,
        shW.x - HALF_W,
        shW.y,
      ]).fill({ color: 0x1e83ad, alpha: 0.55 });

      // Recifes de coral, bancos de areia submersos e cristas de ondas no oceano aberto (direita e inferior)
      const reefSpots: Array<[number, number, number, number]> = [
        [mapN + 5, mapN * 0.22, 130, 58],
        [mapN + 9, mapN * 0.52, 170, 74],
        [mapN + 6, mapN * 0.82, 145, 64],
        [mapN * 0.65, mapN + 6, 160, 68],
        [mapN * 0.28, mapN + 8, 135, 56],
        [mapN + 14, mapN + 4, 190, 82],
      ];
      for (const [rx, ry, rw, rh] of reefSpots) {
        const rp = gridToWorld(rx, ry);
        g.ellipse(rp.x, rp.y, rw, rh).fill({ color: 0x2dd4bf, alpha: 0.14 });
        g.ellipse(rp.x + 12, rp.y + 4, rw * 0.55, rh * 0.5).fill({ color: 0x5eead4, alpha: 0.12 });
      }

      // Pequenas ilhotas rochosas offshore no horizonte marítimo (fora da grade, puramente panorâmicas)
      if (isMonumentalCoast) {
        const outerIslets: Array<[number, number, number]> = [
          [mapN + 7, mapN * 0.36, 46],
          [mapN + 11, mapN * 0.72, 62],
          [mapN * 0.56, mapN + 8, 52],
          [mapN + 16, mapN * 0.18, 38],
        ];
        for (const [ix, iy, ir] of outerIslets) {
          const ip = gridToWorld(ix, iy);
          g.ellipse(ip.x, ip.y + 4, ir * 1.45, ir * 0.68).fill({ color: 0x5eead4, alpha: 0.24 });
          g.ellipse(ip.x, ip.y + 2, ir * 1.05, ir * 0.48).fill({ color: 0xdcc084, alpha: 0.88 });
          g.poly([
            ip.x - ir * 0.68,
            ip.y + 2,
            ip.x - ir * 0.1,
            ip.y - ir * 0.52,
            ip.x + ir * 0.58,
            ip.y + 3,
          ]).fill({ color: 0x5c6862, alpha: 0.94 });
          g.poly([
            ip.x - ir * 0.1,
            ip.y - ir * 0.52,
            ip.x + ir * 0.58,
            ip.y + 3,
            ip.x + ir * 0.08,
            ip.y + 6,
          ]).fill({ color: 0x3f4c48, alpha: 0.92 });
          g.circle(ip.x - ir * 0.18, ip.y - ir * 0.1, ir * 0.22).fill({ color: 0x3b6e35, alpha: 0.88 });
        }
      }

      // Em Costa Monumental, a cordilheira rochosa nasce colada na borda superior/esquerda (sem falso gramado plano fora do mapa!)
      const ridgeDepth = isMonumentalCoast ? Math.min(20, Math.round(mapN * 0.22)) : pad;
      const landN = gridToWorld(-ridgeDepth, -ridgeDepth);
      const landE = gridToWorld(mapN * 0.85, -ridgeDepth);
      const landMid = gridToWorld(mapN * 0.83, 0);
      const landC = gridToWorld(0, 0);
      const landSW = gridToWorld(0, mapN * 0.85);
      const landW = gridToWorld(-ridgeDepth, mapN * 0.87);
      const landPoly = [
        landN.x,
        landN.y - HALF_H,
        landE.x + HALF_W,
        landE.y,
        landMid.x + HALF_W,
        landMid.y,
        landC.x,
        landC.y,
        landSW.x - HALF_W,
        landSW.y,
        landW.x - HALF_W,
        landW.y,
      ];
      if (isMonumentalCoast) {
        // Base escura rochosa/florestal alpina colada nas montanhas (não confunde com lote plano construtível)
        g.poly(landPoly).fill({ color: 0x1e362f, alpha: 0.96 });
      } else {
        if (grassTex) {
          g.poly(landPoly).fill({ texture: grassTex, textureSpace: 'global', color: 0x9db493 });
        }
        g.poly(landPoly).fill({ color: 0x162b38, alpha: 0.28 });
      }
    } else {
      // Base rural ampla ao redor da cidade
      if (grassTex) {
        g.poly([
          outN.x,
          outN.y - HALF_H,
          outE.x + HALF_W,
          outE.y,
          outS.x,
          outS.y + HALF_H,
          outW.x - HALF_W,
          outW.y,
        ]).fill({ texture: grassTex, textureSpace: 'global', color: 0xb6c7a8 });
      }
      // Névoa suave atmosférica na área externa para destacar o território jogável no centro
      g.poly([
        outN.x,
        outN.y - HALF_H,
        outE.x + HALF_W,
        outE.y,
        outS.x,
        outS.y + HALF_H,
        outW.x - HALF_W,
        outW.y,
      ]).fill({ color: 0x162b38, alpha: 0.34 });
    }

    // Colinas suaves, penhascos rochosos e montanhas 3D com vegetação integrada no horizonte externo
    const drawDecorativeMountain = (gx: number, gy: number, w: number, h: number, tint: number) => {
      const base = gridToWorld(gx, gy);
      const rockSurface = aerialRockTex ?? sandTex;
      const seed = Math.abs(Math.sin(gx * 11.13 + gy * 7.82));
      const ridge = [
        [-0.68, 0], [-0.53, 0.24], [-0.40, 0.53],
        [-0.30, 0.50], [-0.22, 0.77], [-0.09, 0.86],
        [0.02 + seed * 0.05, 1], [0.18, 0.86],
        [0.31, 0.63], [0.37, 0.66], [0.54, 0.25], [0.66, 0],
      ].map(([x,y]) => [base.x + x * w, base.y - y * h]);
      const silhouette = ridge.flat().concat([base.x + w * 0.55, base.y + w * 0.13,
        base.x + w * 0.14, base.y + w * 0.20, base.x - w * 0.55, base.y + w * 0.09]);
      g.ellipse(base.x + w * 0.14, base.y + w * 0.13, w * 0.72, w * 0.22)
        .fill({ color: 0x152b22, alpha: 0.32 });
      g.poly(silhouette).fill({ color: shadeColor(tint, 0.91) });

      // Estratos minerais irregulares com vertentes alternadas, cume fragmentado e contrafortes.
      for (let i = 0; i < ridge.length - 1; i++) {
        const [ax, ay] = ridge[i];
        const [bx, by] = ridge[i + 1];
        const frac = i / (ridge.length - 2);
        const footX = base.x + (frac - 0.48) * w * (0.86 + (i % 3) * 0.075);
        const footY = base.y + w * (0.075 + (i % 4) * 0.022);
        const isSunlit = i < ridge.length * 0.48;
        const rockyShade = shadeColor(tint, isSunlit ? 1.42 + i % 3 * 0.06 : 0.72 + i % 3 * 0.09);
        const facet = [ax, ay, bx, by, footX + w * 0.06, footY, footX - w * 0.09, footY - w * 0.03];
        g.poly(facet).fill(rockSurface
          ? { texture: rockSurface, textureSpace: 'global', color: rockyShade }
          : { color: rockyShade });
        if (Math.min(ay,by) < base.y - h * 0.34) {
          const middleX = (ax + bx) * 0.5;
          const middleY = (ay + by) * 0.5;
          const mineral = shadeColor(0xa8a48d, isSunlit ? 0.98 : 0.69);
          g.poly([ax, ay, middleX, middleY, footX - w * 0.025, footY - h * 0.36,
            footX - w * 0.06, footY - h * 0.22, ax + w * 0.025, ay + h * 0.2])
            .fill({ color: mineral, alpha: 0.53 });
          g.moveTo(middleX, middleY).lineTo(footX - w * 0.035, footY - h * 0.39)
            .lineTo(footX + w * 0.02, footY - h * 0.15)
            .stroke({ color: shadeColor(tint, 0.59), width: 1.7, alpha: 0.67 });
        }
      }
      // Encosta verde de contorno sinuoso fundindo rocha e terreno, com pequenos maciços arborizados.
      for (let i = 0; i < 8; i++) {
        const offset = (i / 7 - 0.5) * w;
        const y = base.y - h * (0.06 + Math.sin(i * 2.04 + seed) * 0.045);
        const width = w * (0.16 + (i % 3) * 0.014);
        const height = h * (0.12 + (i % 3) * 0.044);
        g.poly([base.x + offset-width,y,base.x + offset-width*.65,y-height*.43,
          base.x + offset-width*.05,y-height,base.x + offset+width*.63,y-height*.54,
          base.x + offset+width,y,base.x + offset+width*.25,y+height*.66])
          .fill({ color: i%2 ? 0x55723b : 0x486332, alpha: 0.85 });
      }
      const treeCount = Math.min(20, Math.max(5, Math.floor(w / 34)));
      for (let i=0; i<treeCount; i++) {
        const t = i / Math.max(1, treeCount - 1);
        const px=base.x + (t-0.5)*w*1.04 + Math.sin(i*8.37)*11;
        const py=base.y + w*0.05 - ((i*7.13)%h)*0.13;
        const r=8 + (i*7 % 13);
        g.ellipse(px+r*.35,py+r*.24,r*.92,r*.48).fill({color:0x1a3623,alpha:0.32});
        g.moveTo(px,py).lineTo(px,py-r*.92).stroke({color:0x514e32,width:1.9});
        g.circle(px,py-r*.95,r*.78).fill({color:0x315b2f});
        g.circle(px-r*.27,py-r*1.18,r*.62).fill({color:0x4e8135});
        g.circle(px-r*.47,py-r*1.32,r*.31).fill({color:0x86a344,alpha:0.78});
      }
    };

    const mountainSpecs: Array<[number, number, number, number, number]> =
      preset === 'tropical_island'
        ? [
            // Cordilheira continental panorâmica no horizonte norte/noroeste/oeste além do canal marítimo
            [-22, -20, 920, 440, 0x2c4b3f],
            [mapN * 0.08, -22, 980, 470, 0x28453b],
            [mapN * 0.26, -21, 900, 430, 0x335444],
            [mapN * 0.45, -20, 860, 405, 0x2f4d40],
            [mapN * 0.64, -18, 740, 340, 0x3a5c49],
            [-22, mapN * 0.12, 900, 420, 0x2e4d40],
            [-23, mapN * 0.32, 940, 440, 0x2a463c],
            [-21, mapN * 0.52, 820, 380, 0x345544],
            [-18, mapN * 0.70, 660, 295, 0x3c5f4a],
            // Camada frontal de encostas rochosas e florestadas
            [-13, -13, 620, 275, 0x395e46],
            [mapN * 0.18, -14, 660, 290, 0x355843],
            [mapN * 0.38, -13, 610, 265, 0x3e6449],
            [mapN * 0.56, -12, 540, 230, 0x43694c],
            [-14, mapN * 0.22, 620, 270, 0x385c45],
            [-14, mapN * 0.44, 580, 250, 0x3f6549],
            [-12, mapN * 0.62, 480, 200, 0x456b4d],
          ]
        : isMonumentalCoast
        ? [
            // Cordilheira monumental colada diretamente na borda superior e esquerda (sem faixa vazia entre mapa e montanha!)
            [-11, -10, 780, 390, 0x344f44],
            [mapN * 0.06, -12, 860, 430, 0x2f4940],
            [mapN * 0.2, -11, 800, 400, 0x395848],
            [mapN * 0.35, -11, 820, 410, 0x324e43],
            [mapN * 0.5, -10, 760, 370, 0x3a5949],
            [mapN * 0.65, -9, 700, 330, 0x3f5e4b],
            [mapN * 0.78, -8, 560, 250, 0x43644d],
            [-11, mapN * 0.08, 760, 370, 0x355344],
            [-12, mapN * 0.22, 800, 390, 0x304c41],
            [-11, mapN * 0.38, 760, 360, 0x385746],
            [-10, mapN * 0.54, 700, 325, 0x3d5e48],
            [-9, mapN * 0.69, 620, 280, 0x41644a],
            [-7, mapN * 0.81, 480, 210, 0x45694c],
            // Camada frontal de encostas arborizadas encostando no limite exato do território jogável
            [-3.5, -3.5, 480, 220, 0x3d6247],
            [mapN * 0.14, -4, 510, 230, 0x375b44],
            [mapN * 0.3, -4, 500, 225, 0x406448],
            [mapN * 0.46, -4, 490, 215, 0x395d45],
            [mapN * 0.62, -3.5, 460, 200, 0x426649],
            [mapN * 0.75, -3, 390, 165, 0x466b4c],
            [-4, mapN * 0.14, 480, 210, 0x3b6046],
            [-4, mapN * 0.3, 500, 220, 0x375a43],
            [-4, mapN * 0.46, 480, 210, 0x3f6348],
            [-3.5, mapN * 0.62, 440, 190, 0x43674a],
            [-3, mapN * 0.76, 370, 155, 0x466b4c],
          ]
        : [
            [-6, -5, 340, 145, 0x3b5e46],
            [-2, -8, 420, 185, 0x325242],
            [6, -7, 360, 155, 0x3f644a],
            [15, -8, 390, 165, 0x355744],
            [-8, 3, 330, 135, 0x3f6346],
            [-9, 14, 360, 145, 0x365942],
            [-7, 25, 310, 120, 0x416648],
            [mapN + 5, -5, 320, 130, 0x365845],
            [mapN + 7, 10, 290, 110, 0x3d6247],
          ];
    if (!isTropicalIsland) {
      for (const [mx, my, mw, mh, mcol] of mountainSpecs) drawDecorativeMountain(mx, my, mw, mh, mcol);
    }

    // 1B. CONEXÕES RODOVIÁRIAS EXTERNAS COM TÚNEIS NAS MONTANHAS E PONTE REGIONAL (sensação de mundo maior conectado!)
    const drawExternalHighway = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      opts: { hasTunnel?: boolean; isRegionalBridge?: boolean } = {}
    ) => {
      const p1 = gridToWorld(x1, y1);
      const p2 = gridToWorld(x2, y2);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len);
      const ny = (dx / len);

      if (opts.isRegionalBridge) {
        // Sombra da grande ponte regional na água + pilares de concreto
        g.moveTo(p1.x, p1.y + 12).lineTo(p2.x, p2.y + 12).stroke({ color: 0x051b2e, width: 22, alpha: 0.42 });
        const piers = 5;
        for (let k = 1; k < piers; k++) {
          const t = k / piers;
          const bx = p1.x + dx * t;
          const by = p1.y + dy * t;
          g.rect(bx - 4, by, 8, 16).fill({ color: 0x64748b, alpha: 0.92 });
          if (k === 2 || k === 3) {
            // Torres estaiadas panorâmicas da ponte regional
            g.moveTo(bx, by + 2).lineTo(bx, by - 58).stroke({ color: 0xe2e8f0, width: 4.5, alpha: 0.95 });
            for (const cOff of [-72, -46, -24, 24, 46, 72]) {
              const cx = bx + (dx / len) * cOff;
              const cy = by + (dy / len) * cOff;
              g.moveTo(bx, by - 52).lineTo(cx, cy).stroke({ color: 0xcbd5e1, width: 1.0, alpha: 0.72 });
            }
          }
        }
      }

      // Acostamento/mureta + pista asfáltica de mão dupla + linha amarela dupla central
      g.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y).stroke({ color: 0x94a3b8, width: 21, alpha: 0.92 });
      g.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y).stroke({ color: 0x262f3d, width: 16, alpha: 0.98 });
      g.moveTo(p1.x + nx * 1.4, p1.y + ny * 1.4)
        .lineTo(p2.x + nx * 1.4, p2.y + ny * 1.4)
        .stroke({ color: 0xfacc15, width: 1.2, alpha: 0.85 });
      g.moveTo(p1.x - nx * 1.4, p1.y - ny * 1.4)
        .lineTo(p2.x - nx * 1.4, p2.y - ny * 1.4)
        .stroke({ color: 0xfacc15, width: 1.2, alpha: 0.85 });

      if (opts.hasTunnel) {
        // Portal de túnel monumental esculpido na encosta rochosa da montanha
        const tx = p2.x;
        const ty = p2.y;
        // Encosta rochosa cobrindo o topo do túnel
        g.poly([tx - 44, ty + 8, tx - 26, ty - 42, tx + 26, ty - 40, tx + 46, ty + 10]).fill({
          color: 0x45534d,
          alpha: 0.98,
        });
        g.poly([tx - 26, ty - 42, tx + 4, ty - 48, tx + 26, ty - 40, tx + 16, ty + 6, tx - 14, ty + 6]).fill({
          color: 0x35433e,
          alpha: 0.96,
        });
        // Pórtico de concreto em arco + interior escuro profundo do túnel + luzes âmbar
        g.roundRect(tx - 20, ty - 22, 40, 26, 12).fill({ color: 0x94a3b8, alpha: 0.98 });
        g.roundRect(tx - 15, ty - 17, 30, 21, 9).fill({ color: 0x090f19, alpha: 0.98 });
        g.circle(tx - 9, ty - 14, 2.2).fill({ color: 0xfbbf24, alpha: 0.95 });
        g.circle(tx + 9, ty - 14, 2.2).fill({ color: 0xfbbf24, alpha: 0.95 });
        g.circle(tx, ty - 15.5, 2.2).fill({ color: 0xfef08a, alpha: 0.95 });
      }
    };

    if (isTropicalIsland) {
      // A entrada visual só prolonga a rodovia real até o terreno exterior.
      const entryX = Math.floor(mapN * 0.52);
      const entryTile = tiles[getTileIndex(entryX,0,mapN)];
      if (entryTile?.buildingUid) drawExternalHighway(entryX,0,entryX,-13,{hasTunnel:true});
    } else {
      // Mapas continentais: rodovias regionais atravessando desfiladeiros e entrando em túneis nas montanhas
      drawExternalHighway(mapN * 0.48, 0, mapN * 0.48, -11, { hasTunnel: true });
      drawExternalHighway(0, mapN * 0.46, -11, mapN * 0.46, { hasTunnel: true });
      if (!isOceanBackdrop) {
        drawExternalHighway(mapN - 1, mapN * 0.46, mapN + 14, mapN * 0.46, {});
      }
    }

    // Bosques decorativos suaves ao redor da borda externa (apenas onde há terra firme)
    for (let i = -3; i < mapN + 4; i += 2) {
      const rings: Array<[number, number]> = isOceanBackdrop
        ? preset === 'tropical_island'
          ? []
          : [
              [i, -2.5],
              [-2.5, i],
            ].filter(([rx, ry]) => rx < mapN * 0.78 && ry < mapN * 0.8) as Array<[number, number]>
        : [
            [i, -2.5],
            [-2.5, i],
            [mapN + 1.8, i],
            [i, mapN + 1.8],
          ];
      for (const [rx, ry] of rings) {
        const seed = Math.abs(Math.sin(rx * 12.9898 + ry * 78.233)) * 100;
        if (seed % 10 > 5.8) continue;
        const p = gridToWorld(rx, ry);
        const rad = 12 + (seed % 9);
        g.ellipse(p.x + 2, p.y + 4, rad * 0.9, rad * 0.45).fill({ color: 0x162b1c, alpha: 0.25 });
        g.circle(p.x, p.y - rad * 0.35, rad * 0.72).fill({
          color: seed % 3 < 1 ? 0x3b6e35 : seed % 3 < 2 ? 0x4a7d39 : 0x2f5c30,
          alpha: 0.82,
        });
      }
    }

    // 2. TERRITÓRIO JOGÁVEL (gramado natural nítido + borda sutil de demarcação)
    if (grassTex && !isTropicalIsland) {
      g.poly([
        northCorner.x,
        northCorner.y - HALF_H,
        eastCorner.x + HALF_W,
        eastCorner.y,
        southCorner.x,
        southCorner.y + HALF_H,
        westCorner.x - HALF_W,
        westCorner.y,
      ]).fill({ texture: grassTex, textureSpace: 'global' });
    }

    const waterTiles: TileData[] = [];
    this.waterShoreSegments = [];
    this.waterSparklePts = [];
    this.beachGuests = [];
    const beachClubs = Object.values(this.snapshot?.buildings ?? {}).filter(b => b.defId === 'leisure_beach_club' && b.workMode !== 'new');
    const tileByCoord = (gx: number, gy: number): TileData | undefined =>
      gx >= 0 && gy >= 0 && gx < mapN && gy < mapN ? tiles[getTileIndex(gx, gy, mapN)] : undefined;

    // 3. Gramado contínuo em coordenadas do mundo. A textura nunca é repetida lote a lote.
    const quality = this.graphicsSettings.quality;
    const detailStep = quality === 'low' ? 5 : quality === 'medium' ? 3 : quality === 'ultra' ? 1 : 2;
    const hashCell = (x: number, y: number) => (Math.imul(x + 177, 73856093) ^ Math.imul(y + 713, 19349663)) >>> 0;
    const drawRock = (x: number, y: number, radius: number, seed: number) => {
      const hdRockPath = seed % 3 === 0 ? '/sprites/kits/nat-rock-1.webp' : null;
      const hdRockTex = hdRockPath ? this.textures[hdRockPath] : undefined;
      if (hdRockTex && this.addNaturalDetail('../kits/nat-rock-1.webp', x, y, radius * 1.9, seed)) {
        g.ellipse(x + radius * 0.25, y + radius * 0.05, radius * 0.9, radius * 0.31).fill({ color: 0x23391e, alpha: 0.23 });
        return;
      }
      if (this.addNaturalDetail('natural_rock.webp', x, y, radius * 1.65, seed)) {
        g.ellipse(x + radius * 0.3, y + radius * 0.05, radius * 0.9, radius * 0.31).fill({ color: 0x23391e, alpha: 0.23 });
        return;
      }
      const h = radius * (0.58 + ((seed >>> 5) % 9) / 14);
      g.ellipse(x + radius * 0.36, y + radius * 0.11, radius * 1.12, radius * 0.43)
        .fill({ color: 0x24351a, alpha: 0.29 });
      g.poly([x - radius, y, x - radius * 0.64, y - h * 0.72, x - radius * 0.15, y - h,
        x + radius * 0.43, y - h * 0.85, x + radius * 0.86, y - h * 0.27, x + radius, y + radius * 0.2,
        x + radius * 0.16, y + radius * 0.4, x - radius * 0.74, y + radius * 0.29])
        .fill({ color: 0x777668 });
      g.poly([x - radius, y, x - radius * 0.64, y - h * 0.72, x - radius * 0.15, y - h,
        x + radius * 0.43, y - h * 0.85, x + radius * 0.12, y - h * 0.37, x - radius * 0.42, y - h * 0.15])
        .fill({ color: 0xb0ab91 });
      g.poly([x + radius * 0.43, y - h * 0.85, x + radius * 0.86, y - h * 0.27,
        x + radius, y + radius * 0.2, x + radius * 0.16, y + radius * 0.4, x + radius * 0.12, y - h * 0.37])
        .fill({ color: 0x565d50 });
      if (radius > 9) {
        g.moveTo(x - radius * 0.18, y - h * 0.86).lineTo(x + radius * 0.12, y - h * 0.42)
          .lineTo(x - radius * 0.02, y - h * 0.13)
          .stroke({ color: 0x3e493b, width: 0.8, alpha: 0.55 });
      }
    };

    for (const tile of tiles) {
      if (tile.terrain === 'water') { waterTiles.push(tile); continue; }
      const { x: cx, y: cy } = gridToWorld(tile.x, tile.y);
      const pts = [cx, cy - HALF_H - 0.3, cx + HALF_W + 0.4, cy, cx, cy + HALF_H + 0.3, cx - HALF_W - 0.4, cy];
      const n = tile.elevationNoise ?? organicNoise(tile.x, tile.y);
      const seed = hashCell(tile.x, tile.y);
      const shore = [[-1,0],[1,0],[0,-1],[0,1]].some(([dx,dy]) => tileByCoord(tile.x + dx, tile.y + dy)?.terrain === 'water');
      
      if (tile.terrain === 'sand') {
        const tint = lerpColor(0xe8d5a8, 0xfff8e2, n);
        g.poly(pts).fill(sandTex
          ? { texture: sandTex, textureSpace: 'global', color: tint }
          : { color: lerpColor(0xcfb57e, 0xf2dfb1, n) });
        if (shore) {
          // Faixa suave de areia molhada + espuma costeira junto à linha d'água
          const wetPts = [
            cx, cy - HALF_H * 0.94,
            cx + HALF_W * 0.94, cy,
            cx, cy + HALF_H * 0.94,
            cx - HALF_W * 0.94, cy,
          ];
          g.poly(wetPts).fill({ color: 0x9a7846, alpha: 0.3 });
        }
      } else {
        // Relevo direcional real (hillshade) + variação orgânica de prado/colina sem padrão xadrez.
        const nL = tileByCoord(tile.x - 1, tile.y)?.elevationNoise ?? n;
        const nR = tileByCoord(tile.x + 1, tile.y)?.elevationNoise ?? n;
        const nU = tileByCoord(tile.x, tile.y - 1)?.elevationNoise ?? n;
        const nD = tileByCoord(tile.x, tile.y + 1)?.elevationNoise ?? n;
        const hillShade = Math.max(-0.22, Math.min(0.22, ((nL - nR) + (nU - nD) * 0.8) * 1.45));
        const macro = organicNoise(tile.x * 0.12, tile.y * 0.12);
        const variation = Math.max(
          0,
          Math.min(1, n * 0.42 + organicNoise(tile.x * 0.39, tile.y * 0.39) * 0.24 + macro * 0.34 + hillShade)
        );
        const tint = tile.terrain === 'fertile'
          ? lerpColor(0x88b874, 0xf1ffe3, variation)
          : lerpColor(0x9ec089, 0xf9ffe9, variation);
        g.poly(pts).fill(grassTex
          ? { texture: grassTex, textureSpace: 'global', color: tint }
          : { color: lerpColor(0x426829, 0x95bc47, variation) });
        if (!tile.buildingUid && n > 0.65 && rockyGroundTex) {
          g.poly(pts).fill({ texture: rockyGroundTex, textureSpace: 'global', color: 0xf4f0e4, alpha: Math.min(.58, (n - .65) * 1.9) });
        }
        // Transição suave quando a grama encosta em areia da praia
        const nearSand =
          tileByCoord(tile.x + 1, tile.y)?.terrain === 'sand' ||
          tileByCoord(tile.x - 1, tile.y)?.terrain === 'sand' ||
          tileByCoord(tile.x, tile.y + 1)?.terrain === 'sand' ||
          tileByCoord(tile.x, tile.y - 1)?.terrain === 'sand';
        if (nearSand) {
          g.poly(pts).fill({ color: 0xe2cc9a, alpha: 0.22 });
        }
      }

      // Elementos naturais removidos visualmente quando o lote recebe construção.
      if (tile.buildingUid || tile.hasNaturalTree || seed % detailStep !== 0) continue;
      const x = cx + ((seed >>> 8) % 37) - 18;
      const y = cy + ((seed >>> 16) % 17) - 8;
      const type = seed % 100;
      if (tile.terrain !== 'sand' && n > 0.63 && type < 18) {
        const size = 17 + ((seed >>> 23) % 11);
        // Solo exposto irregular, com a textura fina da areia e terra ocre.
        const patch = [x - size, y, x - size*.64, y - size*.31, x - size*.13, y - size*.46,
          x + size*.41, y - size*.32, x + size*.93, y - size*.08, x + size*.7, y + size*.3,
          x + size*.1, y + size*.43, x - size*.56, y + size*.2];
        const groundPatchTexture = shore ? coastRockTex ?? sandTex : rockyGroundTex ?? sandTex;
        g.poly(patch).fill(groundPatchTexture
          ? { texture: groundPatchTexture, textureSpace: 'global', color: 0xdad4ba, alpha: 0.72 }
          : { color: 0x9d905e, alpha: 0.66 });
      } else if (shore && type < 58) {
        drawRock(x, y, 7 + ((seed >>> 18) % 12), seed);
        if (type < 14) drawRock(x - 13, y + 5, 4.5, seed >>> 1);
      } else if (tile.terrain !== 'sand' && type < 35) {
        const plant = type < 8 ? 'natural_ginger.webp' : type < 19 ? 'natural_leaf.webp' : 'natural_grass.webp';
        const width = (plant === 'natural_grass.webp' ? 25 : 21) + ((seed >>> 20) % 12);
        if (this.addNaturalDetail(plant,x,y,width,seed)) {
          if (tile.terrain === 'fertile' && type < 12) this.addNaturalDetail('natural_grass.webp', x+13,y+4,20,seed>>>2);
          continue;
        }
        const count = 3 + ((seed >>> 21) % 4);
        for (let i = 0; i < count; i++) {
          const offset = hashCell(tile.x + i * 9, tile.y - i * 3);
          const dx = (offset % 21) - 10;
          const dy = ((offset >>> 11) % 11) - 5;
          const length = 2.5 + ((offset >>> 19) % 4);
          g.moveTo(x+dx, y+dy).quadraticCurveTo(x+dx-2, y+dy-length*.55, x+dx-3, y+dy-length)
            .moveTo(x+dx, y+dy).quadraticCurveTo(x+dx+2, y+dy-length*.7, x+dx+3, y+dy-length)
            .stroke({ color: i % 2 === 0 ? 0x46642a : 0x93a945, width: 1.15, alpha: 0.77 });
          if (type < 16) {
            const flowerColor = seed % 3 === 0 ? 0xffd35b : seed % 3 === 1 ? 0xffc3ce : 0xfff0c4;
            g.circle(x+dx-3, y+dy-length, 1.45).fill({ color: flowerColor });
          }
        }
      } else if (tile.terrain !== 'sand' && type > 84) {
        drawRock(x, y, 4 + ((seed >>> 18) % 7), seed);
      }
    }

    // 4. ÁGUA ORGÂNICA COM BATIMETRIA REAL (PROFUNDIDADE COSTEIRA SUAVE, CURVAS NATURAIS E TRANSIÇÃO SEM EMENDAS)
    if (waterTiles.length > 0) {
      // 4A. Campo de distância até a terra firme via BFS rápido (0 = terra, 1 = raso costeiro, 8+ = oceano profundo)
      const totalTiles = mapN * mapN;
      const waterDist = new Uint8Array(totalTiles);
      waterDist.fill(255);
      const bfsQ = new Int32Array(totalTiles);
      let qHead = 0;
      let qTail = 0;

      for (let i = 0; i < totalTiles; i++) {
        if (tiles[i] && tiles[i].terrain !== 'water') {
          waterDist[i] = 0;
          bfsQ[qTail++] = i;
        }
      }

      const dirs8: Array<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ];

      while (qHead < qTail) {
        const cur = bfsQ[qHead++];
        const curD = waterDist[cur];
        if (curD >= 10) continue;
        const cx = cur % mapN;
        const cy = (cur / mapN) | 0;
        for (let k = 0; k < 8; k++) {
          const nx = cx + dirs8[k][0];
          const ny = cy + dirs8[k][1];
          if (nx < 0 || ny < 0 || nx >= mapN || ny >= mapN) continue;
          const nIdx = ny * mapN + nx;
          if (waterDist[nIdx] === 255) {
            waterDist[nIdx] = curD + 1;
            bfsQ[qTail++] = nIdx;
          }
        }
      }

      // Helper para cor batimétrica contínua (turquesa raso -> azul-costeiro -> azul-marinho -> oceano profundo)
      const getBathymetricColor = (depth: number, noise: number): number => {
        const d = Math.max(0.4, depth + (noise - 0.5) * 0.45);
        if (isTropicalIsland) {
          const coastalBlend = Math.min(1, Math.max(0, (d - 0.5) / 3.9));
          const offshoreBlend = Math.min(1, Math.max(0, (d - 2.3) / 5.8));
          const lagoon = lerpColor(0x6fead4, 0x1ca0c2, coastalBlend);
          const fade = offshoreBlend * offshoreBlend * (3 - 2 * offshoreBlend);
          return lerpColor(lagoon, 0x0b4b72, fade);
        }
        if (d < 1.8) {
          return lerpColor(0x46d8e3, 0x1e9ec9, (d - 0.4) / 1.4);
        }
        if (d < 4.2) {
          return lerpColor(0x1e9ec9, 0x106596, (d - 1.8) / 2.4);
        }
        if (d < 7.8) {
          return lerpColor(0x106596, 0x0a416b, (d - 4.2) / 3.6);
        }
        return lerpColor(0x0a416b, 0x073154, Math.min(1, (d - 7.8) / 3.2));
      };

      // 4C. Passagem 2 — Superfície de água contínua com gradiente batimétrico suavizado (sem emendas!)
      for (let wi = 0; wi < waterTiles.length; wi++) {
        const wt = waterTiles[wi];
        const idx = wt.y * mapN + wt.x;
        const wc = gridToWorld(wt.x, wt.y);
        const n = wt.elevationNoise ?? organicNoise(wt.x, wt.y);

        // Média suave de profundidade com os 4 vizinhos para eliminar faixas bruscas de cor
        let dSum = Math.min(10, waterDist[idx]) * 2;
        let dCnt = 2;
        const nbs = [
          [wt.x + 1, wt.y],
          [wt.x - 1, wt.y],
          [wt.x, wt.y + 1],
          [wt.x, wt.y - 1],
        ];
        for (const [nx, ny] of nbs) {
          if (nx >= 0 && ny >= 0 && nx < mapN && ny < mapN) {
            const nd = waterDist[ny * mapN + nx];
            dSum += nd === 255 ? 10 : nd;
            dCnt++;
          } else if (isOceanBackdrop && (nx >= mapN || ny >= mapN)) {
            dSum += 10;
            dCnt++;
          }
        }
        const smoothDepth = dSum / dCnt;
        const waterCol =
          smoothDepth < 1.35
            ? lerpColor(0x4fd1d9, getBathymetricColor(smoothDepth, n), smoothDepth / 1.35)
            : getBathymetricColor(smoothDepth, n);

        // Superfície contínua: textura de água em coordenada global, independente de losangos.
        const waterPolygon = [
          wc.x, wc.y - HALF_H - 0.2, wc.x + HALF_W + 0.3, wc.y,
          wc.x, wc.y + HALF_H + 0.2, wc.x - HALF_W - 0.3, wc.y,
        ];
        g.poly(waterPolygon).fill(waterTex
          ? { texture: waterTex, textureSpace: 'global', color: waterCol }
          : { color: waterCol });

        // Espuma costeira suave na transição entre a água rasa e a margem
        if (smoothDepth < 1.2) {
          g.ellipse(wc.x, wc.y, HALF_W * 0.62, HALF_H * 0.56).fill({
            color: 0xe6fbff,
            alpha: (1.2 - smoothDepth) * 0.22,
          });
        }

        // Ondulações sutis de correnteza nos rios e mar aberto
        if (isTropicalIsland) {
          // Comprimento e direção variáveis evitam fileiras visíveis de reflexos.
          const ripple = (wt.x * 73856093 ^ wt.y * 19349663) >>> 0;
          if (ripple % 11 < 2) {
            const halfLength = 11 + ((ripple >>> 8) % 24);
            const offset = ((ripple >>> 16) % 32) - 16;
            const y = wc.y + ((ripple >>> 21) % 17) - 8;
            const x = wc.x + offset;
            g.moveTo(x - halfLength, y)
              .quadraticCurveTo(x + 3, y - 5, x + halfLength, y - 2)
              .stroke({
                color: 0x9ce8f1,
                width: smoothDepth < 4 ? 2.8 : 2.1,
                alpha: smoothDepth < 4 ? 0.23 : 0.12,
              });
          }
        } else if (smoothDepth <= 2.4 && (wt.x * 3 + wt.y * 5) % 5 === 0) {
          g.moveTo(wc.x - 10, wc.y - 2)
            .quadraticCurveTo(wc.x, wc.y + 2, wc.x + 11, wc.y - 1)
            .stroke({ color: 0xbae6fd, width: 1.25, alpha: 0.28 });
        } else if (smoothDepth > 4.5 && (wt.x * 7 + wt.y * 11) % 9 === 0) {
          g.moveTo(wc.x - 14, wc.y)
            .quadraticCurveTo(wc.x, wc.y - 3, wc.x + 14, wc.y + 1)
            .stroke({ color: 0x7dd3fc, width: 1.1, alpha: 0.14 });
        }
      }

      // 4D. Passagem 3 — Arredondamento orgânico de pontas e enseadas + orla turquesa + segmentos de espuma animada
      const shoreEdges: Array<{
        dx: number;
        dy: number;
        p1: [number, number];
        p2: [number, number];
        nx: number;
        ny: number;
      }> = [
        { dx: 0, dy: -1, p1: [0, -HALF_H], p2: [HALF_W, 0], nx: -0.45, ny: 0.89 },
        { dx: 1, dy: 0, p1: [HALF_W, 0], p2: [0, HALF_H], nx: -0.45, ny: -0.89 },
        { dx: 0, dy: 1, p1: [0, HALF_H], p2: [-HALF_W, 0], nx: 0.45, ny: -0.89 },
        { dx: -1, dy: 0, p1: [-HALF_W, 0], p2: [0, -HALF_H], nx: 0.45, ny: 0.89 },
      ];

      const sparkleMod = mapN >= 84 ? 9 : 5;
      for (let wi = 0; wi < waterTiles.length; wi++) {
        const wt = waterTiles[wi];
        const wc = gridToWorld(wt.x, wt.y);
        if ((wt.x * 7 + wt.y * 13) % sparkleMod === 0) {
          this.waterSparklePts.push({
            x: wc.x + (((wt.x * 19 + wt.y * 11) % 24) - 12),
            y: wc.y + (((wt.x * 13 + wt.y * 23) % 12) - 6),
            phase: (wt.x * 0.73 + wt.y * 1.19) % (Math.PI * 2),
          });
        }
        const idx = wt.y * mapN + wt.x;
        if (waterDist[idx] > 1) continue;

        

        for (const edge of shoreEdges) {
          const nb = tileByCoord(wt.x + edge.dx, wt.y + edge.dy);
          if (!nb || nb.terrain === 'water') continue;
          const isBeach = nb.terrain === 'sand';
          if (isBeach) {
            const seed = ((wt.x * 73856093) ^ (wt.y * 19349663)) >>> 0;
            if (!nb.buildingUid && !wt.buildingUid && seed % 4 === 0) {
              const sand = gridToWorld(nb.x, nb.y);
              let priority = 0;
              if (beachClubs.some(b => Math.hypot(nb.x - b.x, nb.y - b.y) <= 7)) priority = 2;
              if (!priority) {
                for (let dy = -2; dy <= 2 && !priority; dy++) {
                  for (let dx = -2; dx <= 2; dx++) {
                    const uid = tileByCoord(nb.x + dx, nb.y + dy)?.buildingUid;
                    const b = uid ? this.snapshot?.buildings[uid] : undefined;
                    if (b && BUILDING_MAP[b.defId]?.isRoad) { priority = 1; break; }
                  }
                }
              }
              this.beachGuests.push({ sandX: sand.x, sandY: sand.y, swimX: wc.x, swimY: wc.y, seed, priority });
            }
          }
          const x1 = wc.x + edge.p1[0];
          const y1 = wc.y + edge.p1[1];
          const x2 = wc.x + edge.p2[0];
          const y2 = wc.y + edge.p2[1];
          // A margem é uma faixa contínua atrelada à aresta real, com irregularidade compartilhada
          // entre os bancos. Não há discos ou elipses sobre a água.
          const shoreSeed = hashCell(wt.x + edge.dx * 5, wt.y + edge.dy * 7);
          const curve = ((shoreSeed % 9) - 4) * 0.84;
          const mx = (x1 + x2) * 0.5 + edge.nx * curve;
          const my = (y1 + y2) * 0.5 + edge.ny * curve;
          const rockBank = !isBeach && shoreSeed % 5 === 0;
          const landOffset = isBeach ? -2.3 : -1.8;
          if (coastRockTex && !nb.buildingUid && (rockBank || (!isBeach && shoreSeed % 3 === 0))) {
            g.poly([x1-edge.nx*3,y1-edge.ny*3,x2-edge.nx*3,y2-edge.ny*3,
              x2-edge.nx*12,y2-edge.ny*12,x1-edge.nx*12,y1-edge.ny*12])
              .fill({ texture: coastRockTex, textureSpace: 'global', alpha: .7, color: 0xffffff });
          }
          // Terra úmida ou areia, em uma estreita faixa acompanhando a água.
          g.moveTo(x1 + edge.nx * landOffset, y1 + edge.ny * landOffset)
            .quadraticCurveTo(mx + edge.nx * landOffset, my + edge.ny * landOffset,
              x2 + edge.nx * landOffset, y2 + edge.ny * landOffset)
            .stroke({ color: isBeach ? 0xa99a6d : 0x807c46, width: isBeach ? 5.8 : 4.2, alpha: 0.82 });
          // Areia visível através da água rasa, em uma faixa de espessura variável.
          g.moveTo(x1 + edge.nx * 4.0, y1 + edge.ny * 4.0)
            .quadraticCurveTo(mx + edge.nx * 5.8, my + edge.ny * 5.8,
              x2 + edge.nx * 4.0, y2 + edge.ny * 4.0)
            .stroke({ color: isBeach ? 0x9de4ca : 0x56c9bb, width: isBeach ? 7.5 : 5.5, alpha: 0.62 });
          // Reflexo delicado da água na margem, com espuma localizada em pedras.
          if (isBeach || rockBank || shoreSeed % 7 === 0) {
            g.moveTo(x1 + edge.nx * 3.0, y1 + edge.ny * 3.0)
              .quadraticCurveTo(mx + edge.nx * 3.8, my + edge.ny * 3.8,
                x2 + edge.nx * 3.0, y2 + edge.ny * 3.0)
              .stroke({ color: 0xd7f5eb, width: isBeach ? 1.45 : 1.1, alpha: 0.5 });
          }
          if (rockBank && !nb.buildingUid && !wt.buildingUid && quality !== 'low') {
            const rx = mx - edge.nx * 7;
            const ry = my - edge.ny * 7;
            drawRock(rx, ry, 5 + ((shoreSeed >>> 12) % 10), shoreSeed);
          }
          this.waterShoreSegments.push({
            x1,
            y1,
            x2,
            y2,
            nx: edge.nx,
            ny: edge.ny,
            isBeach,
            phase: (wt.x * 0.62 + wt.y * 0.88) % (Math.PI * 2),
          });
        }

      }
    }

    if (isTropicalIsland) {
      renderCoastalWall(g, tiles, mapN, quality);

    }
    this.beachGuests.sort((a, b) => b.priority - a.priority || a.seed - b.seed);

    // 5. MARCOS NATURAIS VIVOS DA COSTA MONUMENTAL (#16 Cachoeira na Cordilheira + #18 Farol Costeiro & Boias)
    this.waterfallOrigin = null;
    this.lighthousePos = null;
    this.maritimeBuoys = [];

    if (isMonumentalCoast || isTropicalIsland) {
      // 5A. #16 Nascente com Cachoeira descendo dos paredões da serra (detecta o rio em y = 0)
      if (isMonumentalCoast) {
        const headWaterXs: number[] = [];
        for (let x = 0; x < mapN; x++) {
          if (tileByCoord(x, 0)?.terrain === 'water') headWaterXs.push(x);
        }
        if (headWaterXs.length > 0) {
          const avgX = headWaterXs.reduce((a, b) => a + b, 0) / headWaterXs.length;
          const wf = gridToWorld(avgX, -0.5);
          this.waterfallOrigin = wf;
          // Paredão rochoso escuro da garganta da montanha atrás da queda d'água
          g.poly([
            wf.x - 52, wf.y + 8,
            wf.x - 28, wf.y - 96,
            wf.x + 26, wf.y - 92,
            wf.x + 54, wf.y + 10,
          ]).fill({ color: 0x3f4c49, alpha: 0.96 });
          g.poly([
            wf.x - 28, wf.y - 96,
            wf.x + 2, wf.y - 102,
            wf.x + 26, wf.y - 92,
            wf.x + 12, wf.y + 6,
            wf.x - 18, wf.y + 6,
          ]).fill({ color: 0x2c3a3a, alpha: 0.94 });
        }
      }

      if (isTropicalIsland) {
        const monumental = mapN >= 240;
        const riverY = Math.ceil(mapN * (monumental ? 0.215 : 0.33));
        for (let x = Math.floor(mapN * (monumental ? 0.66 : 0.14)); x <= Math.floor(mapN * (monumental ? 0.71 : 0.42)); x++) {
          const tile = tileByCoord(x, riverY);
          if (tile?.terrain !== 'water' || tile.buildingUid) continue;
          const nearby = getFootprintPerimeterNeighbors(x - 1, riverY - 1, 3, 3, mapN);
          if (nearby.some(p => tileByCoord(p.x,p.y)?.buildingUid)) continue;
          const wf = gridToWorld(x, riverY);
          this.waterfallOrigin = wf;
          drawRock(wf.x - 38, wf.y + 2, 28, 87);
          drawRock(wf.x + 33, wf.y + 4, 31, 56);
          drawRock(wf.x - 13, wf.y - 32, 44, 155);
          drawRock(wf.x + 13, wf.y - 34, 41, 37);
          break;
        }
      }

      // 5B. #18 Farol Costeiro Listrado no Cabo Rochoso (feixe giratório animado no ticker!)
      const capeY = Math.max(4, Math.floor(mapN * (isTropicalIsland ? 0.42 : 0.14)));
      let capeX = -1;
      if (isTropicalIsland) {
        for (let x = 3; x <= Math.floor(mapN * 0.38); x++) {
          const t = tileByCoord(x, capeY);
          if (t && t.terrain !== 'water') {
            capeX = x;
            break;
          }
        }
      } else {
        for (let x = mapN - 3; x >= Math.floor(mapN * 0.55); x--) {
          const t = tileByCoord(x, capeY);
          if (t && t.terrain !== 'water') {
            capeX = x;
            break;
          }
        }
      }
      if (capeX > 0) {
        const lp = gridToWorld(capeX, capeY);
        this.lighthousePos = { x: lp.x, y: lp.y - 44 };
        // Base de pedra rochosa + torre listrada vermelho/branco + lanterna panorâmica
        g.ellipse(lp.x, lp.y + 3, 18, 9).fill({ color: 0x475569, alpha: 0.92 });
        g.ellipse(lp.x, lp.y + 1, 13, 6.5).fill({ color: 0x64748b, alpha: 0.95 });
        // Corpo cônico branco com faixas vermelhas náuticas
        g.poly([lp.x - 7.5, lp.y, lp.x - 4.5, lp.y - 38, lp.x + 4.5, lp.y - 38, lp.x + 7.5, lp.y])
          .fill({ color: 0xf8fafc })
          .stroke({ color: 0x1e293b, width: 1 });
        g.poly([lp.x - 6.7, lp.y - 9, lp.x - 5.9, lp.y - 18, lp.x + 5.9, lp.y - 18, lp.x + 6.7, lp.y - 9])
          .fill({ color: 0xdc2626 });
        g.poly([lp.x - 5.3, lp.y - 26, lp.x - 4.7, lp.y - 34, lp.x + 4.7, lp.y - 34, lp.x + 5.3, lp.y - 26])
          .fill({ color: 0xdc2626 });
        // Galeria escura + sala da lanterna + cúpula vermelha
        g.rect(lp.x - 6.5, lp.y - 40, 13, 2.8).fill({ color: 0x0f172a });
        g.rect(lp.x - 4, lp.y - 47, 8, 7).fill({ color: 0xfef08a, alpha: 0.95 });
        g.poly([lp.x - 5.5, lp.y - 47, lp.x, lp.y - 54, lp.x + 5.5, lp.y - 47]).fill({ color: 0xb91c1c });
      }

      // 5C. #18 Boias Luminosas marcando o canal marítimo no oceano
      const buoyCoords: Array<[number, number, number]> = [
        [mapN * 0.88, mapN * 0.24, 0xef4444],
        [mapN * 0.91, mapN * 0.44, 0x22c55e],
        [mapN * 0.89, mapN * 0.64, 0xef4444],
        [mapN * 0.74, mapN * 0.90, 0x22c55e],
        [mapN * 0.34, mapN * 0.92, 0xef4444],
      ];
      for (let i = 0; i < buoyCoords.length; i++) {
        const [bx, by, bcol] = buoyCoords[i];
        const gx = Math.min(mapN - 2, Math.max(2, Math.round(bx)));
        const gy = Math.min(mapN - 2, Math.max(2, Math.round(by)));
        if (tileByCoord(gx, gy)?.terrain === 'water') {
          const bp = gridToWorld(gx, gy);
          this.maritimeBuoys.push({ x: bp.x, y: bp.y, color: bcol, phase: i * 1.35 });
        }
      }
    }

    // 6. Névoa atmosférica suave no horizonte (fim do mapa natural sem corte seco)
    const mistColor = isOceanBackdrop ? 0x0b263d : 0x162b38;
    const mistSteps: Array<[number, number, number]> = [
      [pad * 0.92, 260, 0.14],
      [pad * 1.15, 420, 0.24],
      [pad * 1.42, 680, 0.42],
    ];
    for (const [mPad, strokeW, mAlpha] of mistSteps) {
      const mN = gridToWorld(-mPad, -mPad);
      const mE = gridToWorld(mapN - 1 + mPad, -mPad);
      const mS = gridToWorld(mapN - 1 + mPad, mapN - 1 + mPad);
      const mW = gridToWorld(-mPad, mapN - 1 + mPad);
      g.poly([mN.x, mN.y, mE.x, mE.y, mS.x, mS.y, mW.x, mW.y]).stroke({
        color: mistColor,
        width: strokeW,
        alpha: mAlpha,
      });
    }
  }

  private buildDistrictOverlay(): void {
    const g = this.districtBorderGfx;
    g.clear();
    this.districtLabelsLayer.removeChildren();
    this.districtLabels = [];

    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
    const customList = Object.values(this.snapshot?.customDistricts ?? {});
    const activeId = this.snapshot?.activeCustomDistrictId ?? null;

    if (customList.length > 0) {
      const edgeDefs: Array<{ dx: number; dy: number; p1: [number, number]; p2: [number, number] }> = [
        { dx: 0, dy: -1, p1: [0, -HALF_H], p2: [HALF_W, 0] },
        { dx: 1, dy: 0, p1: [HALF_W, 0], p2: [0, HALF_H] },
        { dx: 0, dy: 1, p1: [0, HALF_H], p2: [-HALF_W, 0] },
        { dx: -1, dy: 0, p1: [-HALF_W, 0], p2: [0, -HALF_H] },
      ];

      for (const cd of customList) {
        if (cd.tileKeys.length === 0) continue;
        const colorNum = parseInt(cd.color.replace('#', ''), 16) || 0x38bdf8;
        const keySet = new Set(cd.tileKeys);
        const isSelected = activeId === cd.id;
        let sumX = 0;
        let sumY = 0;
        let validCount = 0;

        for (const k of cd.tileKeys) {
          const [xs, ys] = k.split(',');
          const tx = Number(xs);
          const ty = Number(ys);
          if (!Number.isFinite(tx) || !Number.isFinite(ty) || tx < 0 || ty < 0 || tx >= mapN || ty >= mapN) {
            continue;
          }
          const wc = gridToWorld(tx, ty);
          sumX += wc.x;
          sumY += wc.y;
          validCount++;

          const pts = getTileDiamondPoints(wc.x, wc.y);
          g.poly(pts).fill({ color: colorNum, alpha: isSelected ? 0.22 : 0.14 });

          // Contorno externo limpo apenas nas bordas que fazem divisa fora do bairro
          for (const edge of edgeDefs) {
            if (!keySet.has(`${tx + edge.dx},${ty + edge.dy}`)) {
              g.moveTo(wc.x + edge.p1[0], wc.y + edge.p1[1])
                .lineTo(wc.x + edge.p2[0], wc.y + edge.p2[1])
                .stroke({
                  color: colorNum,
                  width: isSelected ? 3.2 : 2.4,
                  alpha: isSelected ? 0.95 : 0.78,
                });
            }
          }
        }

        if (validCount > 0) {
          const cx = sumX / validCount;
          const cy = sumY / validCount;
          const typeLbl = CUSTOM_DISTRICT_TYPE_META[cd.type]?.label ?? 'Distrito';
          const label = new Text({
            text: `${cd.name.toUpperCase()}\n${typeLbl}`,
            style: new TextStyle({
              fontFamily: 'Inter, system-ui, sans-serif',
              fontSize: 12,
              fontWeight: '800',
              align: 'center',
              fill: 0xffffff,
              stroke: { color: 0x081326, width: 4.5 },
              letterSpacing: 0.9,
            }),
          });
          label.anchor.set(0.5);
          label.x = cx;
          label.y = cy;
          label.alpha = 0.94;
          this.districtLabelsLayer.addChild(label);
          this.districtLabels.push(label);
        }
      }

      this.updateDistrictLabelScales();
      return;
    }

    // Fallback discreto quando o jogador ainda não criou nenhum bairro personalizado
    const scaleRatio = mapN / 36;
    for (const d of DISTRICT_TEMPLATES) {
      const custom = this.snapshot?.districts?.[d.id];
      const displayName = custom?.name || d.name;
      const colorNum = parseInt(d.color.replace('#', ''), 16);

      const minX = Math.round(d.minX * scaleRatio);
      const minY = Math.round(d.minY * scaleRatio);
      const maxX = Math.min(mapN - 1, Math.round((d.maxX + 1) * scaleRatio) - 1);
      const maxY = Math.min(mapN - 1, Math.round((d.maxY + 1) * scaleRatio) - 1);

      const top = gridToWorld(minX, minY);
      const right = gridToWorld(maxX, minY);
      const bottom = gridToWorld(maxX, maxY);
      const left = gridToWorld(minX, maxY);

      const polyPts = [
        top.x,
        top.y - HALF_H,
        right.x + HALF_W,
        right.y,
        bottom.x,
        bottom.y + HALF_H,
        left.x - HALF_W,
        left.y,
      ];

      g.poly(polyPts)
        .fill({ color: colorNum, alpha: 0.04 })
        .stroke({ color: colorNum, width: 1.8, alpha: 0.42 });

      const center = gridToWorld((minX + maxX) / 2, (minY + maxY) / 2);
      const label = new Text({
        text: displayName.toUpperCase(),
        style: new TextStyle({
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 12,
          fontWeight: '700',
          fill: 0xffffff,
          stroke: { color: 0x0f172a, width: 4 },
          letterSpacing: 1.1,
        }),
      });
      label.anchor.set(0.5);
      label.x = center.x;
      label.y = center.y;
      label.alpha = 0.75;
      this.districtLabelsLayer.addChild(label);
      this.districtLabels.push(label);
    }

    this.updateDistrictLabelScales();
  }

  private renderExpansionOverlay(): void {
    const g = this.expansionGfx;
    g.clear();
    const oldLabels = this.expansionLabelsLayer.removeChildren();
    for (const c of oldLabels) c.destroy();
    if (!this.snapshot) return;

    const mapN = this.snapshot.mapSize ?? MAP_SIZE;
    const unlocked = new Set(this.snapshot.unlockedSectorIds ?? []);
    if (this.snapshot.toolMode !== 'expansion' || unlocked.size === 0) return;

    const selectedLocked = this.snapshot.selectedLockedSectorId ?? null;
    const sectors = getExpansionSectors(mapN);

    for (const sec of sectors) {
      const owned = unlocked.has(sec.id);
      const top = gridToWorld(sec.minX, sec.minY);
      const right = gridToWorld(sec.maxX, sec.minY);
      const bottom = gridToWorld(sec.maxX, sec.maxY);
      const left = gridToWorld(sec.minX, sec.maxY);
      const polyPts = [
        top.x,
        top.y - HALF_H,
        right.x + HALF_W,
        right.y,
        bottom.x,
        bottom.y + HALF_H,
        left.x - HALF_W,
        left.y,
      ];
      const isSelected = selectedLocked === sec.id;

      // Véu sutil de fronteira bloqueada mantendo o relevo natural visível por baixo
      g.poly(polyPts)
        .fill({ color: owned ? 0x10b981 : isSelected ? 0xfbbf24 : 0x091628, alpha: isSelected ? 0.19 : owned ? 0.08 : 0.13 })
        .stroke({
          color: owned ? 0x6ee7b7 : isSelected ? 0xfbbf24 : 0xfde68a,
          width: isSelected ? 3.2 : 1.8,
          alpha: isSelected ? 0.92 : 0.45,
        });

      if (isSelected) {
        g.poly(polyPts).stroke({ color: 0xfbbf24, width: 7, alpha: 0.22 });
        for (let y = sec.minY; y <= sec.maxY; y++) {
          for (let x = sec.minX; x <= sec.maxX; x++) {
            const p = gridToWorld(x, y);
            g.poly(getTileDiamondPoints(p.x,p.y)).stroke({color: 0xfde68a,width: 0.7,alpha: 0.17});
          }
        }
      }
      const center = gridToWorld((sec.minX + sec.maxX) * 0.5, (sec.minY + sec.maxY) * 0.5);
      const badge = new Text({
        text: `${owned ? '✓' : '🔒'} ${sec.name}\n${sec.width}×${sec.height} • ${owned ? 'Seu terreno' : 'À venda'}`,
        style: new TextStyle({
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 11,
          fontWeight: '700',
          align: 'center',
          fill: isSelected ? 0xfef08a : 0xe2e8f0,
          stroke: { color: 0x081326, width: 4 },
        }),
      });
      badge.anchor.set(0.5);
      badge.x = center.x;
      badge.y = center.y;
      badge.alpha = isSelected ? 0.98 : 0.78;
      this.expansionLabelsLayer.addChild(badge);
    }

    this.updateDistrictLabelScales();
  }

  private updateDistrictLabelScales(): void {
    const invScale = Math.max(0.65, Math.min(2.6, 1 / this.zoom));
    for (const lbl of this.districtLabels) {
      lbl.scale.set(invScale);
    }
    for (const child of this.expansionLabelsLayer.children) {
      child.scale.set(invScale * 0.92);
    }
    // LOD inteligente de indicadores sobre construções:
    // - Zoom afastado (< 0.42): oculta alertas no mapa (vista limpa; tudo continua na Central/Raio-X)
    // - Zoom médio (0.42..0.72): alertas discretos e compactos sem poluir os quarteirões
    // - Zoom aproximado (>= 0.72): alertas nítidos e detalhados
    const hideAlertsMacro = this.zoom < 0.42;
    const compactAlertsMid = this.zoom < 0.72;
    const showAlertsPref = this.snapshot?.showBuildingAlerts !== false;
    this.buildingAlertsGfx.visible = showAlertsPref && !hideAlertsMacro;
    this.buildingAlertLabelsLayer.visible = showAlertsPref && !hideAlertsMacro;
    this.buildingAlertsGfx.alpha = compactAlertsMid ? 0.72 : 1;
    this.buildingAlertLabelsLayer.alpha = compactAlertsMid ? 0.76 : 1;
    const alertScale = compactAlertsMid
      ? Math.max(0.68, Math.min(1.05, 0.74 / this.zoom))
      : Math.max(0.76, Math.min(1.38, 0.9 / this.zoom));
    for (const child of this.buildingAlertLabelsLayer.children) {
      child.scale.set(alertScale);
    }
  }

  /**
   * Postes de iluminação pública:
   * - TOTALMENTE APAGADOS durante o dia (sem brilho nem halo!)
   * - Iluminação suave, contida e natural à noite
   */
  private drawStreetLamp(
    lampGfx: Graphics,
    glowGfx: Graphics,
    lx: number,
    ly: number,
    isAvenue: boolean,
    isNight: boolean
  ): void {
    const poleH = isAvenue ? 22 : 17;
    const armDir = isAvenue ? 5.5 : 4;

    lampGfx.ellipse(lx + 1.5, ly + 1, 3.2, 1.6).fill({ color: 0x0f172a, alpha: 0.28 });

    let bulbX = lx + armDir;
    let bulbY = ly - poleH - 1;
    const lampTexture = this.textures[KIT_STREETLIGHT_TEXTURE];
    // Reuse Kenney's rendered 3D streetlights in the foreground, with a bounded
    // sprite count for very large cities, leaving the original vector fallback intact.
    if (lampTexture && this.kitStreetlightLayer.children.length < 1500) {
      const lamp = new Sprite(lampTexture);
      lamp.anchor.set(0.17, 0.92);
      lamp.scale.set((poleH + 3) / lampTexture.height);
      lamp.position.set(lx, ly);
      this.kitStreetlightLayer.addChild(lamp);
      bulbX = lx + lamp.width * 0.74;
      bulbY = ly - lamp.height * 0.87;
    } else {
      lampGfx
        .moveTo(lx, ly)
        .lineTo(lx, ly - poleH)
        .stroke({ color: isAvenue ? 0x475569 : 0x64748b, width: isAvenue ? 2.1 : 1.6 });
      lampGfx
        .moveTo(lx, ly - poleH)
        .lineTo(lx + armDir, ly - poleH - 1.5)
        .stroke({ color: 0x94a3b8, width: 1.5 });
    }

    if (isNight) {
      // Lâmpada acesa suave à noite
      lampGfx.circle(bulbX, bulbY, isAvenue ? 2.2 : 1.8).fill({ color: 0xfff5cc, alpha: 0.95 });

      // Halo suave e natural (intensidade reduzida)
      glowGfx
        .circle(bulbX, bulbY, isAvenue ? 15 : 11)
        .fill({ color: 0xfbbf24, alpha: isAvenue ? 0.12 : 0.09 });
      glowGfx
        .circle(bulbX, bulbY, isAvenue ? 6.5 : 5)
        .fill({ color: 0xfef3c7, alpha: isAvenue ? 0.24 : 0.18 });
      // Cone de luz sutil no asfalto
      glowGfx
        .ellipse(lx + armDir, ly + 2, isAvenue ? 15 : 10, isAvenue ? 7.5 : 5)
        .fill({ color: 0xfde68a, alpha: isAvenue ? 0.13 : 0.09 });
    } else {
      // Luminária apagada durante o dia (cinza metálico)
      lampGfx.circle(bulbX, bulbY, isAvenue ? 2.0 : 1.6).fill({ color: 0xcbd5e1, alpha: 0.9 });
    }
  }

  /**
   * Motor modular universal de vias isométricas 2:1:
   * - Conexão automática entre TODAS as 9 categorias (terra, rural, residencial, asfaltada,
   *   avenida, pista dupla, rodovia expressa, rotatória e ponte)
   * - Transições suaves e simétricas de largura (vértices idênticos nas divisas ±0.508 = 0 frestas!)
   * - Curvas suaves de 90° com largura interpolada, cruzamentos em T/X, finais de rua arredondados
   * - Transição natural cascalho/terra -> asfalto, cercas rurais, canteiro central verde e alças de rodovia
   * - Reutilizado também na prévia ao vivo durante o clique-e-arraste de construção!
   */
  private renderRoadNetworkGeometry(
    g: Graphics,
    roadCells: Array<{ x: number; y: number; variant: RoadVariant }>,
    getRoadVariantAt: (gx: number, gy: number) => RoadVariant | undefined,
    tiles: TileData[],
    buildings: Record<string, PlacedBuilding>,
    options: {
      isNight: boolean;
      lamps?: Graphics;
      glow?: Graphics;
      registerSignals?: boolean;
      alphaMult?: number;
      previewCellSet?: Set<string>;
      previewBlockedSet?: Set<string>;
    }
  ): void {
    const { isNight, lamps, glow, registerSignals = false, alphaMult = 1 } = options;
    const pt = (gx: number, gy: number, du: number, dv: number) => gridToWorld(gx + du, gy + dv);
    const asphaltTex = this.textures['/sprites/textures/asphalt_tile.png'];

    const fillPoly = (pts: number[], color: number, alpha = 1, useAsphaltTex = false) => {
      const a = alpha * alphaMult;
      if (useAsphaltTex && asphaltTex && alphaMult >= 0.99) {
        g.poly(pts).fill({ texture: asphaltTex, color, alpha: a });
      } else {
        g.poly(pts).fill({ color, alpha: a });
      }
    };

    const drawGridRect = (
      gx: number,
      gy: number,
      u0: number,
      v0: number,
      u1: number,
      v1: number,
      color: number,
      alpha = 1,
      useAsphaltTex = false
    ) => {
      const p0 = pt(gx, gy, u0, v0);
      const p1 = pt(gx, gy, u1, v0);
      const p2 = pt(gx, gy, u1, v1);
      const p3 = pt(gx, gy, u0, v1);
      fillPoly([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y], color, alpha, useAsphaltTex);
    };

    /**
     * Braço trapezoidal suave que sai do miolo (wHub) e encaixa com precisão sub-pixel
     * na largura simétrica da divisa compartilhada (wEdge) em ±0.508.
     */
    const drawTaperedArm = (
      gx: number,
      gy: number,
      dir: 'NE' | 'SE' | 'SW' | 'NW',
      wHub: number,
      wEdge: number,
      color: number,
      useAsphaltTex: boolean
    ) => {
      const ext = 0.509;
      const midT = 0.24;
      const wMid = wEdge + (wHub - wEdge) * 0.42;

      const coords: Array<[number, number]> =
        dir === 'SE'
          ? [
              [0, -wHub],
              [midT, -wMid],
              [ext, -wEdge],
              [ext, wEdge],
              [midT, wMid],
              [0, wHub],
            ]
          : dir === 'NW'
          ? [
              [0, -wHub],
              [-midT, -wMid],
              [-ext, -wEdge],
              [-ext, wEdge],
              [-midT, wMid],
              [0, wHub],
            ]
          : dir === 'SW'
          ? [
              [-wHub, 0],
              [-wMid, midT],
              [-wEdge, ext],
              [wEdge, ext],
              [wMid, midT],
              [wHub, 0],
            ]
          : [
              [-wHub, 0],
              [-wMid, -midT],
              [-wEdge, -ext],
              [wEdge, -ext],
              [wMid, -midT],
              [wHub, 0],
            ];

      const pts: number[] = [];
      for (const [u, v] of coords) {
        const w = pt(gx, gy, u, v);
        pts.push(w.x, w.y);
      }
      fillPoly(pts, color, 1, useAsphaltTex);
    };

    /**
     * Curva suave de 90° em espaço de grade com interpolação contínua de largura (halfWA -> halfWB),
     * garantindo encaixe exato mesmo em curvas entre vias de larguras diferentes!
     */
    const drawIsoCornerBand = (
      gx: number,
      gy: number,
      dirA: 'NE' | 'SE' | 'SW' | 'NW',
      dirB: 'NE' | 'SE' | 'SW' | 'NW',
      halfWA: number,
      halfWB: number,
      color: number,
      useAsphaltTex = false
    ) => {
      const dirVec = (d: 'NE' | 'SE' | 'SW' | 'NW'): [number, number] => {
        if (d === 'SE') return [1, 0];
        if (d === 'NW') return [-1, 0];
        if (d === 'SW') return [0, 1];
        return [0, -1];
      };
      const [ax, ay] = dirVec(dirA);
      const [bx, by] = dirVec(dirB);
      const pivU = 0.5 * (ax + bx);
      const pivV = 0.5 * (ay + by);

      const angA = Math.atan2(0.5 * ay - pivV, 0.5 * ax - pivU);
      const angB = Math.atan2(0.5 * by - pivV, 0.5 * bx - pivU);
      let diff = angB - angA;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const steps = 12;
      const pts: number[] = [];
      const clampEdge = (val: number) => Math.max(-0.509, Math.min(0.509, val));

      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const hw = halfWA + (halfWB - halfWA) * frac;
        const rOuter = 0.5 + hw;
        const a = angA + diff * frac;
        const u = clampEdge(pivU + Math.cos(a) * rOuter);
        const v = clampEdge(pivV + Math.sin(a) * rOuter);
        const w = pt(gx, gy, u, v);
        pts.push(w.x, w.y);
      }
      for (let i = steps; i >= 0; i--) {
        const frac = i / steps;
        const hw = halfWA + (halfWB - halfWA) * frac;
        const rInner = Math.max(0.02, 0.5 - hw);
        const a = angA + diff * frac;
        const u = clampEdge(pivU + Math.cos(a) * rInner);
        const v = clampEdge(pivV + Math.sin(a) * rInner);
        const w = pt(gx, gy, u, v);
        pts.push(w.x, w.y);
      }

      fillPoly(pts, color, 1, useAsphaltTex);
    };

    interface RoadMeta {
      x: number;
      y: number;
      variant: RoadVariant;
      style: ReturnType<typeof getRoadStyle>;
      varNE?: RoadVariant;
      varSE?: RoadVariant;
      varSW?: RoadVariant;
      varNW?: RoadVariant;
      connNE: boolean;
      connSE: boolean;
      connSW: boolean;
      connNW: boolean;
      dirs: Array<'NE' | 'SE' | 'SW' | 'NW'>;
      isCorner: boolean;
      isBlockedPreview: boolean;
    }

    const roadItems: RoadMeta[] = [];
    for (const cell of roadCells) {
      const { x, y, variant } = cell;
      const style = getRoadStyle(variant);

      const varNE = getRoadVariantAt(x, y - 1);
      const varSE = getRoadVariantAt(x + 1, y);
      const varSW = getRoadVariantAt(x, y + 1);
      const varNW = getRoadVariantAt(x - 1, y);

      const connNE = roadsCanConnect(variant, varNE);
      const connSE = roadsCanConnect(variant, varSE);
      const connSW = roadsCanConnect(variant, varSW);
      const connNW = roadsCanConnect(variant, varNW);

      const dirs: Array<'NE' | 'SE' | 'SW' | 'NW'> = [];
      if (connNE) dirs.push('NE');
      if (connSE) dirs.push('SE');
      if (connSW) dirs.push('SW');
      if (connNW) dirs.push('NW');

      const isCorner =
        variant !== 'connector' &&
        dirs.length === 2 &&
        !((connNE && connSW) || (connNW && connSE));

      if (registerSignals && style.hasUrbanSignals && dirs.length >= 3) {
        const key = `${x},${y}`;
        this.signalIntersections.set(key, {
          x,
          y,
          key,
          phaseOffset: ((x * 3 + y * 5) % 4) * 3,
        });
      }

      roadItems.push({
        x,
        y,
        variant,
        style,
        varNE,
        varSE,
        varSW,
        varNW,
        connNE,
        connSE,
        connSW,
        connNW,
        dirs,
        isCorner,
        isBlockedPreview: Boolean(options.previewBlockedSet?.has(`${x},${y}`)),
      });
    }

    const neighborVarFor = (item: RoadMeta, d: 'NE' | 'SE' | 'SW' | 'NW'): RoadVariant | undefined => {
      if (d === 'NE') return item.varNE;
      if (d === 'SE') return item.varSE;
      if (d === 'SW') return item.varSW;
      return item.varNW;
    };

    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
    const BRIDGE_LIFT_Y = 7.5;
    const isBridgeAt = (gx: number, gy: number) => getRoadVariantAt(gx, gy) === 'bridge';
    const ptRoad = (gx: number, gy: number, du: number, dv: number, lift = 0) => {
      const p = pt(gx, gy, du, dv);
      return lift ? { x: p.x, y: p.y - lift } : p;
    };

    const hasAdjacentBuildingAt = (nx: number, ny: number) => {
      if (nx < 0 || ny < 0 || nx >= mapN || ny >= mapN) return false;
      const nt = tiles[getTileIndex(nx, ny, mapN)];
      if (!nt?.buildingUid) return false;
      const nb = buildings[nt.buildingUid];
      return Boolean(nb && !BUILDING_MAP[nb.defId]?.isRoad);
    };

    const drawSidewalkLotAprons = (item: RoadMeta, color: number, curbExpand = 0) => {
      if (
        item.variant === 'highway' ||
        item.variant === 'bridge' ||
        item.style.isUnpaved ||
        item.isCorner
      ) {
        return;
      }
      const ext = 0.514;
      const padVMin = item.connNE ? -0.506 : -0.44 - curbExpand;
      const padVMax = item.connSW ? 0.506 : 0.44 + curbExpand;
      const padUMin = item.connNW ? -0.506 : -0.44 - curbExpand;
      const padUMax = item.connSE ? 0.506 : 0.44 + curbExpand;
      const wRoad = item.style.road;

      if (!item.connSE && hasAdjacentBuildingAt(item.x + 1, item.y)) {
        drawGridRect(item.x, item.y, wRoad, padVMin, ext, padVMax, color);
      }
      if (!item.connNW && hasAdjacentBuildingAt(item.x - 1, item.y)) {
        drawGridRect(item.x, item.y, -ext, padVMin, -wRoad, padVMax, color);
      }
      if (!item.connSW && hasAdjacentBuildingAt(item.x, item.y + 1)) {
        drawGridRect(item.x, item.y, padUMin, wRoad, padUMax, ext, color);
      }
      if (!item.connNE && hasAdjacentBuildingAt(item.x, item.y - 1)) {
        drawGridRect(item.x, item.y, padUMin, -ext, padUMax, -wRoad, color);
      }
    };

    const drawBandForItem = (item: RoadMeta, layerKind: RoadLayerKind) => {
      const { x, y, variant, style, dirs, isCorner } = item;
      const wSelf = getLayerWidth(variant, layerKind);
      const useTex = layerKind === 'inner' && style.useAsphaltTex && Boolean(asphaltTex) && alphaMult >= 0.99;

      let baseColor =
        layerKind === 'curb'
          ? style.curbColor
          : layerKind === 'side'
          ? style.sideColor
          : layerKind === 'road'
          ? style.roadColor
          : useTex
          ? style.asphaltTint
          : style.innerColor;

      if (item.isBlockedPreview) {
        baseColor = layerKind === 'inner' || layerKind === 'road' ? 0xdc2626 : 0x991b1b;
      }

      if (variant === 'connector') {
        const c = pt(x, y, 0, 0);
        const rx = wSelf * TILE_WIDTH * 0.98;
        const ry = wSelf * TILE_HEIGHT * 0.98;
        if (useTex && asphaltTex) {
          g.ellipse(c.x, c.y, rx, ry).fill({ texture: asphaltTex, color: baseColor, alpha: alphaMult });
        } else {
          g.ellipse(c.x, c.y, rx, ry).fill({ color: baseColor, alpha: alphaMult });
        }
        for (const d of dirs) {
          const wEdge = getSharedEdgeWidth(variant, neighborVarFor(item, d), layerKind);
          drawTaperedArm(x, y, d, Math.max(wEdge, wSelf * 0.92), wEdge, baseColor, useTex);
        }
        return;
      }

      if (variant === 'bridge') {
        const lift = BRIDGE_LIFT_Y;
        const horiz = (item.connSE || item.connNW) && !item.connNE && !item.connSW;
        const vert = (item.connNE || item.connSW) && !item.connSE && !item.connNW;
        const w = wSelf;
        // Sombra na água e pilares 3D apenas na primeira passada ('curb')
        if (layerKind === 'curb' && !item.isBlockedPreview) {
          const sh0 = pt(x, y, horiz ? -0.51 : -w, horiz ? -w : -0.51);
          const sh1 = pt(x, y, horiz ? 0.51 : w, horiz ? -w : -0.51);
          const sh2 = pt(x, y, horiz ? 0.51 : w, horiz ? w : 0.51);
          const sh3 = pt(x, y, horiz ? -0.51 : -w, horiz ? w : 0.51);
          g.poly([sh0.x, sh0.y + 4, sh1.x, sh1.y + 4, sh2.x, sh2.y + 4, sh3.x, sh3.y + 4]).fill({
            color: 0x061a2e,
            alpha: 0.34 * alphaMult,
          });
          // Pilares estruturais de concreto apoiados no leito do rio
          const pierOffsets: Array<[number, number]> = horiz
            ? [[-0.22, 0.36], [0.22, 0.36]]
            : [[0.36, -0.22], [0.36, 0.22]];
          for (const [pu, pv] of pierOffsets) {
            const pBase = pt(x, y, pu, pv);
            g.ellipse(pBase.x, pBase.y + 3, 5.2, 2.5).fill({ color: 0xbae6fd, alpha: 0.28 * alphaMult });
            g.roundRect(pBase.x - 3.6, pBase.y - lift, 7.2, lift + 3.5, 1.5).fill({
              color: 0x475569,
              alpha: 0.96 * alphaMult,
            });
            g.rect(pBase.x - 3.6, pBase.y - lift, 3.2, lift + 3.2).fill({
              color: 0x64748b,
              alpha: 0.92 * alphaMult,
            });
          }
          // Face lateral de viga de concreto dando altura 2.5D ao tabuleiro da ponte
          const fA = horiz ? pt(x, y, -0.51, w) : pt(x, y, w, -0.51);
          const fB = horiz ? pt(x, y, 0.51, w) : pt(x, y, w, 0.51);
          g.poly([
            fA.x,
            fA.y - lift,
            fB.x,
            fB.y - lift,
            fB.x,
            fB.y - lift + 5.4,
            fA.x,
            fA.y - lift + 5.4,
          ]).fill({ color: 0x334155, alpha: 0.95 * alphaMult });
        }
        const u0 = horiz ? -0.512 : vert ? -w : -w;
        const u1 = horiz ? 0.512 : vert ? w : w;
        const v0 = vert ? -0.512 : horiz ? -w : -0.512;
        const v1 = vert ? 0.512 : horiz ? w : 0.512;
        const p0 = ptRoad(x, y, u0, v0, lift);
        const p1 = ptRoad(x, y, u1, v0, lift);
        const p2 = ptRoad(x, y, u1, v1, lift);
        const p3 = ptRoad(x, y, u0, v1, lift);
        fillPoly([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y], baseColor, 1, useTex);
        // Rampa inclinada suave na conexão entre ponte elevada e estrada em terra firme
        const armChecks: Array<{ d: 'NE' | 'SE' | 'SW' | 'NW'; conn: boolean; nx: number; ny: number }> = [
          { d: 'SE', conn: item.connSE, nx: x + 1, ny: y },
          { d: 'NW', conn: item.connNW, nx: x - 1, ny: y },
          { d: 'SW', conn: item.connSW, nx: x, ny: y + 1 },
          { d: 'NE', conn: item.connNE, nx: x, ny: y - 1 },
        ];
        for (const ac of armChecks) {
          if (!ac.conn || isBridgeAt(ac.nx, ac.ny)) continue;
          const wEdge = getSharedEdgeWidth(variant, neighborVarFor(item, ac.d), layerKind);
          const rampPts =
            ac.d === 'SE'
              ? [
                  ptRoad(x, y, 0.25, -w, lift),
                  ptRoad(x, y, 0.514, -wEdge, 0),
                  ptRoad(x, y, 0.514, wEdge, 0),
                  ptRoad(x, y, 0.25, w, lift),
                ]
              : ac.d === 'NW'
              ? [
                  ptRoad(x, y, -0.514, -wEdge, 0),
                  ptRoad(x, y, -0.25, -w, lift),
                  ptRoad(x, y, -0.25, w, lift),
                  ptRoad(x, y, -0.514, wEdge, 0),
                ]
              : ac.d === 'SW'
              ? [
                  ptRoad(x, y, -w, 0.25, lift),
                  ptRoad(x, y, w, 0.25, lift),
                  ptRoad(x, y, wEdge, 0.514, 0),
                  ptRoad(x, y, -wEdge, 0.514, 0),
                ]
              : [
                  ptRoad(x, y, -wEdge, -0.514, 0),
                  ptRoad(x, y, wEdge, -0.514, 0),
                  ptRoad(x, y, w, -0.25, lift),
                  ptRoad(x, y, -w, -0.25, lift),
                ];
          fillPoly(
            [
              rampPts[0].x,
              rampPts[0].y,
              rampPts[1].x,
              rampPts[1].y,
              rampPts[2].x,
              rampPts[2].y,
              rampPts[3].x,
              rampPts[3].y,
            ],
            baseColor,
            1,
            useTex
          );
        }
        return;
      }

      if (isCorner) {
        const wA = getSharedEdgeWidth(variant, neighborVarFor(item, dirs[0]), layerKind);
        const wB = getSharedEdgeWidth(variant, neighborVarFor(item, dirs[1]), layerKind);
        drawIsoCornerBand(x, y, dirs[0], dirs[1], wA, wB, baseColor, useTex);
        return;
      }

      if (dirs.length === 0) {
        const c = pt(x, y, 0, 0);
        drawGridRect(x, y, -wSelf, -0.28, wSelf, 0.28, baseColor, 1, useTex);
        const capN = pt(x, y, 0, -0.28);
        const capS = pt(x, y, 0, 0.28);
        g.ellipse(capN.x, capN.y, wSelf * HALF_W * 1.05, wSelf * HALF_H * 1.05).fill({
          color: baseColor,
          alpha: alphaMult,
        });
        g.ellipse(capS.x, capS.y, wSelf * HALF_W * 1.05, wSelf * HALF_H * 1.05).fill({
          color: baseColor,
          alpha: alphaMult,
        });
        void c;
        return;
      }

      if (dirs.length === 1) {
        // Final de rua arredondado (cul-de-sac limpo e natural, sem corte quadrado abrupto)
        const d = dirs[0];
        const wEdge = getSharedEdgeWidth(variant, neighborVarFor(item, d), layerKind);
        const c = pt(x, y, 0, 0);
        const capR = Math.max(wSelf, wEdge) * 1.06;
        if (useTex && asphaltTex) {
          g.ellipse(c.x, c.y, capR * HALF_W, capR * HALF_H).fill({
            texture: asphaltTex,
            color: baseColor,
            alpha: alphaMult,
          });
        } else {
          g.ellipse(c.x, c.y, capR * HALF_W, capR * HALF_H).fill({
            color: baseColor,
            alpha: alphaMult,
          });
        }
        drawTaperedArm(x, y, d, wSelf, wEdge, baseColor, useTex);
        return;
      }

      const wNE = item.connNE ? getSharedEdgeWidth(variant, item.varNE, layerKind) : 0;
      const wSW = item.connSW ? getSharedEdgeWidth(variant, item.varSW, layerKind) : 0;
      const wSE = item.connSE ? getSharedEdgeWidth(variant, item.varSE, layerKind) : 0;
      const wNW = item.connNW ? getSharedEdgeWidth(variant, item.varNW, layerKind) : 0;

      const hubU = Math.max(wSelf, wNE, wSW);
      const hubV = Math.max(wSelf, wSE, wNW);

      drawGridRect(x, y, -hubU, -hubV, hubU, hubV, baseColor, 1, useTex);

      if (item.connSE) drawTaperedArm(x, y, 'SE', hubV, wSE, baseColor, useTex);
      if (item.connNW) drawTaperedArm(x, y, 'NW', hubV, wNW, baseColor, useTex);
      if (item.connSW) drawTaperedArm(x, y, 'SW', hubU, wSW, baseColor, useTex);
      if (item.connNE) drawTaperedArm(x, y, 'NE', hubU, wNE, baseColor, useTex);
    };

    // ================= PASSE 1: Meio-fio discreto / margem natural =================
    for (const item of roadItems) {
      drawBandForItem(item, 'curb');
      if (!item.isBlockedPreview) {
        drawSidewalkLotAprons(item, item.style.curbColor, 0.022);
      }
    }

    // ================= PASSE 2: Calçadas proporcionais / acostamento / margem rural =================
    for (const item of roadItems) {
      drawBandForItem(item, 'side');
      if (!item.isBlockedPreview) {
        drawSidewalkLotAprons(item, item.style.sideColor, 0);
      }
    }

    // ================= PASSE 3: Pavimento principal + textura de asfalto / terra =================
    for (const item of roadItems) {
      drawBandForItem(item, 'road');
    }
    for (const item of roadItems) {
      drawBandForItem(item, 'inner');
    }

    // ================= PASSE 4: Transições, faixas, canteiros, cercas rurais, rotatórias e postes =================
    for (const item of roadItems) {
      const { x, y, variant, style, dirs, isCorner } = item;
      const isHighway = variant === 'highway';
      const isAvenue = variant === 'avenue';
      const isDualAvenue = variant === 'dual_avenue';
      const isConnector = variant === 'connector';
      const isBridge = variant === 'bridge';
      const isBoardwalk = variant === 'boardwalk';
      const isRural = variant === 'rural';
      const isUnpaved = style.isUnpaved;
      const isIntersection = dirs.length >= 3;
      const lineAlpha = 0.82 * alphaMult;

      // Desenha uma vez com a malha viária. A camada aparece somente sob chuva.
      const puddleSeed = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
      if (registerSignals && !isCorner && !isUnpaved && !isBridge && !isBoardwalk &&
          !isConnector && !isIntersection && (puddleSeed >>> 0) % 5 === 0) {
        const lateral = style.road * 0.55 * ((puddleSeed & 2) ? 1 : -1);
        const alongX = item.connSE || item.connNW;
        const p = pt(x, y, alongX ? 0 : lateral, alongX ? lateral : 0);
        const width = 4 + ((puddleSeed >>> 5) % 4);
        const nearLamp = isAvenue || isDualAvenue || (x + y) % 2 === 0;
        const tint = isNight && nearLamp ? 0xffcd8a : 0xb4d8e8;
        this.wetRoadGfx.ellipse(p.x, p.y, width, width * 0.28)
          .fill({ color: tint, alpha: isNight && nearLamp ? 0.34 : 0.22 });
        this.wetRoadGfx.moveTo(p.x - width * 0.55, p.y + 0.5)
          .lineTo(p.x + width * 0.28, p.y + 0.5)
          .stroke({ width: 0.9, color: tint, alpha: 0.42 });
      }

      // 4.0 Calçadão da Orla: tábuas de deck de madeira + detalhe pedra portuguesa + luminária de orla
      if (isBoardwalk) {
        const horiz = (item.connSE || item.connNW) && !item.connNE && !item.connSW;
        const vert = (item.connNE || item.connSW) && !item.connSE && !item.connNW;
        // Tábuas transversais do deck de madeira
        const plankSteps = [-0.36, -0.18, 0, 0.18, 0.36];
        for (const t of plankSteps) {
          if (vert) {
            const p1 = pt(x, y, -0.27, t);
            const p2 = pt(x, y, 0.27, t);
            g.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y).stroke({ color: 0x8f6237, width: 1.15, alpha: 0.48 * alphaMult });
          } else {
            const p1 = pt(x, y, t, -0.27);
            const p2 = pt(x, y, t, 0.27);
            g.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y).stroke({ color: 0x8f6237, width: 1.15, alpha: 0.48 * alphaMult });
          }
        }
        // Detalhe geométrico sutil em onda na pedra portuguesa lateral
        if (horiz || vert) {
          const cDot = pt(x, y, 0, 0);
          g.circle(cDot.x, cDot.y, 1.4).fill({ color: 0xf8f3e6, alpha: 0.5 * alphaMult });
        }
        if (lamps && glow && (x + y) % 2 === 0) {
          const lp = pt(x, y, vert ? 0.38 : 0, vert ? 0 : -0.38);
          this.drawStreetLamp(lamps, glow, lp.x, lp.y, true, isNight);
        }
        continue;
      }

      // 4A. Rotatória aprimorada com anel de 2 faixas, marcações de preferência e ilha ajardinada
      if (isConnector) {
        const c = pt(x, y, 0, 0);
        // Anel tracejado de circulação viária
        const ringSegs = 12;
        for (let rs = 0; rs < ringSegs; rs++) {
          const a0 = (rs / ringSegs) * Math.PI * 2;
          const a1 = ((rs + 0.55) / ringSegs) * Math.PI * 2;
          g.moveTo(c.x + Math.cos(a0) * 26.5, c.y + Math.sin(a0) * 13.25)
            .lineTo(c.x + Math.cos(a1) * 26.5, c.y + Math.sin(a1) * 13.25)
            .stroke({ color: 0xf1f5f9, width: 1.25, alpha: 0.68 * alphaMult });
        }
        // Linhas de preferência (dê a preferência) nas entradas conectadas
        for (const d of dirs) {
          const offU = d === 'SE' ? 0.42 : d === 'NW' ? -0.42 : 0;
          const offV = d === 'SW' ? 0.42 : d === 'NE' ? -0.42 : 0;
          const perpU = d === 'SE' || d === 'NW' ? 0 : 0.14;
          const perpV = d === 'SE' || d === 'NW' ? 0.14 : 0;
          const ya = pt(x, y, offU - perpU, offV - perpV);
          const yb = pt(x, y, offU + perpU, offV + perpV);
          g.moveTo(ya.x, ya.y)
            .lineTo(yb.x, yb.y)
            .stroke({ color: 0xf8fafc, width: 1.8, alpha: 0.72 * alphaMult });
        }
        // Meio-fio elevado da ilha central com sombra suave
        g.ellipse(c.x, c.y + 1.5, 16.5, 8.2).fill({ color: 0x0f172a, alpha: 0.25 * alphaMult });
        g.ellipse(c.x, c.y, 15.8, 7.9)
          .fill({ color: 0xcbd5e1, alpha: alphaMult })
          .stroke({ color: 0x64748b, width: 1.1, alpha: alphaMult });
        g.ellipse(c.x, c.y - 0.6, 12.6, 6.3).fill({ color: 0x4d943d, alpha: alphaMult });
        // Árvore ornamental e flores no centro da rotatória
        g.ellipse(c.x + 1, c.y + 0.5, 5.4, 2.7).fill({ color: 0x1e3a1e, alpha: 0.28 * alphaMult });
        g.circle(c.x, c.y - 3.6, 5.1).fill({ color: 0x36752d, alpha: alphaMult });
        g.circle(c.x - 1.6, c.y - 5.0, 3.2).fill({ color: 0x5ca847, alpha: alphaMult });
        g.circle(c.x + 5.2, c.y + 0.4, 1.5).fill({ color: 0xfacc15, alpha: alphaMult });
        g.circle(c.x - 5.4, c.y + 0.6, 1.4).fill({ color: 0xf472b6, alpha: alphaMult });
        g.circle(c.x + 1.8, c.y + 2.4, 1.3).fill({ color: 0xf8fafc, alpha: alphaMult });

        if (lamps && glow) {
          const l1 = pt(x, y, -0.4, -0.4);
          const l2 = pt(x, y, 0.4, 0.4);
          this.drawStreetLamp(lamps, glow, l1.x, l1.y, true, isNight);
          this.drawStreetLamp(lamps, glow, l2.x, l2.y, true, isNight);
        }
        continue;
      }

      // 4B. Transição natural cascalho/terra -> asfalto quando via rural/terra encontra via asfaltada
      if (isUnpaved) {
        const armChecks: Array<{ d: 'NE' | 'SE' | 'SW' | 'NW'; v?: RoadVariant }> = [
          { d: 'SE', v: item.varSE },
          { d: 'NW', v: item.varNW },
          { d: 'SW', v: item.varSW },
          { d: 'NE', v: item.varNE },
        ];
        for (const ac of armChecks) {
          if (!ac.v) continue;
          const nStyle = getRoadStyle(ac.v);
          if (!nStyle.isUnpaved) {
            const wEdge = getSharedEdgeWidth(variant, ac.v, 'inner');
            const wInner = wEdge * 0.96;
            // Faixa de cascalho compactado misturando suavemente terra e asfalto
            if (ac.d === 'SE') {
              drawGridRect(x, y, 0.34, -wInner, 0.509, wInner, 0x736b61, 0.55);
              drawGridRect(x, y, 0.43, -wInner, 0.509, wInner, 0x4b525c, 0.55);
            } else if (ac.d === 'NW') {
              drawGridRect(x, y, -0.509, -wInner, -0.34, wInner, 0x736b61, 0.55);
              drawGridRect(x, y, -0.509, -wInner, -0.43, wInner, 0x4b525c, 0.55);
            } else if (ac.d === 'SW') {
              drawGridRect(x, y, -wInner, 0.34, wInner, 0.509, 0x736b61, 0.55);
              drawGridRect(x, y, -wInner, 0.43, wInner, 0.509, 0x4b525c, 0.55);
            } else {
              drawGridRect(x, y, -wInner, -0.509, wInner, -0.34, 0x736b61, 0.55);
              drawGridRect(x, y, -wInner, -0.509, wInner, -0.43, 0x4b525c, 0.55);
            }
          }
        }
      }

      // 4C. Cercas de madeira rurais nas margens livres (igual à Estrada Rural de referência!)
      if (isRural && !isCorner && dirs.length <= 2) {
        const horiz = (item.connSE || item.connNW) && !item.connNE && !item.connSW;
        const vert = (item.connNE || item.connSW) && !item.connSE && !item.connNW;
        const drawRuralFence = (u0: number, v0: number, u1: number, v1: number) => {
          const a = pt(x, y, u0, v0);
          const b = pt(x, y, u1, v1);
          g.moveTo(a.x, a.y - 2.4)
            .lineTo(b.x, b.y - 2.4)
            .stroke({ color: 0x854d0e, width: 1.5, alpha: 0.85 * alphaMult });
          g.moveTo(a.x, a.y - 4.4)
            .lineTo(b.x, b.y - 4.4)
            .stroke({ color: 0xa16207, width: 1.3, alpha: 0.85 * alphaMult });
          for (const frac of [0.15, 0.5, 0.85]) {
            const px = a.x + (b.x - a.x) * frac;
            const py = a.y + (b.y - a.y) * frac;
            g.moveTo(px, py)
              .lineTo(px, py - 5.2)
              .stroke({ color: 0x713f12, width: 1.7, alpha: 0.9 * alphaMult });
          }
        };
        if (horiz) {
          if (!hasAdjacentBuildingAt(x, y - 1)) drawRuralFence(-0.44, -0.31, 0.44, -0.31);
          if (!hasAdjacentBuildingAt(x, y + 1)) drawRuralFence(-0.44, 0.31, 0.44, 0.31);
        } else if (vert) {
          if (!hasAdjacentBuildingAt(x - 1, y)) drawRuralFence(-0.31, -0.44, -0.31, 0.44);
          if (!hasAdjacentBuildingAt(x + 1, y)) drawRuralFence(0.31, -0.44, 0.31, 0.44);
        }
      }

      // 4D. Marcações de pista (curvas 90°, trechos retos, canteiros, alças de rodovia e faixas de pedestres)
      const lineColor = isHighway
        ? 0xf97316
        : isAvenue || isDualAvenue
        ? 0xeab308
        : isUnpaved
        ? 0xc6a67b
        : 0xe2e8f0;

      if (isCorner) {
        const dirMid = (d: 'NE' | 'SE' | 'SW' | 'NW') => {
          if (d === 'SE') return pt(x, y, 0.5, 0);
          if (d === 'NW') return pt(x, y, -0.5, 0);
          if (d === 'SW') return pt(x, y, 0, 0.5);
          return pt(x, y, 0, -0.5);
        };
        const m1 = dirMid(dirs[0]);
        const m2 = dirMid(dirs[1]);
        const c = pt(x, y, 0, 0);

        if (isDualAvenue) {
          // Canteiro central verde curvo na Avenida de Pista Dupla!
          g.moveTo(m1.x, m1.y)
            .quadraticCurveTo(c.x, c.y, m2.x, m2.y)
            .stroke({ color: 0x94a3b8, width: 6.2, alpha: 0.9 * alphaMult });
          g.moveTo(m1.x, m1.y)
            .quadraticCurveTo(c.x, c.y, m2.x, m2.y)
            .stroke({ color: 0x4d8f3f, width: 3.8, alpha: 0.95 * alphaMult });
        } else if (isHighway) {
          g.moveTo(m1.x, m1.y)
            .quadraticCurveTo(c.x, c.y, m2.x, m2.y)
            .stroke({ color: 0x94a3b8, width: 3.4, alpha: 0.9 * alphaMult });
          g.moveTo(m1.x, m1.y)
            .quadraticCurveTo(c.x, c.y, m2.x, m2.y)
            .stroke({ color: 0xf97316, width: 1.5, alpha: lineAlpha });
        } else if (isUnpaved) {
          // Trilhas sutis de pneus na estrada rural/terra
          g.moveTo(m1.x, m1.y)
            .quadraticCurveTo(c.x, c.y, m2.x, m2.y)
            .stroke({ color: 0x876742, width: 4.5, alpha: 0.34 * alphaMult });
          g.moveTo(m1.x, m1.y)
            .quadraticCurveTo(c.x, c.y, m2.x, m2.y)
            .stroke({ color: 0xc8a97e, width: 1.6, alpha: 0.42 * alphaMult });
        } else if (isAvenue) {
          g.moveTo(m1.x, m1.y)
            .quadraticCurveTo(c.x, c.y, m2.x, m2.y)
            .stroke({ color: 0xeab308, width: 2.2, alpha: lineAlpha });
        } else {
          // Linha tracejada curva suave (5 segmentos ao longo da curva Bézier!)
          for (let seg = 0; seg < 4; seg++) {
            const t0 = seg * 0.25 + 0.04;
            const t1 = seg * 0.25 + 0.19;
            const sample = (t: number) => ({
              x: (1 - t) * (1 - t) * m1.x + 2 * (1 - t) * t * c.x + t * t * m2.x,
              y: (1 - t) * (1 - t) * m1.y + 2 * (1 - t) * t * c.y + t * t * m2.y,
            });
            const p0 = sample(t0);
            const p1 = sample(t1);
            g.moveTo(p0.x, p0.y)
              .lineTo(p1.x, p1.y)
              .stroke({ color: lineColor, width: 1.35, alpha: 0.72 * alphaMult });
          }
        }
      } else if (dirs.length === 0) {
        const a = pt(x, y, 0, -0.22);
        const z = pt(x, y, 0, 0.22);
        if (isDualAvenue) {
          g.moveTo(a.x, a.y).lineTo(z.x, z.y).stroke({ color: 0x4d8f3f, width: 4.0, alpha: 0.9 * alphaMult });
        } else {
          g.moveTo(a.x, a.y)
            .lineTo(z.x, z.y)
            .stroke({ color: lineColor, width: isHighway ? 2.2 : 1.4, alpha: isUnpaved ? 0.42 * alphaMult : lineAlpha });
        }
      } else {
        const hasLocalHighwayAccess =
          isHighway &&
          [item.varNE, item.varSE, item.varSW, item.varNW].some(
            (nv) => nv && nv !== 'highway' && nv !== 'bridge'
          );
        const startOff = isIntersection || hasLocalHighwayAccess ? 0.34 : 0.0;

        const armDefs: Array<{
          dir: 'NE' | 'SE' | 'SW' | 'NW';
          conn: boolean;
          neighVar?: RoadVariant;
          u0: number;
          v0: number;
          u1: number;
          v1: number;
          perpU: number;
          perpV: number;
          cwU: number;
          cwV: number;
        }> = [
          { dir: 'SE', conn: item.connSE, neighVar: item.varSE, u0: startOff, v0: 0, u1: 0.5, v1: 0, perpU: 0, perpV: 1, cwU: 0.36, cwV: 0 },
          { dir: 'NW', conn: item.connNW, neighVar: item.varNW, u0: -startOff, v0: 0, u1: -0.5, v1: 0, perpU: 0, perpV: 1, cwU: -0.36, cwV: 0 },
          { dir: 'SW', conn: item.connSW, neighVar: item.varSW, u0: 0, v0: startOff, u1: 0, v1: 0.5, perpU: 1, perpV: 0, cwU: 0, cwV: 0.36 },
          { dir: 'NE', conn: item.connNE, neighVar: item.varNE, u0: 0, v0: -startOff, u1: 0, v1: -0.5, perpU: 1, perpV: 0, cwU: 0, cwV: -0.36 },
        ];

        for (const arm of armDefs) {
          if (!arm.conn) continue;
          const nStyle = getRoadStyle(arm.neighVar);
          const armEdgeW = getSharedEdgeWidth(variant, arm.neighVar, 'inner');

          if (isHighway) {
            const isRampToLocal = arm.neighVar && arm.neighVar !== 'highway' && arm.neighVar !== 'bridge';
            if (isRampToLocal) {
              // Alça/acesso organizado de rodovia com faixas brancas de aceleração/desaceleração
              const off = Math.min(0.24, armEdgeW * 0.72);
              const r1a = pt(x, y, arm.u0 + arm.perpU * off, arm.v0 + arm.perpV * off);
              const r1b = pt(x, y, arm.u1 + arm.perpU * off, arm.v1 + arm.perpV * off);
              const r2a = pt(x, y, arm.u0 - arm.perpU * off, arm.v0 - arm.perpV * off);
              const r2b = pt(x, y, arm.u1 - arm.perpU * off, arm.v1 - arm.perpV * off);
              g.moveTo(r1a.x, r1a.y).lineTo(r1b.x, r1b.y).stroke({ color: 0xf8fafc, width: 1.4, alpha: 0.78 * alphaMult });
              g.moveTo(r2a.x, r2a.y).lineTo(r2b.x, r2b.y).stroke({ color: 0xf8fafc, width: 1.4, alpha: 0.78 * alphaMult });
              // Linha central tracejada de acesso
              const midA = pt(x, y, arm.u0 + (arm.u1 - arm.u0) * 0.25, arm.v0 + (arm.v1 - arm.v0) * 0.25);
              const midB = pt(x, y, arm.u0 + (arm.u1 - arm.u0) * 0.8, arm.v0 + (arm.v1 - arm.v0) * 0.8);
              g.moveTo(midA.x, midA.y).lineTo(midB.x, midB.y).stroke({ color: 0xfacc15, width: 1.4, alpha: 0.85 * alphaMult });
            } else {
              // Mureta central de rodovia + bordos brancos contínuos
              const aC = pt(x, y, arm.u0, arm.v0);
              const bC = pt(x, y, arm.u1, arm.v1);
              g.moveTo(aC.x, aC.y).lineTo(bC.x, bC.y).stroke({ color: 0x94a3b8, width: 3.2, alpha: 0.9 * alphaMult });
              g.moveTo(aC.x, aC.y).lineTo(bC.x, bC.y).stroke({ color: 0xf97316, width: 1.35, alpha: lineAlpha });

              const edgeOff = Math.min(0.31, armEdgeW * 0.88);
              const ea1 = pt(x, y, arm.u0 + arm.perpU * edgeOff, arm.v0 + arm.perpV * edgeOff);
              const eb1 = pt(x, y, arm.u1 + arm.perpU * edgeOff, arm.v1 + arm.perpV * edgeOff);
              const ea2 = pt(x, y, arm.u0 - arm.perpU * edgeOff, arm.v0 - arm.perpV * edgeOff);
              const eb2 = pt(x, y, arm.u1 - arm.perpU * edgeOff, arm.v1 - arm.perpV * edgeOff);
              g.moveTo(ea1.x, ea1.y).lineTo(eb1.x, eb1.y).stroke({ color: 0xf8fafc, width: 1.15, alpha: 0.68 * alphaMult });
              g.moveTo(ea2.x, ea2.y).lineTo(eb2.x, eb2.y).stroke({ color: 0xf8fafc, width: 1.15, alpha: 0.68 * alphaMult });
            }
          } else if (isDualAvenue) {
            const drawMedianHere = !isIntersection || arm.neighVar === 'dual_avenue';
            const aC = pt(x, y, arm.u0, arm.v0);
            const bC = pt(x, y, arm.u1, arm.v1);
            if (drawMedianHere && arm.neighVar !== 'dirt' && arm.neighVar !== 'rural') {
              // Canteiro central verde com meio-fio elegante + pequenos arbustos
              g.moveTo(aC.x, aC.y).lineTo(bC.x, bC.y).stroke({ color: 0x94a3b8, width: 6.4, alpha: 0.9 * alphaMult });
              g.moveTo(aC.x, aC.y).lineTo(bC.x, bC.y).stroke({ color: 0x4d8f3f, width: 4.0, alpha: 0.95 * alphaMult });
              const midM = pt(x, y, (arm.u0 + arm.u1) * 0.5, (arm.v0 + arm.v1) * 0.5);
              g.circle(midM.x, midM.y - 1, 2.3).fill({ color: 0x2f6b28, alpha: 0.9 * alphaMult });
              g.circle(midM.x - 0.8, midM.y - 1.6, 1.4).fill({ color: 0x65a30d, alpha: 0.85 * alphaMult });
            } else {
              g.moveTo(aC.x, aC.y).lineTo(bC.x, bC.y).stroke({ color: 0xeab308, width: 1.5, alpha: lineAlpha });
            }
            // Linhas tracejadas brancas nas duas pistas laterais
            const laneDiv = Math.min(0.19, armEdgeW * 0.56);
            const fA = 0.16;
            const fB = 0.78;
            for (const sgn of [-1, 1]) {
              const la = pt(
                x,
                y,
                arm.u0 + (arm.u1 - arm.u0) * fA + arm.perpU * laneDiv * sgn,
                arm.v0 + (arm.v1 - arm.v0) * fA + arm.perpV * laneDiv * sgn
              );
              const lb = pt(
                x,
                y,
                arm.u0 + (arm.u1 - arm.u0) * fB + arm.perpU * laneDiv * sgn,
                arm.v0 + (arm.v1 - arm.v0) * fB + arm.perpV * laneDiv * sgn
              );
              g.moveTo(la.x, la.y).lineTo(lb.x, lb.y).stroke({ color: 0xe2e8f0, width: 1.0, alpha: 0.55 * alphaMult });
            }
          } else if (isAvenue) {
            // Avenida urbana com canteiro central ajardinado elegante e linha guia dourada
            const drawAveMedian = !isIntersection && arm.neighVar !== 'dirt' && arm.neighVar !== 'rural';
            const aC = pt(x, y, arm.u0, arm.v0);
            const bC = pt(x, y, arm.u1, arm.v1);
            if (drawAveMedian) {
              g.moveTo(aC.x, aC.y).lineTo(bC.x, bC.y).stroke({ color: 0x94a3b8, width: 4.8, alpha: 0.88 * alphaMult });
              g.moveTo(aC.x, aC.y).lineTo(bC.x, bC.y).stroke({ color: 0x529642, width: 2.8, alpha: 0.94 * alphaMult });
              if ((x + y) % 2 === 0) {
                const midM = pt(x, y, (arm.u0 + arm.u1) * 0.5, (arm.v0 + arm.v1) * 0.5);
                g.circle(midM.x, midM.y - 1.2, 2.2).fill({ color: 0x2f6b28, alpha: 0.92 * alphaMult });
              }
            } else {
              const off = 0.024;
              const a1 = pt(x, y, arm.u0 + arm.perpU * off, arm.v0 + arm.perpV * off);
              const b1 = pt(x, y, arm.u1 + arm.perpU * off, arm.v1 + arm.perpV * off);
              const a2 = pt(x, y, arm.u0 - arm.perpU * off, arm.v0 - arm.perpV * off);
              const b2 = pt(x, y, arm.u1 - arm.perpU * off, arm.v1 - arm.perpV * off);
              g.moveTo(a1.x, a1.y).lineTo(b1.x, b1.y).stroke({ color: 0xeab308, width: 1.2, alpha: lineAlpha });
              g.moveTo(a2.x, a2.y).lineTo(b2.x, b2.y).stroke({ color: 0xeab308, width: 1.2, alpha: lineAlpha });
            }
          } else if (isUnpaved) {
            // Trilhas sutis de pneus na terra/cascalho
            const rutOff = 0.075;
            for (const sgn of [-1, 1]) {
              const ra = pt(x, y, arm.u0 + arm.perpU * rutOff * sgn, arm.v0 + arm.perpV * rutOff * sgn);
              const rb = pt(x, y, arm.u1 + arm.perpU * rutOff * sgn, arm.v1 + arm.perpV * rutOff * sgn);
              g.moveTo(ra.x, ra.y).lineTo(rb.x, rb.y).stroke({ color: 0x876742, width: 1.6, alpha: 0.32 * alphaMult });
            }
          } else {
            const a = pt(x, y, arm.u0 + (arm.u1 - arm.u0) * 0.16, arm.v0 + (arm.v1 - arm.v0) * 0.16);
            const z = pt(x, y, arm.u0 + (arm.u1 - arm.u0) * 0.78, arm.v0 + (arm.v1 - arm.v0) * 0.78);
            g.moveTo(a.x, a.y)
              .lineTo(z.x, z.y)
              .stroke({ color: lineColor, width: 1.2, alpha: 0.68 * alphaMult });
          }

          // Faixas de pedestre nítidas nos cruzamentos urbanos pavimentados e encontros com o Calçadão
          const needsCrosswalk =
            style.hasUrbanSignals &&
            !nStyle.isUnpaved &&
            arm.neighVar !== 'highway' &&
            (isIntersection || arm.neighVar === 'boardwalk');
          if (needsCrosswalk) {
            const stripeSpan = Math.max(0.15, armEdgeW * 0.8);
            const stripeCount = armEdgeW >= 0.28 ? 5 : 4;
            for (let si = 0; si < stripeCount; si++) {
              const frac = (si / (stripeCount - 1)) * 2 - 1;
              const stripe = frac * stripeSpan;
              const sU = arm.cwU + arm.perpU * stripe;
              const sV = arm.cwV + arm.perpV * stripe;
              const dirStepU = arm.perpV * 0.056;
              const dirStepV = arm.perpU * 0.056;
              const pA = pt(x, y, sU - dirStepU, sV - dirStepV);
              const pB = pt(x, y, sU + dirStepU, sV + dirStepV);
              g.moveTo(pA.x, pA.y)
                .lineTo(pB.x, pB.y)
                .stroke({ color: 0xf8fafc, width: 2.0, alpha: 0.84 * alphaMult });
            }
          }
        }
      }

      // Guarda-corpos elevados e pilares de proteção da Ponte Rodoviária 2.5D
      if (isBridge) {
        const lift = BRIDGE_LIFT_Y;
        const horiz = (item.connSE || item.connNW) && !item.connNE && !item.connSW;
        const drawRail = (u0: number, v0: number, u1: number, v1: number) => {
          const a = ptRoad(x, y, u0, v0, lift);
          const b = ptRoad(x, y, u1, v1, lift);
          // Mureta de concreto + corrimão metálico superior
          g.moveTo(a.x, a.y - 1.5).lineTo(b.x, b.y - 1.5).stroke({ color: 0x94a3b8, width: 2.8, alpha: alphaMult });
          g.moveTo(a.x, a.y - 4.2).lineTo(b.x, b.y - 4.2).stroke({ color: 0xe2e8f0, width: 1.5, alpha: alphaMult });
          for (const f of [0.1, 0.5, 0.9]) {
            const px = a.x + (b.x - a.x) * f;
            const py = a.y + (b.y - a.y) * f;
            g.moveTo(px, py).lineTo(px, py - 4.6).stroke({ color: 0x64748b, width: 1.4, alpha: alphaMult });
          }
        };
        if (horiz) {
          drawRail(-0.5, -0.4, 0.5, -0.4);
          drawRail(-0.5, 0.4, 0.5, 0.4);
          // Linha central elevada na pista da ponte
          const ca = ptRoad(x, y, -0.42, 0, lift);
          const cb = ptRoad(x, y, 0.42, 0, lift);
          g.moveTo(ca.x, ca.y).lineTo(cb.x, cb.y).stroke({ color: 0xfacc15, width: 1.3, alpha: 0.85 * alphaMult });
        } else {
          drawRail(-0.4, -0.5, -0.4, 0.5);
          drawRail(0.4, -0.5, 0.4, 0.5);
          const ca = ptRoad(x, y, 0, -0.42, lift);
          const cb = ptRoad(x, y, 0, 0.42, lift);
          g.moveTo(ca.x, ca.y).lineTo(cb.x, cb.y).stroke({ color: 0xfacc15, width: 1.3, alpha: 0.85 * alphaMult });
        }
      }

      // Postes de iluminação natural (apenas em vias pavimentadas, nunca em terra/rural ou cruzamentos com semáforo)
      if (lamps && glow && !isIntersection && !isUnpaved) {
        if (isAvenue || isDualAvenue) {
          const off = isDualAvenue ? 0.43 : 0.39;
          const l1 = pt(x, y, -off, -off);
          const l2 = pt(x, y, off, off);
          this.drawStreetLamp(lamps, glow, l1.x, l1.y, true, isNight);
          this.drawStreetLamp(lamps, glow, l2.x, l2.y, true, isNight);
        } else if (isHighway && (x + y) % 2 === 0) {
          const l1 = pt(x, y, -0.44, -0.44);
          this.drawStreetLamp(lamps, glow, l1.x, l1.y, true, isNight);
        } else if (!isHighway && (x + y) % 2 === 0) {
          const off = variant === 'residential' ? 0.31 : 0.34;
          const l1 = pt(x, y, -off, -off);
          this.drawStreetLamp(lamps, glow, l1.x, l1.y, false, isNight);
        }
      }
    }
  }

  private renderRoadsAndLamps(
    tiles: TileData[],
    buildings: Record<string, PlacedBuilding>,
    isNight: boolean
  ): void {
    const g = this.roadGfx;
    const lamps = this.lampGfx;
    const glow = this.lightGlowGfx;
    g.clear();
    this.wetRoadGfx.clear();
    lamps.clear();
    glow.clear();
    for (const lamp of this.kitStreetlightLayer.removeChildren()) lamp.destroy();
    this.signalIntersections.clear();

    const roadCells: Array<{ x: number; y: number; variant: RoadVariant }> = [];
    const lookup = new Map<string, RoadVariant>();

    for (const b of Object.values(buildings)) {
      const def = BUILDING_MAP[b.defId];
      if (!def?.isRoad) continue;
      const variant = (def.roadVariant ?? 'street') as RoadVariant;
      roadCells.push({ x: b.x, y: b.y, variant });
      lookup.set(`${b.x},${b.y}`, variant);
    }

    if (roadCells.length === 0) return;

    this.renderRoadNetworkGeometry(
      g,
      roadCells,
      (gx, gy) => lookup.get(`${gx},${gy}`),
      tiles,
      buildings,
      {
        isNight,
        lamps,
        glow,
        registerSignals: true,
        alphaMult: 1,
      }
    );
  }

  /**
   * Iluminação noturna diferenciada:
   * - Casas: janelas quentes âmbar suaves
   * - Mansões / Alto Padrão com piscina: brilho subaquático azul-turquesa suave
   * - Grandes Torres / Arranha-céus: grade vertical proporcional à altura,
   *   iluminação arquitetônica de cobertura e luz vermelha discreta de topo nos níveis 5-6!
   */
  private renderNightWindowLights(
    buildings: Record<string, PlacedBuilding>,
    isNight: boolean
  ): void {
    const g = this.windowLightGfx;
    g.clear();
    if (!isNight) return;

    for (const b of Object.values(buildings)) {
      const def = BUILDING_MAP[b.defId];
      if (!def || def.category === 'residential' || (def.category === 'decoration' && def.id !== 'deco_iluminacao') || def.isRoad || def.id === 'park_plaza' || def.id === 'tree_cluster') continue;

      const { x: cx, y: cy } = gridToWorld(b.x, b.y);

      // Halos arquitetônicos suaves na entrada de serviços públicos, comércio, decoração iluminada e prédios Nv. 5 (uplight)
      if (def.category === 'services' || def.category === 'commercial' || def.id === 'deco_iluminacao' || b.level >= 5) {
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        const glowColor =
          b.level >= 5
            ? 0xfbbf24
            : def.category === 'services'
            ? 0x93c5fd
            : 0xfde68a;
        g.ellipse(
          geom.centerX,
          geom.centerY + 4,
          geom.spanW * 0.34,
          geom.spanH * 0.28
        ).fill({ color: glowColor, alpha: b.level >= 5 ? 0.16 : 0.13 });
      }

      // Sensores vermelhos e holofote tático do Guardião Mech Titã à noite
      if (def.id === 'mega_mech_guardiao') {
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        g.ellipse(geom.centerX, geom.centerY + 2, geom.spanW * 0.32, geom.spanH * 0.25).fill({
          color: 0xef4444,
          alpha: 0.16,
        });
        g.circle(geom.centerX - 6, geom.centerY - 56, 4.5).fill({ color: 0xef4444, alpha: 0.55 });
        continue;
      }

      // Balizamento aéreo vermelho no topo de arranha-céus, torres e megaconstruções à noite
      if (def.isTower || def.category === 'megastructures' || b.level >= 5) {
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        const topOffset = def.category === 'megastructures' ? 112 : def.isTower ? 88 : 64;
        g.circle(geom.centerX, geom.centerY - topOffset, 5.5).fill({ color: 0xef4444, alpha: 0.32 });
        g.circle(geom.centerX, geom.centerY - topOffset, 2.2).fill({ color: 0xfca5a5, alpha: 0.92 });
      }

      // Brilho suave na piscina de mansões, parques aquáticos, clubes e fontes
      if (def.hasPool) {
        const isBigPool = def.id === 'leisure_pool_club' || def.id === 'leisure_aquapark';
        g.ellipse(cx - (isBigPool ? 4 : 18), cy + (isBigPool ? 2 : 8), isBigPool ? 26 : 12, isBigPool ? 13 : 6).fill({
          color: 0x22d3ee,
          alpha: isBigPool ? 0.22 : 0.24,
        });
      }

      // Refletores acesos no Campo de Futebol à noite
      if (def.id === 'leisure_soccer') {
        g.ellipse(cx, cy, 34, 17).fill({ color: 0xfef9c3, alpha: 0.14 });
        continue;
      }

      // Balizamento luminoso no Heliponto Urbano à noite
      if (def.id === 'infra_heliport') {
        for (const [dx, dy] of [[-26, 0], [26, 0], [0, -13], [0, 13]]) {
          g.circle(cx + dx, cy + dy, 3.2).fill({ color: 0x22c55e, alpha: 0.55 });
        }
        continue;
      }

      // Holofotes monumentais no Estádio Arena à noite
      if (def.id === 'mega_stadium') {
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        g.ellipse(geom.centerX, geom.centerY - 12, geom.spanW * 0.34, geom.spanH * 0.28).fill({
          color: 0xfef9c3,
          alpha: 0.24,
        });
        for (const [ox, oy] of [[-0.26, -0.34], [0.26, -0.34], [-0.22, 0.04], [0.22, 0.04]]) {
          g.circle(geom.centerX + geom.spanW * ox, geom.centerY + geom.spanH * oy, 7.5).fill({
            color: 0xffffff,
            alpha: 0.55,
          });
        }
        continue;
      }

      // Luzes de pista, pátio e balizamento aeronáutico (Aeroporto, Hangar, Torre de Controle, Radar)
      if (
        def.id === 'mega_airport_terminal' ||
        def.id === 'infra_airport_apron' ||
        def.id === 'infra_exec_hangar' ||
        def.id === 'infra_control_tower' ||
        def.id === 'infra_radar_station'
      ) {
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        g.ellipse(geom.centerX, geom.centerY, geom.spanW * 0.32, geom.spanH * 0.26).fill({
          color: 0x38bdf8,
          alpha: 0.16,
        });
        if (def.id === 'infra_control_tower' || def.id === 'infra_radar_station') {
          g.circle(geom.centerX, geom.bottomY - geom.spanH * 1.15, 4.5).fill({
            color: 0xef4444,
            alpha: 0.85,
          });
          g.circle(geom.centerX, geom.bottomY - geom.spanH * 1.15, 11).fill({
            color: 0xef4444,
            alpha: 0.24,
          });
        } else {
          for (let i = -2; i <= 2; i++) {
            g.circle(geom.centerX + i * 28, geom.centerY + i * 14, 2.8).fill({
              color: i % 2 === 0 ? 0x38bdf8 : 0xfbbf24,
              alpha: 0.72,
            });
          }
        }
        continue;
      }

      // Iluminação dourada + piscinas turquesa no Hotel Resort de Luxo
      if (def.id === 'mega_luxury_hotel') {
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        g.ellipse(geom.centerX, geom.centerY + 8, geom.spanW * 0.28, geom.spanH * 0.2).fill({
          color: 0x22d3ee,
          alpha: 0.28,
        });
        g.ellipse(geom.centerX, geom.centerY - 26, geom.spanW * 0.34, geom.spanH * 0.26).fill({
          color: 0xfde68a,
          alpha: 0.2,
        });
        continue;
      }

      // Plataforma de Petróleo Offshore & Frota Náutica (luzes de navegação, chama do flare e reflexo na água)
      if (def.canBuildOnWater && !def.isRoad) {
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        if (def.id === 'ind_oil_platform') {
          g.ellipse(geom.centerX, geom.centerY - 24, geom.spanW * 0.3, geom.spanH * 0.26).fill({
            color: 0xfbbf24,
            alpha: 0.22,
          });
          // Flare de gás laranja vivo + heliponto verde iluminado
          g.circle(geom.centerX - geom.spanW * 0.22, geom.centerY - geom.spanH * 0.72, 9).fill({
            color: 0xf97316,
            alpha: 0.55,
          });
          g.circle(geom.centerX + geom.spanW * 0.24, geom.centerY - geom.spanH * 0.32, 8).fill({
            color: 0x22c55e,
            alpha: 0.45,
          });
        } else if (def.id === 'service_coast_guard') {
          g.circle(geom.centerX - 8, geom.centerY - 24, 6.5).fill({ color: 0x3b82f6, alpha: 0.72 });
          g.circle(geom.centerX + 8, geom.centerY - 24, 6.5).fill({ color: 0xef4444, alpha: 0.72 });
        } else {
          // Luzes de navegação bombordo (vermelho), boreste (verde) e cabine dourada refletida na água
          g.ellipse(geom.centerX, geom.centerY + 2, geom.spanW * 0.28, geom.spanH * 0.22).fill({
            color: 0xfef08a,
            alpha: 0.16,
          });
          g.circle(geom.centerX - geom.spanW * 0.18, geom.centerY - 12, 3.0).fill({ color: 0xef4444, alpha: 0.78 });
          g.circle(geom.centerX + geom.spanW * 0.18, geom.centerY - 12, 3.0).fill({ color: 0x22c55e, alpha: 0.78 });
        }
        continue;
      }

      if (def.category === 'leisure') continue;

      if (def.isTower) {
        // Iluminação diferenciada proporcional à altura da torre (Nível 1..15)
        const rows = Math.min(22, 2 + Math.floor(b.level * 1.35));
        const cols = 3;
        const stepY = b.level >= 9 ? 8.5 : 10;
        const startY = -20;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const hash = (b.x * 23 + b.y * 37 + r * 11 + c * 17 + b.level * 5) % 10;
            if (hash < 3) continue;
            const wx = cx - 15 + c * 13 + (r % 2) * 1.5;
            const wy = cy + startY - r * stepY;
            const col = hash > 7 ? 0xfef3c7 : hash > 4 ? 0xfcd34d : 0xbae6fd;
            g.rect(wx, wy, 4, 3.2).fill({ color: col, alpha: 0.46 });
          }
        }

        // Iluminação arquitetônica de cobertura e farol de topo nas grandes torres (Nív. 7..15)
        if (b.level >= 7) {
          const topY = cy + startY - rows * stepY - 8;
          g.ellipse(cx, topY + 6, 16, 7).fill({ color: 0x38bdf8, alpha: 0.14 });
          g.circle(cx, topY - (b.level >= 12 ? 14 : 6), 2.2).fill({ color: 0xef4444, alpha: 0.9 });
          g.circle(cx, topY - (b.level >= 12 ? 14 : 6), 6).fill({ color: 0xef4444, alpha: 0.18 });
        }
      } else {
        const isMidTall = def.id === 'service_hospital' || b.level >= 4;
        const rows = isMidTall ? 3 : 2;
        const cols = 2;
        const baseOffY = -18;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const hash = (b.x * 19 + b.y * 31 + r * 7 + c * 13) % 10;
            if (hash < 3) continue;
            const wx = cx - 12 + c * 16 + (r % 2) * 2;
            const wy = cy + baseOffY - r * 12;
            const col = hash > 7 ? 0xfef08a : 0xfcd34d;
            g.rect(wx, wy, 4.2, 3.6).fill({ color: col, alpha: 0.45 });
            g.circle(wx + 2, wy + 1.8, 5.5).fill({ color: 0xfbbf24, alpha: 0.06 });
          }
        }
      }
    }
  }

  /**
   * Reconhece automaticamente novas estradas respeitando a regra de encaixe por tipo
   * (Rua com Rua, Avenida com Avenida, Rodovia com Rodovia, Ponte com qualquer via)
   * e ajusta a frota de sedans, SUVs, táxis, caminhões e ônibus.
   */
  private rebuildRoadGraph(buildings: Record<string, PlacedBuilding>): void {
    this.roadAdjacency.clear();
    this.roadVariantByKey.clear();
    this.roadNodes = [];
    this.trafficSpawnNodes = [];
    this.trafficBalanceTimer = 0;

    let nonRoadCount = 0;
    let hasPolice = false;
    let hasFire = false;
    let hasHospital = false;
    let hasPublicWorks = false;
    let hasBusStop = false;
    let hasGarrison = false;

    for (const b of Object.values(buildings)) {
      const def = BUILDING_MAP[b.defId];
      if (def?.isRoad) {
        const key = `${b.x},${b.y}`;
        this.roadVariantByKey.set(key, def.roadVariant ?? 'street');
        this.roadNodes.push({ x: b.x, y: b.y });
      } else if (def) {
        nonRoadCount++;
        if (b.defId === 'military_base' || b.defId === 'military_barracks') hasGarrison = true;
        if (def.id === 'service_police' || def.id === 'service_security_center') hasPolice = true;
        if (def.id === 'service_fire') hasFire = true;
        if (def.id === 'service_hospital' || def.id === 'service_samu') hasHospital = true;
        if (def.id === 'service_public_works' || def.id === 'infra_recycling') hasPublicWorks = true;
        if (def.id === 'infra_bus_stop') hasBusStop = true;
      }
    }

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    for (const node of this.roadNodes) {
      const selfVar = this.roadVariantByKey.get(`${node.x},${node.y}`);
      const neighbors: Array<{ x: number; y: number }> = [];
      for (const [dx, dy] of dirs) {
        const nx = node.x + dx;
        const ny = node.y + dy;
        const nVar = this.roadVariantByKey.get(`${nx},${ny}`);
        if (roadsCanConnect(selfVar, nVar)) {
          neighbors.push({ x: nx, y: ny });
        }
      }
      this.roadAdjacency.set(`${node.x},${node.y}`, neighbors);
    }

    // Remove vehicles whose tile was demolished, is pedestrian-only boardwalk, or whose next edge is incompatible
    this.vehicles = this.vehicles.filter((v) => {
      if (v.kind === 'military_transport' && !hasGarrison) return false;
      if (v.kind === 'police' && !hasPolice || v.kind === 'fire' && !hasFire || v.kind === 'ambulance' && !hasHospital || v.kind === 'works' && !hasPublicWorks) return false;
      const currKey = `${v.currX},${v.currY}`;
      const currVar = this.roadVariantByKey.get(currKey);
      if (!currVar || currVar === 'boardwalk') return false;
      if (v.currX === v.nextX && v.currY === v.nextY) return false;
      const nextVar = this.roadVariantByKey.get(`${v.nextX},${v.nextY}`);
      if (!nextVar || nextVar === 'boardwalk') return false;
      if (!roadsCanConnect(currVar, nextVar)) return false;
      const prevVar = this.roadVariantByKey.get(`${v.prevX},${v.prevY}`);
      if (!prevVar || prevVar === 'boardwalk' || Math.abs(v.currX-v.prevX)+Math.abs(v.currY-v.prevY)>1) { v.prevX=v.currX; v.prevY=v.currY; }
      return true;
    });

    const vehicleNodes = this.roadNodes.filter(
      (n) => this.roadVariantByKey.get(`${n.x},${n.y}`) !== 'boardwalk'
    );
    if (vehicleNodes.length === 0) {
      this.vehicles = [];
      this.trafficGfx.clear();
      this.carLightGfx.clear();
      this.callbacks.onVehicleCountChange?.(0);
      return;
    }

    // Proporção realista e organizada: 1 carro por casa construída (0 casas = 0 carros)
    const residentialCount = Object.values(this.snapshot?.buildings ?? {}).filter(
      (b) => BUILDING_MAP[b.defId]?.category === 'residential'
    ).length;
    const targetVehicles = Math.min(120, vehicleNodes.length, residentialCount);

    const requiredServices: VehicleKind[] = [];
    if (hasPolice && !this.vehicles.some((v) => v.kind === 'police')) requiredServices.push('police');
    if (hasFire && !this.vehicles.some((v) => v.kind === 'fire')) requiredServices.push('fire');
    if (hasHospital && !this.vehicles.some((v) => v.kind === 'ambulance')) requiredServices.push('ambulance');
    if (hasPublicWorks && !this.vehicles.some((v) => v.kind === 'works')) requiredServices.push('works');

    const connectedNodes = vehicleNodes.filter(
      (n) => this.getVehicleNeighbors(n.x, n.y).length > 0
    );
    if (connectedNodes.length === 0) {
      this.vehicles = [];
      this.trafficGfx.clear();
      this.carLightGfx.clear();
      this.callbacks.onVehicleCountChange?.(0);
      return;
    }

    this.trafficSpawnNodes = connectedNodes.map(n => {const p=gridToWorld(n.x,n.y);return {...n,wx:p.x,wy:p.y};});
    const occupied = new Set(this.vehicles.map(v=>`${v.currX},${v.currY}`));
    const emptyNodes = connectedNodes.filter(n=>!occupied.has(`${n.x},${n.y}`));
    while (this.vehicles.length < targetVehicles || requiredServices.length > 0) {
      if (this.vehicles.length >= 164 || emptyNodes.length === 0) break;
      const start = emptyNodes.splice(Math.floor(Math.random() * emptyNodes.length),1)[0];
      const neighbors = this.getVehicleNeighbors(start.x, start.y);
      if (neighbors.length === 0) break;
      const next = neighbors[Math.floor(Math.random() * neighbors.length)];

      const startVar = this.roadVariantByKey.get(`${start.x},${start.y}`);
      const forcedService = requiredServices.shift();
      const roll = Math.random();
      let kind: VehicleKind;
      if (forcedService) {
        kind = forcedService;
      } else if (startVar === 'highway') {
        kind = roll < 0.4 ? 'sedan' : roll < 0.62 ? 'suv' : roll < 0.85 ? 'truck' : 'bus';
      } else {
        const busCut = hasBusStop ? 0.80 : 0.90;
        kind =
          roll < 0.40
            ? 'sedan'
            : roll < 0.60
            ? 'suv'
            : roll < 0.72
            ? 'taxi'
            : roll < busCut
            ? 'truck'
            : 'bus';
      }

      const color =
        kind === 'police'
          ? 0x1e3a8a
          : kind === 'fire'
          ? 0xdc2626
          : kind === 'ambulance'
          ? 0xf8fafc
          : kind === 'works'
          ? 0xf59e0b
          : kind === 'sedan'
          ? SEDAN_COLORS[Math.floor(Math.random() * SEDAN_COLORS.length)]
          : kind === 'suv'
          ? SUV_COLORS[Math.floor(Math.random() * SUV_COLORS.length)]
          : kind === 'taxi'
          ? 0xfacc15
          : kind === 'truck'
          ? TRUCK_CAB_COLORS[Math.floor(Math.random() * TRUCK_CAB_COLORS.length)]
          : BUS_COLORS[Math.floor(Math.random() * BUS_COLORS.length)];

      const baseSpeed =
        kind === 'police' || kind === 'ambulance'
          ? 0.56 + Math.random() * 0.14
          : kind === 'fire'
          ? 0.48 + Math.random() * 0.12
          : kind === 'sedan' || kind === 'taxi'
          ? 0.44 + Math.random() * 0.18
          : kind === 'suv'
          ? 0.42 + Math.random() * 0.16
          : kind === 'truck' || kind === 'works'
          ? 0.34 + Math.random() * 0.12
          : 0.36 + Math.random() * 0.12;

      const p = gridToWorld(start.x, start.y);
      this.vehicles.push({
        id: this.vehicleIdSeq++,
        kind,
        prevX: start.x,
        prevY: start.y,
        currX: start.x,
        currY: start.y,
        nextX: next.x,
        nextY: next.y,
        progress: Math.random(),
        baseSpeed,
        currentSpeed: baseSpeed * 0.6,
        color,
        accentColor:
          kind === 'police'
            ? 0xf8fafc
            : kind === 'fire'
            ? 0xfef08a
            : kind === 'ambulance'
            ? 0xef4444
            : kind === 'works'
            ? 0xf8fafc
            : kind === 'bus'
            ? 0xf8fafc
            : 0x1e293b,
        wx: p.x,
        wy: p.y,
        ux: 1,
        uy: 0,
      });
    }

    // Regra de escopo: veículos utilizam exclusivamente caminhos conectados
    this.vehicles = this.vehicles.filter((v) => {
      const nb = this.roadAdjacency.get(`${v.currX},${v.currY}`);
      return Boolean(nb && nb.length > 0 && !(v.currX === v.nextX && v.currY === v.nextY));
    });

    // Serviços e caminhões de coleta não podem ser descartados pelo limite de carros comuns.
    let ambientCount = this.vehicles.filter(v=>this.isAmbientTraffic(v)).length;
    this.vehicles = this.vehicles.filter(v=>{if(this.isAmbientTraffic(v)&&ambientCount>targetVehicles){ambientCount--;return false;}return true;});
    if (hasGarrison && !this.vehicles.some(v => v.kind === 'military_transport')) {
      const transport = this.vehicles.find(v => ['truck', 'sedan', 'suv', 'bus', 'taxi'].includes(v.kind));
      if (transport) {
        transport.kind = 'military_transport';
        transport.baseSpeed = 0.36;
      }
    }

    // Caminhões reais de coleta de lixo (1 por central de coleta/ecoponto/aterro conectada, máx. 6)
    const wasteHubs: Array<{ rx: number; ry: number }> = [];
    for (const b of Object.values(buildings)) {
      if (!['infra_recycling', 'infra_ecoponto', 'infra_landfill', 'infra_waste_company'].includes(b.defId)) {
        continue;
      }
      const def = BUILDING_MAP[b.defId];
      const { w, h } = getBuildingFootprint(def);
      let foundRoad: { rx: number; ry: number } | null = null;
      for (let dy = -1; dy <= h && !foundRoad; dy++) {
        for (let dx = -1; dx <= w && !foundRoad; dx++) {
          const rx = b.x + dx;
          const ry = b.y + dy;
          if ((this.roadAdjacency.get(`${rx},${ry}`)?.length ?? 0) > 0) {
            foundRoad = { rx, ry };
          }
        }
      }
      if (foundRoad) wasteHubs.push(foundRoad);
    }

    const desiredGarbageTrucks = Math.min(6, wasteHubs.length);
    const existingGarbage = this.vehicles.filter((v) => v.kind === 'garbage');
    if (existingGarbage.length > desiredGarbageTrucks) {
      let removeCount = existingGarbage.length - desiredGarbageTrucks;
      this.vehicles = this.vehicles.filter((v) => {
        if (v.kind === 'garbage' && removeCount > 0) {
          removeCount--;
          return false;
        }
        return true;
      });
    }
    for (let gi = existingGarbage.length; gi < desiredGarbageTrucks; gi++) {
      const hub = wasteHubs[gi % wasteHubs.length];
      const nbs = this.getVehicleNeighbors(hub.rx,hub.ry);
      if (nbs.length === 0) continue;
      const nxt = nbs[0];
      const p = gridToWorld(hub.rx, hub.ry);
      this.vehicles.push({
        id: this.vehicleIdSeq++,
        kind: 'garbage',
        prevX: hub.rx,
        prevY: hub.ry,
        currX: hub.rx,
        currY: hub.ry,
        nextX: nxt.x,
        nextY: nxt.y,
        progress: 0.1,
        baseSpeed: 0.34,
        currentSpeed: 0.25,
        color: 0x16a34a,
        accentColor: 0xf8fafc,
        wx: p.x,
        wy: p.y,
        ux: 1,
        uy: 0,
        garbageLoad: 0,
        garbageMax: 40,
        homeX: hub.rx,
        homeY: hub.ry,
        returning: false,
      });
    }

    this.callbacks.onVehicleCountChange?.(this.vehicles.length);
  }

  /**
   * Estado da sinaleira para um cruzamento no instante atual:
   * - axisX = tráfego entrando/saindo pelo eixo SE-NW (dx !== 0)
   * - axisY = tráfego entrando/saindo pelo eixo NE-SW (dy !== 0)
   */
  private getSignalState(sig: SignalIntersection): {
    axisX: 'green' | 'yellow' | 'red';
    axisY: 'green' | 'yellow' | 'red';
  } {
    const cycle = 12;
    const t = (this.elapsedTime + sig.phaseOffset) % cycle;
    if (t < 4.8) return { axisX: 'green', axisY: 'red' };
    if (t < 6.0) return { axisX: 'yellow', axisY: 'red' };
    if (t < 10.8) return { axisX: 'red', axisY: 'green' };
    return { axisX: 'red', axisY: 'yellow' };
  }

  /**
   * Desenha sinaleiras (semáforos isométricos em poste L) nos cruzamentos de Ruas e Avenidas.
   */
  private renderTrafficSignals(): void {
    const g = this.signalGfx;
    g.clear();
    if (!this.snapshot || this.signalIntersections.size === 0) return;

    const isNight = this.snapshot.isNightMode;
    const glow = this.carLightGfx;

    const drawPoleSignal = (
      px: number,
      py: number,
      armDx: number,
      armDy: number,
      state: 'green' | 'yellow' | 'red'
    ) => {
      const poleH = 22;
      g.ellipse(px + 1.5, py + 1, 3, 1.5).fill({ color: 0x0f172a, alpha: 0.3 });
      g.moveTo(px, py)
        .lineTo(px, py - poleH)
        .stroke({ color: 0x334155, width: 2.2 });
      const headX = px + armDx;
      const headY = py - poleH + armDy;
      g.moveTo(px, py - poleH)
        .lineTo(headX, headY)
        .stroke({ color: 0x475569, width: 1.9 });

      g.roundRect(headX - 3, headY - 1, 6, 13, 1.5)
        .fill({ color: 0x0f172a })
        .stroke({ color: 0x475569, width: 0.8 });

      const redCol = state === 'red' ? 0xef4444 : 0x3f1d1d;
      const yelCol = state === 'yellow' ? 0xfacc15 : 0x423815;
      const grnCol = state === 'green' ? 0x22c55e : 0x143822;

      g.circle(headX, headY + 2, 1.5).fill({ color: redCol });
      g.circle(headX, headY + 5.5, 1.5).fill({ color: yelCol });
      g.circle(headX, headY + 9, 1.5).fill({ color: grnCol });

      const activeY = state === 'red' ? headY + 2 : state === 'yellow' ? headY + 5.5 : headY + 9;
      const activeCol = state === 'red' ? 0xef4444 : state === 'yellow' ? 0xfacc15 : 0x22c55e;
      g.circle(headX, activeY, 3.6).fill({ color: activeCol, alpha: isNight ? 0.38 : 0.24 });
      if (isNight) {
        glow.circle(headX, activeY, 8).fill({ color: activeCol, alpha: 0.16 });
      }
    };

    for (const sig of this.signalIntersections.values()) {
      const state = this.getSignalState(sig);
      const c1 = gridToWorld(sig.x - 0.39, sig.y + 0.39);
      const c2 = gridToWorld(sig.x + 0.39, sig.y - 0.39);
      drawPoleSignal(c1.x, c1.y, 7, -2, state.axisX);
      drawPoleSignal(c2.x, c2.y, -7, 2, state.axisY);
    }
  }

  /**
   * Loop contínuo:
   * - Vento suave nas copas das árvores
   * - Tráfego 3D com parada real nas sinaleiras, curvas Bézier e anti-colisão
   * - Sinaleiras animadas nos cruzamentos
   * - Barras de progresso de evolução (0%–100%)
   */
  private onTick = (ticker: Ticker): void => {
    if (this.destroyed || !this.initialized || !this.snapshot) return;

    const dtSec = Math.min(0.05, ticker.deltaMS / 1000);
    // Qualidade adaptativa estável (ajusta resolução suavemente em celulares se FPS cair persistentemente)
    if (this.graphicsSettings.adaptiveQuality) {
      this.adaptiveFpsAccum += ticker.FPS;
      this.adaptiveFpsFrames += 1;
      const nowMs = performance.now();
      if (this.adaptiveLastCheckMs === 0) {
        this.adaptiveLastCheckMs = nowMs;
      } else if (nowMs - this.adaptiveLastCheckMs >= 3500 && this.adaptiveFpsFrames >= 20) {
        const avgFps = this.adaptiveFpsAccum / this.adaptiveFpsFrames;
        const target = this.graphicsSettings.maxFps;
        this.adaptiveFpsAccum = 0;
        this.adaptiveFpsFrames = 0;
        this.adaptiveLastCheckMs = nowMs;
        if (avgFps < target * 0.74 && this.adaptiveResFactor > 0.78) {
          this.adaptiveResFactor = Math.max(0.78, Number((this.adaptiveResFactor - 0.1).toFixed(2)));
          this.applyRendererResolution();
        } else if (avgFps > target * 0.93 && this.adaptiveResFactor < 1.0) {
          this.adaptiveResFactor = Math.min(1.0, Number((this.adaptiveResFactor + 0.06).toFixed(2)));
          this.applyRendererResolution();
        }
      }
    }
    this.updateCamera(dtSec);
    this.positionPlacementHint();

    if (this.snapshot.speed > 0) {
      const tickScale =
        this.snapshot.speed === 1
          ? 1
          : this.snapshot.speed === 2
          ? 1.4
          : this.snapshot.speed === 4
          ? 1.85
          : 2.3;
      this.elapsedTime += dtSec * tickScale;
      this.railwayTime += dtSec;
    }

    // Instancia e anima apenas os grupos de árvores próximos da câmera.
    const viewBounds = this.getVisibleWorldBounds(130);
    this.updateWastePileVisibility(viewBounds);
    this.updateNaturalTreeVisibility(this.getVisibleWorldBounds(180));
    this.updateNaturalDetailVisibility(this.getVisibleWorldBounds(100));
    this.updateBuildingVisibility(this.getVisibleWorldBounds(340));
    const animateTrees = this.graphicsSettings.quality !== 'low' && this.zoom >= 0.27;
    for (const tree of this.treeInstances.values()) {
      const tx = tree.container.x;
      const ty = tree.container.y;
      const inView =
        tx >= viewBounds.minX &&
        tx <= viewBounds.maxX &&
        ty >= viewBounds.minY &&
        ty <= viewBounds.maxY;
      tree.container.visible = inView;
      if (inView) {
        tree.canopy.skew.x = animateTrees
          ? Math.sin(this.elapsedTime * 1.35 + tree.phase) * tree.swayAmp
          : 0;
      }
    }

    // Animação viva dos animais de fazenda + animação esqueletal real (fold_arms.001) do Guardião Mech Titã
    if (this.snapshot.speed > 0) {
      for (const [uid, entry] of this.objectSprites.entries()) {
        if (!entry.container.visible) continue;

        if (entry.defId === 'mega_mech_guardiao') {
          // Fica firme no lote (sem deslizar/girar) executando apenas a animação original de cruzar os braços
          entry.container.x = entry.baseX;
          entry.container.y = entry.baseY;
          if (entry.spriteRef) {
            const frameIdx = Math.floor(this.elapsedTime * 1.6) % MECH_FOLD_FRAME_TEXTURES.length;
            const frameTex = this.textures[MECH_FOLD_FRAME_TEXTURES[frameIdx]];
            if (frameTex && entry.spriteRef.texture !== frameTex) {
              entry.spriteRef.texture = frameTex;
            }
            entry.spriteRef.y = 0;
            entry.spriteRef.rotation = 0;
          }
          continue;
        }

        if (entry.defId === 'deco_balao_parque') {
          if (entry.spriteRef) {
            entry.spriteRef.y = -28 + Math.sin(this.elapsedTime * 1.15) * 8;
            entry.spriteRef.rotation = Math.sin(this.elapsedTime * 0.7) * 0.05;
          }
          continue;
        }

        if (entry.defId === 'deco_moinho_vento') {
          if (entry.spriteRef) {
            entry.spriteRef.rotation = Math.sin(this.elapsedTime * 1.8) * 0.04;
          }
          continue;
        }

        if (
          entry.defId !== 'deco_kit_cow' &&
          entry.defId !== 'deco_kit_horse' &&
          entry.defId !== 'deco_kit_sheep'
        ) {
          continue;
        }
        let hash = 0;
        for (let i = 0; i < uid.length; i++) hash = (hash * 31 + uid.charCodeAt(i)) | 0;
        const phase = (Math.abs(hash) % 628) / 100;
        const isHorse = entry.defId === 'deco_kit_horse';
        const isSheep = entry.defId === 'deco_kit_sheep';
        const freq = isHorse ? 0.68 : isSheep ? 0.54 : 0.38;
        const rx = isHorse ? 18 : isSheep ? 14 : 12;
        const ry = rx * 0.5;
        const t = this.elapsedTime * freq + phase;
        // Alterna caminhada suave com pequenas pausas para pastar
        const grazeCycle = Math.sin(t * 0.55);
        const moveAmp = grazeCycle > -0.25 ? 1 : 0.25;
        const ox = Math.sin(t) * rx * moveAmp;
        const oy = Math.sin(t * 1.7 + 0.8) * ry * moveAmp;
        const vx = Math.cos(t);
        entry.container.x = entry.baseX + ox;
        entry.container.y = entry.baseY + oy;
        if (entry.spriteRef) {
          const absX = Math.abs(entry.baseScaleX || entry.spriteRef.scale.x);
          entry.spriteRef.scale.x = vx >= 0 ? absX : -absX;
          entry.spriteRef.y = moveAmp > 0.5 ? -Math.abs(Math.sin(t * 6.5)) * 1.6 : 0;
        }
      }
    }

    this.updateTraffic(dtSec);
    this.renderTrains();
    this.renderTrafficSignals();
    this.renderUpgradeBars();
    this.updateLivingAtmosphere(dtSec);
    this.updateBuildEffects(dtSec);

    this.spatialAudioTimer += dtSec;
    if (this.spatialAudioTimer >= 0.25) {
      this.spatialAudioTimer = 0;
      this.pushSpatialAudioSample();
    }
  };

  private pushSpatialAudioSample(): void {
    if (!this.snapshot) return;
    const mapN = this.snapshot.mapSize ?? MAP_SIZE;
    const w = this.app.screen.width || 1280;
    const h = this.app.screen.height || 720;
    const camWorldX = (w / 2 - this.worldContainer.x) / this.zoom;
    const camWorldY = (h / 2 - this.worldContainer.y) / this.zoom;
    const camGrid = worldToGrid(camWorldX, camWorldY);
    const cgx = Math.max(0, Math.min(mapN - 1, Math.round(camGrid.x)));
    const cgy = Math.max(0, Math.min(mapN - 1, Math.round(camGrid.y)));

    let waterWeight = 0;
    let treeWeight = 0;
    const scanR = 7;
    for (let dy = -scanR; dy <= scanR; dy++) {
      for (let dx = -scanR; dx <= scanR; dx++) {
        const tx = cgx + dx;
        const ty = cgy + dy;
        if (tx < 0 || ty < 0 || tx >= mapN || ty >= mapN) continue;
        const dist = Math.hypot(dx, dy);
        if (dist > scanR) continue;
        const falloff = 1 - dist / (scanR + 0.5);
        const tile = this.snapshot.tiles[getTileIndex(tx, ty, mapN)];
        if (!tile) continue;
        if (tile.terrain === 'water') waterWeight += falloff;
        if (tile.hasNaturalTree) treeWeight += falloff;
      }
    }

    let fountainWeight = 0;
    let constructionWeight = 0;
    let hasHospitalNear = false;
    let hasFireNear = false;
    let hasPoliceNear = false;

    for (const b of Object.values(this.snapshot.buildings)) {
      const dist = Math.hypot(b.x - cgx, b.y - cgy);
      if (dist > 10) continue;
      const falloff = 1 - dist / 10.5;
      const def = BUILDING_MAP[b.defId];
      if (!def) continue;
      if (def.category === 'leisure') treeWeight += falloff * 1.4;
      if (
        def.id === 'leisure_fountain' ||
        def.id === 'leisure_aquapark' ||
        def.id === 'deco_chafariz' ||
        def.hasPool
      ) {
        fountainWeight += falloff * 1.4;
      }
      if (b.upgradeDurationMs && (b.workElapsedMs != null || b.upgradeStartedAt != null)) {
        constructionWeight += falloff * 1.5;
      }
      if (def.id === 'service_hospital' || def.id === 'service_samu') hasHospitalNear = true;
      if (def.id === 'service_fire' || def.id === 'service_civil_defense') hasFireNear = true;
      if (def.id === 'service_police' || def.id === 'service_security_center') hasPoliceNear = true;
    }

    let nearVehicles = 0;
    for (const v of this.vehicles) {
      const dist = Math.hypot(v.currX - cgx, v.currY - cgy);
      if (dist <= 9) {
        nearVehicles += 1 - dist / 9.5;
      }
    }

    ambientAudio.updateSpatialMetrics({
      waterProximity: Math.min(1, waterWeight / 14),
      fountainProximity: Math.min(1, fountainWeight / 2.2),
      forestProximity: Math.min(1, treeWeight / 14),
      trafficDensity: Math.min(1, nearVehicles / 5.5),
      constructionProximity: Math.min(1, constructionWeight / 2.2),
      hasHospitalNear,
      hasFireNear,
      hasPoliceNear,
      isNight: Boolean(this.snapshot.isNightMode),
      isRaining: this.snapshot.weather === 'rain',
      speed: this.snapshot.speed,
      zoom: this.zoom,
    });
  }

  private rebuildWaterWaypoints(tiles: TileData[]): void {
    // Trace connected water cells so a bend or an island cannot send boats over land.
    const water = new Map(tiles.filter(t => t.terrain === 'water' && (!t.buildingUid || this.snapshot?.buildings[t.buildingUid]?.defId === 'road_bridge')).map(t => [t.x + ',' + t.y, t]));
    const unseen = new Set(water.keys());
    function traverse(start: string) {
      const queue = [start];
      const parent = new Map<string, string | null>([[start, null]]);
      for (let i = 0; i < queue.length; i++) {
        const key = queue[i];
        const { x, y } = water.get(key)!;
        for (const next of [(x+1)+','+y, x+','+(y+1), (x-1)+','+y, x+','+(y-1)]) {
          if (water.has(next) && !parent.has(next)) {
            parent.set(next, key);
            queue.push(next);
          }
        }
      }
      return { parent, last: queue[queue.length - 1] };
    }
    let longest: string[] = [];
    for (const key of unseen) {
      const component = traverse(key);
      for (const member of component.parent.keys()) unseen.delete(member);
      if (component.parent.size <= longest.length) continue;
      const route = traverse(component.last);
      const path: string[] = [];
      for (let cell: string | null = route.last; cell !== null; cell = route.parent.get(cell)!) path.push(cell);
      if (path.length > longest.length) longest = path;
    }
    const pts = longest.map(key => {
      const tile = water.get(key)!;
      return gridToWorld(tile.x, tile.y);
    });
    this.waterWaypoints = pts;
    if (pts.length >= 6) {
      const targetCount = (this.snapshot?.mapSize ?? MAP_SIZE) >= 72 && pts.length >= 36 ? 6 : 3;
      if (this.riverBoats.length !== targetCount) {
        const templates: Array<{ kind: 'yacht' | 'ferry' | 'speedboat'; color: number; speed: number }> = [
          { kind: 'yacht', color: 0xf8fafc, speed: 0.42 },
          { kind: 'ferry', color: 0xfef3c7, speed: 0.34 },
          { kind: 'speedboat', color: 0x38bdf8, speed: 0.56 },
          { kind: 'yacht', color: 0xe0f2fe, speed: 0.38 },
          { kind: 'speedboat', color: 0xfbbf24, speed: 0.62 },
          { kind: 'ferry', color: 0xfde68a, speed: 0.31 },
        ];
        this.riverBoats = Array.from({ length: targetCount }, (_, i) => {
          const tpl = templates[i % templates.length];
          const frac = (i + 0.5) / targetCount;
          const idx = Math.max(0, Math.min(pts.length - 2, Math.floor(frac * (pts.length - 1))));
          const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
          return {
            idx,
            t: (i * 0.27) % 0.9,
            dir,
            speed: tpl.speed,
            kind: tpl.kind,
            color: tpl.color,
            ux: dir > 0 ? 0.89 : -0.89,
            uy: dir > 0 ? 0.45 : -0.45,
          };
        });
      }
    } else if (pts.length < 6) {
      this.riverBoats = [];
    }
  }

  private renderBeachGuests(
    graphics: Graphics,
    bounds: { minX: number; maxX: number; minY: number; maxY: number },
    isNight: boolean,
    quality: string,
  ): void {
    if (!this.snapshot || isNight || this.snapshot.weather === 'rain' || quality === 'low' || this.zoom < 0.42) return;
    const population = this.snapshot.population;
    if (population <= 0) return;
    const count = Math.min((quality === 'high' || quality === 'ultra') ? 64 : 32, Math.max(1, Math.ceil(population / 25)));
    const colors = [0xf87171, 0x0ea5e9, 0xfbbf24, 0x8b5cf6];
    const skins = [0xf6bc86, 0xc88962, 0x855334];
    for (let i = 0; i < Math.min(count, this.beachGuests.length); i++) {
      const guest = this.beachGuests[i];
      if (guest.sandX < bounds.minX || guest.sandX > bounds.maxX || guest.sandY < bounds.minY || guest.sandY > bounds.maxY) continue;
      const color = colors[guest.seed % colors.length];
      const skin = skins[(guest.seed >>> 7) % skins.length];
      const phase = this.elapsedTime * 0.65 + guest.seed % 37;
      const x = guest.sandX + Math.sin(phase) * 8;
      const y = guest.sandY + Math.cos(phase) * 3.5;
      // Toalha, guarda-sol e visitante na faixa de areia.
      if (guest.seed % 3 === 0) {
        const ux = guest.sandX - 10;
        const uy = guest.sandY + 7;
        graphics.ellipse(ux, uy, 8, 3).fill({ color: 0x4d3927, alpha: 0.23 });
        graphics.poly([ux - 8, uy, ux, uy - 4, ux + 8, uy, ux, uy + 4]).fill({ color, alpha: 0.75 });
        graphics.moveTo(ux, uy).lineTo(ux, uy - 14).stroke({ color: 0xf5f5e9, width: 1.2 });
        graphics.ellipse(ux, uy - 14, 10, 5).fill({ color });
        graphics.moveTo(ux - 10, uy - 14).lineTo(ux + 10, uy - 14).stroke({ color: 0xffffe4, width: 1.5 });
        graphics.circle(ux, uy - 16, 1.4).fill({ color: 0xffffe4 });
      }
      graphics.ellipse(x + 1.6, y + 1.2, 4, 2).fill({ color: 0x443832, alpha: 0.23 });
      const stride = Math.sin(phase * 6) * 2;
      graphics.moveTo(x, y - 4).lineTo(x - 2 + stride, y).moveTo(x, y - 4).lineTo(x + 2 - stride, y)
        .stroke({ color: skin, width: 1.7 });
      graphics.roundRect(x - 2.6, y - 9, 5.2, 6, 1.5).fill({ color });
      graphics.circle(x, y - 11, 2.5).fill({ color: skin });
      // Banhista na água rasa, entre a faixa costeira e o centro do lote aquático.
      const drift = 0.69 + Math.sin(phase * 0.7) * 0.10;
      const sx = guest.sandX + (guest.swimX - guest.sandX) * drift;
      const sy = guest.sandY + (guest.swimY - guest.sandY) * drift;
      graphics.ellipse(sx, sy + 2, 6.5, 3).stroke({ color: 0xe7fffb, width: 0.9, alpha: 0.53 });
      graphics.ellipse(sx, sy + 1, 3.8, 2.2).fill({ color, alpha: 0.9 });
      graphics.circle(sx, sy - 2.5, 2.5).fill({ color: skin });
      graphics.moveTo(sx - 2, sy).lineTo(sx - 5, sy + Math.sin(phase * 4) * 2)
        .moveTo(sx + 2, sy).lineTo(sx + 5, sy - Math.sin(phase * 4) * 2).stroke({ color: skin, width: 1.3 });
    }
  }

  private updateLivingAtmosphere(dtSec: number): void {
    if (!this.snapshot) return;
    const speedFactor = this.snapshot.speed === 0 ? 0.25 : 1;
    const isNight = Boolean(this.snapshot.isNightMode);
    const quality = this.graphicsSettings.quality;
    const wg = this.waterFxGfx;
    const ag = this.atmosphereGfx;
    wg.clear();
    ag.clear();

    // 0. Espuma suave na orla das praias/rios + correnteza + reflexos de sol (com viewport culling p/ PC e celular!)
    const waterBounds = this.getVisibleWorldBounds(150);
    if (this.waterShoreSegments.length > 0 && quality !== 'low') {
      const shoreStep = (quality === 'high' || quality === 'ultra') ? 1 : 2;
      for (let i = 0; i < this.waterShoreSegments.length; i += shoreStep) {
        const seg = this.waterShoreSegments[i];
        if (
          seg.x1 < waterBounds.minX ||
          seg.x1 > waterBounds.maxX ||
          seg.y1 < waterBounds.minY ||
          seg.y1 > waterBounds.maxY
        ) {
          continue;
        }
        const wave = Math.sin(this.elapsedTime * 1.85 + seg.phase);
        const shift = (wave * 0.5 + 0.5) * (seg.isBeach ? 4.2 : 2.3);
        const alpha = (seg.isBeach ? 0.26 : 0.14) + (wave * 0.5 + 0.5) * (seg.isBeach ? 0.26 : 0.14);
        const mx = (seg.x1 + seg.x2) * 0.5 + seg.nx * (shift + 1.2);
        const my = (seg.y1 + seg.y2) * 0.5 + seg.ny * (shift + 1.2);
        wg.moveTo(seg.x1 + seg.nx * shift, seg.y1 + seg.ny * shift)
          .quadraticCurveTo(mx, my, seg.x2 + seg.nx * shift, seg.y2 + seg.ny * shift)
          .stroke({
            color: isNight ? 0xbae6fd : 0xf8fafc,
            width: seg.isBeach ? 2.2 : 1.35,
            alpha: isNight ? alpha * 0.55 : alpha,
          });
        // Segunda linha de onda suave recuando nas praias para rebentação costeira realista
        if (seg.isBeach && (quality === 'high' || quality === 'ultra')) {
          const wave2 = Math.sin(this.elapsedTime * 1.45 + seg.phase + 2.1);
          const shift2 = 4.6 + (wave2 * 0.5 + 0.5) * 4.4;
          const alpha2 = (0.12 + (wave2 * 0.5 + 0.5) * 0.16) * (isNight ? 0.5 : 1);
          const mx2 = (seg.x1 + seg.x2) * 0.5 + seg.nx * (shift2 + 1.8);
          const my2 = (seg.y1 + seg.y2) * 0.5 + seg.ny * (shift2 + 1.8);
          wg.moveTo(seg.x1 + seg.nx * shift2, seg.y1 + seg.ny * shift2)
            .quadraticCurveTo(mx2, my2, seg.x2 + seg.nx * shift2, seg.y2 + seg.ny * shift2)
            .stroke({
              color: 0xe0f2fe,
              width: 1.4,
              alpha: alpha2,
            });
        }
      }
    }

    if (this.waterSparklePts.length > 0) {
      const todMin = this.snapshot.timeOfDayMinutes ?? 720;
      const isGoldenHour = !isNight && ((todMin >= 330 && todMin <= 430) || (todMin >= 1005 && todMin <= 1125));
      const sparkleColor = isNight ? 0x7dd3fc : isGoldenHour ? 0xfde68a : 0xe0f2fe;
      const sparkleStep = (quality === 'high' || quality === 'ultra') ? 1 : quality === 'medium' ? 2 : 4;
      for (let i = 0; i < this.waterSparklePts.length; i += sparkleStep) {
        const sp = this.waterSparklePts[i];
        if (
          sp.x < waterBounds.minX ||
          sp.x > waterBounds.maxX ||
          sp.y < waterBounds.minY ||
          sp.y > waterBounds.maxY
        ) {
          continue;
        }
        const p = this.elapsedTime * 1.45 + sp.phase;
        const glow = Math.sin(p) * 0.5 + 0.5;
        if (glow < 0.28) continue;
        const drift = Math.cos(p * 0.7) * 4.5;
        const halfLen = (isGoldenHour ? 16 : 13) + glow * 18;
        const waveY = sp.y + Math.sin(p * 0.6) * 6;
        wg.moveTo(sp.x - halfLen + drift, waveY)
          .quadraticCurveTo(sp.x + drift, waveY - 4 - glow * 4, sp.x + halfLen + drift, waveY - 2)
          .stroke({
            color: sparkleColor,
            width: isGoldenHour ? 2.4 : 2.0,
            alpha: (glow - 0.18) * (isNight ? 0.27 : isGoldenHour ? 0.68 : 0.54),
          });
      }
    }

    // Sombras suaves de nuvens deslizando lentamente pela ilha durante o dia (profundidade 3D)
    if (!isNight && quality !== 'low') {
      const spanW = Math.max(1200, waterBounds.maxX - waterBounds.minX + 600);
      const spanH = Math.max(800, waterBounds.maxY - waterBounds.minY + 400);
      const cloudAlpha = this.snapshot.weather === 'rain' ? 0.08 : this.snapshot.weather === 'partly_cloudy' ? 0.065 : 0.04;
      for (let c = 0; c < 4; c++) {
        const seed = c * 317.3;
        const cx =
          waterBounds.minX -
          250 +
          (((this.elapsedTime * (12 + c * 2.5) + seed * 3.1) % spanW) + spanW) % spanW;
        const cy =
          waterBounds.minY -
          120 +
          (((c * 240 + Math.sin(this.elapsedTime * 0.06 + c) * 45) % spanH) + spanH) % spanH;
        const rx = 140 + (c % 2) * 55;
        const ry = rx * 0.48;
        ag.ellipse(cx, cy, rx, ry).fill({ color: 0x0f172a, alpha: cloudAlpha });
        ag.ellipse(cx + rx * 0.35, cy + ry * 0.15, rx * 0.68, ry * 0.65).fill({
          color: 0x0f172a,
          alpha: cloudAlpha * 0.75,
        });
      }
    }

    // Ondulações largas de mar aberto variam de fase e se deslocam sem sair da água.
    if (this.snapshot.mapPresetId === 'tropical_island' && this.zoom >= 0.12) {
      const size = this.snapshot.mapSize ?? MAP_SIZE;
      const corners = [worldToGrid(waterBounds.minX,waterBounds.minY),worldToGrid(waterBounds.maxX,waterBounds.minY),worldToGrid(waterBounds.minX,waterBounds.maxY),worldToGrid(waterBounds.maxX,waterBounds.maxY)];
      const spacing = quality === 'low' ? 5 : 3;
      const minX = Math.max(0,Math.floor(Math.min(...corners.map(p=>p.x))/spacing)*spacing);
      const maxX = Math.min(size-1,Math.ceil(Math.max(...corners.map(p=>p.x))));
      const minY = Math.max(0,Math.floor(Math.min(...corners.map(p=>p.y))/spacing)*spacing);
      const maxY = Math.min(size-1,Math.ceil(Math.max(...corners.map(p=>p.y))));
      for(let y=minY;y<=maxY;y+=spacing)for(let x=minX;x<=maxX;x+=spacing){
        const tile=this.snapshot.tiles[getTileIndex(x,y,size)];
        if(tile?.terrain!=='water'||tile.buildingUid)continue;
        const p=gridToWorld(x,y);
        const phase=this.elapsedTime*.85+x*.57+y*.84;
        const glow=.5+.5*Math.sin(phase);
        const shift=Math.cos(phase)*12;
        const half=23+glow*12;
        const wy=p.y+shift*.38;
        wg.moveTo(p.x-half+shift,wy).quadraticCurveTo(p.x+shift,wy-5,p.x+half+shift,wy).stroke({color:0xb7eff5,width:2.2,alpha:(.08+.23*glow)*(isNight?.55:1)});
      }
    }
    this.renderBeachGuests(wg, waterBounds, isNight, quality);

    // 0.5. Barcos navegando no mar + rastro de espuma em V + giroflex na Guarda Costeira + balanço suave
    const isPaused = (this.snapshot.speed ?? 1) === 0;
    const smokeEmitters = new Set([
      'ind_moderna',
      'factory_main',
      'ind_complexo_pesado',
      'ind_silo',
      'infra_power',
      'infra_recycling',
      'infra_landfill',
      'ind_oil_platform',
    ]);
    const coasterIds = new Set(['leisure_roller_coaster']);
    const ferrisIds = new Set(['leisure_ferris_wheel', 'leisure_ferris_neon']);
    // Trajeto calibrado pixel a pixel sobre o trilho vermelho real de leisure_roller_coaster.png (u, v em 0..1)
    const rollerCoasterTrackUV: Array<[number, number]> = [
      [0.44, 0.65],
      [0.57, 0.73],
      [0.72, 0.72],
      [0.86, 0.63],
      [0.91, 0.53],
      [0.87, 0.48],
      [0.79, 0.48],
      [0.67, 0.55],
      [0.56, 0.59],
      [0.44, 0.54],
      [0.37, 0.43],
      [0.34, 0.32],
      [0.37, 0.24],
      [0.43, 0.23],
      [0.50, 0.31],
      [0.57, 0.45],
      [0.65, 0.54],
      [0.74, 0.55],
      [0.81, 0.59],
      [0.73, 0.42],
      [0.64, 0.24],
      [0.55, 0.10],
      [0.48, 0.05],
      [0.34, 0.03],
      [0.21, 0.08],
      [0.16, 0.16],
      [0.22, 0.30],
      [0.30, 0.48],
      [0.38, 0.59],
      [0.44, 0.65],
    ];
    const sampleSpriteUV = (
      entry: { container: Container; spriteRef?: Sprite; centerX: number; centerY: number; spanW: number; spanH: number },
      u: number,
      v: number
    ): { x: number; y: number } => {
      const sp = entry.spriteRef;
      if (sp && sp.texture) {
        const texW = sp.texture.width * Math.abs(sp.scale.x);
        const texH = sp.texture.height * Math.abs(sp.scale.y);
        const signX = sp.scale.x >= 0 ? 1 : -1;
        return {
          x: entry.container.x + (u - sp.anchor.x) * texW * signX,
          y: entry.container.y + (v - sp.anchor.y) * texH,
        };
      }
      return {
        x: entry.centerX + (u - 0.5) * entry.spanW,
        y: entry.centerY + (v - 0.85) * entry.spanH,
      };
    };
    const splashIds = new Set([
      'leisure_water_tornado',
      'leisure_wave_pool',
      'leisure_lazy_river',
      'leisure_splash_fort',
      'leisure_surf_pool',
      'leisure_water_racer',
      'leisure_aquapark',
      'deco_fonte_classica',
      'deco_chafariz',
      'monument_fountain',
      'leisure_praca_fonte_imperial',
      'park_fountain',
    ]);
    const emergencyIds = new Set(['service_fire', 'service_police', 'service_samu', 'service_hospital']);

    this.fxSpawnTimer += isPaused ? 0 : dtSec;
    this.fireworkTimer += isPaused ? 0 : dtSec;
    const shouldEmitParticles = this.fxSpawnTimer >= ((quality === 'high' || quality === 'ultra') ? 0.18 : 0.34);
    if (shouldEmitParticles) this.fxSpawnTimer = 0;
    const shouldFirework = this.fireworkTimer >= ((quality === 'high' || quality === 'ultra') ? 1.85 : 2.9);
    if (shouldFirework) this.fireworkTimer = 0;

    for (const entry of this.objectSprites.values()) {
      const inView =
        entry.centerX >= waterBounds.minX - 120 &&
        entry.centerX <= waterBounds.maxX + 120 &&
        entry.centerY >= waterBounds.minY - 120 &&
        entry.centerY <= waterBounds.maxY + 120;

      // A) Embarcações navegando em circuito orgânico sobre água livre com rastro de espuma em V!
      if (entry.isAquatic) {
        let curX = entry.baseX;
        let curY = entry.baseY;
        if (entry.canSail && entry.sailPath.length >= 2) {
          const last = entry.sailPath.length - 1;
          const speed = entry.defId === 'service_coast_guard' ? 0.72 : entry.defId === 'ind_container_ship' ? 0.26 : entry.defId === 'leisure_cruise_ship' ? 0.30 : 0.43;
          const stopSeconds = entry.defId === 'leisure_cruise_ship' || entry.defId === 'ind_container_ship' || entry.defId === 'ind_fishing_boat' ? 3 : 0.5;
          const travelSeconds = last / speed;
          const halfCycle = travelSeconds + stopSeconds;
          const cycle = (this.elapsedTime + entry.bobPhase) % (halfCycle * 2);
          const direction = cycle < halfCycle ? 1 : -1;
          const localTime = cycle % halfCycle;
          const stopped = localTime >= travelSeconds;
          const distance = Math.min(last, localTime * speed);
          const position = direction > 0 ? distance : last - distance;
          const index = Math.min(last - 1, Math.floor(position));
          const fraction = position - index;
          const from = entry.sailPath[index];
          const to = entry.sailPath[index + 1];
          const velX = (to.x - from.x) * direction;
          const velY = (to.y - from.y) * direction;
          const bob = Math.sin(this.elapsedTime * 1.65 + entry.bobPhase) * 1.2;
          curX = entry.baseX + from.x + (to.x - from.x) * fraction;
          curY = entry.baseY + from.y + (to.y - from.y) * fraction + bob;
          entry.container.position.set(curX, curY);
          const grid = worldToGrid(entry.centerX + curX - entry.baseX, entry.centerY + curY - entry.baseY);
          entry.container.zIndex = getIsoDepth(grid.x, grid.y, 5);

          // Espelha o barco suavemente conforme navega para esquerda ou direita
          if (entry.spriteRef && Math.abs(velX) > 0.2) {
            entry.spriteRef.scale.x = velX >= 0 ? entry.baseScaleX : -entry.baseScaleX;
          }

          const sailingInView = curX >= waterBounds.minX - 120 && curX <= waterBounds.maxX + 120 &&
            curY >= waterBounds.minY - 120 && curY <= waterBounds.maxY + 120;
          // Rastro de espuma que se abre e desaparece atrás da embarcação.
          if (sailingInView && quality !== 'low' && !stopped) {
            const vLen = Math.hypot(velX, velY) || 1;
            const ux = velX / vLen;
            const uy = velY / vLen;
            const px = -uy;
            const py = ux;
            const sternX = curX - ux * (entry.spanW * 0.24);
            const sternY = curY - entry.spanH * 0.28 - uy * (entry.spanH * 0.24);
            for (let w = 1; w <= 4; w++) {
              const dBack = w * 9;
              const spread = 4 + w * 3.6;
              const wAlpha = Math.max(0.08, 0.48 - w * 0.09) * (isNight ? 0.65 : 1);
              const bx = sternX - ux * dBack;
              const by = sternY - uy * dBack;
              wg.moveTo(sternX, sternY)
                .lineTo(bx + px * spread, by + py * spread)
                .stroke({ color: 0xe0f2fe, width: 1.8 - w * 0.25, alpha: wAlpha });
              wg.moveTo(sternX, sternY)
                .lineTo(bx - px * spread, by - py * spread)
                .stroke({ color: 0xe0f2fe, width: 1.8 - w * 0.25, alpha: wAlpha });
            }
          }

          if (sailingInView && isNight) {
            const bow = Math.sign(velX || 1) * entry.spanW * 0.22;
            const lightY = curY - entry.spanH * 0.42;
            ag.circle(curX + bow, lightY, 7).fill({ color: 0x9be7ff, alpha: 0.17 });
            ag.circle(curX + bow, lightY, 2.4).fill({ color: 0xe9fbff });
            ag.circle(curX - bow * 0.6, lightY + 3, 2).fill({ color: 0xf87171 });
          }
          // Giroflex azul e vermelho piscando na Lancha da Guarda Costeira
          if (sailingInView && entry.defId === 'service_coast_guard') {
            const flash = Math.floor(this.elapsedTime * 7) % 2 === 0;
            const gy = curY - entry.spanH * 0.92;
            ag.circle(curX - 5, gy, 3.2).fill({ color: flash ? 0x3b82f6 : 0xef4444, alpha: 0.92 });
            ag.circle(curX + 5, gy, 3.2).fill({ color: flash ? 0xef4444 : 0x3b82f6, alpha: 0.92 });
            ag.circle(curX, gy, 9.5).fill({ color: flash ? 0x3b82f6 : 0xef4444, alpha: 0.22 });
          }
        } else if (entry.isFloatingVessel) {
          entry.container.x = entry.baseX;
          const bob = Math.sin(this.elapsedTime * 1.45 + entry.bobPhase) * 1.85;
          curY = entry.baseY + bob;
          entry.container.y = curY;
        }

        if (inView && quality !== 'low') {
          const pulse = (this.elapsedTime * 0.55 + entry.bobPhase) % 1;
          const rx = entry.spanW * (0.32 + pulse * 0.15);
          const ry = entry.spanH * (0.32 + pulse * 0.15);
          const alpha = (1 - pulse) * (isNight ? 0.22 : 0.34);
          wg.ellipse(curX, curY - entry.spanH * 0.24, rx, ry).stroke({
            color: isNight ? 0x7dd3fc : 0xe0f2fe,
            width: 1.4,
            alpha,
          });
        }
      }

      if (!inView || entry.workStage < 4) continue;

      // B) Fumaça animada das chaminés de Indústrias, Fábricas, Usinas & Chama da Plataforma Offshore
      if (smokeEmitters.has(entry.defId)) {
        if (shouldEmitParticles && this.smokePuffs.length < ((quality === 'high' || quality === 'ultra') ? 110 : 55)) {
          const isHeavy = entry.defId === 'ind_complexo_pesado' || entry.defId === 'factory_main';
          const isOil = entry.defId === 'ind_oil_platform';
          const chimneyUVs: Array<[number, number]> =
            entry.defId === 'ind_moderna'
              ? [
                  [0.51, 0.17],
                  [0.61, 0.21],
                ]
              : isHeavy
                ? [
                    [0.42, 0.16],
                    [0.58, 0.18],
                  ]
                : isOil
                  ? [[0.34, 0.16]]
                  : [[0.5, 0.18]];
          for (const [cu, cv] of chimneyUVs) {
            if (Math.random() > 0.65) continue;
            const pt = sampleSpriteUV(entry, cu, cv);
            this.smokePuffs.push({
              x: pt.x + (Math.random() - 0.5) * 3,
              y: pt.y,
              vx: 7 + Math.random() * 5,
              vy: -13 - Math.random() * 7,
              r: 3.5 + Math.random() * 2.5,
              age: 0,
              life: 2.2 + Math.random() * 1.1,
              color: isOil ? 0x94a3b8 : isHeavy ? 0xcbd5e1 : 0xf1f5f9,
            });
          }
        }
        // Chama viva no flare da Plataforma Offshore
        if (entry.defId === 'ind_oil_platform') {
          const fl = Math.sin(this.elapsedTime * 14 + entry.bobPhase) * 2.2;
          const pt = sampleSpriteUV(entry, 0.34, 0.18);
          ag.circle(pt.x, pt.y - 2, 5.5 + fl * 0.45).fill({ color: 0xf97316, alpha: 0.78 });
          ag.circle(pt.x, pt.y - 4, 3.0 + fl * 0.28).fill({ color: 0xfef08a, alpha: 0.94 });
        }
      }

      // C) Movimento sutil de rotação + luz de aviação nos 2 cubos reais da Torre Eólica
      if (entry.defId === 'infra_wind') {
        const hubs: Array<[number, number]> = [
          [0.29, 0.25],
          [0.7, 0.21],
        ];
        const rotA = this.elapsedTime * 3.1 + entry.bobPhase;
        const blink = Math.sin(this.elapsedTime * 3.2 + entry.bobPhase) > 0.35;
        for (let hIdx = 0; hIdx < hubs.length; hIdx++) {
          const [hu, hv] = hubs[hIdx];
          const hub = sampleSpriteUV(entry, hu, hv);
          for (let bIdx = 0; bIdx < 3; bIdx++) {
            const a = rotA + hIdx * 1.1 + (bIdx * Math.PI * 2) / 3;
            ag.moveTo(hub.x, hub.y)
              .lineTo(hub.x + Math.cos(a) * 11, hub.y + Math.sin(a) * 9)
              .stroke({ color: 0xf8fafc, width: 1.6, alpha: 0.42 });
          }
          if (blink) {
            ag.circle(hub.x, hub.y - 2, 1.7).fill({ color: 0xef4444, alpha: 0.85 });
          }
        }
      }

      // D) Montanha-Russa em movimento — carrinhos colados pixel a pixel no trilho vermelho real do sprite!
      if (coasterIds.has(entry.defId)) {
        const segCount = rollerCoasterTrackUV.length - 1;
        const carColors = [0xfef08a, 0xef4444, 0xfacc15, 0xef4444];
        const basePos = ((this.elapsedTime * 4.4 + entry.bobPhase * 3) % segCount + segCount) % segCount;
        for (let c = 0; c < 4; c++) {
          const p = ((basePos - c * 0.26) % segCount + segCount) % segCount;
          const idx = Math.floor(p);
          const frac = p - idx;
          const [u0, v0] = rollerCoasterTrackUV[idx];
          const [u1, v1] = rollerCoasterTrackUV[idx + 1];
          const pt = sampleSpriteUV(entry, u0 + (u1 - u0) * frac, v0 + (v1 - v0) * frac);
          ag.circle(pt.x, pt.y, c === 0 ? 3.0 : 2.3)
            .fill({ color: carColors[c], alpha: 0.96 })
            .stroke({ color: 0x1e293b, width: 0.8, alpha: 0.8 });
        }
      }

      // E) Roda-Gigante — luzes calibradas na elipse isométrica inclinada exata do aro do sprite!
      if (ferrisIds.has(entry.defId)) {
        const bulbColors = [0xf43f5e, 0xfacc15, 0x38bdf8, 0x34d399, 0xc084fc];
        for (let k = 0; k < 14; k++) {
          const a = this.elapsedTime * 0.55 + entry.bobPhase + (k * Math.PI * 2) / 14;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const u = 0.485 + ca * 0.335 - sa * 0.065;
          const v = 0.385 - ca * 0.055 + sa * 0.36;
          const pt = sampleSpriteUV(entry, u, v);
          const col = bulbColors[k % bulbColors.length];
          ag.circle(pt.x, pt.y, 2.0).fill({ color: col, alpha: 0.94 });
          if (isNight || entry.defId === 'leisure_ferris_neon') {
            ag.circle(pt.x, pt.y, 4.5).fill({ color: col, alpha: 0.2 });
          }
        }
        // Brilho pulsante no eixo central do cubo da roda-gigante
        const hub = sampleSpriteUV(entry, 0.53, 0.4);
        const hubPulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 3.2 + entry.bobPhase);
        ag.circle(hub.x, hub.y, 3.0 + hubPulse * 1.4).fill({ color: 0xfef08a, alpha: 0.65 + hubPulse * 0.3 });
      }

      // F) Estádio Arena — Efeito de FESTA ancorado nas torres de refletores e arquibancadas reais do sprite!
      if (entry.defId === 'mega_stadium') {
        const sweep = Math.sin(this.elapsedTime * 1.1 + entry.bobPhase) * 0.42;
        const towerUVs: Array<[number, number, number]> = [
          [0.14, 0.34, -1],
          [0.86, 0.34, 1],
        ];
        for (const [tu, tv, side] of towerUVs) {
          const origin = sampleSpriteUV(entry, tu, tv);
          const ang = -Math.PI / 2 + side * 0.22 + sweep * side;
          const bLen = isNight ? 130 : 80;
          const tx1 = origin.x + Math.cos(ang - 0.13) * bLen;
          const ty1 = origin.y + Math.sin(ang - 0.13) * bLen;
          const tx2 = origin.x + Math.cos(ang + 0.13) * bLen;
          const ty2 = origin.y + Math.sin(ang + 0.13) * bLen;
          ag.poly([origin.x, origin.y, tx1, ty1, tx2, ty2]).fill({
            color: side < 0 ? 0xfef08a : 0xbae6fd,
            alpha: isNight ? 0.16 : 0.08,
          });
          ag.circle(origin.x, origin.y, 3.2).fill({ color: 0xffffff, alpha: isNight ? 0.85 : 0.5 });
        }
        // Flashes rápidos de câmera dentro da arquibancada
        if (Math.sin(this.elapsedTime * 19 + entry.bobPhase) > 0.72) {
          const fu = 0.5 + Math.sin(this.elapsedTime * 37) * 0.22;
          const fv = 0.32 + Math.cos(this.elapsedTime * 29) * 0.12;
          const fpt = sampleSpriteUV(entry, fu, fv);
          ag.circle(fpt.x, fpt.y, 3.8).fill({ color: 0xffffff, alpha: 0.9 });
        }
        // Explosões de fogos de artifício coloridos sobre a arena!
        if (shouldFirework && this.fireworkSparks.length < 140) {
          const bpt = sampleSpriteUV(entry, 0.32 + Math.random() * 0.36, 0.02 + Math.random() * 0.14);
          const palette = [0xfacc15, 0x38bdf8, 0xf43f5e, 0x34d399, 0xf97316, 0xe879f9];
          const burstCol = palette[Math.floor(Math.random() * palette.length)];
          const sparkCount = (quality === 'high' || quality === 'ultra') ? 14 : 9;
          for (let s = 0; s < sparkCount; s++) {
            const a = (s / sparkCount) * Math.PI * 2 + Math.random() * 0.25;
            const spd = 28 + Math.random() * 34;
            this.fireworkSparks.push({
              x: bpt.x,
              y: bpt.y,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd * 0.85 - 12,
              age: 0,
              life: 0.95 + Math.random() * 0.5,
              color: s % 4 === 0 ? 0xffffff : burstCol,
              size: 2.2 + Math.random() * 1.4,
            });
          }
        }
      }

      // G) Cinema Clássico — Marquise neon animada colada no sprite
      if (entry.defId === 'shop_cinema') {
        for (let m = 0; m < 5; m++) {
          const lit = (Math.floor(this.elapsedTime * 6) + m) % 2 === 0;
          const pt = sampleSpriteUV(entry, 0.24 + m * 0.065, 0.56 + m * 0.025);
          ag.circle(pt.x, pt.y, 1.8).fill({
            color: lit ? 0xfef08a : 0xf43f5e,
            alpha: lit ? 0.95 : 0.45,
          });
        }
      }

      // H) Respingos e gotículas cintilantes nas Fontes e Toboáguas / Parque Aquático
      if (splashIds.has(entry.defId) && shouldEmitParticles && this.waterSplashes.length < 90) {
        for (let k = 0; k < 2; k++) {
          const spt = sampleSpriteUV(entry, 0.38 + Math.random() * 0.24, 0.45 + Math.random() * 0.16);
          this.waterSplashes.push({
            x: spt.x,
            y: spt.y,
            vx: (Math.random() - 0.5) * 16,
            vy: -16 - Math.random() * 14,
            age: 0,
            life: 0.6 + Math.random() * 0.3,
            color: k === 0 ? 0xf8fafc : 0x7dd3fc,
          });
        }
      }

      // I) Pétalas douradas caindo devagar dos Ipês-Amarelos e Sibipirunas
      if (
        (entry.defId === 'deco_ipe_amarelo' || entry.defId === 'deco_sibipiruna') &&
        shouldEmitParticles &&
        this.fallingPetals.length < 60 &&
        Math.random() < 0.55
      ) {
        const ppt = sampleSpriteUV(entry, 0.30 + Math.random() * 0.40, 0.28 + Math.random() * 0.24);
        this.fallingPetals.push({
          x: ppt.x,
          y: ppt.y,
          vx: 4 + Math.random() * 4,
          vy: 9 + Math.random() * 6,
          age: 0,
          life: 1.9 + Math.random() * 1.0,
          color: Math.random() < 0.7 ? 0xfacc15 : 0xfde047,
          phase: Math.random() * Math.PI * 2,
        });
      }

      // J) Giroflex discreto nos quartéis de Bombeiros, Polícia e SAMU + Rotor no Heliponto
      if (emergencyIds.has(entry.defId)) {
        const flash = Math.floor(this.elapsedTime * 5.5 + entry.bobPhase) % 2 === 0;
        const gpt = sampleSpriteUV(entry, 0.50, 0.38);
        ag.circle(gpt.x, gpt.y, 2.2).fill({
          color: entry.defId === 'service_police' ? (flash ? 0x3b82f6 : 0xef4444) : flash ? 0xef4444 : 0xfef08a,
          alpha: 0.85,
        });
      } else if (entry.defId === 'infra_heliport') {
        const hpt = sampleSpriteUV(entry, 0.52, 0.52);
        const ra = this.elapsedTime * 9;
        ag.moveTo(hpt.x - Math.cos(ra) * 11, hpt.y - Math.sin(ra) * 5.5)
          .lineTo(hpt.x + Math.cos(ra) * 11, hpt.y + Math.sin(ra) * 5.5)
          .stroke({ color: 0xe2e8f0, width: 1.5, alpha: 0.55 });
      }
    }

    // 0.6. Atualiza e desenha todas as partículas vivas (Fumaça, Fogos do Estádio, Respingos, Pétalas e Peixes saltando)
    const stepDt = isPaused ? 0 : dtSec;
    // Fumaça das indústrias e usinas
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const p = this.smokePuffs[i];
      p.age += stepDt;
      if (p.age >= p.life) {
        this.smokePuffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;
      const frac = p.age / p.life;
      const rad = p.r * (1 + frac * 2.1);
      const alpha = (1 - frac) * (isNight ? 0.34 : 0.46);
      ag.circle(p.x, p.y, rad).fill({ color: p.color, alpha });
    }

    // Fogos de artifício do Estádio Arena
    for (let i = this.fireworkSparks.length - 1; i >= 0; i--) {
      const sp = this.fireworkSparks[i];
      sp.age += stepDt;
      if (sp.age >= sp.life) {
        this.fireworkSparks.splice(i, 1);
        continue;
      }
      sp.vy += 32 * stepDt; // gravidade suave
      sp.vx *= 0.985;
      const prevX = sp.x;
      const prevY = sp.y;
      sp.x += sp.vx * stepDt;
      sp.y += sp.vy * stepDt;
      const alpha = Math.max(0, 1 - sp.age / sp.life);
      ag.moveTo(prevX, prevY).lineTo(sp.x, sp.y).stroke({ color: sp.color, width: sp.size * 0.85, alpha: alpha * 0.75 });
      ag.circle(sp.x, sp.y, sp.size * (0.6 + alpha * 0.5)).fill({ color: sp.color, alpha });
    }

    // Respingos de água nas fontes e toboáguas
    for (let i = this.waterSplashes.length - 1; i >= 0; i--) {
      const ws = this.waterSplashes[i];
      ws.age += stepDt;
      if (ws.age >= ws.life) {
        this.waterSplashes.splice(i, 1);
        continue;
      }
      ws.vy += 46 * stepDt;
      ws.x += ws.vx * stepDt;
      ws.y += ws.vy * stepDt;
      const alpha = (1 - ws.age / ws.life) * 0.85;
      ag.circle(ws.x, ws.y, 1.8).fill({ color: ws.color, alpha });
    }

    // Pétalas douradas dos Ipês e Sibipirunas
    for (let i = this.fallingPetals.length - 1; i >= 0; i--) {
      const pt = this.fallingPetals[i];
      pt.age += stepDt;
      if (pt.age >= pt.life) {
        this.fallingPetals.splice(i, 1);
        continue;
      }
      pt.x += (pt.vx + Math.sin(this.elapsedTime * 3.5 + pt.phase) * 7) * stepDt;
      pt.y += pt.vy * stepDt;
      const alpha = (1 - pt.age / pt.life) * 0.9;
      ag.ellipse(pt.x, pt.y, 2.2, 1.2).fill({ color: pt.color, alpha });
    }

    // Pequenos peixes saltando ocasionalmente na água visível (toque de água viva!)
    if (quality !== 'low' && this.waterSparklePts.length > 0) {
      const leapSlot = Math.floor(this.elapsedTime * 0.6);
      const leapPhase = (this.elapsedTime * 0.6) % 1;
      if (leapPhase < 0.55) {
        const pt = this.waterSparklePts[(leapSlot * 17) % this.waterSparklePts.length];
        if (
          pt &&
          pt.x >= waterBounds.minX &&
          pt.x <= waterBounds.maxX &&
          pt.y >= waterBounds.minY &&
          pt.y <= waterBounds.maxY
        ) {
          const arcT = leapPhase / 0.55;
          const fx = pt.x + (arcT - 0.5) * 14;
          const fy = pt.y - Math.sin(arcT * Math.PI) * 9;
          wg.ellipse(fx, fy, 2.4, 1.2).fill({ color: 0xe0f2fe, alpha: 0.9 });
          wg.ellipse(pt.x, pt.y + 1, 3 + arcT * 10, 1.5 + arcT * 5).stroke({
            color: 0xf8fafc,
            width: 1.1,
            alpha: (1 - arcT) * 0.45,
          });
        }
      }
    }

    // 0.7. #16 Cachoeira Animada na Cordilheira + #18 Farol Costeiro Giratório & Boias Luminosas
    if (this.waterfallOrigin && quality !== 'low' && this.waterfallOrigin.x >= waterBounds.minX && this.waterfallOrigin.x <= waterBounds.maxX && this.waterfallOrigin.y >= waterBounds.minY && this.waterfallOrigin.y <= waterBounds.maxY) {
      const wf = this.waterfallOrigin;
      const tFall = this.elapsedTime * 3.8;
      // Quedas d'água brancas/ciano animadas descendo pelo paredão
      for (let s = -2; s <= 2; s++) {
        const sx = wf.x + s * 6.5;
        const wobble = Math.sin(tFall + s * 1.4) * 2.2;
        wg.moveTo(sx, wf.y - 86)
          .quadraticCurveTo(sx + wobble, wf.y - 42, sx + s * 1.6, wf.y + 4)
          .stroke({
            color: s % 2 === 0 ? 0xf8fafc : 0xbae6fd,
            width: s === 0 ? 5.5 : 3.2,
            alpha: 0.78,
          });
      }
      // Névoa espumante borbulhando na base da cachoeira
      const mistPulse = Math.sin(this.elapsedTime * 2.8) * 0.5 + 0.5;
      wg.ellipse(wf.x, wf.y + 6, 26 + mistPulse * 8, 11 + mistPulse * 3.5).fill({
        color: 0xf8fafc,
        alpha: 0.45 + mistPulse * 0.22,
      });
      wg.ellipse(wf.x, wf.y + 8, 36 + mistPulse * 10, 14 + mistPulse * 4).stroke({
        color: 0xe0f2fe,
        width: 1.8,
        alpha: 0.36 * (1 - mistPulse * 0.5),
      });
    }

    if (this.maritimeBuoys.length > 0) {
      for (const buoy of this.maritimeBuoys) {
        const bob = Math.sin(this.elapsedTime * 2.1 + buoy.phase) * 1.6;
        const blink = Math.sin(this.elapsedTime * 3.4 + buoy.phase) > 0.15;
        const pulse = (this.elapsedTime * 0.65 + buoy.phase) % 1;
        wg.ellipse(buoy.x, buoy.y + 2, 7 + pulse * 11, 3.5 + pulse * 5.5).stroke({
          color: 0xe0f2fe,
          width: 1.1,
          alpha: (1 - pulse) * 0.32,
        });
        wg.poly([
          buoy.x - 4.5, buoy.y + 1 + bob,
          buoy.x, buoy.y - 10 + bob,
          buoy.x + 4.5, buoy.y + 1 + bob,
        ])
          .fill({ color: buoy.color })
          .stroke({ color: 0x0f172a, width: 0.8 });
        if (blink) {
          wg.circle(buoy.x, buoy.y - 11 + bob, 2.4).fill({ color: buoy.color, alpha: 0.95 });
          if (isNight) {
            wg.circle(buoy.x, buoy.y - 11 + bob, 8.5).fill({ color: buoy.color, alpha: 0.28 });
          }
        }
      }
    }

    if (this.lighthousePos) {
      const lp = this.lighthousePos;
      const beamAngle = this.elapsedTime * 0.55;
      const beamLen = isNight ? 280 : 140;
      const spread = 0.22;
      const x1 = lp.x + Math.cos(beamAngle - spread) * beamLen;
      const y1 = lp.y + Math.sin(beamAngle - spread) * beamLen * 0.55;
      const x2 = lp.x + Math.cos(beamAngle + spread) * beamLen;
      const y2 = lp.y + Math.sin(beamAngle + spread) * beamLen * 0.55;
      ag.poly([lp.x, lp.y, x1, y1, x2, y2]).fill({
        color: 0xfef08a,
        alpha: isNight ? 0.22 : 0.08,
      });
      ag.circle(lp.x, lp.y, isNight ? 9 : 4.5).fill({
        color: 0xfef9c3,
        alpha: isNight ? 0.85 : 0.55,
      });
    }

    // 1. Reflexos suaves da correnteza + embarcações detalhadas navegando em água conectada
    if (this.waterWaypoints.length >= 4) {
      for (let i = 0; i < this.waterWaypoints.length; i += 2) {
        const wp = this.waterWaypoints[i];
        const phase = this.elapsedTime * 1.6 + i * 0.7;
        const dx = Math.sin(phase) * 6;
        const alpha = 0.12 + Math.sin(phase * 1.3) * 0.06;
        wg.moveTo(wp.x - 10 + dx, wp.y)
          .lineTo(wp.x + 10 + dx, wp.y - 2.5)
          .stroke({ color: 0xe0f2fe, width: 1.4, alpha: Math.max(0.04, alpha) });
      }

      for (const boat of this.riverBoats) {
        if (boat.idx >= this.waterWaypoints.length - 1) boat.idx = Math.max(0, this.waterWaypoints.length - 2);
        boat.t += boat.dir * boat.speed * speedFactor * dtSec;
        if (boat.t >= 1) {
          boat.t -= 1;
          boat.idx++;
          if (boat.idx >= this.waterWaypoints.length - 1) {
            boat.idx = this.waterWaypoints.length - 2;
            boat.dir = -1;
            boat.t = 0.95;
          }
        } else if (boat.t <= 0) {
          boat.t += 1;
          boat.idx--;
          if (boat.idx < 0) {
            boat.idx = 0;
            boat.dir = 1;
            boat.t = 0.05;
          }
        }
        const p0 = this.waterWaypoints[boat.idx];
        const p1 = this.waterWaypoints[Math.min(this.waterWaypoints.length - 1, boat.idx + 1)];
        const bx = p0.x + (p1.x - p0.x) * boat.t;
        const by = p0.y + (p1.y - p0.y) * boat.t;
        const vx = (p1.x - p0.x) * boat.dir;
        const vy = (p1.y - p0.y) * boat.dir;
        const len = Math.hypot(vx, vy) || 1;
        const targetUx = vx / len;
        const targetUy = vy / len;
        // Interpolação suave da proa nas curvas do rio (sem dar "trancos"!)
        const turnRate = Math.min(1, dtSec * 4.5);
        boat.ux += (targetUx - boat.ux) * turnRate;
        boat.uy += (targetUy - boat.uy) * turnRate;
        const uLen = Math.hypot(boat.ux, boat.uy) || 1;
        const ux = boat.ux / uLen;
        const uy = boat.uy / uLen;
        const px = -uy;
        const py = ux;
        const bob = Math.sin(this.elapsedTime * 3.2 + boat.idx) * 0.65;
        const byBob = by + bob;

        const isFerry = boat.kind === 'ferry';
        const isYacht = boat.kind === 'yacht';
        const bowLen = isFerry ? 20 : isYacht ? 16 : 12;
        const sternLen = isFerry ? 18 : isYacht ? 14 : 10;
        const beam = isFerry ? 7.2 : isYacht ? 5.8 : 4.2;

        // Esteira dupla com espuma atrás da popa
        const wakeStartX = bx - ux * (sternLen * 0.85);
        const wakeStartY = byBob - uy * (sternLen * 0.85);
        wg.moveTo(wakeStartX, wakeStartY)
          .lineTo(wakeStartX - ux * 20 + px * (beam + 3.5), wakeStartY - uy * 20 + py * (beam + 3.5))
          .moveTo(wakeStartX, wakeStartY)
          .lineTo(wakeStartX - ux * 20 - px * (beam + 3.5), wakeStartY - uy * 20 - py * (beam + 3.5))
          .stroke({ color: 0xe0f2fe, width: 1.6, alpha: 0.45 });
        wg.moveTo(wakeStartX - ux * 4, wakeStartY - uy * 4)
          .lineTo(wakeStartX - ux * 15, wakeStartY - uy * 15)
          .stroke({ color: 0xffffff, width: 2.2, alpha: 0.34 });

        // Sombra suave sob o casco na água
        wg.ellipse(bx + 1.5, byBob + 2.8, bowLen + 1.5, beam + 1.2).fill({ color: 0x07233b, alpha: 0.34 });

        // Linha d'água escura (base do casco)
        const hullPts = isFerry
          ? [
              bx + ux * bowLen + px * (beam * 0.65), byBob + uy * bowLen + py * (beam * 0.65),
              bx + ux * bowLen - px * (beam * 0.65), byBob + uy * bowLen - py * (beam * 0.65),
              bx - ux * sternLen - px * beam, byBob - uy * sternLen - py * beam,
              bx - ux * sternLen + px * beam, byBob - uy * sternLen + py * beam,
            ]
          : [
              bx + ux * bowLen, byBob + uy * bowLen,
              bx + ux * (bowLen * 0.35) + px * beam, byBob + uy * (bowLen * 0.35) + py * beam,
              bx - ux * sternLen + px * (beam * 0.82), byBob - uy * sternLen + py * (beam * 0.82),
              bx - ux * sternLen - px * (beam * 0.82), byBob - uy * sternLen - py * (beam * 0.82),
              bx + ux * (bowLen * 0.35) - px * beam, byBob + uy * (bowLen * 0.35) - py * beam,
            ];
        wg.poly(hullPts)
          .fill({ color: isFerry ? 0x991b1b : isYacht ? 0x1e3a8a : 0x0369a1 })
          .stroke({ color: 0x0f172a, width: 1.0 });

        // Convés elevado com borda branca brilhante
        const deckPts = hullPts.map((val, idx) => (idx % 2 === 1 ? val - 2.3 : val));
        wg.poly(deckPts)
          .fill({ color: isFerry ? 0xf8fafc : isYacht ? 0xf1f5f9 : 0xe0f2fe })
          .stroke({ color: 0x334155, width: 0.85 });

        // Detalhe de madeira teca na proa do iate / lancha
        if (!isFerry) {
          wg.poly([
            bx + ux * (bowLen * 0.85), byBob + uy * (bowLen * 0.85) - 2.4,
            bx + ux * (bowLen * 0.25) + px * (beam * 0.62), byBob + uy * (bowLen * 0.25) + py * (beam * 0.62) - 2.4,
            bx + ux * (bowLen * 0.25) - px * (beam * 0.62), byBob + uy * (bowLen * 0.25) - py * (beam * 0.62) - 2.4,
          ]).fill({ color: isYacht ? 0xd9a066 : 0x38bdf8, alpha: 0.92 });
        }

        if (isNight) {
          wg.circle(bx + px * beam, byBob + py * beam - 3, 2.1).fill({ color: 0x34d399 });
          wg.circle(bx - px * beam, byBob - py * beam - 3, 2.1).fill({ color: 0xf87171 });
        }
        const winCol = isNight ? 0xfef08a : 0x38bdf8;
        const winSide = isNight ? 0xfcd34d : 0x1e3a5f;

        if (isFerry) {
          // Balsa de 2 níveis com salão panorâmico inferior + deck superior com ponte de comando
          this.drawOrientedPrism(wg, bx - ux * 0.5, byBob - uy * 0.5, ux, uy, 8.8, 8.8, 4.4, 2.3, 6.2, 0xf8fafc, winSide, winCol, 0x334155);
          this.drawOrientedPrism(wg, bx - ux * 0.5, byBob - uy * 0.5, ux, uy, 9.2, 9.2, 4.7, 6.2, 7.2, 0xe2e8f0, 0x0284c7, 0x0369a1, 0x1e293b);
          this.drawOrientedPrism(wg, bx + ux * 1.6, byBob + uy * 1.6, ux, uy, 4.2, 4.5, 3.1, 7.2, 10.2, 0xffffff, winSide, winCol, 0x1e293b);
          // Mastro de radar no topo da balsa
          wg.moveTo(bx + ux * 1.5, byBob + uy * 1.5 - 10.2)
            .lineTo(bx + ux * 1.5, byBob + uy * 1.5 - 14.5)
            .stroke({ color: 0xe2e8f0, width: 1.4 });
          wg.circle(bx + ux * 1.5, byBob + uy * 1.5 - 14.8, 1.4).fill({ color: isNight ? 0xef4444 : 0xf59e0b });
        } else if (isYacht) {
          // Iate de passeio com cabine envidraçada elegante e arco de radar branco
          this.drawOrientedPrism(wg, bx - ux * 1.5, byBob - uy * 1.5, ux, uy, 4.5, 5.2, 3.1, 2.3, 5.6, 0xffffff, winSide, winCol, 0x334155);
          this.drawOrientedPrism(wg, bx - ux * 2.5, byBob - uy * 2.5, ux, uy, 2.2, 3.0, 2.2, 5.6, 7.4, 0xf8fafc, 0xcbd5e1, 0x94a3b8, 0x475569);
          wg.circle(bx + ux * (bowLen * 0.8), byBob + uy * (bowLen * 0.8) - 3.2, 1.3).fill({ color: 0xfef9c3 });
        } else {
          // Lancha esportiva com para-brisa inclinado e motor de popa
          this.drawOrientedPrism(wg, bx - ux * 1.0, byBob - uy * 1.0, ux, uy, 3.0, 3.4, 2.4, 2.2, 4.6, 0x0284c7, winSide, winCol, 0x0f172a);
          wg.circle(bx - ux * (sternLen * 0.9), byBob - uy * (sternLen * 0.9) - 2.6, 1.8).fill({ color: 0x1e293b });
        }
      }
    }

    // 2. Sombras suaves de nuvens (em clima nublado ou chuvoso)
    const weather = this.snapshot.weather ?? 'sunny';
    this.wetRoadGfx.visible = weather === 'rain' && this.graphicsSettings.waterEffects && this.zoom >= 0.35;
    if (weather === 'partly_cloudy' || weather === 'rain') {
      const cloudAlpha = weather === 'rain' ? 0.13 : 0.085;
      for (const c of this.cloudDrifts) {
        c.x += c.speed * speedFactor * dtSec;
        if (c.x > 1700) c.x = -1600;
        ag.ellipse(c.x, c.y, c.rx, c.ry).fill({ color: 0x0f172a, alpha: cloudAlpha });
        ag.ellipse(c.x + c.rx * 0.35, c.y - c.ry * 0.25, c.rx * 0.72, c.ry * 0.7).fill({
          color: 0x0f172a,
          alpha: cloudAlpha * 0.85,
        });
      }
    }

    // 3. Chuva animada em todo o campo de visão (quando weather === 'rain')
    if (weather === 'rain') {
      const cxWorld = (this.app.screen.width / 2 - this.worldContainer.x) / this.zoom;
      const cyWorld = (this.app.screen.height / 2 - this.worldContainer.y) / this.zoom;
      const spanX = (this.app.screen.width / this.zoom) * 0.65;
      const spanY = (this.app.screen.height / this.zoom) * 0.65;
      for (const d of this.rainDrops) {
        d.x -= d.speed * 0.22 * dtSec;
        d.y += d.speed * dtSec;
        if (d.y > cyWorld + spanY) {
          d.y = cyWorld - spanY;
          d.x = cxWorld + (Math.random() * 2 - 1) * spanX;
        }
        if (d.x < cxWorld - spanX) d.x += spanX * 2;
        if (d.x > cxWorld + spanX) d.x -= spanX * 2;
        ag.moveTo(d.x, d.y)
          .lineTo(d.x - d.len * 0.24, d.y + d.len)
          .stroke({ color: 0xbae6fd, width: 1.2, alpha: 0.34 });
      }
    }

    // 4. Pássaros sobrevoando suavemente (durante o dia sem chuva)
    if (this.fireworks.length > 0) {
      for (let i = this.fireworks.length - 1; i >= 0; i--) {
        const fw = this.fireworks[i];
        fw.age += dtSec;
        if (fw.age < 0) continue;
        if (fw.age >= fw.life) {
          this.fireworks.splice(i, 1);
          continue;
        }
        fw.x += fw.vx * dtSec;
        fw.y += fw.vy * dtSec;
        fw.vy += 110 * dtSec;
        const k = 1 - fw.age / fw.life;
        ag.circle(fw.x, fw.y, 2.2 + k * 2.2).fill({ color: fw.color, alpha: k * 0.92 });
        ag.moveTo(fw.x, fw.y)
          .lineTo(fw.x - fw.vx * 0.04, fw.y - fw.vy * 0.04)
          .stroke({ color: 0xffffff, width: 1.3, alpha: k * 0.65 });
      }
    }

    const isDayBirds = !this.snapshot.isNightMode && weather !== 'rain';
    if (isDayBirds) {
      for (const bird of this.skyBirds) {
        bird.x += bird.vx * speedFactor * dtSec;
        bird.y += bird.vy * speedFactor * dtSec;
        if (bird.x > 1650) {
          bird.x = -1400;
          bird.y = 200 + Math.random() * 1100;
        }
        const wing = Math.sin(this.elapsedTime * 7.5 + bird.phase) * bird.size * 0.65;
        ag.moveTo(bird.x - bird.size, bird.y + wing)
          .lineTo(bird.x, bird.y)
          .lineTo(bird.x + bird.size, bird.y + wing)
          .stroke({ color: 0xf8fafc, width: 1.4, alpha: 0.72 });
      }
    }

    // 5. Tráfego Aéreo Vivo (Aviões comerciais, hidroavião costeiro e helicópteros com sombra e luzes de navegação!)
    const mapN = this.snapshot.mapSize ?? MAP_SIZE;
    const bList = Object.values(this.snapshot.buildings);
    const hasAirport = bList.some(
      (b) =>
        b.defId === 'mega_airport_terminal' ||
        b.defId === 'infra_airport_apron' ||
        b.defId === 'ind_air_cargo' ||
        b.defId === 'ind_aircraft_hangar' ||
        b.defId === 'infra_exec_hangar'
    );
    const hasHeliport = bList.some(
      (b) =>
        b.defId === 'infra_heliport' ||
        b.defId === 'ind_oil_platform' ||
        b.defId === 'infra_control_tower' ||
        b.defId === 'service_hospital' ||
        b.defId === 'mega_hospital_complex'
    );
    const isCoastMap =
      this.snapshot.mapPresetId === 'monumental_coast' || this.snapshot.mapPresetId === 'coastal_city';
    const airSig = `${hasAirport ? 1 : 0}_${hasHeliport ? 1 : 0}_${isCoastMap ? 1 : 0}_${mapN}`;

    if (this.lastAircraftSignature !== airSig) {
      this.lastAircraftSignature = airSig;
      const worldSpan = mapN * HALF_W;
      const fleet: typeof this.skyAircraft = [];
      if (isCoastMap) {
        fleet.push({
          kind: 'seaplane',
          x: -worldSpan * 0.4,
          y: mapN * TILE_HEIGHT * 0.55,
          vx: 72,
          vy: -24,
          alt: 130,
          color: 0x38bdf8,
          phase: 0.7,
        });
      }
      if (hasAirport) {
        fleet.push(
          {
            kind: 'airliner',
            x: -worldSpan * 0.75,
            y: mapN * TILE_HEIGHT * 0.38,
            vx: 132,
            vy: 42,
            alt: 210,
            color: 0xf8fafc,
            phase: 0,
          },
          {
            kind: 'airliner',
            x: worldSpan * 0.65,
            y: mapN * TILE_HEIGHT * 0.62,
            vx: -118,
            vy: -36,
            alt: 230,
            color: 0xe2e8f0,
            phase: 2.3,
          }
        );
      }
      if (hasHeliport || hasAirport) {
        fleet.push({
          kind: 'heli',
          x: -worldSpan * 0.25,
          y: mapN * TILE_HEIGHT * 0.46,
          vx: 58,
          vy: 26,
          alt: 95,
          color: 0xf97316,
          phase: 1.4,
        });
      }
      this.skyAircraft = fleet;
    }

    if (this.skyAircraft.length > 0 && quality !== 'low') {
      const boundX = mapN * HALF_W * 1.15;
      const boundY = mapN * TILE_HEIGHT * 1.15;
      const strobeOn = Math.sin(this.elapsedTime * 6.2) > 0.35;

      for (const ac of this.skyAircraft) {
        ac.x += ac.vx * speedFactor * dtSec;
        ac.y += ac.vy * speedFactor * dtSec;
        if (ac.x > boundX) {
          ac.x = -boundX;
          ac.y = mapN * TILE_HEIGHT * (0.2 + ((ac.phase * 0.37) % 0.62));
        } else if (ac.x < -boundX) {
          ac.x = boundX;
          ac.y = mapN * TILE_HEIGHT * (0.22 + ((ac.phase * 0.53) % 0.6));
        }
        if (ac.y > boundY) ac.y = -120;
        if (ac.y < -180) ac.y = boundY * 0.85;

        const speedLen = Math.hypot(ac.vx, ac.vy) || 1;
        const ux = ac.vx / speedLen;
        const uy = ac.vy / speedLen;
        const px = -uy;
        const py = ux;
        const gx = ac.x;
        const gy = ac.y;
        const sx = gx + ac.alt * 0.42;
        const sy = gy + ac.alt * 0.62;

        if (ac.kind === 'airliner' || ac.kind === 'seaplane') {
          const scale = ac.kind === 'airliner' ? 1.18 : 0.72;
          const fLen = 22 * scale;
          const wSpan = 21 * scale;

          // Sombra suave projetada no terreno/mar abaixo
          ag.ellipse(sx, sy, fLen * 0.65, wSpan * 0.34).fill({ color: 0x0f172a, alpha: 0.16 });

          // Rastros sutis de condensação (contrails) atrás das turbinas
          if (ac.kind === 'airliner') {
            for (const side of [-1, 1]) {
              const ex = gx - ux * 6 + px * side * 7 * scale;
              const ey = gy - uy * 6 + py * side * 7 * scale;
              ag.moveTo(ex, ey)
                .lineTo(ex - ux * 85, ey - uy * 85)
                .stroke({ color: 0xf8fafc, width: 2.2, alpha: isNight ? 0.12 : 0.24 });
            }
          }

          // Asas enflechadas
          ag.poly([
            gx + ux * (4 * scale),
            gy + uy * (4 * scale),
            gx - ux * (7 * scale) + px * wSpan,
            gy - uy * (7 * scale) + py * wSpan,
            gx - ux * (11 * scale) + px * (wSpan * 0.88),
            gy - uy * (11 * scale) + py * (wSpan * 0.88),
            gx - ux * (4 * scale),
            gy - uy * (4 * scale),
            gx - ux * (11 * scale) - px * (wSpan * 0.88),
            gy - uy * (11 * scale) - py * (wSpan * 0.88),
            gx - ux * (7 * scale) - px * wSpan,
            gy - uy * (7 * scale) - py * wSpan,
          ])
            .fill({ color: 0xcbd5e1 })
            .stroke({ color: 0x475569, width: 0.9 });

          // Fuselagem aerodinâmica + cauda
          ag.moveTo(gx - ux * (fLen * 0.85), gy - uy * (fLen * 0.85))
            .lineTo(gx + ux * fLen, gy + uy * fLen)
            .stroke({ color: ac.color, width: 4.8 * scale });
          ag.moveTo(gx - ux * (fLen * 0.85) + px * (7 * scale), gy - uy * (fLen * 0.85) + py * (7 * scale))
            .lineTo(gx - ux * (fLen * 0.85) - px * (7 * scale), gy - uy * (fLen * 0.85) - py * (7 * scale))
            .stroke({ color: 0x0284c7, width: 2.6 * scale });

          // Luzes de navegação nas pontas das asas (vermelho/verde + strobe branco piscante)
          const tipL = { x: gx - ux * (8 * scale) + px * wSpan, y: gy - uy * (8 * scale) + py * wSpan };
          const tipR = { x: gx - ux * (8 * scale) - px * wSpan, y: gy - uy * (8 * scale) - py * wSpan };
          ag.circle(tipL.x, tipL.y, 2.2).fill({ color: 0xef4444, alpha: isNight ? 0.95 : 0.65 });
          ag.circle(tipR.x, tipR.y, 2.2).fill({ color: 0x22c55e, alpha: isNight ? 0.95 : 0.65 });
          if (strobeOn) {
            ag.circle(gx + ux * (2 * scale), gy + uy * (2 * scale), 3.2).fill({ color: 0xffffff, alpha: 0.9 });
          }
        } else {
          // Helicóptero executivo/resgate com rotor principal girando e holofote noturno
          ag.ellipse(sx, sy, 11, 5.5).fill({ color: 0x0f172a, alpha: 0.2 });
          if (isNight) {
            ag.poly([
              gx + ux * 6,
              gy + uy * 6,
              sx + ux * 26 + px * 16,
              sy + uy * 26 + py * 16,
              sx + ux * 26 - px * 16,
              sy + uy * 26 - py * 16,
            ]).fill({ color: 0xfef9c3, alpha: 0.14 });
          }
          // Cauda
          ag.moveTo(gx - ux * 14, gy - uy * 14)
            .lineTo(gx + ux * 8, gy + uy * 8)
            .stroke({ color: 0x1e293b, width: 2.5 });
          // Cabine
          ag.ellipse(gx + ux * 2, gy + uy * 2, 7.2, 4.4)
            .fill({ color: ac.color })
            .stroke({ color: 0x0f172a, width: 0.9 });
          // Disco do rotor giratório
          const rotAng = this.elapsedTime * 22 + ac.phase;
          const rx1 = Math.cos(rotAng) * 14;
          const ry1 = Math.sin(rotAng) * 7.2;
          ag.ellipse(gx, gy - 2, 13.5, 6.8).fill({ color: 0xe2e8f0, alpha: 0.18 });
          ag.moveTo(gx - rx1, gy - 2 - ry1)
            .lineTo(gx + rx1, gy - 2 + ry1)
            .moveTo(gx + ry1 * 1.4, gy - 2 - rx1 * 0.5)
            .lineTo(gx - ry1 * 1.4, gy - 2 + rx1 * 0.5)
            .stroke({ color: 0xf8fafc, width: 1.4, alpha: 0.68 });
        }
      }
    }

    // 7. Efeitos visuais reais de desastres na cidade (meteoro, incêndio, vendaval, tempestade elétrica)
    this.renderDisasterEffects(ag, dtSec, isNight);
    // 8. Animações especiais dos itens exclusivos da Loja (Torre de Fogos, Farol, Base Espacial, Fonte Musical)
    this.renderExclusiveLandmarkEffects(ag, isNight);
  }

  private renderExclusiveLandmarkEffects(ag: Graphics, isNight: boolean): void {
    const snap = this.snapshot;
    if (!snap) return;
    const t = this.elapsedTime;
    for (const b of Object.values(snap.buildings)) {
      if (
        b.defId !== 'prem_torre_fogos' &&
        b.defId !== 'prem_marina_farol' &&
        b.defId !== 'prem_base_espacial' &&
        b.defId !== 'prem_fonte_musical'
      ) {
        continue;
      }
      const def = BUILDING_MAP[b.defId];
      const { w, h } = getBuildingFootprint(def);
      const pt = gridToWorld(b.x + (w - 1) * 0.5, b.y + (h - 1) * 0.5);

      if (b.defId === 'prem_base_espacial') {
        // Vapor criogênico suave subindo da base do foguete
        for (let s = 0; s < 3; s++) {
          const ph = (t * 0.45 + s * 0.33 + b.x * 0.1) % 1;
          const sx = pt.x - 10 + Math.sin(t * 1.4 + s * 2) * 8;
          const sy = pt.y - 12 - ph * 34;
          ag.circle(sx, sy, 4 + ph * 8).fill({ color: 0xf1f5f9, alpha: (1 - ph) * 0.32 });
        }
      } else if (b.defId === 'prem_marina_farol' && isNight) {
        // Feixe de luz dourado giratório do farol à noite
        const ang = t * 1.15 + b.x;
        const bx = pt.x;
        const by = pt.y - 46;
        const len = 135;
        const spread = 0.22;
        ag.moveTo(bx, by)
          .lineTo(bx + Math.cos(ang - spread) * len, by + Math.sin(ang - spread) * len * 0.52)
          .lineTo(bx + Math.cos(ang + spread) * len, by + Math.sin(ang + spread) * len * 0.52)
          .closePath()
          .fill({ color: 0xfef08a, alpha: 0.22 });
        ag.circle(bx, by, 5.5).fill({ color: 0xfef9c3, alpha: 0.9 });
      } else if (b.defId === 'prem_fonte_musical') {
        // Jatos d'água brilhantes e halo luminoso
        const pulse = 0.5 + 0.5 * Math.sin(t * 4.5 + b.y);
        ag.ellipse(pt.x, pt.y - 6, 22 + pulse * 6, 11 + pulse * 3).fill({
          color: isNight ? 0x38bdf8 : 0x7dd3fc,
          alpha: isNight ? 0.28 : 0.14,
        });
        for (let j = 0; j < 4; j++) {
          const jAng = (j / 4) * Math.PI * 2 + t * 0.9;
          const jx = pt.x + Math.cos(jAng) * (10 + pulse * 6);
          const jy = pt.y - 16 - pulse * 10 + Math.sin(jAng) * 4;
          ag.circle(jx, jy, 2.2).fill({ color: j % 2 === 0 ? 0x7dd3fc : 0xfde047, alpha: 0.85 });
        }
      } else if (b.defId === 'prem_torre_fogos' && isNight) {
        // Fogos de artifício coloridos estourando no céu à noite!
        const cycle = (t * 0.52 + b.x * 0.19) % 1;
        const fx = pt.x + Math.sin(Math.floor(t * 0.52) * 3.1) * 28;
        const fy = pt.y - 88 - Math.cos(Math.floor(t * 0.52) * 2.3) * 18;
        const cols = [0xfbbf24, 0x38bdf8, 0xf472b6, 0x34d399];
        const col = cols[Math.floor(t * 0.52 + b.y) % cols.length];
        if (cycle < 0.25) {
          const rise = cycle / 0.25;
          ag.circle(pt.x + (fx - pt.x) * rise, pt.y - 26 + (fy - (pt.y - 26)) * rise, 2.6).fill({
            color: 0xfef08a,
            alpha: 0.92,
          });
        } else {
          const burst = (cycle - 0.25) / 0.75;
          const fade = Math.max(0, 1 - burst);
          for (let sp = 0; sp < 10; sp++) {
            const ang = (sp / 10) * Math.PI * 2;
            const dist = burst * 36;
            ag.circle(fx + Math.cos(ang) * dist, fy + Math.sin(ang) * dist * 0.78 + burst * 10, 2.4 * fade + 0.6).fill({
              color: col,
              alpha: fade * 0.92,
            });
          }
        }
      }
    }
  }

  private renderDisasterEffects(ag: Graphics, dtSec: number, isNight: boolean): void {
    const t = this.elapsedTime;
    const now = Date.now();

    // 7.0. Tremor de câmera suave ao impacto do meteoro (sem deslocar a câmera permanentemente)
    if (this.cameraShakeOffsetX !== 0 || this.cameraShakeOffsetY !== 0) {
      this.worldContainer.x -= this.cameraShakeOffsetX;
      this.worldContainer.y -= this.cameraShakeOffsetY;
      this.cameraShakeOffsetX = 0;
      this.cameraShakeOffsetY = 0;
    }
    if (this.cameraShakeTime > 0) {
      this.cameraShakeTime = Math.max(0, this.cameraShakeTime - dtSec);
      const amp = (this.cameraShakeTime / 0.55) * 9.5;
      this.cameraShakeOffsetX = (Math.random() - 0.5) * 2 * amp;
      this.cameraShakeOffsetY = (Math.random() - 0.5) * 2 * amp;
      this.worldContainer.x += this.cameraShakeOffsetX;
      this.worldContainer.y += this.cameraShakeOffsetY;
    }

    // 7.0b. Zona de Alerta de Radar (Pré-aviso antes do meteoro cair!)
    const pending = this.snapshot?.pendingDisasters;
    if (pending && pending.length > 0) {
      for (const p of pending) {
        const pt = gridToWorld(p.x, p.y);
        const remRatio = Math.max(0, Math.min(1, (p.impactAt - now) / 7000));
        const pulse = 0.5 + 0.5 * Math.sin(t * 10);
        // Área de perigo pulsante em vermelho
        ag.ellipse(pt.x, pt.y, 68, 36).fill({ color: 0xef4444, alpha: 0.14 + pulse * 0.12 });
        ag.ellipse(pt.x, pt.y, 68, 36).stroke({
          color: 0xf87171,
          width: 2.5,
          alpha: 0.55 + pulse * 0.4,
        });
        // Anel de travamento encolhendo até o impacto
        const lockRx = 14 + remRatio * 54;
        const lockRy = 7 + remRatio * 29;
        ag.ellipse(pt.x, pt.y, lockRx, lockRy).stroke({
          color: 0xfef08a,
          width: 2.2,
          alpha: 0.85,
        });
        // Mira central
        ag.moveTo(pt.x - 16, pt.y)
          .lineTo(pt.x + 16, pt.y)
          .moveTo(pt.x, pt.y - 9)
          .lineTo(pt.x, pt.y + 9)
          .stroke({ color: 0xfef08a, width: 1.8, alpha: 0.9 });
      }
    }

    // 7a. Queda de meteoros + onda de choque no impacto
    for (let i = this.meteorImpacts.length - 1; i >= 0; i--) {
      const m = this.meteorImpacts[i];
      if (m.progress < 1) {
        m.progress = Math.min(1, m.progress + dtSec * 1.1);
        const sx = m.x - 340;
        const sy = m.y - 460;
        const cx = sx + (m.x - sx) * m.progress;
        const cy = sy + (m.y - sy) * m.progress;
        const tailX = cx - (m.x - sx) * 0.24;
        const tailY = cy - (m.y - sy) * 0.24;

        // Sombra de aproximação no ponto de impacto
        ag.ellipse(m.x, m.y, 12 + m.progress * 18, 6 + m.progress * 10).fill({
          color: 0x0f172a,
          alpha: 0.15 + m.progress * 0.3,
        });
        // Cauda flamejante
        ag.moveTo(tailX, tailY).lineTo(cx, cy).stroke({ color: 0xef4444, width: 16, alpha: 0.45 });
        ag.moveTo(tailX + 26, tailY + 34).lineTo(cx, cy).stroke({ color: 0xf97316, width: 10, alpha: 0.78 });
        ag.moveTo(tailX + 44, tailY + 58).lineTo(cx, cy).stroke({ color: 0xfef08a, width: 5, alpha: 0.92 });
        // Núcleo incandescente
        ag.circle(cx, cy, 16).fill({ color: 0xf97316, alpha: 0.38 });
        ag.circle(cx, cy, 9.5).fill({ color: 0xfef08a, alpha: 0.92 });
        ag.circle(cx, cy, 5.2).fill({ color: 0xffffff, alpha: 1 });
      } else {
        if (!m.dustSpawned) {
          m.dustSpawned = true;
          this.cameraShakeTime = 0.55;
          triggerHaptic('meteor');
          playSound('meteor');
          this.spawnBuildDust(m.x, m.y, 95);
        }
        m.shockwave += dtSec * 1.25;
        const k = Math.max(0, 1 - m.shockwave);
        // Clarão de impacto
        if (k > 0.35) {
          ag.circle(m.x, m.y - 4, 24 + m.shockwave * 42).fill({
            color: 0xfef08a,
            alpha: (k - 0.35) * 0.95,
          });
        }
        // Onda de choque isométrica expansiva
        ag.ellipse(m.x, m.y, 18 + m.shockwave * 118, 10 + m.shockwave * 62).stroke({
          color: 0xf97316,
          width: 4.5 * k + 1,
          alpha: k * 0.82,
        });
        ag.ellipse(m.x, m.y, 12 + m.shockwave * 84, 7 + m.shockwave * 44).stroke({
          color: 0xfef08a,
          width: 2.5 * k + 0.8,
          alpha: k * 0.65,
        });
        // Faíscas radiais
        for (let s = 0; s < 8; s++) {
          const ang = (s / 8) * Math.PI * 2 + 0.3;
          const dist = 16 + m.shockwave * 76;
          ag.circle(m.x + Math.cos(ang) * dist, m.y + Math.sin(ang) * dist * 0.55 - k * 14, 2.6 * k + 0.8).fill({
            color: 0xfbbf24,
            alpha: k * 0.9,
          });
        }
        if (m.shockwave >= 1) {
          this.meteorImpacts.splice(i, 1);
        }
      }
    }

    // 7b. Desastres ativos persistentes no mapa
    const disasters = this.snapshot?.activeDisasters;
    if (!disasters || disasters.length === 0) return;

    for (const d of disasters) {
      const pt = gridToWorld(d.x, d.y);
      const px = pt.x;
      const py = pt.y;

      if (d.kind === 'meteor' || d.isRubble) {
        // Escombros de concreto e asfalto rachado nos lotes afetados
        const rubbleCoords = d.affectedCoords ?? [{ x: d.x, y: d.y }];
        for (const rc of rubbleCoords) {
          const rpt = gridToWorld(rc.x, rc.y);
          ag.ellipse(rpt.x, rpt.y + 2, 24, 12.5).fill({ color: 0x1c1917, alpha: 0.72 });
          // Blocos de alvenaria / escombros
          ag.rect(rpt.x - 11, rpt.y - 3, 7, 4.5).fill({ color: 0x78716c, alpha: 0.92 });
          ag.rect(rpt.x + 3, rpt.y - 1, 8, 4).fill({ color: 0x57534e, alpha: 0.92 });
          ag.rect(rpt.x - 4, rpt.y + 3, 6, 3.5).fill({ color: 0xa8a29e, alpha: 0.85 });
        }
        // Cratera central fumegante
        ag.ellipse(px, py + 2, 29, 15.5).fill({ color: 0x292524, alpha: 0.78 });
        ag.ellipse(px, py + 2, 22, 11.5)
          .fill({ color: 0x0c0a09, alpha: 0.88 })
          .stroke({ color: 0x57534e, width: 2, alpha: 0.75 });
        const emberPulse = 0.45 + 0.35 * Math.sin(t * 4.2 + d.x);
        ag.ellipse(px, py + 2, 11, 5.5).fill({ color: 0xea580c, alpha: emberPulse });
        ag.ellipse(px, py + 2, 5.5, 2.8).fill({ color: 0xfde047, alpha: emberPulse * 0.85 });
        // Fumaça subindo dos escombros
        for (let s = 0; s < 3; s++) {
          const phase = (t * 0.55 + s * 0.33 + d.x * 0.1) % 1;
          const sy = py - 4 - phase * 48;
          const sx = px + Math.sin(t * 1.8 + s * 2.1) * (4 + phase * 10);
          ag.circle(sx, sy, 5 + phase * 11).fill({
            color: 0x57534e,
            alpha: (1 - phase) * 0.44,
          });
        }
      } else if (d.kind === 'fire') {
        // Clarão quente do incêndio (mais forte à noite)
        ag.ellipse(px, py - 8, 34, 20).fill({
          color: 0xf97316,
          alpha: (isNight ? 0.36 : 0.2) + 0.08 * Math.sin(t * 11 + d.y),
        });
        // Línguas de fogo tremulantes
        for (let f = 0; f < 4; f++) {
          const fx = px + (f - 1.5) * 9.5;
          const fy = py - 6 - (f % 2) * 5;
          const flicker = 14 + Math.sin(t * 12 + f * 1.9 + d.x) * 5.5;
          ag.moveTo(fx - 7.5, fy)
            .quadraticCurveTo(fx - 3, fy - flicker * 1.1, fx, fy - flicker * 1.45)
            .quadraticCurveTo(fx + 3, fy - flicker * 1.1, fx + 7.5, fy)
            .closePath()
            .fill({ color: 0xef4444, alpha: 0.88 });
          ag.moveTo(fx - 4.8, fy)
            .quadraticCurveTo(fx, fy - flicker * 0.9, fx + 4.8, fy)
            .closePath()
            .fill({ color: 0xf97316, alpha: 0.92 });
          ag.circle(fx, fy - flicker * 0.35, 3.2).fill({ color: 0xfef08a, alpha: 0.95 });
        }
        // Plumas de fumaça escura
        for (let s = 0; s < 3; s++) {
          const phase = (t * 0.65 + s * 0.33 + d.y * 0.1) % 1;
          const sy = py - 24 - phase * 56;
          const sx = px + Math.sin(t * 2.2 + s * 2.3) * (5 + phase * 12);
          ag.circle(sx, sy, 6 + phase * 12).fill({
            color: 0x1e293b,
            alpha: (1 - phase) * 0.5,
          });
        }
        // Barra de risco de desabamento sobre o prédio em chamas
        if (d.burnDeadlineAt && d.burnDurationMs && d.burnDurationMs > 0) {
          const rem = Math.max(0, Math.min(1, (d.burnDeadlineAt - now) / d.burnDurationMs));
          const bw = 42;
          const bx = px - bw / 2;
          const by = py - 58;
          ag.roundRect(bx - 1, by - 1, bw + 2, 7, 3).fill({ color: 0x0f172a, alpha: 0.85 });
          ag.roundRect(bx, by, Math.max(2, bw * rem), 5, 2.5).fill({
            color: rem > 0.4 ? 0xf97316 : 0xef4444,
            alpha: 0.95,
          });
        }
      } else if (d.kind === 'windstorm') {
        // Funil de vendaval girando suavemente
        ag.ellipse(px, py + 4, 28, 14).fill({ color: 0x94a3b8, alpha: 0.24 });
        for (let r = 0; r < 6; r++) {
          const ratio = r / 5;
          const sway = Math.sin(t * 5.2 + r * 0.75 + d.x) * (4 + ratio * 10);
          const ry = py - 6 - r * 13;
          const rx = 10 + ratio * 22;
          ag.ellipse(px + sway, ry, rx, rx * 0.42).stroke({
            color: 0xe2e8f0,
            width: 2.2 - ratio * 0.5,
            alpha: 0.55 - ratio * 0.22,
          });
        }
        // Folhas/detritos orbitando
        for (let k = 0; k < 5; k++) {
          const ang = t * 6.5 + k * 1.25;
          const h = 10 + ((t * 28 + k * 15) % 62);
          const rad = 12 + (h / 62) * 20;
          ag.circle(px + Math.cos(ang) * rad, py - h, 2.2).fill({
            color: 0xcbd5e1,
            alpha: 0.75,
          });
        }
      } else if (d.kind === 'storm') {
        // Nuvem carregada + faíscas elétricas intermitentes
        ag.ellipse(px, py - 56, 36, 15).fill({ color: 0x1e293b, alpha: 0.52 });
        ag.ellipse(px - 14, py - 52, 22, 11).fill({ color: 0x334155, alpha: 0.48 });
        const zapCycle = (t * 2.4 + d.x * 0.37) % 1;
        if (zapCycle < 0.24) {
          const zig = Math.sin(t * 40) * 7;
          ag.moveTo(px + zig * 0.4, py - 48)
            .lineTo(px - 8 + zig, py - 28)
            .lineTo(px + 6 + zig * 0.5, py - 16)
            .lineTo(px - 2, py + 2)
            .stroke({ color: 0x38bdf8, width: 4.2, alpha: 0.65 });
          ag.moveTo(px + zig * 0.4, py - 48)
            .lineTo(px - 8 + zig, py - 28)
            .lineTo(px + 6 + zig * 0.5, py - 16)
            .lineTo(px - 2, py + 2)
            .stroke({ color: 0xf8fafc, width: 1.8, alpha: 0.96 });
          ag.ellipse(px, py + 2, 18, 9).fill({ color: 0x7dd3fc, alpha: 0.35 });
        }
      }
    }
  }

  private spawnBuildDust(wx: number, wy: number, spanW: number): void {
    const count = 8;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const dist = spanW * (0.2 + Math.random() * 0.22);
      this.dustPuffs.push({
        x: wx + Math.cos(ang) * dist,
        y: wy + Math.sin(ang) * dist * 0.5,
        vx: Math.cos(ang) * (18 + Math.random() * 16),
        vy: Math.sin(ang) * 8 - 10 - Math.random() * 10,
        r: 5 + Math.random() * 6,
        age: 0,
        life: 0.45 + Math.random() * 0.2,
      });
    }
  }

  private updateBuildEffects(dtSec: number): void {
    // Bounce elástico de encaixe ao construir/evoluir
    for (const [uid, anim] of this.buildPops.entries()) {
      anim.elapsed += dtSec;
      const t = Math.min(1, anim.elapsed / anim.duration);
      if (t >= 1) {
        anim.container.scale.set(1, 1);
        this.buildPops.delete(uid);
      } else {
        // Curva suave com leve overshoot em t=0.6
        const sy = t < 0.6 ? 0.78 + (t / 0.6) * 0.28 : 1.06 - ((t - 0.6) / 0.4) * 0.06;
        const sx = 1 + (1 - sy) * 0.25;
        anim.container.scale.set(sx, sy);
      }
    }

    // Partículas sutis de poeira no solo
    const g = this.buildFxGfx;
    g.clear();
    if (this.dustPuffs.length === 0) return;
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const p = this.dustPuffs[i];
      p.age += dtSec;
      if (p.age >= p.life) {
        this.dustPuffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      const k = 1 - p.age / p.life;
      g.circle(p.x, p.y, p.r * (1 + (1 - k) * 0.85)).fill({
        color: 0xf1f5f9,
        alpha: k * 0.36,
      });
    }
  }

  /**
   * Helper de prisma 3D orientado na direção do movimento (ux, uy) para veículos detalhados.
   */
  private drawOrientedPrism(
    g: Graphics,
    cx: number,
    cy: number,
    ux: number,
    uy: number,
    fLen: number,
    bLen: number,
    halfW: number,
    z0: number,
    z1: number,
    topCol: number,
    sideCol: number,
    endCol: number,
    strokeCol = 0x1e293b
  ): void {
    const px = -uy;
    const py = ux;

    const fl0x = cx + ux * fLen + px * halfW;
    const fl0y = cy + uy * fLen + py * halfW - z0;
    const fr0x = cx + ux * fLen - px * halfW;
    const fr0y = cy + uy * fLen - py * halfW - z0;
    const br0x = cx - ux * bLen - px * halfW;
    const br0y = cy - uy * bLen - py * halfW - z0;
    const bl0x = cx - ux * bLen + px * halfW;
    const bl0y = cy - uy * bLen + py * halfW - z0;

    const dz = z1 - z0;
    const fl1y = fl0y - dz;
    const fr1y = fr0y - dz;
    const br1y = br0y - dz;
    const bl1y = bl0y - dz;

    if (py >= 0) {
      g.poly([fl0x, fl0y, bl0x, bl0y, bl0x, bl1y, fl0x, fl1y])
        .fill({ color: sideCol })
        .stroke({ color: strokeCol, width: 0.7 });
    } else {
      g.poly([fr0x, fr0y, br0x, br0y, br0x, br1y, fr0x, fr1y])
        .fill({ color: sideCol })
        .stroke({ color: strokeCol, width: 0.7 });
    }

    if (uy >= 0) {
      g.poly([fl0x, fl0y, fr0x, fr0y, fr0x, fr1y, fl0x, fl1y])
        .fill({ color: endCol })
        .stroke({ color: strokeCol, width: 0.7 });
    } else {
      g.poly([bl0x, bl0y, br0x, br0y, br0x, br1y, bl0x, bl1y])
        .fill({ color: endCol })
        .stroke({ color: strokeCol, width: 0.7 });
    }

    g.poly([fl0x, fl1y, fr0x, fr1y, br0x, br1y, bl0x, bl1y])
      .fill({ color: topCol })
      .stroke({ color: strokeCol, width: 0.75 });
  }

  /**
   * Renderiza veículos isométricos 3D detalhados (Sedans, SUVs, Táxis, Caminhões Baú e Ônibus).
   */
  private drawVehicle3D(
    g: Graphics,
    cl: Graphics,
    v: TrafficVehicle,
    wx: number,
    wy: number,
    ux: number,
    uy: number,
    isNight: boolean
  ): void {
    const px = -uy;
    const py = ux;
    const baseCol = v.color;
    const sideDark = shadeColor(baseCol, 0.76);
    const endDark = shadeColor(baseCol, 0.65);
    const roofLight = shadeColor(baseCol, 1.08);
    const glassCol = isNight ? 0x93c5fd : 0x38bdf8;
    const glassSide = isNight ? 0x60a5fa : 0x1e3a5f;
    const wheelSide = py >= 0 ? 1 : -1;

    if (v.kind === 'military_transport') {
      const fLen = 9.4;
      const bLen = 9.6;
      const hw = 3.6;
      g.ellipse(wx + 1.8, wy + 2.8, 11.8, 5.1).fill({ color: 0x111a14, alpha: 0.38 });
      // 3 eixos táticos pesados com calotas verde-oliva
      for (const axle of [-6.4, -2.6, 5.8]) {
        const wpx = wx + ux * axle + px * hw * wheelSide * 0.94;
        const wpy = wy + uy * axle + py * hw * wheelSide * 0.94;
        g.ellipse(wpx, wpy + 0.5, 2.2, 1.5).fill({ color: 0x111827 });
        g.ellipse(wpx, wpy + 0.4, 0.9, 0.65).fill({ color: 0x5c6648 });
      }
      // Chassi reforçado + para-choque frontal blindado
      this.drawOrientedPrism(g, wx, wy, ux, uy, fLen, bLen, hw, 1.0, 3.2, 0x556043, 0x3e4731, 0x2c3323, 0x1a2016);
      // Carroceria militar com lona arqueada e nervuras transversais
      const bedX = wx - ux * 2.8;
      const bedY = wy - uy * 2.8;
      this.drawOrientedPrism(g, bedX, bedY, ux, uy, 5.4, 6.6, hw - 0.1, 3.2, 8.2, 0x6f7a57, 0x545e41, 0x414a32, 0x262d1e);
      for (const rib of [-4.2, -1.4, 1.4, 3.8]) {
        const rx = bedX + ux * rib;
        const ry = bedY + uy * rib - 8.25;
        g.moveTo(rx + px * (hw - 0.3), ry + py * (hw - 0.3))
          .lineTo(rx - px * (hw - 0.3), ry - py * (hw - 0.3))
          .stroke({ color: 0x3b442d, width: 1.0, alpha: 0.75 });
      }
      // Cabine blindada frontal com para-brisa inclinado e estrela tática discreta
      const cabX = wx + ux * 5.6;
      const cabY = wy + uy * 5.6;
      this.drawOrientedPrism(g, cabX, cabY, ux, uy, 3.2, 2.5, hw - 0.35, 3.2, 7.2, 0x616d4d, 0x49533a, 0x38402c, 0x1e2418);
      g.poly([
        cabX + ux * 2.3 + px * 2.2, cabY + uy * 2.3 + py * 2.2 - 7.0,
        cabX + ux * 2.3 - px * 2.2, cabY + uy * 2.3 - py * 2.2 - 7.0,
        cabX + ux * 3.3 - px * 2.2, cabY + uy * 3.3 - py * 2.2 - 4.7,
        cabX + ux * 3.3 + px * 2.2, cabY + uy * 3.3 + py * 2.2 - 4.7,
      ]).fill({ color: isNight ? 0x64748b : 0x7da1b3 });
      this.drawVehicleLights(g, cl, wx, wy, ux, uy, fLen, bLen, 2.2, 2.7, isNight);
      return;
    }
    if (v.kind === 'fire' || v.kind === 'works') {
      const isFire = v.kind === 'fire';
      const fLen = 9.0;
      const bLen = 9.2;
      const hw = 3.6;
      g.ellipse(wx + 1.8, wy + 2.8, 11.2, 5.0).fill({ color: 0x0f172a, alpha: 0.36 });
      this.drawOrientedPrism(
        g,
        wx,
        wy,
        ux,
        uy,
        fLen,
        bLen,
        hw,
        1.2,
        isFire ? 7.6 : 6.6,
        isFire ? 0xef4444 : 0xfbbf24,
        isFire ? 0xb91c1c : 0xd97706,
        isFire ? 0x991b1b : 0xb45309
      );
      if (isFire) {
        // Escada prateada no teto do caminhão de bombeiros
        this.drawOrientedPrism(g, wx - ux * 1.5, wy - uy * 1.5, ux, uy, 4.5, 5.2, 1.3, 7.6, 8.9, 0xe2e8f0, 0x94a3b8, 0x64748b);
      } else {
        // Cabine branca do caminhão de obras
        this.drawOrientedPrism(g, wx + ux * 5.2, wy + uy * 5.2, ux, uy, 3.0, 2.4, hw - 0.3, 2.4, 7.2, 0xf8fafc, 0xcbd5e1, 0x94a3b8);
      }
      const flash = Math.sin(this.elapsedTime * 12 + v.id) > 0;
      const beaconCol = isFire ? (flash ? 0xff2222 : 0xfef08a) : (flash ? 0xf59e0b : 0xfef08a);
      const bx = wx + ux * 4.8;
      const by = wy + uy * 4.8 - (isFire ? 8.8 : 7.8);
      g.circle(bx, by, 2.1).fill({ color: beaconCol });
      cl.circle(bx, by, isNight ? 10 : 5).fill({ color: beaconCol, alpha: isNight ? 0.34 : 0.22 });
      this.drawVehicleLights(g, cl, wx, wy, ux, uy, fLen, bLen, 2.1, 3.0, isNight);
      return;
    }

    if (v.kind === 'ambulance') {
      const fLen = 8.2;
      const bLen = 8.2;
      const hw = 3.4;
      g.ellipse(wx + 1.6, wy + 2.5, 9.8, 4.4).fill({ color: 0x0f172a, alpha: 0.35 });
      this.drawOrientedPrism(g, wx, wy, ux, uy, fLen, bLen, hw, 1.1, 6.8, 0xf8fafc, 0xe2e8f0, 0xcbd5e1);
      // Faixa vermelha lateral + cruz de emergência
      this.drawOrientedPrism(g, wx, wy, ux, uy, fLen - 0.3, bLen - 0.3, hw + 0.05, 3.0, 4.1, 0xef4444, 0xdc2626, 0xb91c1c, 0x991b1b);
      const flash = Math.sin(this.elapsedTime * 13 + v.id) > 0;
      const bx = wx + ux * 3.6;
      const by = wy + uy * 3.6 - 7.6;
      g.circle(bx, by, 1.9).fill({ color: flash ? 0xef4444 : 0xf8fafc });
      cl.circle(bx, by, isNight ? 9 : 4.5).fill({ color: 0xef4444, alpha: flash ? 0.34 : 0.12 });
      this.drawVehicleLights(g, cl, wx, wy, ux, uy, fLen, bLen, 1.9, 2.6, isNight);
      return;
    }

    if (v.kind === 'police') {
      const fLen = 7.0;
      const bLen = 6.6;
      const hw = 3.2;
      g.ellipse(wx + 1.5, wy + 2.3, 8.4, 4.0).fill({ color: 0x0f172a, alpha: 0.34 });
      this.drawOrientedPrism(g, wx, wy, ux, uy, fLen, bLen, hw, 1.0, 3.7, 0x1e3a8a, 0x172554, 0x0f172a);
      this.drawOrientedPrism(g, wx, wy, ux, uy, 2.6, 4.0, hw - 0.5, 3.7, 6.2, 0xf8fafc, glassSide, glassCol);
      const flash = Math.sin(this.elapsedTime * 14 + v.id) > 0;
      const bx1 = wx + px * 1.4;
      const by1 = wy + py * 1.4 - 6.8;
      const bx2 = wx - px * 1.4;
      const by2 = wy - py * 1.4 - 6.8;
      g.circle(bx1, by1, 1.5).fill({ color: flash ? 0xef4444 : 0x3b82f6 });
      g.circle(bx2, by2, 1.5).fill({ color: flash ? 0x3b82f6 : 0xef4444 });
      cl.circle(wx, wy - 6.8, isNight ? 10 : 5).fill({
        color: flash ? 0xef4444 : 0x38bdf8,
        alpha: isNight ? 0.34 : 0.22,
      });
      this.drawVehicleLights(g, cl, wx, wy, ux, uy, fLen, bLen, 1.7, 2.4, isNight);
      return;
    }

    if (v.kind === 'bus') {
      const fLen = 10.5;
      const bLen = 10.5;
      const hw = 3.7;
      g.ellipse(wx + 1.8, wy + 2.8, 12.2, 5.2).fill({ color: 0x0f172a, alpha: 0.36 });
      for (const offset of [-6.2, 6.2]) {
        const wpx = wx + ux * offset + px * hw * wheelSide * 0.92;
        const wpy = wy + uy * offset + py * hw * wheelSide * 0.92;
        g.ellipse(wpx, wpy + 0.5, 2.2, 1.4).fill({ color: 0x111827 });
      }
      this.drawOrientedPrism(g, wx, wy, ux, uy, fLen, bLen, hw, 1.2, 4.4, baseCol, sideDark, endDark);
      const busWindowCol = isNight ? 0xfef08a : 0x7dd3fc;
      this.drawOrientedPrism(g, wx, wy, ux, uy, fLen - 0.3, bLen - 0.3, hw - 0.15, 4.4, 7.6, 0xf8fafc, busWindowCol, shadeColor(busWindowCol, 0.8), 0x334155);
      this.drawOrientedPrism(g, wx, wy, ux, uy, 4.0, 4.0, 2.1, 7.6, 8.9, 0xe2e8f0, 0x94a3b8, 0x94a3b8, 0x64748b);
      this.drawVehicleLights(g, cl, wx, wy, ux, uy, fLen, bLen, 2.1, 2.6, isNight);
      return;
    }

    if (v.kind === 'truck' || v.kind === 'garbage') {
      const fLen = 9.0;
      const bLen = 9.2;
      const hw = 3.6;
      g.ellipse(wx + 1.8, wy + 2.8, 11.0, 4.9).fill({ color: 0x0f172a, alpha: 0.36 });
      for (const offset of [-5.8, 5.2]) {
        const wpx = wx + ux * offset + px * hw * wheelSide * 0.92;
        const wpy = wy + uy * offset + py * hw * wheelSide * 0.92;
        g.ellipse(wpx, wpy + 0.5, 2.2, 1.4).fill({ color: 0x111827 });
      }
      this.drawOrientedPrism(g, wx, wy, ux, uy, fLen - 0.4, bLen - 0.4, hw - 0.2, 1.0, 2.6, 0x334155, 0x1e293b, 0x1e293b);

      const drawCargo = () => {
        const bx = wx - ux * 2.5;
        const by = wy - uy * 2.5;
        this.drawOrientedPrism(g, bx, by, ux, uy, 5.4, 6.6, hw, 2.6, 9.2, 0xf8fafc, 0xdbe4ef, 0xcbd5e1, 0x475569);
        const sx1 = bx + ux * 4.8 + px * hw * wheelSide;
        const sy1 = by + uy * 4.8 + py * hw * wheelSide - 5.4;
        const sx2 = bx - ux * 5.8 + px * hw * wheelSide;
        const sy2 = by - uy * 5.8 + py * hw * wheelSide - 5.4;
        g.moveTo(sx1, sy1).lineTo(sx2, sy2).stroke({ color: baseCol, width: 1.8 });
      };
      const drawCab = () => {
        const fx = wx + ux * 5.8;
        const fy = wy + uy * 5.8;
        this.drawOrientedPrism(g, fx, fy, ux, uy, 3.1, 2.5, hw - 0.35, 2.4, 5.4, roofLight, sideDark, endDark);
        this.drawOrientedPrism(g, fx, fy, ux, uy, 2.6, 2.2, hw - 0.55, 5.4, 7.8, roofLight, glassSide, glassCol);
      };

      if (uy >= 0) {
        drawCargo();
        drawCab();
      } else {
        drawCab();
        drawCargo();
      }

      this.drawVehicleLights(g, cl, wx, wy, ux, uy, fLen, bLen, 2.1, 3.2, isNight);
      return;
    }

    const isSuv = v.kind === 'suv';
    const fLen = isSuv ? 7.8 : 7.4;
    const bLen = isSuv ? 7.4 : 6.9;
    const hw = isSuv ? 3.5 : 3.2;
    const bodyH = isSuv ? 4.3 : 3.6;
    const cabinH = isSuv ? 7.3 : 6.2;

    // Sombra suave de contato no asfalto
    g.ellipse(wx + 1.5, wy + 2.3, fLen + 1.8, hw + 1.1).fill({ color: 0x0f172a, alpha: 0.36 });

    // Rodas com pneu escuro e roda esportiva prateada
    for (const offset of [-4.4, 4.3]) {
      const wpx = wx + ux * offset + px * hw * wheelSide * 0.92;
      const wpy = wy + uy * offset + py * hw * wheelSide * 0.92;
      g.ellipse(wpx, wpy + 0.45, 2.1, 1.35).fill({ color: 0x0f172a });
      g.ellipse(wpx, wpy + 0.4, 0.95, 0.62).fill({ color: 0xcbd5e1 });
    }

    // Saia inferior / para-choque escuro discreto
    this.drawOrientedPrism(g, wx, wy, ux, uy, fLen + 0.25, bLen + 0.2, hw - 0.05, 0.9, 1.7, 0x1e293b, 0x0f172a, 0x0f172a, 0x0f172a);
    // Carroceria principal com brilho metálico no capô
    this.drawOrientedPrism(g, wx, wy, ux, uy, fLen, bLen, hw, 1.6, bodyH, roofLight, sideDark, endDark, 0x1e293b);

    // Friso de reflexo solar suave no capô frontal
    g.moveTo(wx + ux * (fLen - 0.8) + px * (hw * 0.45), wy + uy * (fLen - 0.8) + py * (hw * 0.45) - bodyH - 0.1)
      .lineTo(wx + ux * 2.8 + px * (hw * 0.45), wy + uy * 2.8 + py * (hw * 0.45) - bodyH - 0.1)
      .stroke({ color: 0xffffff, width: 1.0, alpha: isNight ? 0.14 : 0.34 });

    // Cabine com janelas laterais divididas + para-brisa dianteiro e traseiro inclinados
    const cabF = isSuv ? 3.2 : 2.3;
    const cabB = isSuv ? 5.9 : 4.2;
    this.drawOrientedPrism(
      g,
      wx,
      wy,
      ux,
      uy,
      cabF,
      cabB,
      hw - 0.52,
      bodyH,
      cabinH,
      shadeColor(baseCol, 1.12),
      glassSide,
      glassCol,
      0x1e293b
    );

    const roofFront = cabF - 0.7;
    const glassWidth = hw - 0.75;
    // Para-brisa dianteiro inclinado com brilho de céu
    g.poly([
      wx + ux * roofFront + px * glassWidth, wy + uy * roofFront + py * glassWidth - cabinH,
      wx + ux * roofFront - px * glassWidth, wy + uy * roofFront - py * glassWidth - cabinH,
      wx + ux * (cabF + 1.5) - px * glassWidth, wy + uy * (cabF + 1.5) - py * glassWidth - bodyH,
      wx + ux * (cabF + 1.5) + px * glassWidth, wy + uy * (cabF + 1.5) + py * glassWidth - bodyH,
    ]).fill({ color: isNight ? 0x60a5fa : 0xbae6fd, alpha: 0.92 })
      .stroke({ color: 0x1e293b, width: 0.75 });

    // Vidro traseiro inclinado
    const roofBack = cabB - 0.6;
    g.poly([
      wx - ux * roofBack + px * glassWidth, wy - uy * roofBack + py * glassWidth - cabinH,
      wx - ux * roofBack - px * glassWidth, wy - uy * roofBack - py * glassWidth - cabinH,
      wx - ux * (cabB + 1.1) - px * glassWidth, wy - uy * (cabB + 1.1) - py * glassWidth - bodyH,
      wx - ux * (cabB + 1.1) + px * glassWidth, wy - uy * (cabB + 1.1) + py * glassWidth - bodyH,
    ]).fill({ color: isNight ? 0x475569 : 0x64748b, alpha: 0.88 })
      .stroke({ color: 0x1e293b, width: 0.7 });

    // Coluna B dividindo as janelas laterais
    const pillarX = wx - ux * 0.6 + px * (hw - 0.5) * wheelSide;
    const pillarY = wy - uy * 0.6 + py * (hw - 0.5) * wheelSide;
    g.moveTo(pillarX, pillarY - bodyH).lineTo(pillarX, pillarY - cabinH).stroke({ color: endDark, width: 1.1 });

    // Rack de teto prateado discreto em SUVs
    if (isSuv) {
      for (const side of [-1, 1]) {
        const rx1 = wx + ux * (cabF - 0.6) + px * (hw - 1.1) * side;
        const ry1 = wy + uy * (cabF - 0.6) + py * (hw - 1.1) * side - cabinH - 0.4;
        const rx2 = wx - ux * (cabB - 0.6) + px * (hw - 1.1) * side;
        const ry2 = wy - uy * (cabB - 0.6) + py * (hw - 1.1) * side - cabinH - 0.4;
        g.moveTo(rx1, ry1).lineTo(rx2, ry2).stroke({ color: 0xcbd5e1, width: 1.0 });
      }
    }

    if (v.kind === 'taxi') {
      const tx = wx - ux * 0.5;
      const ty = wy - uy * 0.5;
      this.drawOrientedPrism(g, tx, ty, ux, uy, 1.1, 1.1, 1.4, cabinH, cabinH + 1.7, 0xfef08a, 0xf59e0b, 0xf59e0b, 0x78350f);
    }

    this.drawVehicleLights(g, cl, wx, wy, ux, uy, fLen, bLen, 1.85, 2.5, isNight);
  }

  private drawVehicleLights(
    g: Graphics,
    cl: Graphics,
    wx: number,
    wy: number,
    ux: number,
    uy: number,
    fLen: number,
    bLen: number,
    lateralOff: number,
    zHeight: number,
    isNight: boolean
  ): void {
    const px = -uy;
    const py = ux;

    const hl1x = wx + ux * (fLen + 0.3) + px * lateralOff;
    const hl1y = wy + uy * (fLen + 0.3) + py * lateralOff - zHeight;
    const hl2x = wx + ux * (fLen + 0.3) - px * lateralOff;
    const hl2y = wy + uy * (fLen + 0.3) - py * lateralOff - zHeight;
    g.circle(hl1x, hl1y, 1.15).fill({ color: 0xfef9c3 });
    g.circle(hl2x, hl2y, 1.15).fill({ color: 0xfef9c3 });

    const tl1x = wx - ux * (bLen + 0.2) + px * lateralOff;
    const tl1y = wy - uy * (bLen + 0.2) + py * lateralOff - zHeight;
    const tl2x = wx - ux * (bLen + 0.2) - px * lateralOff;
    const tl2y = wy - uy * (bLen + 0.2) - py * lateralOff - zHeight;
    g.circle(tl1x, tl1y, 1.1).fill({ color: 0xef4444 });
    g.circle(tl2x, tl2y, 1.1).fill({ color: 0xef4444 });

    if (isNight) {
      const hx = wx + ux * (fLen + 0.5);
      const hy = wy + uy * (fLen + 0.5) - 1.2;
      const beamLen = 22;
      const spread = 7.2;
      // Cone externo suave dos faróis (aditivo)
      cl.poly([
        hx,
        hy,
        hx + ux * beamLen + px * spread,
        hy + uy * beamLen + py * spread,
        hx + ux * beamLen - px * spread,
        hy + uy * beamLen - py * spread,
      ]).fill({ color: 0xfef3c7, alpha: 0.16 });
      // Núcleo mais brilhante próximo ao farol
      cl.poly([
        hx,
        hy,
        hx + ux * (beamLen * 0.52) + px * (spread * 0.5),
        hy + uy * (beamLen * 0.52) + py * (spread * 0.5),
        hx + ux * (beamLen * 0.52) - px * (spread * 0.5),
        hy + uy * (beamLen * 0.52) - py * (spread * 0.5),
      ]).fill({ color: 0xffffff, alpha: 0.18 });
      // Brilho suave das lanternas traseiras vermelhas
      cl.circle(tl1x, tl1y, 2.4).fill({ color: 0xef4444, alpha: 0.28 });
      cl.circle(tl2x, tl2y, 2.4).fill({ color: 0xef4444, alpha: 0.28 });
    }
  }

  private syncBusLineRunners(busLines: BusLine[]): void {
    const activeIds = new Set<string>();
    const existingById = new Map(this.busRunners.map((r) => [r.lineId, r]));
    const nextRunners: BusLineRunner[] = [];

    for (const line of busLines) {
      if (!line.routeCoords || line.routeCoords.length < 2) continue;
      activeIds.add(line.id);
      const col = Number.parseInt(line.color.replace('#', ''), 16) || 0x38bdf8;
      const prev = existingById.get(line.id);
      if (prev && prev.route.length === line.routeCoords.length) {
        prev.color = col;
        prev.route = line.routeCoords;
        nextRunners.push(prev);
      } else {
        nextRunners.push({
          lineId: line.id,
          color: col,
          route: line.routeCoords,
          idx: 0,
          dir: 1,
          t: 0.1,
          pauseTimer: 0,
        });
      }
    }
    this.busRunners = nextRunners;
    void activeIds;
  }

  private getVehicleNeighbors(x: number, y: number): Array<{ x: number; y: number }> {
    return (this.roadAdjacency.get(`${x},${y}`) ?? []).filter(
      (node) => this.roadVariantByKey.get(`${node.x},${node.y}`) !== 'boardwalk'
    );
  }

  private getSidewalkNeighbors(x: number, y: number) {
    const key = `${x},${y}`;
    const road = this.roadVariantByKey.get(key);
    if (!road || !SIDEWALK_ROADS.has(road)) return [];
    return (this.roadAdjacency.get(key) ?? []).filter((node) => {
      const neighbor = this.roadVariantByKey.get(`${node.x},${node.y}`);
      return neighbor !== undefined && SIDEWALK_ROADS.has(neighbor);
    });
  }

  private findSidewalkRoute(
    startX: number,
    startY: number,
    targetKeys: Set<string>,
    maxDepth = 26
  ): Array<{ x: number; y: number }> | null {
    const startKey = `${startX},${startY}`;
    const queue: Array<{ x: number; y: number; depth: number }> = [{ x: startX, y: startY, depth: 0 }];
    const parent = new Map<string, string | null>([[startKey, null]]);
    let head = 0;

    while (head < queue.length) {
      const cur = queue[head++];
      const ck = `${cur.x},${cur.y}`;
      if (cur.depth > 0 && targetKeys.has(ck)) {
        const path: Array<{ x: number; y: number }> = [];
        let trace: string | null | undefined = ck;
        while (trace) {
          const [tx, ty] = trace.split(',').map(Number);
          path.push({ x: tx, y: ty });
          trace = parent.get(trace);
        }
        path.reverse();
        return path;
      }
      if (cur.depth >= maxDepth) continue;
      const nbs = this.getSidewalkNeighbors(cur.x, cur.y);
      for (const nb of nbs) {
        const nk = `${nb.x},${nb.y}`;
        if (parent.has(nk)) continue;
        parent.set(nk, ck);
        queue.push({ x: nb.x, y: nb.y, depth: cur.depth + 1 });
      }
    }
    return null;
  }

  private syncPedestrians(): void {
    const segments = this.roadNodes.flatMap((node) => {
      const neighbors = this.getSidewalkNeighbors(node.x, node.y);
      return neighbors.length ? [{ node, neighbors }] : [];
    });

    // Identifica nós de calçada/calçadão ligados a Moradias (origem) e a Comércio/Lazer/Transporte/Orla (destinos)
    const homeMap = new Map<string, { x: number; y: number }>();
    const destMap = new Map<string, { x: number; y: number }>();
    const buildings = this.snapshot?.buildings ?? {};
    const sidewalkSet = new Set(segments.map((s) => `${s.node.x},${s.node.y}`));
    this.homeEntrances.clear();
    this.destinationEntrances.clear();

    for (const seg of segments) {
      const k = `${seg.node.x},${seg.node.y}`;
      if (this.roadVariantByKey.get(k) === 'boardwalk') {
        destMap.set(k, seg.node);
      }
    }

    for (const b of Object.values(buildings)) {
      const def = BUILDING_MAP[b.defId];
      if (!def || def.isRoad || b.workMode === 'new') continue;
      const isHome = def.category === 'residential';
      const isDest =
        def.category === 'industrial' ||
        def.serviceType === 'education' ||
        def.category === 'commercial' ||
        def.category === 'leisure' ||
        def.category === 'services' ||
        def.id === 'infra_bus_stop' ||
        def.id === 'infra_train_station' ||
        def.id === 'infra_floating_marina' ||
        def.id === 'deco_quiosque_flutuante' ||
        def.id === 'deco_fonte_classica' ||
        def.id === 'deco_quiosque';
      if (!isHome && !isDest) continue;

      const { w, h } = getBuildingFootprint(def);
      for (const { x: gx, y: gy } of getFootprintPerimeterNeighbors(b.x, b.y, w, h, this.snapshot?.mapSize ?? MAP_SIZE)) {
          const k = `${gx},${gy}`;
          if (!sidewalkSet.has(k)) continue;
          if (isHome) homeMap.set(k, { x: gx, y: gy });
          if (isDest) destMap.set(k, { x: gx, y: gy });
          const nearestX = Math.max(b.x, Math.min(gx, b.x + w - 1));
          const nearestY = Math.max(b.y, Math.min(gy, b.y + h - 1));
          const entrance = gridToWorld(gx + (nearestX - gx) * 0.82, gy + (nearestY - gy) * 0.82);
          if (isHome) this.homeEntrances.set(k, entrance);
          if (isDest && !def.canBuildOnWater) this.destinationEntrances.set(k, entrance);
      }
    }

    this.pedHomeNodes = Array.from(homeMap.values());
    const destKeySet = new Set(destMap.keys());
    this.pedestrianDestinations = destKeySet;

    // Proporção realista: 1 pessoa por casa construída (5 casas = 5 pessoas andando!)
    const residentialCount = Object.values(this.snapshot?.buildings ?? {}).filter(
      (b) => BUILDING_MAP[b.defId]?.category === 'residential'
    ).length;
    const maxPedestrians = this.graphicsSettings.quality === 'low' ? 20 : (this.graphicsSettings.quality === 'high' || this.graphicsSettings.quality === 'ultra') ? 72 : 44;
    const count = Math.min(maxPedestrians, residentialCount);
    this.pedestrians = this.pedestrians.filter((ped) =>
      this.getSidewalkNeighbors(ped.currX, ped.currY).some(({ x, y }) => x === ped.nextX && y === ped.nextY)
    ).slice(0, count);

    for (let i = this.pedestrians.length; i < count; i++) {
      // Prioriza moradores saindo de perto das casas em direção a comércio/lazer/transporte/orla
      let startNode: { x: number; y: number } | null = null;
      let route: Array<{ x: number; y: number }> | null = null;

      if (this.pedHomeNodes.length > 0 && destKeySet.size > 0) {
        startNode = this.pedHomeNodes[i % this.pedHomeNodes.length];
        route = this.findSidewalkRoute(startNode.x, startNode.y, destKeySet, 24);
      }

      if (route && route.length >= 2) {
        this.pedestrians.push({
          currX: route[0].x,
          currY: route[0].y,
          nextX: route[1].x,
          nextY: route[1].y,
          progress: (i * 0.31 + 0.15) % 1,
          side: i % 2 === 0 ? 1 : -1,
          speed: 0.13 + (i % 5) * 0.015,
          shirtColor: PEDESTRIAN_SHIRTS[i % PEDESTRIAN_SHIRTS.length],
          pantsColor: i % 2 === 0 ? 0x34465e : 0x42523b,
          phase: i * 1.7,
          route,
          routeIdx: 1,
          pauseTimer: 0,
          headingHome: false,
          homeKey: `${route[0].x},${route[0].y}`,
        });
      } else {
        const { node, neighbors } = segments[Math.floor((i + 0.5) * segments.length / count)];
        const next = neighbors[i % neighbors.length];
        this.pedestrians.push({
          currX: node.x,
          currY: node.y,
          nextX: next.x,
          nextY: next.y,
          progress: (i * 0.31 + 0.3) % 1,
          side: i % 2 === 0 ? 1 : -1,
          speed: 0.13 + (i % 5) * 0.015,
          shirtColor: PEDESTRIAN_SHIRTS[i % PEDESTRIAN_SHIRTS.length],
          pantsColor: i % 2 === 0 ? 0x34465e : 0x42523b,
          phase: i * 1.7,
          pauseTimer: 0,
        });
      }
    }
  }

  private syncFerryRoutes(
    buildings: Record<string, PlacedBuilding>,
    tiles: TileData[],
    mapSize: number
  ): void {
    const piers = Object.values(buildings)
      .filter((b) => b.defId === 'infra_floating_marina' || b.defId === 'infra_ferry_boat')
      .sort((a, b) => a.uid.localeCompare(b.uid));
    const sig = piers.map((p) => `${p.uid}:${p.x},${p.y}`).join('|');
    if (sig === this.ferrySignature && tiles === this.ferryTiles) return;
    this.ferryTiles = tiles;
    this.ferrySignature = sig;
    this.ferryServices = [];
    if (piers.length < 2) return;

    const findWaterDockTile = (b: PlacedBuilding): { x: number; y: number } | null => {
      const def = BUILDING_MAP[b.defId];
      const { w, h } = getBuildingFootprint(def);
      // Busca um tile de água livre imediatamente adjacente ao cais
      for (let r = 1; r <= 3; r++) {
        for (let gy = b.y - r; gy <= b.y + h - 1 + r; gy++) {
          for (let gx = b.x - r; gx <= b.x + w - 1 + r; gx++) {
            if (gx < 0 || gy < 0 || gx >= mapSize || gy >= mapSize) continue;
            const t = tiles[getTileIndex(gx, gy, mapSize)];
            if (t && t.terrain === 'water' && !t.buildingUid) {
              return { x: gx, y: gy };
            }
          }
        }
      }
      return null;
    };

    const findWaterPath = (
      from: { x: number; y: number },
      to: { x: number; y: number }
    ): Array<{ x: number; y: number }> | null => {
      const startK = `${from.x},${from.y}`;
      const goalK = `${to.x},${to.y}`;
      const q: Array<{ x: number; y: number; d: number }> = [{ x: from.x, y: from.y, d: 0 }];
      const prev = new Map<string, string | null>([[startK, null]]);
      let head = 0;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      while (head < q.length && head < mapSize * mapSize) {
        const cur = q[head++];
        const ck = `${cur.x},${cur.y}`;
        if (ck === goalK) {
          const out: Array<{ x: number; y: number }> = [];
          let t: string | null | undefined = ck;
          while (t) {
            const [tx, ty] = t.split(',').map(Number);
            out.push(gridToWorld(tx, ty));
            t = prev.get(t);
          }
          out.reverse();
          return out.length >= 2 ? out : null;
        }
        if (cur.d >= mapSize * 3) continue;
        for (const [dx, dy] of dirs) {
          const nx = cur.x + dx;
          const ny = cur.y + dy;
          if (nx < 0 || ny < 0 || nx >= mapSize || ny >= mapSize) continue;
          const nk = `${nx},${ny}`;
          if (prev.has(nk)) continue;
          const tile = tiles[getTileIndex(nx, ny, mapSize)];
          if (!tile || tile.terrain !== 'water') continue;
          if (tile.buildingUid && nk !== goalK) continue;
          prev.set(nk, ck);
          q.push({ x: nx, y: ny, d: cur.d + 1 });
        }
      }
      return null;
    };

    // Conecta os cais em cadeia (cada par consecutivo recebe 1 balsa em operação)
    for (let i = 0; i < piers.length - 1; i++) {
      const dockA = findWaterDockTile(piers[i]);
      const dockB = findWaterDockTile(piers[i + 1]);
      if (!dockA || !dockB) continue;
      const waterPath = findWaterPath(dockA, dockB);
      if (waterPath && waterPath.length >= 2) {
        this.ferryServices.push({
          path: waterPath,
          startedAt: this.elapsedTime - i * 3.5,
          seed: i * 1.9,
        });
      }
    }
  }

  private renderFerries(g: Graphics, cl: Graphics, isNight: boolean): void {
    if (this.ferryServices.length === 0) return;

    for (const ferry of this.ferryServices) {
      const segs = ferry.path.length - 1;
      if (segs < 1) continue;
      const speedTilesPerSec = 0.62;
      const travelTime = segs / speedTilesPerSec;
      const stopTime = 2.6; // pausa de embarque/desembarque no cais
      const halfCycle = travelTime + stopTime;
      const elapsed = Math.max(0, this.elapsedTime - ferry.startedAt);
      const cycle = elapsed % (halfCycle * 2);
      const returning = cycle >= halfCycle;
      const localT = cycle % halfCycle;
      const boarding = localT < stopTime;
      const moveT = Math.max(0, localT - stopTime);
      const rawPos = Math.min(segs, moveT * speedTilesPerSec);
      const pos = returning ? segs - rawPos : rawPos;

      const idx = Math.min(segs - 1, Math.floor(pos));
      const frac = pos - idx;
      const p0 = ferry.path[idx];
      const p1 = ferry.path[idx + 1];
      const wx = p0.x + (p1.x - p0.x) * frac;
      const wy = p0.y + (p1.y - p0.y) * frac + Math.sin(this.elapsedTime * 3.2 + ferry.seed) * 0.7;

      const dirSign = returning ? -1 : 1;
      const dx = (p1.x - p0.x) * dirSign;
      const dy = (p1.y - p0.y) * dirSign;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;

      // 1. Rastro de espuma branca em V na água (quando navegando) ou ondinha de embarque (quando atracada)
      if (!boarding) {
        for (let w = 1; w <= 4; w++) {
          const distBack = 10 + w * 7.5;
          const spread = 3.5 + w * 2.8;
          const wakeAlpha = Math.max(0.08, 0.48 - w * 0.09);
          const bx = wx - ux * distBack;
          const by = wy - uy * distBack;
          g.moveTo(wx - ux * 8, wy - uy * 8)
            .lineTo(bx + px * spread, by + py * spread)
            .stroke({ color: 0xe0f2fe, width: 1.6 - w * 0.2, alpha: wakeAlpha });
          g.moveTo(wx - ux * 8, wy - uy * 8)
            .lineTo(bx - px * spread, by - py * spread)
            .stroke({ color: 0xe0f2fe, width: 1.6 - w * 0.2, alpha: wakeAlpha });
          g.ellipse(bx, by, 2.2 + w * 0.6, 1.2 + w * 0.3).fill({
            color: 0xf8fafc,
            alpha: wakeAlpha * 0.55,
          });
        }
      } else {
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 5 + ferry.seed);
        g.ellipse(wx, wy + 2, 16 + pulse * 3, 8 + pulse * 1.5).stroke({
          color: 0xbae6fd,
          width: 1.2,
          alpha: 0.35 * (1 - pulse * 0.4),
        });
      }

      // 2. Casco naval 2.5D da Balsa (sombra + casco azul-marinho + convés branco + cabine turquesa)
      const hullPt = (f: number, s: number, z: number) => [
        wx + ux * f + px * s,
        wy + uy * f + py * s - z,
      ];
      const polyPts = (pts: number[][]) => pts.flat();

      // Sombra na água
      g.poly(
        polyPts([
          hullPt(14, 0, -1),
          hullPt(7, 6.2, -1),
          hullPt(-13, 5.6, -1),
          hullPt(-13, -5.6, -1),
          hullPt(7, -6.2, -1),
        ])
      ).fill({ color: 0x071a2b, alpha: 0.42 });

      // Casco inferior azul-marinho
      g.poly(
        polyPts([
          hullPt(14, 0, 2),
          hullPt(7, 5.8, 2),
          hullPt(-13, 5.2, 2),
          hullPt(-13, -5.2, 2),
          hullPt(7, -5.8, 2),
        ])
      )
        .fill({ color: 0x1e3a5f })
        .stroke({ color: 0x0f172a, width: 1 });

      // Convés principal branco com faixa dourada
      g.poly(
        polyPts([
          hullPt(12.5, 0, 5),
          hullPt(6.5, 5.0, 5),
          hullPt(-12, 4.6, 5),
          hullPt(-12, -4.6, 5),
          hullPt(6.5, -5.0, 5),
        ])
      )
        .fill({ color: 0xf8fafc })
        .stroke({ color: 0xf59e0b, width: 1 });

      // Cabine panorâmica de passageiros
      g.poly(
        polyPts([
          hullPt(6, 3.4, 8.8),
          hullPt(-7, 3.4, 8.8),
          hullPt(-7, -3.4, 8.8),
          hullPt(6, -3.4, 8.8),
        ])
      )
        .fill({ color: 0x0ea5e9 })
        .stroke({ color: 0xe0f2fe, width: 1 });

      // Teto da cabine
      g.poly(
        polyPts([
          hullPt(4.8, 2.6, 10.6),
          hullPt(-6, 2.6, 10.6),
          hullPt(-6, -2.6, 10.6),
          hullPt(4.8, -2.6, 10.6),
        ])
      ).fill({ color: 0xf1f5f9 });

      // 3. Luzes de navegação (bombordo vermelha / boreste verde) + Farol de proa iluminando a água!
      const port = hullPt(7, -4.6, 6.5);
      const stbd = hullPt(7, 4.6, 6.5);
      const bow = hullPt(13.5, 0, 5.5);
      g.circle(port[0], port[1], 1.7).fill({ color: 0xef4444 });
      g.circle(stbd[0], stbd[1], 1.7).fill({ color: 0x22c55e });
      g.circle(bow[0], bow[1], 2.1).fill({ color: 0xfef08a });

      // Feixe do farol de proa (sempre discreto de dia, forte à noite!)
      const beamAlpha = isNight ? 0.34 : 0.14;
      const beamLen = isNight ? 34 : 18;
      const beamSpread = isNight ? 10 : 6;
      const bTipL = [bow[0] + ux * beamLen + px * beamSpread, bow[1] + uy * beamLen + py * beamSpread];
      const bTipR = [bow[0] + ux * beamLen - px * beamSpread, bow[1] + uy * beamLen - py * beamSpread];
      cl.poly([bow[0], bow[1], bTipL[0], bTipL[1], bTipR[0], bTipR[1]]).fill({
        color: 0xfef08a,
        alpha: beamAlpha,
      });

      // Luz quente de embarque no convés quando atracada
      if (boarding) {
        cl.circle(wx, wy - 7, isNight ? 11 : 6).fill({
          color: 0xfde68a,
          alpha: isNight ? 0.28 : 0.14,
        });
      }
    }
  }

  private renderCitizenThought(ped: SidewalkPedestrian, x: number, y: number): void {
    if (!this.snapshot?.infraSim || !this.graphicsSettings.citizenThoughts || this.zoom < 0.62 || this.thoughtSlots >= 3) return;
    const phase = (this.thoughtTime + ped.phase * 2.3) % 11;
    if (phase >= 5) return;
    const screenX = this.worldContainer.x + x * this.zoom;
    const screenY = this.worldContainer.y + y * this.zoom;
    if (screenX < 90 || screenX > this.app.screen.width - 90 || screenY < 100 || screenY > this.app.screen.height - 60) return;
    const size = this.snapshot.mapSize ?? MAP_SIZE;
    const occupied = getFootprintPerimeterNeighbors(ped.currX, ped.currY, 1, 1, size)
      .map(({ x, y }) => this.snapshot?.tiles[getTileIndex(x, y, size)]?.buildingUid)
      .find(uid => uid && (this.snapshot?.buildings[uid]?.residents ?? 0) > 0);
    if (!occupied) return;
    const report = this.snapshot.infraSim.reports[occupied];
    if (!report) return;
    const variant = Math.floor((this.thoughtTime + ped.phase * 2.3) / 11);
    const pollution = this.snapshot.infraSim.tilePollution[`${ped.currX},${ped.currY}`] ?? 0;
    const thought = chooseCitizenThought(report, pollution, 0, variant);
    const message = thought.text;
    const palette = {
      positive: { fill: 0xeaffed, border: 0x65946f },
      concern: { fill: 0xfff3cb, border: 0xab7a3d },
      complaint: { fill: 0xffe9e4, border: 0xb45c55 },
      information: { fill: 0xe5f6ff, border: 0x5988a4 },
      neutral: { fill: 0xf1f4f7, border: 0x718092 },
    }[thought.tone];
    const slot = this.thoughtSlots++;
    let bubble = this.citizenBubbles[slot];
    if (!bubble) {
      const root = new Container();
      const art = new Graphics();
      const caption = new Text({ text: '', style: { fontFamily: 'Inter, sans-serif', fontSize: 11, fill: 0x173041, fontWeight: '600' } });
      caption.anchor.set(0.5, 1);
      root.addChild(art, caption);
      this.app.stage.addChild(root);
      bubble = { root, art, caption };
      this.citizenBubbles.push(bubble);
    }
    if (bubble.caption.text !== message) {
      bubble.caption.text = message;
      const half = bubble.caption.width / 2 + 7;
      bubble.caption.y = -9;
      bubble.art.clear().roundRect(-half, -27, half * 2, 22, 6)
        .fill({ color: palette.fill }).stroke({ color: palette.border, width: 1 })
        .poly([-4, -6, 0, 0, 5, -6]).fill({ color: palette.fill });
    }
    bubble.root.visible = true;
    bubble.root.alpha = Math.min(1, phase * 3, (5 - phase) * 3);
    bubble.root.position.set(screenX, screenY - 5);
  }

  private isAmbientTraffic(v: TrafficVehicle): boolean {
    return v.kind === 'sedan' || v.kind === 'suv' || v.kind === 'taxi' || v.kind === 'truck' || v.kind === 'bus';
  }

  private calculateVehiclePose(v: TrafficVehicle) {
    return trafficPose(
      {x:v.prevX,y:v.prevY}, {x:v.currX,y:v.currY}, {x:v.nextX,y:v.nextY}, v.progress,
      this.roadVariantByKey.get(v.prevX + ',' + v.prevY),
      this.roadVariantByKey.get(v.currX + ',' + v.currY),
      this.roadVariantByKey.get(v.nextX + ',' + v.nextY),
    );
  }

  /** Mantém presença de tráfego perto da câmera, reutilizando carros comuns fora da tela. */
  private maintainVisibleTraffic(dtSec: number): void {
    this.trafficBalanceTimer -= dtSec;
    if (this.trafficBalanceTimer > 0 || this.trafficSpawnNodes.length === 0) return;
    this.trafficBalanceTimer = .75;
    const view = this.getVisibleWorldBounds(8);
    const buffer = this.getVisibleWorldBounds(90);
    const distant = this.getVisibleWorldBounds(220);
    const within = (x:number,y:number,b:typeof view)=>x>=b.minX&&x<=b.maxX&&y>=b.minY&&y<=b.maxY;
    const local = this.trafficSpawnNodes.filter(n=>within(n.wx,n.wy,view));
    if (local.length === 0) return;
    const desired = Math.min(28, Math.max(1,Math.ceil(local.length * .24)));
    const visible = this.vehicles.filter(v=>within(v.wx,v.wy,view)).length;
    let missing = desired-visible;
    if(missing<=0)return;
    const occupied = new Set(this.vehicles.map(v=>v.currX + ',' + v.currY));
    const candidates = this.trafficSpawnNodes.filter(n=>within(n.wx,n.wy,buffer)&&!occupied.has(n.x + ',' + n.y));
    // Preferir os limites da tela. Quando a estrada é isolada na região visível, ocupa um lote livre.
    candidates.sort((a,b)=>Number(within(a.wx,a.wy,view))-Number(within(b.wx,b.wy,view)));
    for (const v of this.vehicles) {
      if(missing<=0||candidates.length===0)break;
      if(!this.isAmbientTraffic(v)||within(v.wx,v.wy,distant))continue;
      const node=candidates.shift()!;
      const nexts=this.getVehicleNeighbors(node.x,node.y);
      if(nexts.length===0)continue;
      const next=nexts[Math.floor(Math.random()*nexts.length)];
      v.prevX=node.x;v.prevY=node.y;
      v.currX=node.x;v.currY=node.y;
      v.nextX=next.x;v.nextY=next.y;v.progress=.15;
      v.currentSpeed=v.baseSpeed;v.blockedSeconds=0;
      Object.assign(v,this.calculateVehiclePose(v));
      missing--;
    }
  }

  private updateTraffic(dtSec: number): void {
    this.thoughtTime += dtSec;
    this.thoughtSlots = 0;
    for (const bubble of this.citizenBubbles) bubble.root.visible = false;
    const g = this.trafficGfx;
    const cl = this.carLightGfx;
    g.clear();
    cl.clear();

    if (!this.snapshot) return;
    if (
      this.vehicles.length === 0 &&
      this.busRunners.length === 0 &&
      this.pedestrians.length === 0 &&
      this.ferryServices.length === 0
    ) {
      return;
    }

    const speedMult =
      this.snapshot.speed === 0
        ? 0
        : this.snapshot.speed === 1
        ? 0.58
        : this.snapshot.speed === 2
        ? 0.9
        : this.snapshot.speed === 4
        ? 1.3
        : 1.7;
    const isNight = this.snapshot.isNightMode;

    this.maintainVisibleTraffic(dtSec);
    const drawList: Array<{ v: TrafficVehicle; wx: number; wy: number; ux: number; uy: number }> = [];
    const poses = new Map<number, ReturnType<typeof trafficPose>>();
    const bins = new Map<string, TrafficVehicle[]>();
    const binSize = 36;
    for (const vehicle of this.vehicles) {
      const pose = this.calculateVehiclePose(vehicle);
      poses.set(vehicle.id,pose);
      const key = Math.floor(pose.wx/binSize) + ',' + Math.floor(pose.wy/binSize);
      const bucket = bins.get(key);
      if(bucket)bucket.push(vehicle);else bins.set(key,[vehicle]);
    }
    const bounds=this.getVisibleWorldBounds(35);
    for (const v of this.vehicles) {
      const isSingleTile = v.currX===v.nextX&&v.currY===v.nextY;
      const isTurning =
        !isSingleTile &&
        ((v.prevX !== v.nextX && v.prevY !== v.nextY) || (v.prevX === v.nextX && v.prevY === v.nextY)) &&
        !(v.prevX === v.currX && v.prevY === v.currY);

      let stoppedAtRedLight = false;
      if (!isSingleTile && v.progress >= 0.62 && v.progress <= 0.96) {
        const nextSig = this.signalIntersections.get(`${v.nextX},${v.nextY}`);
        if (nextSig) {
          const sigState = this.getSignalState(nextSig);
          const enteringAlongX = v.nextX !== v.currX;
          const myLight = enteringAlongX ? sigState.axisX : sigState.axisY;
          if (myLight === 'red' || myLight === 'yellow') {
            stoppedAtRedLight = true;
          }
        }
      }

      let followingGap = Infinity;
      const pose=poses.get(v.id)!;
      const bx=Math.floor(pose.wx/binSize),by=Math.floor(pose.wy/binSize);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        for(const other of bins.get((bx+dx) + ',' + (by+dy))??[]){
          if(other.id===v.id)continue;
          const otherPose=poses.get(other.id)!;
          if(isFollowingVehicle(pose,otherPose)){
            followingGap=Math.min(followingGap,Math.hypot(otherPose.wx-pose.wx,otherPose.wy-pose.wy));
          }
        }
      }

      const blockedAhead = Number.isFinite(followingGap);
      const currVar = this.roadVariantByKey.get(`${v.currX},${v.currY}`);
      const nextVar = this.roadVariantByKey.get(`${v.nextX},${v.nextY}`) ?? currVar;
      const currStyle = getRoadStyle(currVar);
      const nextStyle = getRoadStyle(nextVar);
      const roadSpeedMult =
        currStyle.speedMult * (1 - v.progress * 0.35) + nextStyle.speedMult * (v.progress * 0.35);

      v.blockedSeconds = blockedAhead && !stoppedAtRedLight && speedMult>0 ? (v.blockedSeconds??0)+dtSec : 0;
      const mustStop = blockedAhead || stoppedAtRedLight;
      const desiredSpeed = mustStop
        ? (!stoppedAtRedLight && followingGap>17 && (v.blockedSeconds??0)>3.5 ? v.baseSpeed*.16 : 0)
        : isTurning
        ? v.baseSpeed * Math.min(currStyle.speedMult, 1.05) * 0.64
        : v.baseSpeed * roadSpeedMult;

      const accelRate = mustStop ? 7.8 : 2.8;
      v.currentSpeed += (desiredSpeed - v.currentSpeed) * Math.min(1, dtSec * accelRate);
      if (mustStop && desiredSpeed===0 && v.currentSpeed < 0.02) v.currentSpeed = 0;

      if (speedMult > 0) {
        const nextProg = v.progress + v.currentSpeed * speedMult * dtSec;
        if (stoppedAtRedLight && nextProg > 0.86) {
          v.progress = Math.max(v.progress, 0.86);
        } else {
          v.progress = nextProg;
        }

        if (v.progress >= 1) {
          v.progress -= 1;
          if (isSingleTile) {
            const neighbors = this.getVehicleNeighbors(v.currX, v.currY);
            if (neighbors.length > 0) {
              const picked = neighbors[Math.floor(Math.random() * neighbors.length)];
              v.prevX = v.currX;
              v.prevY = v.currY;
              v.nextX = picked.x;
              v.nextY = picked.y;
            }
          } else {
            const oldCurrX = v.currX;
            const oldCurrY = v.currY;
            v.prevX = oldCurrX;
            v.prevY = oldCurrY;
            v.currX = v.nextX;
            v.currY = v.nextY;

            const neighbors = this.getVehicleNeighbors(v.currX, v.currY);
            if (neighbors.length > 0) {
              const forward = neighbors.filter(
                (n) => !(n.x === oldCurrX && n.y === oldCurrY)
              );
              const choices = forward.length > 0 ? forward : neighbors;
              let picked = choices[Math.floor(Math.random() * choices.length)];

              // Lógica real de rota dos caminhões de coleta de lixo (visita casas -> enche -> retorna à central)
              if (v.kind === 'garbage' && v.homeX !== undefined && v.homeY !== undefined) {
                const maxL = v.garbageMax ?? 40;
                const mapN = this.snapshot.mapSize ?? MAP_SIZE;
                if (!v.returning) {
                  // Coleta lixo de construções adjacentes à rua atual
                  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
                    const nx = v.currX + dx;
                    const ny = v.currY + dy;
                    if (nx < 0 || ny < 0 || nx >= mapN || ny >= mapN) continue;
                    const nt = this.snapshot.tiles[getTileIndex(nx, ny, mapN)];
                    if (nt?.buildingUid) {
                      const rep = this.snapshot.infraSim?.reports[nt.buildingUid];
                      if (rep && rep.wasteGenerated > 0) {
                        v.garbageLoad = Math.min(maxL, (v.garbageLoad ?? 0) + Math.max(4, rep.wasteGenerated));
                      }
                    }
                  }
                  if ((v.garbageLoad ?? 0) >= maxL) {
                    v.returning = true;
                  }
                } else {
                  // Retorna em direção à central de coleta pelo vizinho conectado mais próximo
                  if (Math.hypot(v.currX - v.homeX, v.currY - v.homeY) <= 1.5) {
                    v.garbageLoad = 0;
                    v.returning = false;
                  } else {
                    let bestDist = Infinity;
                    for (const ch of choices) {
                      const d = Math.hypot(ch.x - v.homeX, ch.y - v.homeY);
                      if (d < bestDist) {
                        bestDist = d;
                        picked = ch;
                      }
                    }
                  }
                }
              }

              v.nextX = picked.x;
              v.nextY = picked.y;
            } else {
              v.nextX = v.currX;
              v.nextY = v.currY;
            }
          }
        }
      }

      // Atualiza a pose somente depois de avançar para o próximo lote, sem saltos de volta.
      const nextPose=this.calculateVehiclePose(v);
      Object.assign(v,nextPose);
      if(nextPose.wx>=bounds.minX&&nextPose.wx<=bounds.maxX&&nextPose.wy>=bounds.minY&&nextPose.wy<=bounds.maxY)drawList.push({v,...nextPose});
    }

    // Atualiza ônibus reais coloridos das Linhas de Ônibus (stop-to-stop)
    for (const runner of this.busRunners) {
      if (runner.route.length < 2) continue;
      if (speedMult > 0) {
        if (runner.pauseTimer > 0) {
          runner.pauseTimer = Math.max(0, runner.pauseTimer - dtSec * speedMult);
        } else {
          runner.t += 0.42 * speedMult * dtSec;
          if (runner.t >= 1) {
            runner.t -= 1;
            runner.idx += runner.dir;
            if (runner.idx >= runner.route.length - 1) {
              runner.idx = runner.route.length - 2;
              runner.dir = -1;
              runner.t = 0.02;
              runner.pauseTimer = 0.9;
            } else if (runner.idx < 0) {
              runner.idx = 0;
              runner.dir = 1;
              runner.t = 0.02;
              runner.pauseTimer = 0.9;
            }
          }
        }
      }
      const fromIdx = runner.dir === 1 ? runner.idx : runner.idx + 1;
      const toIdx = runner.dir === 1 ? runner.idx + 1 : runner.idx;
      const a = runner.route[Math.max(0, Math.min(runner.route.length - 1, fromIdx))];
      const b = runner.route[Math.max(0, Math.min(runner.route.length - 1, toIdx))];
      const aW = gridToWorld(a.x, a.y);
      const bW = gridToWorld(b.x, b.y);
      const wxRaw = aW.x + (bW.x - aW.x) * runner.t;
      const wyRaw = aW.y + (bW.y - aW.y) * runner.t;
      const ddx = bW.x - aW.x;
      const ddy = bW.y - aW.y;
      const dLen = Math.hypot(ddx, ddy) || 1;
      const ux = ddx / dLen;
      const uy = ddy / dLen;

      // Mão direita isométrica
      const guDir = ux / HALF_W + uy / HALF_H;
      const gvDir = uy / HALF_H - ux / HALF_W;
      const gLen = Math.hypot(guDir, gvDir) || 1;
      const rightU = -gvDir / gLen;
      const rightV = guDir / gLen;
      const laneOffX = (rightU - rightV) * HALF_W * 0.14;
      const laneOffY = (rightU + rightV) * HALF_H * 0.14;
      const onBridge =
        this.roadVariantByKey.get(`${a.x},${a.y}`) === 'bridge' ||
        this.roadVariantByKey.get(`${b.x},${b.y}`) === 'bridge';
      const wx = wxRaw + laneOffX;
      const wy = wyRaw + laneOffY - (onBridge ? 7.5 : 0);

      drawList.push({
        v: {
          id: 900000 + fromIdx,
          kind: 'bus',
          prevX: a.x,
          prevY: a.y,
          currX: a.x,
          currY: a.y,
          nextX: b.x,
          nextY: b.y,
          progress: runner.t,
          baseSpeed: 0.42,
          currentSpeed: 0.42,
          color: runner.color,
          accentColor: 0xffffff,
          wx,
          wy,
          ux,
          uy,
        },
        wx,
        wy,
        ux,
        uy,
      });
    }

    drawList.sort((a, b) => a.wy - b.wy);
    for (const item of drawList) {
      if(item.wx<bounds.minX||item.wx>bounds.maxX||item.wy<bounds.minY||item.wy>bounds.maxY)continue;
      if(this.zoom<.40){
        const len=Math.max(8,2.8/Math.max(.1,this.zoom));
        const width=Math.max(3,1.5/Math.max(.1,this.zoom));
        const px=-item.uy,py=item.ux;
        g.poly([item.wx+item.ux*len+px*width,item.wy+item.uy*len+py*width-1,item.wx+item.ux*len-px*width,item.wy+item.uy*len-py*width-1,item.wx-item.ux*len-px*width,item.wy-item.uy*len-py*width-1,item.wx-item.ux*len+px*width,item.wy-item.uy*len+py*width-1]).fill({color:item.v.color}).stroke({color:0x111827,width:1.4});
      }else this.drawVehicle3D(g, cl, item.v, item.wx, item.wy, item.ux, item.uy, isNight);
    }

    // Balsas navegando entre cais com embarque, farol de proa e rastro na água
    this.renderFerries(g, cl, isNight);

    // Pedestres animados com destinos reais (casa -> comércio/lazer/transporte/calçadão da orla)
    if (this.pedestrians.length > 0) {
      for (const ped of this.pedestrians) {
        if (speedMult > 0) {
          if ((ped.pauseTimer ?? 0) > 0) {
            ped.pauseTimer = Math.max(0, (ped.pauseTimer ?? 0) - dtSec * Math.min(2.0, speedMult));
            if (!ped.pauseTimer) ped.visit = undefined;
          } else {
            ped.progress += ped.speed * Math.min(2.0, speedMult) * dtSec;
            if (ped.progress >= 1) {
              ped.progress -= 1;
              const prevX = ped.currX;
              const prevY = ped.currY;
              ped.currX = ped.nextX;
              ped.currY = ped.nextY;

              // Segue a rota planejada até o destino (comércio, lazer, transporte, calçadão ou casa)
              if (ped.route && ped.routeIdx !== undefined && ped.routeIdx + 1 < ped.route.length) {
                ped.routeIdx += 1;
                const step = ped.route[ped.routeIdx];
                ped.nextX = step.x;
                ped.nextY = step.y;
              } else {
                // Chegou ao destino! Pausa rápida e escolhe próximo destino real (casa <-> comércio/lazer/orla)
                if (ped.route && ped.route.length >= 2) {
                  const arrivedKey = `${ped.currX},${ped.currY}`;
                  const entrances = ped.headingHome ? this.homeEntrances : this.destinationEntrances;
                  const entrance = entrances.get(arrivedKey);
                  ped.pauseTimer = 1.2 + Math.random() * 1.4;
                  ped.progress = 0;
                  if (entrance) {
                    ped.visit = { ...entrance, duration: ped.pauseTimer };
                    if (ped.headingHome) ped.homeKey = arrivedKey;
                  }
                  ped.headingHome = !ped.headingHome;
                }
                const targetSet = !ped.headingHome ? this.pedestrianDestinations
                  : ped.homeKey && this.homeEntrances.has(ped.homeKey) ? new Set([ped.homeKey])
                  : new Set(this.homeEntrances.keys());
                const newRoute =
                  targetSet.size > 0
                    ? this.findSidewalkRoute(ped.currX, ped.currY, targetSet, 24)
                    : null;
                if (newRoute && newRoute.length >= 2) {
                  ped.route = newRoute;
                  ped.routeIdx = 1;
                  ped.nextX = newRoute[1].x;
                  ped.nextY = newRoute[1].y;
                } else {
                  ped.route = undefined;
                  const neighbors = this.getSidewalkNeighbors(ped.currX, ped.currY);
                  if (neighbors.length > 0) {
                    const fwd = neighbors.filter((n) => !(n.x === prevX && n.y === prevY));
                    const pool = fwd.length > 0 ? fwd : neighbors;
                    const picked = pool[Math.floor(Math.random() * pool.length)];
                    if (picked.x === prevX && picked.y === prevY) ped.side = ped.side === 1 ? -1 : 1;
                    ped.nextX = picked.x;
                    ped.nextY = picked.y;
                  }
                }
              }
            }
          }
        }

        const cW = gridToWorld(ped.currX, ped.currY);
        const nW = gridToWorld(ped.nextX, ped.nextY);
        const pxRaw = cW.x + (nW.x - cW.x) * ped.progress;
        const pyRaw = cW.y + (nW.y - cW.y) * ped.progress;
        const dx = nW.x - cW.x;
        const dy = nW.y - cW.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;

        // No Calçadão da Orla caminha livre pelo deck; nas ruas caminha na calçada lateral (fora da pista!)
        const onBoardwalk = this.roadVariantByKey.get(`${ped.currX},${ped.currY}`) === 'boardwalk';
        const guDir = ux / HALF_W + uy / HALF_H;
        const gvDir = uy / HALF_H - ux / HALF_W;
        const gLen = Math.hypot(guDir, gvDir) || 1;
        const rightU = (-gvDir / gLen) * ped.side;
        const rightV = (guDir / gLen) * ped.side;
        const sideDist = onBoardwalk ? 0.14 : 0.41;
        let wx = pxRaw + (rightU - rightV) * HALF_W * sideDist;
        let wy = pyRaw + (rightU + rightV) * HALF_H * sideDist;
        if (ped.visit) {
          const remaining = ped.pauseTimer ?? 0;
          const crossing = Math.min(ped.visit.duration - remaining, remaining) / 0.52;
          if (crossing >= 1) continue;
          wx += (ped.visit.x - wx) * crossing;
          wy += (ped.visit.y - wy) * crossing;
        }
        if (wx < bounds.minX || wx > bounds.maxX || wy < bounds.minY || wy > bounds.maxY) continue;

        const walking = Boolean(ped.visit) || (ped.pauseTimer ?? 0) <= 0;
        const stride = walking ? Math.sin(this.elapsedTime * 8.5 + ped.phase) : 0;
        const bob = Math.abs(stride) * 0.85;

        // Sombra suave no piso
        g.ellipse(wx, wy + 0.6, 2.2, 1.1).fill({ color: 0x0f172a, alpha: 0.34 });
        // Pernas em passo alternado
        g.moveTo(wx - 0.8, wy - 2.6).lineTo(wx - 0.8 + stride * 1.1, wy + 0.2)
          .moveTo(wx + 0.8, wy - 2.6).lineTo(wx + 0.8 - stride * 1.1, wy + 0.2)
          .stroke({ color: ped.pantsColor, width: 1.25 });
        // Tronco / camisa colorida
        g.roundRect(wx - 1.6, wy - 5.8 - bob, 3.2, 3.5, 1.0).fill({ color: ped.shirtColor });
        // Cabeça
        g.circle(wx, wy - 7.1 - bob, 1.35).fill({ color: 0xfde2c4 });
        this.renderCitizenThought(ped, wx, wy - 8);
      }
    }
  }

  private getFootprintWorldGeometry(x: number, y: number, w: number, h: number) {
    const north = gridToWorld(x, y);
    const east = gridToWorld(x + w - 1, y);
    const south = gridToWorld(x + w - 1, y + h - 1);
    const west = gridToWorld(x, y + h - 1);

    const pts = [
      north.x,
      north.y - HALF_H,
      east.x + HALF_W,
      east.y,
      south.x,
      south.y + HALF_H,
      west.x - HALF_W,
      west.y,
    ];
    const centerX = (west.x - HALF_W + east.x + HALF_W) / 2;
    const centerY = (north.y - HALF_H + south.y + HALF_H) / 2;
    const bottomY = south.y + HALF_H;
    const spanW = east.x + HALF_W - (west.x - HALF_W);
    const spanH = bottomY - (north.y - HALF_H);
    return { pts, centerX, centerY, bottomY, spanW, spanH };
  }

  private renderUpgradeBars(): void {
    const g = this.progressGfx;
    g.clear();
    if (!this.snapshot) return;

    const now = Date.now();
    for (const b of Object.values(this.snapshot.buildings)) {
      const def = BUILDING_MAP[b.defId];
      const work = getBuildingWorkStatus(b, def, now);
      if (!work) continue;
      const { w, h } = getBuildingFootprint(def);
      const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
      const barW = Math.min(98, 52 + (w - 1) * 14);
      const barH = 6.5;
      const bx = geom.centerX - barW / 2;
      const by = geom.centerY - TILE_HEIGHT * (0.95 + (h - 1) * 0.35);

      const stageColor =
        work.stage === 1 ? 0xf59e0b : work.stage === 2 ? 0x38bdf8 : 0x10b981;

      g.roundRect(bx - 1.5, by - 1.5, barW + 3, barH + 3, 4)
        .fill({ color: 0x081326, alpha: 0.9 })
        .stroke({ color: stageColor, width: 1.15 });
      g.roundRect(bx, by, Math.max(3, barW * work.progress), barH, 3).fill({ color: stageColor });

      // 3 marcadores discretos de etapa (25%, 60%) na barra de obra
      for (const mark of [0.25, 0.6]) {
        const mx = bx + barW * mark;
        g.moveTo(mx, by).lineTo(mx, by + barH).stroke({ color: 0x081326, width: 1, alpha: 0.7 });
      }
    }
  }

  /**
   * Estruturas temporárias isométricas 2.5D reutilizáveis para obras em andamento e evoluções:
   * - Etapa 1 (0–25%): Preparação do terreno, fundação de concreto, materiais e sinalização.
   * - Etapa 2 (25–60%): Estrutura em construção, paredes parciais, andaimes e guindaste (quando necessário).
   * - Etapa 3 (60–99%): Construção definitiva em acabamento com andaimes de fachada e retoques finais.
   */
  private buildConstructionStageVisual(
    container: Container,
    stage: 1 | 2 | 3,
    needsCrane: boolean,
    spanW: number,
    spanH: number,
    def: BuildingDefinition,
    tex: Texture | undefined,
    spritePath: string,
    rot: BuildingRotation
  ): void {
    const g = new Graphics();
    const hw = spanW * 0.48;
    const hh = spanH * 0.48;
    const cy = -spanH * 0.5;

    // 1. Base de canteiro (terra compactada / fundação) para Etapas 1 e 2
    if (stage === 1 || stage === 2) {
      g.poly([0, cy - hh, hw, cy, 0, cy + hh, -hw, cy])
        .fill({ color: stage === 1 ? 0x8b7355 : 0x7c7b78, alpha: 0.96 })
        .stroke({ color: 0xd97706, width: 1.5, alpha: 0.85 });

      // Fundação de concreto em malha isométrica
      const fw = hw * 0.72;
      const fh = hh * 0.72;
      g.poly([0, cy - fh, fw, cy, 0, cy + fh, -fw, cy])
        .fill({ color: 0x94a3b8, alpha: 0.94 })
        .stroke({ color: 0x64748b, width: 1.4 });
    }

    if (stage === 1) {
      // Vigas de baldrame da fundação
      g.moveTo(-hw * 0.35, cy - hh * 0.18)
        .lineTo(hw * 0.35, cy + hh * 0.18)
        .moveTo(-hw * 0.35, cy + hh * 0.18)
        .lineTo(hw * 0.35, cy - hh * 0.18)
        .stroke({ color: 0x475569, width: 2.2, alpha: 0.85 });

      // Materiais de construção empilhados (tijolos cerâmicos + madeira/vergalhões)
      g.rect(-hw * 0.42, cy + hh * 0.05, 11, 6).fill({ color: 0xb45309 });
      g.rect(-hw * 0.42, cy + hh * 0.05 - 3, 11, 3).fill({ color: 0xd97706 });
      g.rect(hw * 0.18, cy - hh * 0.18, 12, 5).fill({ color: 0x92400e });
      g.rect(hw * 0.2, cy - hh * 0.18 - 2.5, 10, 2.5).fill({ color: 0xb45309 });

      // Cones laranja de sinalização nos 4 cantos do terreno
      for (const [cxp, cyp] of [
        [0, cy - hh * 0.84],
        [hw * 0.84, cy],
        [0, cy + hh * 0.84],
        [-hw * 0.84, cy],
      ]) {
        g.poly([cxp - 2.6, cyp + 1, cxp + 2.6, cyp + 1, cxp, cyp - 5.2]).fill({ color: 0xf97316 });
        g.rect(cxp - 1.4, cyp - 2.2, 2.8, 1.3).fill({ color: 0xf8fafc });
      }
      container.addChild(g);
      return;
    }

    if (stage === 2) {
      // Estrutura 2.5D em construção (paredes parciais + lajes + pilares + andaimes)
      const isTall = Boolean(def.isTower || def.category === 'megastructures');
      const floors = isTall ? 3 : spanW >= 180 ? 2 : 1;
      const bw = hw * 0.62;
      const bh = hh * 0.62;
      const floorH = isTall ? 18 : 15;
      const totalH = floors * floorH;

      for (let fl = 0; fl < floors; fl++) {
        const yBase = cy - fl * floorH;
        const yTop = yBase - floorH;
        // Face esquerda (paredes de alvenaria/concreto em construção)
        g.poly([-bw, yBase, 0, yBase + bh, 0, yTop + bh, -bw, yTop])
          .fill({ color: 0xb08968, alpha: 0.94 })
          .stroke({ color: 0x64748b, width: 1.1 });
        // Face direita sombreada
        g.poly([0, yBase + bh, bw, yBase, bw, yTop, 0, yTop + bh])
          .fill({ color: 0x8f6b4e, alpha: 0.95 })
          .stroke({ color: 0x475569, width: 1.1 });
        // Laje de concreto do andar
        g.poly([0, yTop - bh, bw, yTop, 0, yTop + bh, -bw, yTop])
          .fill({ color: 0xcbd5e1, alpha: 0.95 })
          .stroke({ color: 0x64748b, width: 1.2 });
      }

      // Andaimes metálicos ao redor das duas fachadas visíveis
      const scW = bw + 4.5;
      const scH = bh + 2.5;
      const scTop = cy - totalH - 4;
      for (const [sx, sy] of [
        [-scW, cy],
        [-scW * 0.5, cy + scH * 0.5],
        [0, cy + scH],
        [scW * 0.5, cy + scH * 0.5],
        [scW, cy],
      ]) {
        g.moveTo(sx, sy).lineTo(sx, sy - totalH - 4).stroke({ color: 0xf59e0b, width: 1.4, alpha: 0.92 });
      }
      for (let hOff = 6; hOff <= totalH + 2; hOff += 9) {
        g.moveTo(-scW, cy - hOff)
          .lineTo(0, cy + scH - hOff)
          .lineTo(scW, cy - hOff)
          .stroke({ color: 0xfbbf24, width: 1.1, alpha: 0.85 });
      }

      // Guindaste de torre amarelo para obras maiores / torres / evoluções altas
      if (needsCrane) {
        const craneX = -bw * 0.45;
        const craneBaseY = cy - bh * 0.35;
        const mastH = totalH + 34;
        const topY = craneBaseY - mastH;
        // Torre treliçada
        g.moveTo(craneX - 2, craneBaseY).lineTo(craneX - 2, topY)
          .moveTo(craneX + 2, craneBaseY).lineTo(craneX + 2, topY)
          .stroke({ color: 0xfacc15, width: 1.8 });
        for (let ty = craneBaseY - 6; ty > topY; ty -= 7) {
          g.moveTo(craneX - 2, ty).lineTo(craneX + 2, ty - 4).stroke({ color: 0xca8a04, width: 1 });
        }
        // Lança horizontal + contrapeso + cabo com gancho
        g.moveTo(craneX - 16, topY + 2).lineTo(craneX + 34, topY - 4)
          .stroke({ color: 0xfacc15, width: 2.6 });
        g.rect(craneX - 18, topY - 1, 7, 5).fill({ color: 0x475569 });
        g.moveTo(craneX, topY - 7).lineTo(craneX + 28, topY - 3)
          .moveTo(craneX, topY - 7).lineTo(craneX - 15, topY + 2)
          .stroke({ color: 0xe2e8f0, width: 1 });
        g.moveTo(craneX + 24, topY - 3).lineTo(craneX + 24, topY + 18)
          .stroke({ color: 0x334155, width: 1.1 });
        g.rect(craneX + 21, topY + 18, 6, 4).fill({ color: 0x94a3b8 });
      }

      void scTop;
      container.addChild(g);
      return;
    }

    // Etapa 3 (60%–99%): Acabamento — exibe o prédio quase pronto com andaimes leves e sinalização final
    if (tex) {
      const sp = new Sprite(tex);
      this.applyCalibratedBuildingSprite(sp, tex, spritePath, def, spanW, rot);
      sp.y = 0;
      sp.alpha = 0.94;
      sp.tint = 0xf4f0e6;
      container.addChild(sp);
    }

    // Andaimes discretos de acabamento e fita de obra nas bordas frontais
    const aw = hw * 0.76;
    const ah = hh * 0.76;
    for (const [sx, sy] of [
      [-aw * 0.85, cy + ah * 0.15],
      [0, cy + ah * 0.92],
      [aw * 0.85, cy + ah * 0.15],
    ]) {
      g.moveTo(sx, sy).lineTo(sx, sy - 18).stroke({ color: 0xf59e0b, width: 1.3, alpha: 0.8 });
    }
    g.moveTo(-aw * 0.85, cy + ah * 0.15 - 8)
      .lineTo(0, cy + ah * 0.92 - 8)
      .lineTo(aw * 0.85, cy + ah * 0.15 - 8)
      .stroke({ color: 0xfbbf24, width: 1.1, alpha: 0.75 });
    // Pequeno palete de acabamento na calçada
    g.rect(aw * 0.25, cy + ah * 0.55, 8, 4).fill({ color: 0xd97706, alpha: 0.9 });
    container.addChild(g);
  }

  /**
   * Cria árvores semi-realistas em 4 espécies detalhadas (folhagem em centenas de tufos),
   * com escala variada e movimento suave das folhas com o vento.
   */
  private getVisibleWorldBounds(padPx = 140): { minX: number; maxX: number; minY: number; maxY: number } {
    const z = Math.max(0.05, this.zoom);
    const padW = padPx / z;
    const minX = -this.worldContainer.x / z - padW;
    const minY = -this.worldContainer.y / z - padW;
    const maxX = (this.app.screen.width - this.worldContainer.x) / z + padW;
    const maxY = (this.app.screen.height - this.worldContainer.y) / z + padW;
    return { minX, maxX, minY, maxY };
  }

  private getTreeGroundContext(variant: number): GraphicsContext {
    const cached = this.treeGroundContexts.get(variant);
    if (cached) return cached;

    const context = new GraphicsContext();
    // Geometria compartilhada por todas as árvores. As escalas são aplicadas
    // às instâncias, mantendo somente três detalhes de solo na memória.
    context.ellipse(9, 3.5, 27, 12.5).fill({ color: 0x102219, alpha: 0.12 });
    context.ellipse(6, 2.5, 20, 9).fill({ color: 0x0d1f14, alpha: 0.19 });
    if (variant === 1) {
      context.ellipse(-9, 3, 6.2, 3.2).fill({ color: 0x162b17, alpha: 0.26 });
      context.circle(-10, 0.5, 4.8).fill({ color: 0x2f682d, alpha: 0.9 });
      context.circle(-11.5, -0.8, 2.8).fill({ color: 0x579e43, alpha: 0.86 });
    } else if (variant === 2) {
      context.ellipse(10, 3.5, 5.5, 2.8).fill({ color: 0x162418, alpha: 0.28 });
      context.poly([5, 3, 8.5, -2.5, 14.5, 3]).fill({ color: 0x818883, alpha: 0.92 });
      context.poly([8.5, -2.5, 14.5, 3, 10.5, 4.5]).fill({ color: 0x545d59, alpha: 0.9 });
    }
    this.treeGroundContexts.set(variant, context);
    return context;
  }

  /** Reutiliza as texturas dos modelos 3D convertidos; só instancia detalhes próximos à câmera. */
  private addNaturalDetail(asset: string, x: number, y: number, width: number, seed: number): boolean {
    const texturePath = '/sprites/textures/' + asset;
    if (!this.textures[texturePath]) return false;
    const key = Math.floor(x / 512) + ',' + Math.floor(y / 512);
    const chunk = this.naturalDetailChunks.get(key) ?? [];
    chunk.push({ id: this.nextNaturalDetailId++, texturePath, x, y, width, seed });
    this.naturalDetailChunks.set(key, chunk);
    return true;
  }

  private updateNaturalDetailVisibility(bounds: ReturnType<PixiCityEngine['getVisibleWorldBounds']>): void {
    const chunks = treeChunkBounds(bounds);
    const quality = this.graphicsSettings.quality;
    const density = this.zoom >= 0.45 ? 100 : this.zoom >= 0.25 ? 65 : 30;
    const limit = quality === 'low' ? 280 : quality === 'medium' ? 700 : 1400;
    const signature = [chunks.minX, chunks.maxX, chunks.minY, chunks.maxY, density, limit].join(':');
    if (signature === this.naturalDetailSignature) return;
    this.naturalDetailSignature = signature;
    const needed = new Set<number>();
    for (let cy = chunks.minY; cy <= chunks.maxY && needed.size < limit; cy++) {
      for (let cx = chunks.minX; cx <= chunks.maxX && needed.size < limit; cx++) {
        for (const detail of this.naturalDetailChunks.get(cx + ',' + cy) ?? []) {
          if (needed.size >= limit) break;
          if (((detail.seed >>> 9) % 100) >= density) continue;
          const texture = this.textures[detail.texturePath];
          if (!texture) continue;
          needed.add(detail.id);
          if (this.naturalDetailSprites.has(detail.id)) continue;
          const sp = new Sprite(texture);
          const scale = detail.width / texture.width;
          sp.anchor.set(0.5, 0.98);
          sp.scale.set(detail.seed % 2 === 0 ? scale : -scale, scale);
          sp.position.set(detail.x, detail.y);
          sp.zIndex = detail.y;
          this.naturalDetailLayer.addChild(sp);
          this.naturalDetailSprites.set(detail.id, sp);
        }
      }
    }
    for (const [id, sprite] of this.naturalDetailSprites) {
      if (needed.has(id)) continue;
      this.naturalDetailLayer.removeChild(sprite);
      sprite.destroy();
      this.naturalDetailSprites.delete(id);
    }
  }

  private createLivingTree(tile: TileData, detailed: boolean): TreeInstance {
    const root = new Container();
    const { x: cx, y: cy } = gridToWorld(tile.x, tile.y);
    const map = this.snapshot;
    const nearStreet = map && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => {
      const uid = map.tiles[getTileIndex(tile.x+dx,tile.y+dy,map.mapSize ?? MAP_SIZE)]?.buildingUid;
      return uid && map.buildings[uid];
    });
    const scale = nearStreet ? .62 + tile.treeSeed * .22 : .86 + tile.treeSeed * .48;
    const species = tile.treeSpecies ?? 0;

    root.x = cx + (tile.treeSeed - 0.5) * 14;
    root.y = cy + HALF_H * 0.38 + (tile.treeSeed - 0.5) * 8;
    root.zIndex = getIsoDepth(tile.x, tile.y, 2);

    // Sombra e subtom natural com geometria compartilhada.
    const detailRoll = (tile.x * 29 + tile.y * 53) % 10;
    const groundVariant = detailRoll < 3 ? 1 : detailRoll === 3 ? 2 : 0;
    const groundGfx = new Graphics(this.getTreeGroundContext(detailed ? groundVariant : 0));
    groundGfx.scale.set(scale);
    root.addChild(groundGfx);

    const canopy = new Container();
    // Usa as 4 espécies nativas + ocasionalmente os sprites HD de Ipê-Amarelo e Sibipiruna para florestas mais ricas!
    const useNewFlora = species === 3 && ((tile.x + tile.y) % 2 === 0);
    const texKeys = [
      '/sprites/textures/tree_emerald.png',
      '/sprites/textures/tree_oak.png',
      '/sprites/textures/tree_pine.png',
      '/sprites/textures/tree_ipe.png',
      '/sprites/textures/tree_coconut.png',
    ];
    const oak = species === 1 ? this.textures['/sprites/textures/natural_oak.webp'] : undefined;
    const kitChoices = [
      { path: '/sprites/textures/kit-tree-1.webp', ax:.497, ay:.9584 },
      { path: '/sprites/textures/kit-tree-2.webp', ax:.5779, ay:.9348 },
      { path: '/sprites/textures/kit-tree-3.webp', ax:.4768, ay:.9986 },
      { path: '/sprites/textures/kit-tree-pine.webp', ax:.5091, ay:.8897 },
      { path: '/sprites/kits/nat-maple-1.webp', ax:.5641, ay:.98 },
      { path: '/sprites/kits/nat-birch-1.webp', ax:.4725, ay:.9908 },
      { path: '/sprites/kits/nat-pine-1.webp', ax:.4735, ay:.9807 },
      { path: '/sprites/kits/nat-palm-1.webp', ax:.5548, ay:.9522 },
    ];
    const kit =
      species === 4 && detailRoll % 2 === 0
        ? kitChoices[7]
        : species === 2 && detailRoll % 2 === 0
        ? kitChoices[detailRoll % 4 === 0 ? 6 : 3]
        : species <= 1 && detailRoll % 2 === 0
        ? kitChoices[(tile.x + tile.y * 7) % 6 === 4 ? 4 : (tile.x + tile.y * 7) % 6 === 5 ? 5 : (tile.x + tile.y * 7) % 3]
        : undefined;
    const kitTexture = kit ? this.textures[kit.path] : undefined;
    const tex = kitTexture ?? oak ??
      (useNewFlora
        ? this.textures[(tile.x % 2 === 0) ? '/sprites/new-city/ipe-amarelo.webp' : '/sprites/new-city/sibipiruna.webp']
        : undefined) ?? this.textures[texKeys[species] ?? texKeys[0]];
    if (tex) {
      const sp = new Sprite(tex);
      const targetW = (oak ? 94 : species === 2 ? 66 : species === 4 ? 66 : useNewFlora ? 78 : 86) * scale;
      const sc = targetW / tex.width;
      sp.anchor.set(kitTexture && kit ? kit.ax : 0.5, kitTexture && kit ? kit.ay : oak ? 0.98 : useNewFlora ? 0.96 : 0.92);
      sp.scale.set(tile.treeSeed > 0.5 ? sc : -sc, sc);
      canopy.addChild(sp);
    }

    root.addChild(canopy);

    return {
      container: root,
      canopy,
      ground: groundGfx,
      groundVariant,
      seed: tile.treeSeed,
      species,
      phase: tile.x * 0.7 + tile.y * 1.1 + tile.treeSeed * 6.28,
      swayAmp: 0.022 + tile.treeSeed * 0.016,
    };
  }

  private syncNaturalTrees(tiles: TileData[]): void {
    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
    const unlocked = this.snapshot?.unlockedSectorIds ?? [];
    const showWholeIsland = this.snapshot?.mapPresetId === 'tropical_island';
    this.treeChunks = indexTreeTiles(tiles, (tile) =>
      showWholeIsland || unlocked.length === 0 || isTileInUnlockedSector(tile.x, tile.y, mapN, unlocked));
    this.treeChunkSignature = '';
    this.updateNaturalTreeVisibility(this.getVisibleWorldBounds(180));
  }

  private updateNaturalTreeVisibility(bounds: ReturnType<PixiCityEngine['getVisibleWorldBounds']>): void {
    const chunks = treeChunkBounds(bounds);
    const quality = this.graphicsSettings.quality;
    const density = treeRenderDensity(this.zoom, quality);
    const detailed = (quality === 'ultra' || quality === 'high') && this.zoom >= 0.36;
    const signature = `${chunks.minX},${chunks.maxX},${chunks.minY},${chunks.maxY}:${density}:${detailed}`;
    if (signature === this.treeChunkSignature) return;
    this.treeChunkSignature = signature;

    const neededKeys = new Set<string>();
    for (let y = chunks.minY; y <= chunks.maxY; y++) {
      for (let x = chunks.minX; x <= chunks.maxX; x++) {
        for (const tile of this.treeChunks.get(`${x},${y}`) ?? []) {
          if (!shouldDrawTree(tile, density)) continue;
          const key = `${tile.x},${tile.y}`;
          neededKeys.add(key);
          const existing = this.treeInstances.get(key);
          if (existing && existing.seed === tile.treeSeed && existing.species === (tile.treeSpecies ?? 0)) {
            existing.ground.context = this.getTreeGroundContext(detailed ? existing.groundVariant : 0);
            continue;
          }
          if (existing) this.removeLivingTree(key, existing);
          const instance = this.createLivingTree(tile, detailed);
          this.objectLayer.addChild(instance.container);
          this.treeInstances.set(key, instance);
        }
      }
    }

    for (const [key, instance] of this.treeInstances) {
      if (!neededKeys.has(key)) this.removeLivingTree(key, instance);
    }
  }

  private removeLivingTree(key: string, instance: TreeInstance): void {
    this.objectLayer.removeChild(instance.container);
    instance.container.destroy({ children: true, context: false });
    this.treeInstances.delete(key);
  }

  private updateMovingHighlight(movingUid: string | null): void {
    for (const [uid, entry] of this.objectSprites.entries()) {
      entry.container.alpha = movingUid && uid === movingUid ? 0.4 : 1;
    }
  }

  /**
   * Configura escala, âncora geométrica exata (SPRITE_METRICS) e espelhamento 4-direções
   * de forma 100% idêntica para construções reais e prévias (ghost), garantindo alinhamento
   * paralelo e rente às calçadas sem invadir o asfalto!
   */
  private applyCalibratedBuildingSprite(
    sp: Sprite,
    tex: Texture,
    spritePath: string | undefined,
    def: BuildingDefinition | null | undefined,
    spanW: number,
    rot: number
  ): void {
    const metric = (spritePath && SPRITE_METRICS[spritePath]) || {
      anchorX: 0.5,
      anchorY: 0.992,
      lotRatio: 0.95,
      lotFill: undefined,
    };
    const isRes = def?.category === 'residential';
    const isMegaOrSvc = def?.category === 'megastructures' || def?.category === 'services';
    const lotFill = metric.lotFill ?? (isMegaOrSvc ? 0.99 : isRes ? 0.975 : 0.95);
    // Escala calculada pela largura real da base do terreno (evita encolhimento por árvores laterais)
    const effectiveBaseW = tex.width * Math.max(0.84, metric.lotRatio);
    const sc = (spanW * lotFill) / effectiveBaseW;

    sp.anchor.set(metric.anchorX, metric.anchorY);
    sp.roundPixels = true;
    const flipX = rot === 0 || rot === 3;
    sp.scale.set(flipX ? -sc : sc, sc);
  }

  private getSpritePathForLevel(defId: string, level: number): string | undefined {
    const def = BUILDING_MAP[defId];
    if (!def) return undefined;
    if (def.levelSprites && def.levelSprites.length > 0) {
      const idx = Math.max(0, Math.min(def.levelSprites.length - 1, level - 1));
      return def.levelSprites[idx];
    }
    return def.spritePath;
  }

  private syncRailway(buildings: Record<string, PlacedBuilding>, mapSize: number): void {
    const pieces = Object.values(buildings).filter(
      (building) => BUILDING_MAP[building.defId]?.infraSubcategory === 'railway' && building.workMode !== 'new'
    );
    const signature = pieces.map(({ uid, x, y }) => `${uid}:${x},${y}`).join(';');
    if (signature === this.railwaySignature) return;
    this.railwaySignature = signature;

    this.railwayGfx.clear();
    for (const service of this.railServices) {
      service.graphic.destroy();
      for (const car of service.cars) car.destroy();
    }
    const { tracks, routes } = getRailwayLayout(pieces, mapSize);
    const g = this.railwayGfx;
    for (const track of tracks) {
      const center = gridToWorld(track.x, track.y);
      const directions = track.directions.length ? track.directions : [{ x: 1, y: 0 }, { x: -1, y: 0 }];
      for (const direction of directions) {
        const end = gridToWorld(track.x + direction.x * 0.5, track.y + direction.y * 0.5);
        const dx = end.x - center.x;
        const dy = end.y - center.y;
        const length = Math.hypot(dx, dy);
        const nx = -dy / length;
        const ny = dx / length;
        g.moveTo(center.x, center.y).lineTo(end.x, end.y)
          .stroke({ color: 0x595c5b, width: 16 });
        for (const t of [0.14, 0.46, 0.8]) {
          const x = center.x + dx * t;
          const y = center.y + dy * t;
          g.moveTo(x - nx * 7, y - ny * 7).lineTo(x + nx * 7, y + ny * 7)
            .stroke({ color: 0x48382d, width: 3.4 });
        }
        for (const offset of [-3.4, 3.4]) {
          g.moveTo(center.x + nx * offset, center.y + ny * offset)
            .lineTo(end.x + nx * offset, end.y + ny * offset)
            .stroke({ color: 0xc9d0d3, width: 1.7 });
        }
      }
    }

    this.railServices = routes.map((route) => {
      const graphic = new Graphics();
      const texture = this.textures[KIT_TRAIN_TEXTURES[0]] ?? this.textures[TRAM_SPRITE_PATH];
      const cars = texture ? [new Sprite(texture), new Sprite(texture)] : [];
      for (const car of cars) car.anchor.set(TRAM_WHEEL_ANCHOR.x, TRAM_WHEEL_ANCHOR.y);
      this.railwayTrafficLayer.addChild(graphic, ...cars);
      return { path: route.map(({ x, y }) => gridToWorld(x, y)), graphic, cars, startedAt: this.railwayTime };
    });
    this.renderTrains();
  }

  private renderTrains(): void {
    for (let serviceIdx = 0; serviceIdx < this.railServices.length; serviceIdx++) {
      const { path, graphic, cars, startedAt } = this.railServices[serviceIdx];
      const fleet = KIT_TRAIN_FLEETS[serviceIdx % KIT_TRAIN_FLEETS.length];
      const distance = path.length - 1;
      if (distance < 1) continue;
      const travelTime = distance / TRAM_TILES_PER_SECOND;
      const stopTime = 1.8;
      const halfCycle = travelTime + stopTime;
      const cycle = (this.railwayTime - startedAt) % (halfCycle * 2);
      const returning = cycle >= halfCycle;
      const movingTime = Math.max(0, cycle % halfCycle - stopTime);
      const progress = Math.min(distance, movingTime * TRAM_TILES_PER_SECOND);
      const position = returning ? distance - progress : progress;
      // On short routes the cars still fit between the two platform tiles.
      const spacing = Math.min(0.43, distance * 0.30);
      const center = spacing + position / distance * (distance - 2 * spacing);
      graphic.clear();
      let depth = 0;
      for (const offset of [-spacing, spacing]) {
        const at = Math.max(0, Math.min(distance, center + offset));
        const index = Math.min(distance - 1, Math.floor(at));
        const from = path[index];
        const to = path[index + 1];
        const t = at - index;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        const grid = worldToGrid(x, y);
        depth = Math.max(depth, getIsoDepth(grid.x, grid.y, 4));
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const ux = (to.x - from.x) / length;
        const uy = (to.y - from.y) / length;
        const direction = returning ? -1 : 1;
        const tram = cars[offset < 0 ? 0 : 1];
        const tramWidth = Math.min(54, spacing * 125);
        if (offset * direction > 0) {
          const nose = tram ? tramWidth * 0.46 : 15;
          const lx = x + ux * direction * nose;
          const ly = y + uy * direction * nose - 4;
          const beamX = lx + ux * direction * 9;
          const beamY = ly + uy * direction * 9;
          const night = this.snapshot?.isNightMode;
          graphic.moveTo(lx, ly).lineTo(beamX, beamY)
            .stroke({ color: 0xffb54f, width: 8, alpha: night ? 0.34 : 0.18 });
          graphic.circle(lx, ly, 6).fill({ color: 0xffb54f, alpha: night ? 0.45 : 0.27 })
            .circle(lx, ly, 2.6).fill({ color: 0xffedac });
        }
        if (tram) {
          // The source model's nose faces grid -X at 0 degrees. Align each
          // outward-facing end with the actual segment, not a rotated flat picture.
          const endDirection = offset < 0 ? -1 : 1;
          const vx = ux * endDirection;
          const vy = uy * endDirection;
          const headingIndex = vx < 0 ? (vy < 0 ? 0 : 1) : (vy >= 0 ? 2 : 3);
          const isLeadingCar = offset * direction > 0;
          const modelTexture =
            this.textures[(isLeadingCar ? fleet.front : fleet.wagon)[headingIndex]] ??
            this.textures[fleet.front[headingIndex]] ??
            this.textures[KIT_TRAIN_TEXTURES[headingIndex]];
          if (modelTexture) {
            tram.texture = modelTexture;
            tram.anchor.set(KIT_TRAIN_GROUND_ANCHOR.x, KIT_TRAIN_GROUND_ANCHOR.y);
            tram.scale.set(tramWidth / KIT_TRAIN_LENGTH_PX);
            tram.rotation = 0;
          } else {
            const oldTexture = this.textures[TRAM_SPRITE_PATH];
            if (oldTexture) tram.texture = oldTexture;
            tram.anchor.set(TRAM_WHEEL_ANCHOR.x, TRAM_WHEEL_ANCHOR.y);
            const scale = tramWidth / tram.texture.width;
            const trackAngle = Math.atan2(uy * Math.sign(ux), Math.abs(ux));
            const mirror = trackAngle > 0 ? -1 : 1;
            tram.scale.set(mirror * scale, scale);
            tram.rotation = trackAngle - mirror * TRAM_WHEEL_ANGLE;
          }
          tram.position.set(x, y);
          tram.zIndex = getIsoDepth(grid.x, grid.y, 4);
          continue;
        }
        const car = (height: number, halfWidth: number) => [
          x - ux * 16 + uy * halfWidth, y - uy * 16 - ux * halfWidth - height,
          x + ux * 16 + uy * halfWidth, y + uy * 16 - ux * halfWidth - height,
          x + ux * 16 - uy * halfWidth, y + uy * 16 + ux * halfWidth - height,
          x - ux * 16 - uy * halfWidth, y - uy * 16 + ux * halfWidth - height,
        ];
        graphic.poly(car(1, 6)).fill({ color: 0x1d3445 })
          .poly(car(5, 6)).fill({ color: 0x197477 })
          .poly(car(10, 5)).fill({ color: 0xe6e6d6 });
      }
      graphic.zIndex = depth + 1;
    }
  }

  private syncBuildings(
    buildings: Record<string, PlacedBuilding>,
    movingUid: string | null
  ): void {
    const activeUids = new Set<string>();
    const dockTypes = new Set(Object.values(MARITIME_TERMINAL_BY_VESSEL));
    const terminals = Object.values(buildings).filter(b => dockTypes.has(b.defId) && b.workMode !== 'new');
    const dockSignature = terminals.map(b => `${b.uid}:${b.x},${b.y}`).sort().join('|');

    for (const b of Object.values(buildings)) {
      const def = BUILDING_MAP[b.defId];
      if (!def || def.isRoad || b.defId === RAIL_TRACK_ID) continue;
      activeUids.add(b.uid);

      const { w, h } = getBuildingFootprint(def);
      const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
      const work = getBuildingWorkStatus(b, def);
      const workStage = work ? work.stage : 4;
      const displayLevel = work && work.mode === 'upgrade' ? work.targetLevel : b.level;
      const spritePath = this.getSpritePathForLevel(b.defId, displayLevel) ?? '';
      const rot = b.rotation ?? 0;

      const tex = spritePath ? this.ensureTextureLoaded(spritePath) : undefined;
      const hasTexNow = Boolean(tex);

      let entry = this.objectSprites.get(b.uid);
      const needsRebuild =
        !entry ||
        entry.spriteKey !== spritePath ||
        entry.rotation !== rot ||
        entry.level !== b.level ||
        entry.hasTexture !== hasTexNow ||
        entry.workStage !== workStage;

      if (needsRebuild) {
        if (entry) {
          this.objectLayer.removeChild(entry.container);
          entry.container.destroy({ children: true });
        }

        const container = new Container();

        let windows: Graphics | undefined;
        const home = def.category === 'residential';
        const smallAccessory = b.defId.startsWith('deco_kit_');

        // Sombra de contato (Ambient Occlusion) ancorando a fundação no solo
        if (!smallAccessory) {
          const ao = new Graphics();
          ao.label = 'building-ao';
          ao.visible = this.graphicsSettings.buildingShadows;
          if (home) {
            const half = geom.spanW / 2;
            const mid = -geom.spanH / 2;
            for (const k of [1, .93, .84]) {
              ao.poly([0, mid+mid*k, half*k, mid, 0, mid-mid*k, -half*k, mid])
                .fill({color: 0x142c20, alpha: .13});
            }
          } else ao.ellipse(0, -geom.spanH * 0.5, geom.spanW * 0.30, geom.spanH * 0.27)
            .fill({ color: 0x020617, alpha: 0.22 });
          container.addChild(ao);
        }

        // Sombra projetada pelo sol proporcional ao terreno real ocupado (w x h)
        const shadow = new Graphics();
        shadow.label = 'building-shadow';
        shadow.visible = this.graphicsSettings.buildingShadows;
        if (home) {
          const dx = geom.spanW * .44;
          const dy = geom.spanH * .46;
          const offset = Math.min(18, geom.spanW * .065);
          shadow.poly([0,-dy*2,dx,-dy,0,0,-dx,-dy,-dx-offset,-dy-3,-offset,-dy*2-3])
            .fill({color:0x17263a,alpha:.21});
        } else shadow
          .ellipse(
            4,
            smallAccessory ? -1 : -geom.spanH * 0.48,
            smallAccessory ? 3.5 : geom.spanW * 0.38,
            smallAccessory ? 1.8 : geom.spanH * 0.36
          )
          .fill({ color: 0x0f172a, alpha: 0.22 });
        shadow.x = this.sunShadowPose.offsetX;
        shadow.scale.set(this.sunShadowPose.scaleX, this.sunShadowPose.scaleY);
        shadow.skew.x = this.sunShadowPose.skewX;
        shadow.alpha = this.sunShadowPose.alpha;
        container.addChild(shadow);

        if (def.id === 'deco_quiosque_flutuante') {
          const platform = new Graphics();
          const deck = getTileDiamondPoints(0, -geom.spanH * 0.5);
          platform.poly(deck.map((value, index) => index % 2 ? value + 5 : value))
            .fill({ color: 0x443228 });
          platform.poly(deck).fill({ color: 0x9b6a43 })
            .stroke({ color: 0xd7aa73, width: 2 });
          container.addChild(platform);
        }

        if (work && work.stage < 4) {
          this.buildConstructionStageVisual(
            container,
            work.stage as 1 | 2 | 3,
            work.needsCrane,
            geom.spanW,
            geom.spanH,
            def,
            tex,
            spritePath,
            rot
          );
        } else {
          // Moldura discreta de nível para construções evoluídas
          if (b.level >= 2 && !home) {
            const trim = new Graphics();
            const trimCol =
              b.level >= 5 ? 0xfbbf24 : b.level >= 3 ? 0x38bdf8 : 0x34d399;
            trim
              .poly([
                0,
                -geom.spanH + 6,
                geom.spanW / 2 - 8,
                -geom.spanH / 2,
                0,
                -6,
                -geom.spanW / 2 + 8,
                -geom.spanH / 2,
              ])
              .stroke({ color: trimCol, width: 1.8, alpha: 0.48 });
            container.addChild(trim);
          }

          // Calçada urbana discreta quando a construção encosta em uma rua
          if (!smallAccessory && !def.canBuildOnWater && this.snapshot) {
            const mapN = this.snapshot.mapSize ?? MAP_SIZE;
            const perim = getFootprintPerimeterNeighbors(b.x, b.y, w, h, mapN);
            const touchesRoad = perim.some((pt) => {
              const bUid = this.snapshot?.tiles[getTileIndex(pt.x, pt.y, mapN)]?.buildingUid;
              const adj = bUid ? this.snapshot?.buildings[bUid] : undefined;
              return Boolean(adj && BUILDING_MAP[adj.defId]?.isRoad);
            });
            if (touchesRoad) {
              const curb = new Graphics();
              curb
                .poly([
                  0,
                  -geom.spanH + 1,
                  geom.spanW / 2 - 2,
                  -geom.spanH / 2,
                  0,
                  -1,
                  -geom.spanW / 2 + 2,
                  -geom.spanH / 2,
                ])
                .fill({ color: 0xcbd5e1, alpha: 0.14 })
                .stroke({ color: 0x94a3b8, width: 1.1, alpha: 0.28 });
              container.addChild(curb);
            }
          }

          let builtSpriteRef: Sprite | undefined;
          let builtScaleX = 1;
          if (tex) {
            const sp = new Sprite(tex);
            this.applyCalibratedBuildingSprite(sp, tex, spritePath, def, geom.spanW, rot);
            if (def.category === 'residential') {
              // Variação sutil e determinística de fachada para evitar aparência de casas clonadas
              const houseTints = [0xffffff, 0xfffaf0, 0xf5f9ff, 0xfff5ec, 0xf6fbf4];
              const tintIdx = Math.abs(b.x * 13 + b.y * 29 + b.level * 7) % houseTints.length;
              sp.tint = houseTints[tintIdx];
            } else if (rot === 2 || rot === 3) {
              sp.tint = 0xeef3f8;
            }
            sp.y = 0;

            // Reflexo sutil na água para construções imediatamente à beira-mar (modo high/ultra)
            const highWaterRefl =
              this.graphicsSettings.waterEffects &&
              (this.graphicsSettings.quality === 'high' || this.graphicsSettings.quality === 'ultra') &&
              !smallAccessory &&
              this.snapshot;
            if (highWaterRefl && this.snapshot) {
              const mapN = this.snapshot.mapSize ?? MAP_SIZE;
              const perim = getFootprintPerimeterNeighbors(b.x, b.y, w, h, mapN);
              const touchesWater = perim.some(
                (pt) => this.snapshot?.tiles[getTileIndex(pt.x, pt.y, mapN)]?.terrain === 'water'
              );
              if (touchesWater) {
                const refl = new Sprite(tex);
                refl.label = 'building-water-reflection';
                refl.anchor.set(sp.anchor.x, sp.anchor.y);
                refl.scale.set(sp.scale.x, -sp.scale.y * 0.52);
                refl.y = 3;
                refl.alpha = 0.16;
                refl.tint = 0x7dd3fc;
                container.addChild(refl);
              }
            }

            container.addChild(sp);
            if (home && homeLights[spritePath]?.length) {
              // Same anchor, mirror and scale as the facade. Keep the glow below nearer buildings.
              const panes = new Graphics();
              windows = panes;
              windows.label = 'residential-lights';
              const unit = sp.width / 144;
              const seed = b.x * 17 + b.y * 31;
              homeLights[spritePath].forEach(([px,py],i) => {
                if (i && (i + seed) % 3 === 0) return;
                const x = (px - 144 * sp.anchor.x) * unit * Math.sign(sp.scale.x);
                const y = py * unit - sp.height * sp.anchor.y;
                const color = [0xffd58a,0xffefa8,0xffc575,0xffe2ad,0xcceaff][(seed+i)%5];
                const size = Math.min(2, unit);
                panes.circle(x,y,size*6).fill({color,alpha:.11})
                  .circle(x,y,size*3).fill({color,alpha:.23})
                  .roundRect(x-size*1.4,y-size*2,size*2.8,size*4,size*.55).fill({color,alpha:.83});
              });
              container.addChild(windows);
            }
            builtSpriteRef = sp;
            builtScaleX = Math.abs(sp.scale.x);
          }

          // Estrelas de nível (somente para construções que evoluíram)
          if (b.level > 1 && !home) {
            const badge = new Graphics();
            const stars = Math.min(6, b.level);
            for (let i = 0; i < stars; i++) {
              const sx = (i - (stars - 1) / 2) * 8;
              badge
                .circle(sx, -TILE_HEIGHT * 0.14, 2.8)
                .fill({ color: 0xfbbf24 })
                .stroke({ color: 0x0f172a, width: 1 });
            }
            container.addChild(badge);
          }
          // Salva referência para espelhamento de barcos navegando
          (container as unknown as { __spriteRef?: Sprite; __baseScaleX?: number }).__spriteRef = builtSpriteRef;
          (container as unknown as { __spriteRef?: Sprite; __baseScaleX?: number }).__baseScaleX = builtScaleX;
        }

        this.objectLayer.addChild(container);
        const isFreshOrStageChanged =
          this.hasSyncedBuildingsOnce &&
          (!entry || entry.level !== b.level || entry.workStage !== workStage);
        if (isFreshOrStageChanged) {
          container.scale.set(1.05, 0.84);
          this.buildPops.set(b.uid, { container, elapsed: 0, duration: 0.24 });
          this.spawnBuildDust(geom.centerX, geom.centerY, geom.spanW);
        }
        const isAquatic = Boolean(def.canBuildOnWater && !def.isRoad);
        const isFloatingVessel = isAquatic && def.id !== 'ind_oil_platform';
        const canSail =
          isFloatingVessel &&
          workStage >= 4 &&
          (def.id === 'leisure_cruise_ship' ||
            def.id === 'ind_fishing_boat' ||
            def.id === 'ind_container_ship' ||
            def.id === 'service_coast_guard' ||
            def.id === 'leisure_luxury_yacht' ||
            def.id === 'infra_ferry_boat');

        const cMeta = container as unknown as { __spriteRef?: Sprite; __baseScaleX?: number };
        entry = {
          container,
          defId: def.id,
          spriteKey: spritePath,
          windows,
          spriteRef: cMeta.__spriteRef,
          baseScaleX: cMeta.__baseScaleX ?? 1,
          rotation: rot,
          level: b.level,
          hasTexture: hasTexNow,
          workStage,
          baseX: geom.centerX,
          baseY: geom.bottomY,
          centerX: geom.centerX,
          centerY: geom.centerY,
          spanW: geom.spanW,
          spanH: geom.spanH,
          isAquatic,
          isFloatingVessel,
          canSail,
          sailPath: [],
          bobPhase: ((b.x * 1.73 + b.y * 2.41) % (Math.PI * 2)),
        };
        this.objectSprites.set(b.uid, entry);
      }
      if (entry?.windows) {
        const power = this.snapshot?.infraSim?.reports[b.uid]?.needs.find(n => n.key === 'power')?.status;
        entry.windows.visible = Boolean(this.snapshot?.isNightMode && b.residents > 0 && (!power || power === 'met'));
      }

      if (entry) {
        const movedOrigin = entry.baseX !== geom.centerX || entry.baseY !== geom.bottomY;
        if (entry.canSail && this.snapshot && (movedOrigin || entry.sailTiles !== this.snapshot.tiles || entry.sailTerminalSignature !== dockSignature)) {
          entry.sailPath = buildVesselPath(b, w, h, this.snapshot.tiles, this.snapshot.mapSize ?? MAP_SIZE, terminals);
          entry.sailTiles = this.snapshot.tiles;
          entry.sailTerminalSignature = dockSignature;
        }
        entry.baseX = geom.centerX;
        entry.baseY = geom.bottomY;
        entry.centerX = geom.centerX;
        entry.centerY = geom.centerY;
        entry.spanW = geom.spanW;
        entry.spanH = geom.spanH;
        if (!entry.canSail || movedOrigin) {
          entry.container.x = geom.centerX;
          entry.container.y = geom.bottomY;
        }
        // Ordenação isométrica exata pelo centro geométrico da base w×h (garante sobreposição perfeita entre 1×1 até 12×12)
        entry.container.zIndex = getIsoDepth(b.x + (w - 1) / 2, b.y + (h - 1) / 2, 5);
        entry.container.alpha = movingUid && b.uid === movingUid ? 0.4 : 1;
      }
    }

    for (const [uid, entry] of this.objectSprites.entries()) {
      if (!activeUids.has(uid)) {
        this.objectLayer.removeChild(entry.container);
        entry.container.destroy({ children: true });
        this.objectSprites.delete(uid);
      }
    }
    this.hasSyncedBuildingsOnce = true;
  }

  private renderSelection(): void {
    const g = this.selectionGfx;
    g.clear();
    if (!this.snapshot?.selectedTile) return;

    const mapN = this.snapshot.mapSize ?? MAP_SIZE;
    const { x, y } = this.snapshot.selectedTile;
    const tile = this.snapshot.tiles[getTileIndex(x, y, mapN)];
    if (tile?.buildingUid) {
      const b = this.snapshot.buildings[tile.buildingUid];
      const def = b ? BUILDING_MAP[b.defId] : null;
      if (b && def) {
        const { w, h } = getBuildingFootprint(def);
        const geom = this.getFootprintWorldGeometry(b.x, b.y, w, h);
        g.poly(geom.pts)
          .fill({ color: 0x38bdf8, alpha: 0.2 })
          .stroke({ color: 0x7dd3fc, width: 2.8 });
        const cov = getServiceCoverageSpec(def, b.level);
        if (cov) {
          g.ellipse(
            geom.centerX,
            geom.centerY,
            cov.radius * HALF_W,
            cov.radius * HALF_H
          )
            .fill({ color: cov.color, alpha: 0.13 })
            .stroke({ color: cov.strokeColor, width: 2.2, alpha: 0.78 });
          g.ellipse(
            geom.centerX,
            geom.centerY,
            cov.radius * HALF_W * 0.55,
            cov.radius * HALF_H * 0.55
          ).stroke({ color: cov.strokeColor, width: 1.1, alpha: 0.3 });
          if (cov.pollutionRadius && cov.pollutionRadius > 0) {
            g.ellipse(
              geom.centerX,
              geom.centerY,
              cov.pollutionRadius * HALF_W,
              cov.pollutionRadius * HALF_H
            )
              .fill({ color: 0xef4444, alpha: 0.16 })
              .stroke({ color: 0xf97316, width: 2.0, alpha: 0.85 });
          }
        }
        return;
      }
    }

    const { x: cx, y: cy } = gridToWorld(x, y);
    const pts = getTileDiamondPoints(cx, cy);
    g.poly(pts)
      .fill({ color: 0x38bdf8, alpha: 0.2 })
      .stroke({ color: 0x7dd3fc, width: 2.5 });
  }

  public setHoverTile(gx: number, gy: number): void {
    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
    const x = Math.max(0, Math.min(mapN - 1, Math.floor(gx)));
    const y = Math.max(0, Math.min(mapN - 1, Math.floor(gy)));
    this.hoverTile = { x, y };
    this.renderHoverAndGhost();
  }

  public getCenterGridTile(): { x: number; y: number } {
    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
    const cx = this.app.screen.width * 0.5;
    const cy = this.app.screen.height * 0.5;
    const wx = (cx - this.worldContainer.x) / this.zoom;
    const wy = (cy - this.worldContainer.y) / this.zoom;
    const gx = Math.floor((wx / HALF_W + wy / HALF_H) / 2);
    const gy = Math.floor((wy / HALF_H - wx / HALF_W) / 2);
    return {
      x: Math.max(0, Math.min(mapN - 1, gx)),
      y: Math.max(0, Math.min(mapN - 1, gy)),
    };
  }

  private positionPlacementHint(): void {
    if (!this.placementHint.visible || !this.hoverTile) return;
    const point = gridToWorld(this.hoverTile.x, this.hoverTile.y);
    const x = this.worldContainer.x + point.x * this.zoom;
    const y = this.worldContainer.y + point.y * this.zoom;
    this.placementHint.position.set(
      Math.max(8, Math.min(x + 16, this.app.screen.width - this.placementHint.width - 8)),
      Math.max(8, Math.min(y + 14, this.app.screen.height - this.placementHint.height - 8))
    );
  }

  private drawMultiTileFootprintPreview(
    g: Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    check: PlacementCheck,
    okColor: number,
    okStroke: number
  ): void {
    const blocked = new Set((check.blockedLots ?? []).map((lot) => `${lot.x},${lot.y}`));
    const globalBlock = !check.ok && blocked.size === 0;
    for (const lot of getFootprintTiles(x, y, w, h)) {
      const invalid = blocked.has(`${lot.x},${lot.y}`);
      const point = gridToWorld(lot.x, lot.y);
      g.poly(getTileDiamondPoints(point.x, point.y))
        .fill({ color: invalid ? 0xef4444 : globalBlock ? 0xfbbf24 : okColor, alpha: invalid ? 0.45 : 0.2 })
        .stroke({ color: invalid ? 0xfca5a5 : globalBlock ? 0xfde68a : okStroke, width: invalid ? 2.5 : 1.35 });
    }
    if (check.reason && !check.ok) {
      this.placementHint.text = check.reason;
      this.placementHint.visible = true;
      this.positionPlacementHint();
    }
  }

  private infrastructureDraft: Array<{ x: number; y: number }> = [];

  public setInfrastructureDraft(path: Array<{ x: number; y: number }>): void {
    this.infrastructureDraft = path;
    this.renderHoverAndGhost();
  }

  private renderHoverAndGhost(): void {
    const g = this.hoverGfx;
    g.clear();
    this.placementHint.visible = false;

    if (this.ghostSprite) {
      this.overlayLayer.removeChild(this.ghostSprite);
      this.ghostSprite.destroy();
      this.ghostSprite = null;
    }

    if (!this.hoverTile || !this.snapshot) return;
    const mapN = this.snapshot.mapSize ?? MAP_SIZE;
    const { x, y } = this.hoverTile;
    if (x < 0 || y < 0 || x >= mapN || y >= mapN) return;

    const { x: cx, y: cy } = gridToWorld(x, y);
    const pts = getTileDiamondPoints(cx, cy);
    const { toolMode, selectedBuildId, movingBuildingUid } = this.snapshot;

    if (toolMode === 'infra' && this.snapshot.activeInfraTool) {
      const tool = this.snapshot.activeInfraTool;
      const previewCoords =
        this.isRoadDragging && this.roadDragPath.length > 0
          ? [...this.infrastructureDraft, ...this.roadDragPath]
          : this.infrastructureDraft.length ? this.infrastructureDraft : [{ x, y }];
      const previewCol =
        tool === 'infra_erase'
          ? 0xef4444
          : tool === 'utility_trench'
          ? 0x06b6d4
          : tool === 'road_upgrade'
          ? 0x10b981
          : tool === 'water_pipe'
          ? 0x38bdf8
          : tool === 'sewage_pipe'
          ? 0xc08457
          : tool.startsWith('power_')
          ? 0xfacc15
          : 0xf97316;

      const keys = new Set(previewCoords.map(point => `${point.x},${point.y}`));
      for (let i = 0; i < previewCoords.length; i++) {
        const pc = previewCoords[i];
        const pw = gridToWorld(pc.x, pc.y);
        const pPts = getTileDiamondPoints(pw.x, pw.y);
        g.poly(pPts)
          .fill({ color: previewCol, alpha: 0.25 })
          .stroke({ color: previewCol, width: 1.8, alpha: 0.92 });
        for (const [nx, ny] of [[pc.x + 1, pc.y], [pc.x, pc.y + 1]]) {
          if (!keys.has(`${nx},${ny}`)) continue;
          const neighbor = gridToWorld(nx, ny);
          g.moveTo(pw.x, pw.y).lineTo(neighbor.x, neighbor.y)
            .stroke({ color: previewCol, width: 4.5, alpha: 0.9 });
        }
      }
      return;
    }

    if (toolMode === 'district') {
      const brushSz = this.snapshot.districtBrushSize ?? 1;
      const radius = brushSz === 3 ? 1 : 0;
      const activeDist = this.snapshot.activeCustomDistrictId
        ? this.snapshot.customDistricts?.[this.snapshot.activeCustomDistrictId]
        : null;
      const col = activeDist
        ? parseInt(activeDist.color.replace('#', ''), 16) || 0x38bdf8
        : 0x94a3b8;
      const unlocked = this.snapshot.unlockedSectorIds ?? [];
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const tx = x + dx;
          const ty = y + dy;
          if (tx < 0 || ty < 0 || tx >= mapN || ty >= mapN) continue;
          const ok = unlocked.length === 0 || isTileInUnlockedSector(tx, ty, mapN, unlocked);
          const tWorld = gridToWorld(tx, ty);
          const tPts = getTileDiamondPoints(tWorld.x, tWorld.y);
          g.poly(tPts)
            .fill({ color: ok ? col : 0xef4444, alpha: ok ? 0.34 : 0.2 })
            .stroke({ color: ok ? 0xffffff : 0xfca5a5, width: 1.8 });
        }
      }
      return;
    }

    // Destaque suave ao passar o mouse sobre setor bloqueado no modo Selecionar
    if (
      toolMode === 'select' &&
      this.snapshot.unlockedSectorIds &&
      this.snapshot.unlockedSectorIds.length > 0 &&
      !this.snapshot.tiles[getTileIndex(x, y, mapN)]?.buildingUid &&
      !isTileInUnlockedSector(x, y, mapN, this.snapshot.unlockedSectorIds)
    ) {
      if (this.snapshot.mapPresetId === 'tropical_island') {
        if (this.snapshot.tiles[getTileIndex(x, y, mapN)]?.terrain !== 'water') {
          const point = gridToWorld(x, y);
          g.poly(getTileDiamondPoints(point.x, point.y))
            .fill({ color: 0xfbbf24, alpha: 0.24 })
            .stroke({ color: 0xfef08a, width: 2 });
        }
        return;
      }
      const sid = getSectorIdForTile(x, y, mapN);
      const sec = getExpansionSectors(mapN).find((s) => s.id === sid);
      if (sec) {
        const top = gridToWorld(sec.minX, sec.minY);
        const right = gridToWorld(sec.maxX, sec.minY);
        const bottom = gridToWorld(sec.maxX, sec.maxY);
        const left = gridToWorld(sec.minX, sec.maxY);
        g.poly([
          top.x,
          top.y - HALF_H,
          right.x + HALF_W,
          right.y,
          bottom.x,
          bottom.y + HALF_H,
          left.x - HALF_W,
          left.y,
        ])
          .fill({ color: 0xfbbf24, alpha: 0.08 })
          .stroke({ color: 0xfef08a, width: 2.6, alpha: 0.85 });
      }
      return;
    }

    if (toolMode === 'rotate') {
      const hoveredTile = this.snapshot.tiles[getTileIndex(x, y, mapN)];
      if (hoveredTile?.buildingUid) {
        const hb = this.snapshot.buildings[hoveredTile.buildingUid];
        const hdef = hb ? BUILDING_MAP[hb.defId] : null;
        if (hb && hdef && !hdef.isRoad) {
          const { w, h } = getBuildingFootprint(hdef);
          const geom = this.getFootprintWorldGeometry(hb.x, hb.y, w, h);
          g.poly(geom.pts)
            .fill({ color: 0x38bdf8, alpha: 0.3 })
            .stroke({ color: 0x7dd3fc, width: 2.5 });
          return;
        }
      }
      g.poly(pts)
        .fill({ color: 0x38bdf8, alpha: 0.12 })
        .stroke({ color: 0x7dd3fc, width: 1.8 });
      return;
    }

    if (toolMode === 'clear_trees' || toolMode === 'plant_trees' || toolMode === 'edit_terrain') {
      const brushSz = this.snapshot.terrainBrushSize ?? 1;
      const radius = brushSz === 5 ? 2 : brushSz === 3 ? 1 : 0;
      const mapN = this.snapshot.mapSize ?? MAP_SIZE;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const tx = x + dx;
          const ty = y + dy;
          if (tx < 0 || ty < 0 || tx >= mapN || ty >= mapN) continue;
          const tWorld = gridToWorld(tx, ty);
          const tPts = getTileDiamondPoints(tWorld.x, tWorld.y);
          const tile = this.snapshot.tiles[getTileIndex(tx, ty, mapN)];
          if (toolMode === 'clear_trees') {
            const ok = Boolean(tile?.hasNaturalTree);
            g.poly(tPts)
              .fill({ color: ok ? 0xf59e0b : 0x64748b, alpha: ok ? 0.34 : 0.12 })
              .stroke({ color: ok ? 0xfcd34d : 0x94a3b8, width: 1.8 });
          } else if (toolMode === 'plant_trees') {
            const ok = Boolean(tile && tile.terrain !== 'water' && !tile.buildingUid && !tile.hasNaturalTree);
            g.poly(tPts)
              .fill({ color: ok ? 0x22c55e : 0xef4444, alpha: ok ? 0.28 : 0.18 })
              .stroke({ color: ok ? 0x86efac : 0xfca5a5, width: 1.8 });
          } else {
            const ok = Boolean(tile && !tile.buildingUid);
            g.poly(tPts)
              .fill({ color: ok ? 0x06b6d4 : 0xef4444, alpha: ok ? 0.28 : 0.18 })
              .stroke({ color: ok ? 0x67e8f9 : 0xfca5a5, width: 1.8 });
          }
        }
      }
      return;
    }

    if (toolMode === 'demolish') {
      const hoveredTile = this.snapshot.tiles[getTileIndex(x, y, mapN)];
      if (hoveredTile?.buildingUid) {
        const hb = this.snapshot.buildings[hoveredTile.buildingUid];
        const hdef = hb ? BUILDING_MAP[hb.defId] : null;
        if (hb && hdef) {
          const { w, h } = getBuildingFootprint(hdef);
          const geom = this.getFootprintWorldGeometry(hb.x, hb.y, w, h);
          g.poly(geom.pts)
            .fill({ color: 0xef4444, alpha: 0.34 })
            .stroke({ color: 0xfca5a5, width: 2.8 });
          return;
        }
      }
      g.poly(pts)
        .fill({ color: 0xef4444, alpha: 0.34 })
        .stroke({ color: 0xfca5a5, width: 2.5 });
      return;
    }

    if (toolMode === 'move') {
      if (movingBuildingUid) {
        const movingB = this.snapshot.buildings[movingBuildingUid];
        const def = movingB ? BUILDING_MAP[movingB.defId] : null;
        const { w, h } = getBuildingFootprint(def);
        const origin = getCenteredPlacementOrigin(x, y, w, h);
        const check = this.callbacks.canMoveCheck(origin.x, origin.y, movingBuildingUid);
        const geom = this.getFootprintWorldGeometry(origin.x, origin.y, w, h);

        this.drawMultiTileFootprintPreview(
          g,
          origin.x,
          origin.y,
          w,
          h,
          check,
          0x38bdf8,
          0x7dd3fc
        );

        const spPath = movingB ? this.getSpritePathForLevel(movingB.defId, movingB.level) : undefined;
        const movingTex = spPath ? this.ensureTextureLoaded(spPath) : undefined;
        if (movingTex) {
          const ghost = new Sprite(movingTex);
          const autoRot = computeAutoRotation(
            origin.x,
            origin.y,
            this.snapshot.tiles,
            this.snapshot.buildings,
            mapN,
            w,
            h
          );
          this.applyCalibratedBuildingSprite(ghost, movingTex, spPath, def, geom.spanW, autoRot);
          ghost.x = geom.centerX;
          ghost.y = geom.bottomY;
          ghost.alpha = 0.68;
          ghost.tint = check.ok ? 0xe0f2fe : 0xfecaca;
          this.overlayLayer.addChild(ghost);
          this.ghostSprite = ghost;
        }
      } else {
        const tile = this.snapshot.tiles[getTileIndex(x, y, mapN)];
        if (tile?.buildingUid) {
          const hb = this.snapshot.buildings[tile.buildingUid];
          const hdef = hb ? BUILDING_MAP[hb.defId] : null;
          if (hb && hdef) {
            const { w, h } = getBuildingFootprint(hdef);
            const geom = this.getFootprintWorldGeometry(hb.x, hb.y, w, h);
            g.poly(geom.pts)
              .fill({ color: 0x38bdf8, alpha: 0.3 })
              .stroke({ color: 0x7dd3fc, width: 2.5 });
            return;
          }
        }
        g.poly(pts)
          .fill({ color: 0xffffff, alpha: 0.1 })
          .stroke({ color: 0xffffff, width: 2 });
      }
      return;
    }

    if (toolMode === 'build' && selectedBuildId) {
      const def = BUILDING_MAP[selectedBuildId];

      // Prévia viva de vias (incluindo curvas 90°, cruzamentos em T/X e transições com ruas vizinhas!)
      if (def?.isRoad) {
        const previewCoords =
          this.isRoadDragging && this.roadDragPath.length > 0
            ? this.roadDragPath
            : [{ x, y }];
        const targetVariant = (def.roadVariant ?? 'street') as RoadVariant;

        const virtualLookup = new Map<string, RoadVariant>();
        for (const b of Object.values(this.snapshot.buildings)) {
          const bd = BUILDING_MAP[b.defId];
          if (bd?.isRoad) {
            virtualLookup.set(`${b.x},${b.y}`, (bd.roadVariant ?? 'street') as RoadVariant);
          }
        }

        const previewBlockedSet = new Set<string>();
        const previewCellSet = new Set<string>();
        const cellsToRenderMap = new Map<string, { x: number; y: number; variant: RoadVariant }>();
        let firstBlockedReason: string | undefined;

        for (const pc of previewCoords) {
          const key = `${pc.x},${pc.y}`;
          previewCellSet.add(key);
          const check = this.callbacks.canPlaceCheck(pc.x, pc.y, selectedBuildId);
          const existingTile = this.snapshot.tiles[getTileIndex(pc.x, pc.y, mapN)];
          const existingB = existingTile?.buildingUid
            ? this.snapshot.buildings[existingTile.buildingUid]
            : undefined;
          const sameRoadAlreadyThere = Boolean(existingB && existingB.defId === selectedBuildId);
          const autoBridgeValid =
            !def.canBuildOnWater &&
            def.roadVariant !== 'boardwalk' &&
            existingTile?.terrain === 'water' &&
            !existingTile.buildingUid &&
            isTileInUnlockedSector(pc.x, pc.y, mapN, this.snapshot.unlockedSectorIds ?? []);
          const isValid = check.ok || sameRoadAlreadyThere || autoBridgeValid;

          if (!isValid) {
            previewBlockedSet.add(key);
            firstBlockedReason ??= check.reason;
          }
          const cellVariant: RoadVariant = autoBridgeValid ? 'bridge' : targetVariant;
          virtualLookup.set(key, cellVariant);
          cellsToRenderMap.set(key, { x: pc.x, y: pc.y, variant: cellVariant });

          // Desenha marcação verde/azul/vermelha sob cada terreno da prévia
          const pWorld = gridToWorld(pc.x, pc.y);
          const pPts = getTileDiamondPoints(pWorld.x, pWorld.y);
          g.poly(pPts)
            .fill({
              color: !isValid ? 0xef4444 : autoBridgeValid ? 0x38bdf8 : 0x10b981,
              alpha: !isValid ? 0.42 : 0.24,
            })
            .stroke({
              color: !isValid ? 0xfca5a5 : autoBridgeValid ? 0x7dd3fc : 0x6ee7b7,
              width: !isValid ? 2.2 : 1.6,
              alpha: 0.92,
            });
        }

        if (previewBlockedSet.size > 0 && firstBlockedReason) {
          this.placementHint.text =
            previewBlockedSet.size > 1
              ? `${firstBlockedReason} (${previewBlockedSet.size} trechos bloqueados)`
              : firstBlockedReason;
          this.placementHint.visible = true;
          this.positionPlacementHint();
        }

        // Inclui vias vizinhas já existentes para pré-visualizar curvas e cruzamentos ao vivo!
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const pc of previewCoords) {
          for (const [dx, dy] of dirs) {
            const nx = pc.x + dx;
            const ny = pc.y + dy;
            const nKey = `${nx},${ny}`;
            if (cellsToRenderMap.has(nKey)) continue;
            const nVar = virtualLookup.get(nKey);
            if (nVar) {
              cellsToRenderMap.set(nKey, { x: nx, y: ny, variant: nVar });
            }
          }
        }

        this.renderRoadNetworkGeometry(
          g,
          Array.from(cellsToRenderMap.values()),
          (gx, gy) => virtualLookup.get(`${gx},${gy}`),
          this.snapshot.tiles,
          this.snapshot.buildings,
          {
            isNight: this.snapshot.isNightMode,
            registerSignals: false,
            alphaMult: 0.72,
            previewCellSet,
            previewBlockedSet,
          }
        );
        return;
      }

      // Prévia contínua por arraste para Trilhos Ferroviários (caminho completo + trechos bloqueados + dormentes)
      if (selectedBuildId === 'infra_rail_track') {
        const previewCoords =
          this.isRoadDragging && this.roadDragPath.length > 0
            ? this.roadDragPath
            : [{ x, y }];
        let blockedCount = 0;
        let firstBlockedReason: string | undefined;

        for (let i = 0; i < previewCoords.length; i++) {
          const pc = previewCoords[i];
          const check = this.callbacks.canPlaceCheck(pc.x, pc.y, selectedBuildId);
          const existingTile = this.snapshot.tiles[getTileIndex(pc.x, pc.y, mapN)];
          const existingB = existingTile?.buildingUid
            ? this.snapshot.buildings[existingTile.buildingUid]
            : undefined;
          const sameRailAlreadyThere = existingB?.defId === 'infra_rail_track';
          const isValid = check.ok || sameRailAlreadyThere;

          if (!isValid) {
            blockedCount++;
            firstBlockedReason ??= check.reason;
          }

          const pWorld = gridToWorld(pc.x, pc.y);
          const pPts = getTileDiamondPoints(pWorld.x, pWorld.y);
          g.poly(pPts)
            .fill({ color: isValid ? 0xf59e0b : 0xef4444, alpha: isValid ? 0.28 : 0.45 })
            .stroke({ color: isValid ? 0xfde68a : 0xfca5a5, width: isValid ? 1.8 : 2.3, alpha: 0.95 });

          // Conecta segmento visual do trilho entre os lotes do arraste
          if (i > 0) {
            const prevWorld = gridToWorld(previewCoords[i - 1].x, previewCoords[i - 1].y);
            const dx = pWorld.x - prevWorld.x;
            const dy = pWorld.y - prevWorld.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = (-dy / len) * 4.2;
            const ny = (dx / len) * 4.2;
            const railCol = isValid ? 0xfef3c7 : 0xfca5a5;
            g.moveTo(prevWorld.x + nx, prevWorld.y + ny)
              .lineTo(pWorld.x + nx, pWorld.y + ny)
              .stroke({ color: railCol, width: 2, alpha: 0.92 });
            g.moveTo(prevWorld.x - nx, prevWorld.y - ny)
              .lineTo(pWorld.x - nx, pWorld.y - ny)
              .stroke({ color: railCol, width: 2, alpha: 0.92 });
          }
        }

        if (blockedCount > 0 && firstBlockedReason) {
          this.placementHint.text =
            blockedCount > 1
              ? `${firstBlockedReason} (${blockedCount} trechos bloqueados)`
              : firstBlockedReason;
          this.placementHint.visible = true;
          this.positionPlacementHint();
        }
        return;
      }

      const { w, h } = getBuildingFootprint(def);
      const origin = getCenteredPlacementOrigin(x, y, w, h);
      const check = this.callbacks.canPlaceCheck(origin.x, origin.y, selectedBuildId);
      const fillCol = check.ok ? 0x10b981 : 0xef4444;
      const strokeCol = check.ok ? 0x6ee7b7 : 0xfca5a5;
      const geom = this.getFootprintWorldGeometry(origin.x, origin.y, w, h);

      this.drawMultiTileFootprintPreview(
        g,
        origin.x,
        origin.y,
        w,
        h,
        check,
        0x10b981,
        0x6ee7b7
      );

      const cov = getServiceCoverageSpec(def);
      if (cov) {
        // Mostra discretamente a cobertura já existente do mesmo grupo para ajudar no espaçamento
        for (const eb of Object.values(this.snapshot.buildings)) {
          const edef = BUILDING_MAP[eb.defId];
          const ecov = getServiceCoverageSpec(edef, eb.level);
          if (!edef || !ecov || ecov.group !== cov.group) continue;
          const ef = getBuildingFootprint(edef);
          const egeom = this.getFootprintWorldGeometry(eb.x, eb.y, ef.w, ef.h);
          g.ellipse(
            egeom.centerX,
            egeom.centerY,
            ecov.radius * HALF_W,
            ecov.radius * HALF_H
          )
            .fill({ color: ecov.color, alpha: 0.06 })
            .stroke({ color: ecov.strokeColor, width: 1.2, alpha: 0.35 });
        }
        // Halo principal da construção sendo posicionada
        g.ellipse(
          geom.centerX,
          geom.centerY,
          cov.radius * HALF_W,
          cov.radius * HALF_H
        )
          .fill({ color: check.ok ? cov.color : fillCol, alpha: 0.14 })
          .stroke({ color: check.ok ? cov.strokeColor : strokeCol, width: 2.2, alpha: 0.78 });
        // Halo tático de poluição (alerta visual para manter distância de moradias)
        if (cov.pollutionRadius && cov.pollutionRadius > 0) {
          g.ellipse(
            geom.centerX,
            geom.centerY,
            cov.pollutionRadius * HALF_W,
            cov.pollutionRadius * HALF_H
          )
            .fill({ color: 0xef4444, alpha: 0.18 })
            .stroke({ color: 0xf97316, width: 2.0, alpha: 0.85 });
        }
      }

      const buildTex = def?.spritePath ? this.ensureTextureLoaded(def.spritePath) : undefined;
      if (buildTex) {
        const ghost = new Sprite(buildTex);
        const previewRot =
          this.snapshot.manualBuildRotation ??
          computeAutoRotation(
            origin.x,
            origin.y,
            this.snapshot.tiles,
            this.snapshot.buildings,
            mapN,
            w,
            h
          );
        this.applyCalibratedBuildingSprite(
          ghost,
          buildTex,
          def?.spritePath,
          def,
          geom.spanW,
          previewRot
        );
        ghost.x = geom.centerX;
        ghost.y = geom.bottomY;
        ghost.alpha = check.ok ? .84 : .56;
        ghost.tint = check.ok ? 0xffffff : 0xff9386;
        this.overlayLayer.addChild(ghost);
        this.ghostSprite = ghost;
      }
      return;
    }

    // In select mode, subtle hover showing full footprint if tile has a building
    const hoveredTileData = this.snapshot.tiles[getTileIndex(x, y, mapN)];
    if (hoveredTileData?.buildingUid) {
      const hb = this.snapshot.buildings[hoveredTileData.buildingUid];
      const hdef = hb ? BUILDING_MAP[hb.defId] : null;
      if (hb && hdef) {
        const { w, h } = getBuildingFootprint(hdef);
        const geom = this.getFootprintWorldGeometry(hb.x, hb.y, w, h);
        g.poly(geom.pts)
          .fill({ color: 0xffffff, alpha: 0.1 })
          .stroke({ color: 0xffffff, width: 1.8, alpha: 0.55 });
        return;
      }
    }
    if (hoveredTileData?.hasNaturalTree) {
      g.poly(pts)
        .fill({ color: 0xffffff, alpha: 0.1 })
        .stroke({ color: 0xffffff, width: 1.5, alpha: 0.55 });
    }
  }

  private screenToGrid(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - this.worldContainer.x) / this.zoom;
    const wy = (sy - this.worldContainer.y) / this.zoom;
    return worldToGrid(wx, wy);
  }

  private bindInputEvents(): void {
    const canvas = this.app.canvas;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onCameraKeyDown);
    window.addEventListener('keyup', this.onCameraKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  private onCameraKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight'
    ) {
      this.pressedPanKeys.add(e.key);
      this.targetFocusWorld = null;
      return;
    }
    if (e.key === '+' || e.key === '=') {
      this.zoomByStep(1.24);
    } else if (e.key === '-' || e.key === '_') {
      this.zoomByStep(0.80);
    } else if (e.key === '0') {
      this.resetCameraView();
    }
  };

  private onCameraKeyUp = (e: KeyboardEvent) => {
    this.pressedPanKeys.delete(e.key);
  };

  private onWindowBlur = () => {
    this.pressedPanKeys.clear();
    this.isDragging = false;
    this.isPainting = false;
    this.isRoadDragging = false;
    this.roadDragPath = [];
    this.callbacks.onDragPathPreview?.([]);
    this.activePointers.clear();
    this.lastPinchDist = 0;
  };

  private updateCamera(dtSec: number): void {
    let cameraDirty = false;
    const w = this.app.screen.width;
    const h = this.app.screen.height;

    // 1. Navegação suave por setas do teclado no desktop
    if (this.pressedPanKeys.size > 0 && !this.isDragging) {
      let dirX = 0;
      let dirY = 0;
      if (this.pressedPanKeys.has('ArrowLeft')) dirX += 1;
      if (this.pressedPanKeys.has('ArrowRight')) dirX -= 1;
      if (this.pressedPanKeys.has('ArrowUp')) dirY += 1;
      if (this.pressedPanKeys.has('ArrowDown')) dirY -= 1;
      if (dirX !== 0 || dirY !== 0) {
        const len = Math.hypot(dirX, dirY) || 1;
        const panSpeed = 680;
        this.worldContainer.x += (dirX / len) * panSpeed * dtSec;
        this.worldContainer.y += (dirY / len) * panSpeed * dtSec;
        this.panVelocity.x = 0;
        this.panVelocity.y = 0;
        cameraDirty = true;
      }
    }

    // 2. Deslizamento suave com inércia leve após soltar o arraste (desktop e mobile)
    if (!this.isDragging && this.activePointers.size === 0 && !this.targetFocusWorld) {
      const speed = Math.hypot(this.panVelocity.x, this.panVelocity.y);
      if (speed > 8) {
        this.worldContainer.x += this.panVelocity.x * dtSec;
        this.worldContainer.y += this.panVelocity.y * dtSec;
        const decay = Math.exp(-dtSec * 10.5);
        this.panVelocity.x *= decay;
        this.panVelocity.y *= decay;
        cameraDirty = true;
      } else if (speed > 0) {
        this.panVelocity.x = 0;
        this.panVelocity.y = 0;
      }
    }

    // 2.5. #31 Modo Passeio — Voo Cinematográfico suave ou seguir carro, barco ou avião ao vivo
    if (this.followMode !== 'off' && !this.isDragging && this.activePointers.size === 0) {
      let fx: number | null = null;
      let fy: number | null = null;
      if (this.followMode === 'cinematic') {
        this.cinematicTourPhase += dtSec * 0.16;
        const p = this.cinematicTourPhase;
        const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
        const buildingsList = Object.values(this.snapshot?.buildings ?? {});
        let cx = 0;
        let cy = 0;
        let radiusX = 260;
        let radiusY = 135;
        if (buildingsList.length > 0) {
          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          for (const b of buildingsList) {
            const wp = gridToWorld(b.x, b.y);
            if (wp.x < minX) minX = wp.x;
            if (wp.x > maxX) maxX = wp.x;
            if (wp.y < minY) minY = wp.y;
            if (wp.y > maxY) maxY = wp.y;
          }
          cx = (minX + maxX) * 0.5;
          cy = (minY + maxY) * 0.5;
          radiusX = Math.max(180, Math.min(540, (maxX - minX) * 0.38));
          radiusY = Math.max(100, Math.min(280, (maxY - minY) * 0.34));
        } else {
          const mid = gridToWorld(mapN * 0.5, mapN * 0.5);
          cx = mid.x;
          cy = mid.y;
        }
        fx = cx + Math.sin(p) * radiusX;
        fy = cy + Math.sin(p * 2) * radiusY;
        const breathZoom = 0.78 + Math.sin(p * 0.7) * 0.11;
        this.targetZoom = Math.max(this.getSafeMinZoom(mapN), Math.min(MAX_ZOOM, breathZoom));
      } else if (this.followMode === 'car' && this.vehicles.length > 0) {
        const v = this.vehicles[0];
        fx = v.wx;
        fy = v.wy;
      } else if (this.followMode === 'boat' && this.riverBoats.length > 0 && this.waterWaypoints.length >= 2) {
        const boat = this.riverBoats[0];
        const p0 = this.waterWaypoints[Math.min(this.waterWaypoints.length - 1, boat.idx)];
        const p1 = this.waterWaypoints[Math.min(this.waterWaypoints.length - 1, boat.idx + 1)];
        fx = p0.x + (p1.x - p0.x) * boat.t;
        fy = p0.y + (p1.y - p0.y) * boat.t;
      } else if (this.followMode === 'aircraft' && this.skyAircraft.length > 0) {
        const ac = this.skyAircraft[0];
        fx = ac.x;
        fy = ac.y;
      }
      if (fx !== null && fy !== null) {
        const targetSX = w / 2 - fx * this.zoom;
        const targetSY = h / 2 - fy * this.zoom;
        const lerpRate = this.followMode === 'cinematic' ? 2.2 : 6.5;
        const lerpF = 1 - Math.exp(-dtSec * lerpRate);
        this.worldContainer.x += (targetSX - this.worldContainer.x) * lerpF;
        this.worldContainer.y += (targetSY - this.worldContainer.y) * lerpF;
        cameraDirty = true;
      }
    }

    // 3. Foco suave ao clicar no minimapa ou botão Centralizar
    if (this.targetFocusWorld) {
      const targetScreenX = w / 2 - this.targetFocusWorld.x * this.zoom;
      const targetScreenY = h / 2 - this.targetFocusWorld.y * this.zoom;
      const dx = targetScreenX - this.worldContainer.x;
      const dy = targetScreenY - this.worldContainer.y;
      if (Math.hypot(dx, dy) < 0.8) {
        this.worldContainer.x = targetScreenX;
        this.worldContainer.y = targetScreenY;
        this.targetFocusWorld = null;
      } else {
        const t = 1 - Math.exp(-dtSec * 11);
        this.worldContainer.x += dx * t;
        this.worldContainer.y += dy * t;
      }
      cameraDirty = true;
    }

    // 4. Transição suave de zoom ancorada na posição do cursor (ou centro da tela)
    const zoomDiff = this.targetZoom - this.zoom;
    if (Math.abs(zoomDiff) > 0.0004) {
      const t = 1 - Math.exp(-dtSec * 14);
      const nextZoom =
        Math.abs(zoomDiff) < 0.0012 ? this.targetZoom : this.zoom + zoomDiff * t;

      const anchorX = this.zoomAnchorScreen ? this.zoomAnchorScreen.x : w / 2;
      const anchorY = this.zoomAnchorScreen ? this.zoomAnchorScreen.y : h / 2;

      const wx = (anchorX - this.worldContainer.x) / this.zoom;
      const wy = (anchorY - this.worldContainer.y) / this.zoom;

      this.zoom = nextZoom;
      this.worldContainer.scale.set(this.zoom);
      this.worldContainer.x = anchorX - wx * this.zoom;
      this.worldContainer.y = anchorY - wy * this.zoom;

      if (this.targetFocusWorld) {
        // Mantém a trajetória centrada se estiver animando reset de câmera + zoom juntos
        this.worldContainer.x = w / 2 - this.targetFocusWorld.x * this.zoom;
        this.worldContainer.y = h / 2 - this.targetFocusWorld.y * this.zoom;
      }

      this.updateDistrictLabelScales();
      cameraDirty = true;
    }

    if (cameraDirty) {
      this.clampCameraPosition();
      this.emitCameraState();
    }
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent) => {
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.panVelocity.x = 0;
    this.panVelocity.y = 0;
    this.targetFocusWorld = null;
    if (this.followMode !== 'off') {
      this.followMode = 'off';
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dd:follow-mode-stopped'));
      }
    }

    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.lastPinchMid = {
        x: (pts[0].x + pts[1].x) / 2,
        y: (pts[0].y + pts[1].y) / 2,
      };
      this.isDragging = false;
      this.isPainting = false;
      this.isRoadDragging = false;
      this.roadDragPath = [];
      this.renderHoverAndGhost();
      return;
    }

    const isRoadTool =
      (this.snapshot?.toolMode === 'build' &&
        Boolean(
          this.snapshot.selectedBuildId &&
            (BUILDING_MAP[this.snapshot.selectedBuildId]?.isRoad ||
              this.snapshot.selectedBuildId === 'infra_rail_track')
        )) ||
      (this.snapshot?.toolMode === 'infra' && Boolean(this.snapshot.activeInfraTool));

    const isDemolishTool = this.snapshot?.toolMode === 'demolish';

    if (e.button === 1 || e.button === 2) {
      this.isDragging = true;
      this.dragMoved = false;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastPointerPos = { x: e.clientX, y: e.clientY };
      this.lastDragMoveTs = performance.now();
      return;
    }

    if (e.button === 0) {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastPointerPos = { x: e.clientX, y: e.clientY };
      this.lastDragMoveTs = performance.now();
      this.dragMoved = false;

      const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
      const selectedDef =
        this.snapshot?.toolMode === 'build' && this.snapshot.selectedBuildId
          ? BUILDING_MAP[this.snapshot.selectedBuildId]
          : null;
      const isDragPaintable =
        this.snapshot?.toolMode === 'edit_terrain' ||
        this.snapshot?.toolMode === 'plant_trees' ||
        this.snapshot?.toolMode === 'clear_trees' ||
        this.snapshot?.toolMode === 'district' ||
        Boolean(selectedDef && (selectedDef.category === 'decoration' || selectedDef.id === 'military_wall'));

      if (e.altKey || this.snapshot?.toolMode === 'eyedropper') {
        const g = this.screenToGrid(e.clientX, e.clientY);
        if (g.x >= 0 && g.y >= 0 && g.x < mapN && g.y < mapN) {
          this.callbacks.onEyedropperPick?.(g.x, g.y);
          return;
        }
      }

      if (isRoadTool) {
        const g = this.screenToGrid(e.clientX, e.clientY);
        if (g.x >= 0 && g.y >= 0 && g.x < mapN && g.y < mapN) {
          this.isRoadDragging = true;
          this.roadDragPath = [{ x: g.x, y: g.y }];
          this.hoverTile = g;
          this.callbacks.onDragPathPreview?.(this.roadDragPath.slice());
          this.renderHoverAndGhost();
          return;
        }
      }

      if ((isDemolishTool && e.shiftKey) || isDragPaintable) {
        this.isPainting = true;
        this.lastPaintedKey = '';
        const g = this.screenToGrid(e.clientX, e.clientY);
        if (g.x >= 0 && g.y >= 0 && g.x < mapN && g.y < mapN) {
          this.callbacks.onTileDragAction(g.x, g.y);
          this.lastPaintedKey = `${g.x},${g.y}`;
        }
      } else {
        this.isDragging = true;
      }
    }
  };

  private appendRoadDragPoint(gx: number, gy: number): void {
    const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
    if (gx < 0 || gy < 0 || gx >= mapN || gy >= mapN) return;
    if (this.roadDragPath.length === 0) {
      this.roadDragPath.push({ x: gx, y: gy });
      return;
    }
    const last = this.roadDragPath[this.roadDragPath.length - 1];
    if (last.x === gx && last.y === gy) return;

    // Permite voltar 1 casa caso o jogador recue o cursor durante o traçado
    if (this.roadDragPath.length >= 2) {
      const prev = this.roadDragPath[this.roadDragPath.length - 2];
      if (prev.x === gx && prev.y === gy) {
        this.roadDragPath.pop();
        return;
      }
    }

    // Passo ortogonal contínuo sem pular nenhum terreno mesmo em arrastes rápidos
    let cx = last.x;
    let cy = last.y;
    let guard = 0;
    while ((cx !== gx || cy !== gy) && guard < 120) {
      guard++;
      const dx = gx - cx;
      const dy = gy - cy;
      if (Math.abs(dx) >= Math.abs(dy)) {
        cx += Math.sign(dx);
      } else {
        cy += Math.sign(dy);
      }
      const existingIdx = this.roadDragPath.findIndex((p) => p.x === cx && p.y === cy);
      if (existingIdx === -1) {
        this.roadDragPath.push({ x: cx, y: cy });
      }
    }
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      if (this.lastPinchDist > 0) {
        // Permite arrastar e dar pinça simultaneamente no celular com resposta 1:1
        const panDx = midX - this.lastPinchMid.x;
        const panDy = midY - this.lastPinchMid.y;
        this.worldContainer.x += panDx;
        this.worldContainer.y += panDy;

        const factor = dist / this.lastPinchDist;
        this.applyZoomImmediateAt(this.zoom * factor, midX, midY);
      }
      this.lastPinchDist = dist;
      this.lastPinchMid = { x: midX, y: midY };
      return;
    }

    if (this.isRoadDragging) {
      const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
      const g = this.screenToGrid(e.clientX, e.clientY);
      if (g.x >= 0 && g.y >= 0 && g.x < mapN && g.y < mapN) {
        const prevLen = this.roadDragPath.length;
        const prevLast = this.roadDragPath[prevLen - 1];
        this.appendRoadDragPoint(g.x, g.y);
        const currLast = this.roadDragPath[this.roadDragPath.length - 1];
        if (
          this.roadDragPath.length !== prevLen ||
          !prevLast ||
          !currLast ||
          prevLast.x !== currLast.x ||
          prevLast.y !== currLast.y
        ) {
          this.hoverTile = g;
          this.callbacks.onHoverChange(g.x, g.y);
          this.callbacks.onDragPathPreview?.(this.roadDragPath.slice());
          this.renderHoverAndGhost();
        }
      }
      return;
    }

    if (this.isPainting) {
      const g = this.screenToGrid(e.clientX, e.clientY);
      const key = `${g.x},${g.y}`;
      if (key !== this.lastPaintedKey) {
        this.lastPaintedKey = key;
        this.callbacks.onTileDragAction(g.x, g.y);
      }
      return;
    }

    if (this.isDragging) {
      const now = performance.now();
      const dt = Math.max(0.008, (now - this.lastDragMoveTs) / 1000);
      const dx = e.clientX - this.lastPointerPos.x;
      const dy = e.clientY - this.lastPointerPos.y;
      const dragThreshold =
        e.pointerType === 'touch'
          ? 12
          : this.snapshot?.toolMode === 'build'
          ? 10
          : 6;
      if (
        Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) >
        dragThreshold
      ) {
        this.dragMoved = true;
      }
      if (this.dragMoved) {
        this.worldContainer.x += dx;
        this.worldContainer.y += dy;
        this.clampCameraPosition();
        // Média exponencial suave da velocidade para inércia natural ao soltar
        const instVx = Math.max(-1400, Math.min(1400, dx / dt));
        const instVy = Math.max(-1400, Math.min(1400, dy / dt));
        this.panVelocity.x = this.panVelocity.x * 0.45 + instVx * 0.55;
        this.panVelocity.y = this.panVelocity.y * 0.45 + instVy * 0.55;
        this.emitCameraState();
      }
      this.lastPointerPos = { x: e.clientX, y: e.clientY };
      this.lastDragMoveTs = now;
      return;
    }

    const rect = this.app.canvas.getBoundingClientRect();
    if (
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    ) {
      const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
      const g = this.screenToGrid(e.clientX, e.clientY);
      const inBounds = g.x >= 0 && g.y >= 0 && g.x < mapN && g.y < mapN;
      const prev = this.hoverTile;
      if (inBounds) {
        if (!prev || prev.x !== g.x || prev.y !== g.y) {
          this.hoverTile = g;
          this.callbacks.onHoverChange(g.x, g.y);
          this.callbacks.onDragPathPreview?.(this.roadDragPath.slice());
          this.renderHoverAndGhost();
        }
      } else if (prev) {
        this.hoverTile = null;
        this.callbacks.onHoverChange(null, null);
        this.renderHoverAndGhost();
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.lastPinchDist = 0;
    }

    if (this.isRoadDragging) {
      const committedPath = this.roadDragPath.slice();
      this.isRoadDragging = false;
      this.roadDragPath = [];
      this.callbacks.onDragPathPreview?.([]);
      if (this.snapshot?.toolMode === 'infra' && this.snapshot.activeInfraTool) {
        if (committedPath.length > 0) {
          this.callbacks.onInfraPathCommit?.(committedPath);
        }
        this.renderHoverAndGhost();
        return;
      }
      const defId = this.snapshot?.selectedBuildId;
      if (defId && committedPath.length > 0) {
        this.callbacks.onRoadPathCommit(committedPath, defId);
      }
      this.renderHoverAndGhost();
      return;
    }

    if (this.isPainting) {
      this.isPainting = false;
      this.lastPaintedKey = '';
      return;
    }

    if (this.isDragging) {
      const wasDrag = this.dragMoved;
      this.isDragging = false;
      this.dragMoved = false;

      // Se o dedo/mouse ficou parado antes de soltar (>80ms), zera inércia
      if (performance.now() - this.lastDragMoveTs > 85) {
        this.panVelocity.x = 0;
        this.panVelocity.y = 0;
      }

      if (!wasDrag && e.button === 0) {
        this.panVelocity.x = 0;
        this.panVelocity.y = 0;
        const rect = this.app.canvas.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          const g = this.screenToGrid(e.clientX, e.clientY);
          const mapN = this.snapshot?.mapSize ?? MAP_SIZE;
          if (g.x >= 0 && g.y >= 0 && g.x < mapN && g.y < mapN) {
            this.callbacks.onTileClick(g.x, g.y);
          }
        }
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const rect = this.app.canvas.getBoundingClientRect();
    const clampedDelta = Math.max(-160, Math.min(160, e.deltaY));
    const sens = this.graphicsSettings.zoomSensitivity || 1.0;
    const factor = Math.pow(1.0023, -clampedDelta * sens);
    this.targetFocusWorld = null;
    this.panVelocity.x = 0;
    this.panVelocity.y = 0;
    this.zoomAnchorScreen = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    this.targetZoom = Math.max(this.getSafeMinZoom(), Math.min(MAX_ZOOM, this.targetZoom * factor));
  };

  private applyZoomImmediateAt(targetZoom: number, clientX: number, clientY: number): void {
    const newZoom = Math.max(this.getSafeMinZoom(), Math.min(MAX_ZOOM, targetZoom));
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    const wx = (sx - this.worldContainer.x) / this.zoom;
    const wy = (sy - this.worldContainer.y) / this.zoom;

    this.zoom = newZoom;
    this.targetZoom = newZoom;
    this.zoomAnchorScreen = null;
    this.worldContainer.scale.set(this.zoom);
    this.worldContainer.x = sx - wx * this.zoom;
    this.worldContainer.y = sy - wy * this.zoom;

    this.clampCameraPosition();
    this.updateDistrictLabelScales();
    this.emitCameraState();
  }

  public zoomByStep(deltaFactor: number): void {
    if (!this.initialized) return;
    this.targetFocusWorld = null;
    this.panVelocity.x = 0;
    this.panVelocity.y = 0;
    this.zoomAnchorScreen = {
      x: this.app.screen.width / 2,
      y: this.app.screen.height / 2,
    };
    this.targetZoom = Math.max(this.getSafeMinZoom(), Math.min(MAX_ZOOM, this.targetZoom * deltaFactor));
  }

  private handleResize = () => {
    if (!this.initialized || this.destroyed) return;
    const rect = this.hostEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w !== this.app.screen.width || h !== this.app.screen.height) {
      const targetRes = getQualityResolution(
        this.graphicsSettings.quality,
        this.graphicsSettings.resolutionScale,
        this.graphicsSettings.adaptiveQuality ? this.adaptiveResFactor : 1.0
      );
      this.app.renderer.resize(w, h, targetRes);
    }
    this.clampCameraPosition();
    this.emitCameraState();
  };

  private emitCameraState(): void {
    if (!this.initialized || this.destroyed) return;
    this.callbacks.onCameraChange({
      x: this.worldContainer.x,
      y: this.worldContainer.y,
      zoom: this.zoom,
      viewWidth: this.app.screen.width,
      viewHeight: this.app.screen.height,
    });
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.textureFrame);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onCameraKeyDown);
    window.removeEventListener('keyup', this.onCameraKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('dd:graphics-settings-changed', this.onGraphicsSettingsChanged);
    window.removeEventListener('dd:city-celebration', this.onCityCelebration);
    window.removeEventListener('dd:disaster-fx', this.onDisasterFx);
    ambientAudio.stop();
    if (this.initialized) {
      this.app.ticker.remove(this.onTick);
      this.app.canvas.removeEventListener('pointerdown', this.onPointerDown);
      this.app.canvas.removeEventListener('wheel', this.onWheel);
      this.app.canvas.removeEventListener('contextmenu', this.onContextMenu);
      this.app.destroy(true, { children: true });
    }
    for (const context of this.treeGroundContexts.values()) context.destroy();
    this.treeGroundContexts.clear();
    this.treeInstances.clear();
    this.treeChunks.clear();
    this.naturalDetailChunks.clear();
    this.naturalDetailSprites.clear();
  }
}
