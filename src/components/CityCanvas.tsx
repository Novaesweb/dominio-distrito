import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Axe,
  Camera,
  Check,
  Compass,
  Download,
  Maximize2,
  Minus,
  Moon,
  Mountain,
  Move,
  Navigation,
  Plus,
  RotateCw,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Trees,
  Undo2,
  X,
} from 'lucide-react';
import { BUILDING_MAP } from '../data/buildings';
import { formatUrbanCredits } from '../data/economyCatalog';
import { INFRA_NETWORK_TOOL_CATALOG } from '../data/infrastructureConfig';
import { getBuildingFootprint, getCenteredPlacementOrigin } from '../engine/footprint';
import { getTileIndex } from '../engine/mapGenerator';
import { INITIAL_ZOOM, MAX_ZOOM, MIN_ZOOM, PixiCityEngine } from '../engine/PixiCityEngine';
import { registerThumbnailProvider } from '../engine/saveSystem';
import { useGameStore } from '../store/useGameStore';
import type { TerrainBrushType } from '../types/game';

type NetworkCell = { x: number; y: number };

function mergeNetworkPaths(first: NetworkCell[], second: NetworkCell[]): NetworkCell[] {
  const unique = new Map(first.map((cell) => [`${cell.x},${cell.y}`, cell]));
  for (const cell of second) unique.set(`${cell.x},${cell.y}`, cell);
  return [...unique.values()];
}

function reportNetworkPath(coords: NetworkCell[]) {
  const state = useGameStore.getState();
  if (state.toolMode !== 'infra' || !state.activeInfraTool) return;
  const estimate = state.computeInfraPathCost(coords, state.activeInfraTool);
  const item = INFRA_NETWORK_TOOL_CATALOG.find(
    (candidate) => candidate.tool === state.activeInfraTool && candidate.layer === state.activeInfraLayer
  );
  state.setDragCostPreview({
    kind: 'infra',
    label: item?.name ?? 'Rede',
    count: estimate.count,
    totalCost: estimate.totalCost,
    blockedReason: estimate.blockedReason ?? (coords.length > 0 && estimate.count === 0 ? 'Nenhum segmento disponível neste trajeto.' : undefined),
    affordable: state.sandboxMode || state.economy.money >= estimate.totalCost,
  });
}

function detectTouchDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 || window.innerHeight < 520 || 'ontouchstart' in window)
  );
}

export const CityCanvas: React.FC<{ onProgress: (progress: number) => void; onReady: () => void; onError: () => void }> = ({ onProgress, onReady, onError }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PixiCityEngine | null>(null);
  const infraDraftRef = useRef<NetworkCell[]>([]);
  const infraDraftHistory = useRef<NetworkCell[][]>([]);
  const [draftReady, setDraftReady] = useState(false);

  const mapSize = useGameStore((s) => s.mapSize);
  const mapPresetId = useGameStore((s) => s.mapPresetId);
  const tiles = useGameStore((s) => s.tiles);
  const buildings = useGameStore((s) => s.buildings);
  const districts = useGameStore((s) => s.districts);
  const toolMode = useGameStore((s) => s.toolMode);
  const selectedBuildId = useGameStore((s) => s.selectedBuildId);
  const manualBuildRotation = useGameStore((s) => s.manualBuildRotation);
  const movingBuildingUid = useGameStore((s) => s.movingBuildingUid);
  const selectedTile = useGameStore((s) => s.selectedTile);
  const showDistrictsOverlay = useGameStore((s) => s.showDistrictsOverlay);
  const showOccupancyOverlay = useGameStore((s) => s.showOccupancyOverlay);
  const showCoverageOverlay = useGameStore((s) => s.showCoverageOverlay);
  const customDistricts = useGameStore((s) => s.customDistricts);
  const activeCustomDistrictId = useGameStore((s) => s.activeCustomDistrictId);
  const districtBrushSize = useGameStore((s) => s.districtBrushSize);
  const unlockedSectorIds = useGameStore((s) => s.unlockedSectorIds);
  const selectedLockedSectorId = useGameStore((s) => s.selectedLockedSectorId);
  const utilityNetworks = useGameStore((s) => s.utilityNetworks);
  const infraSim = useGameStore((s) => s.infraSim);
  const activeInfraLayer = useGameStore((s) => s.activeInfraLayer);
  const activeInfraTool = useGameStore((s) => s.activeInfraTool);
  const showBuildingAlerts = useGameStore((s) => s.showBuildingAlerts);
  const busLines = useGameStore((s) => s.busLines);
  const dragCostPreview = useGameStore((s) => s.dragCostPreview);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const toggleCoverageOverlay = useGameStore((s) => s.toggleCoverageOverlay);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const cityName = useGameStore((s) => s.cityName);
  const toggleUiHidden = useGameStore((s) => s.toggleUiHidden);
  const setTimeOfDayMinutes = useGameStore((s) => s.setTimeOfDayMinutes);
  const pushNotification = useGameStore((s) => s.pushNotification);
  const isNightMode = useGameStore((s) => s.isNightMode);
  const activeDisasters = useGameStore((s) => s.activeDisasters);
  const pendingDisasters = useGameStore((s) => s.pendingDisasters);
  const terrainVersion = useGameStore((s) => s.terrainVersion);

  useEffect(() => {
    infraDraftRef.current = [];
    infraDraftHistory.current = [];
    engineRef.current?.setInfrastructureDraft([]);
    useGameStore.getState().setDragCostPreview(null);
    if (toolMode === 'infra' && activeInfraTool) reportNetworkPath([]);
  }, [toolMode, activeInfraTool, activeInfraLayer]);

  function finishInfrastructure(commit: boolean) {
    const state = useGameStore.getState();
    if (commit) {
      const { activeInfraTool } = state;
      if (!activeInfraTool || !draftReady || infraDraftRef.current.length === 0) return;
      const estimate = state.computeInfraPathCost(infraDraftRef.current, activeInfraTool);
      if (estimate.blockedReason || !estimate.count || (estimate.totalCost > state.economy.money && !state.sandboxMode)) {
        reportNetworkPath(infraDraftRef.current);
        return;
      }
      if (!state.applyInfraPath(infraDraftRef.current)) return;
    }
    infraDraftRef.current = [];
    infraDraftHistory.current = [];
    engineRef.current?.setInfrastructureDraft([]);
    state.setActiveInfraTool(null);
  }


  // Modo Foto Cinematográfico (Fase A — Melhoria #13)
  const [photoMode, setPhotoMode] = useState(false);
  const [photoFilter, setPhotoFilter] = useState<'natural' | 'golden' | 'neon' | 'miniature'>('natural');
  const [photoWatermark, setPhotoWatermark] = useState(true);
  const [photoFlash, setPhotoFlash] = useState(false);
  const [lightningFlash, setLightningFlash] = useState(false);
  const [followMode, setFollowMode] = useState<'off' | 'cinematic' | 'car' | 'boat' | 'aircraft'>('off');

  const handleCycleFollow = () => {
    const next = engineRef.current?.cycleFollowMode() ?? 'off';
    setFollowMode(next);
    if (next !== 'off') {
      const lbl =
        next === 'cinematic'
          ? 'Voo Cinematográfico'
          : next === 'car'
          ? 'Carro'
          : next === 'boat'
          ? 'Barco'
          : 'Aeronave';
      pushNotification('info', `Modo Passeio: ${lbl}`, 'Arraste o mapa ou aperte Esc para voltar à câmera livre.');
    }
  };

  useEffect(() => {
    const onStop = () => setFollowMode('off');
    window.addEventListener('dd:follow-mode-stopped', onStop);
    return () => window.removeEventListener('dd:follow-mode-stopped', onStop);
  }, []);

  // Atalhos globais Ctrl+Z (Desfazer), Ctrl+Y / Ctrl+Shift+Z (Refazer) e Esc (sair do Modo Passeio)
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          useGameStore.getState().redoLastAction();
        } else {
          useGameStore.getState().undoLastAction();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        useGameStore.getState().redoLastAction();
      } else if (e.key === 'Escape' && followMode !== 'off') {
        engineRef.current?.stopFollowMode();
        setFollowMode('off');
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [followMode]);

  const PHOTO_FILTERS: Record<
    'natural' | 'golden' | 'neon' | 'miniature',
    { label: string; css: string }
  > = {
    natural: { label: 'Natural', css: 'none' },
    golden: { label: 'Hora Dourada', css: 'contrast(1.06) saturate(1.24) sepia(0.18) brightness(1.03)' },
    neon: { label: 'Noturno Neon', css: 'contrast(1.16) saturate(1.32) brightness(0.95)' },
    miniature: { label: 'Maquete', css: 'contrast(1.1) saturate(1.38) brightness(1.04)' },
  };

  const enterPhotoMode = () => {
    setPhotoMode(true);
    if (!useGameStore.getState().uiHidden) {
      toggleUiHidden();
    }
  };

  useEffect(() => {
    const onOverview = () => engineRef.current?.setOverviewZoom();
    const onPhoto = () => {
      setPhotoMode(true);
      if (!useGameStore.getState().uiHidden) {
        useGameStore.getState().toggleUiHidden();
      }
    };
    window.addEventListener('dd:camera-overview', onOverview);
    window.addEventListener('dd:enter-photo-mode', onPhoto);
    return () => {
      window.removeEventListener('dd:camera-overview', onOverview);
      window.removeEventListener('dd:enter-photo-mode', onPhoto);
    };
  }, []);

  const onProgressRef = useRef(onProgress);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onProgressRef.current = onProgress;
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
  }, [onProgress, onReady, onError]);

  const exitPhotoMode = useCallback(() => {
    setPhotoMode(false);
    if (useGameStore.getState().uiHidden) {
      toggleUiHidden();
    }
  }, [toggleUiHidden]);

  const handleCapturePhoto = () => {
    const css = PHOTO_FILTERS[photoFilter].css;
    const wm = photoWatermark ? `DOMÍNIO DOS DISTRITOS • ${cityName.toUpperCase()}` : undefined;
    const dataUrl = engineRef.current?.capturePhotoDataUrl(css, wm);
    if (!dataUrl) {
      pushNotification('warning', 'Modo Foto', 'Não foi possível capturar a imagem agora.');
      return;
    }
    setPhotoFlash(true);
    window.setTimeout(() => setPhotoFlash(false), 260);
    const a = document.createElement('a');
    a.href = dataUrl;
    const slug = cityName.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'cidade';
    a.download = `${slug}-cartao-postal-hd.png`;
    a.click();
    pushNotification('success', 'Cartão Postal HD salvo!', `Foto de "${cityName}" baixada em PNG.`);
  };

  useEffect(() => {
    if (!photoMode) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        exitPhotoMode();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [photoMode, exitPhotoMode]);
  const timeOfDayMinutes = useGameStore((s) => s.timeOfDayMinutes);
  const weather = useGameStore((s) => s.weather);
  const speed = useGameStore((s) => s.speed);

  // Relâmpagos sutis ocasionais durante tempestades (weather === 'rain')
  useEffect(() => {
    if (weather !== 'rain' || speed === 0) return;
    let flashOffTimer = 0;
    const interval = window.setInterval(() => {
      if (Math.random() > 0.32) return;
      setLightningFlash(true);
      flashOffTimer = window.setTimeout(() => setLightningFlash(false), 140);
    }, 5200);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(flashOffTimer);
    };
  }, [weather, speed]);
  const population = useGameStore((s) => s.economy.population);
  const remotePeers = useGameStore((s) => s.remotePeers);
  const cameraZoom = useGameStore((s) => s.camera.zoom);
  const cameraTargetRequest = useGameStore((s) => s.cameraTargetRequest);
  const terrainBrush = useGameStore((s) => s.terrainBrush);
  const terrainBrushSize = useGameStore((s) => s.terrainBrushSize);
  const setTerrainBrush = useGameStore((s) => s.setTerrainBrush);
  const setTerrainBrushSize = useGameStore((s) => s.setTerrainBrushSize);
  const navigateMap = () => {
    const st = useGameStore.getState();
    st.clearSelection();
    st.setShowBuildMenu(false);
    setPendingTouchTile(null);
  };
  const cycleBuildRotation = useGameStore((s) => s.cycleBuildRotation);
  const undoCount = useGameStore((s) => s.undoStack.length);
  const undoLastAction = useGameStore((s) => s.undoLastAction);

  // Posicionamento seguro por toque (Celular): prévia ancorada com ✅ Confirmar / 🔄 Girar / ❌ Cancelar
  const lastPointerTypeRef = useRef<string>(detectTouchDevice() ? 'touch' : 'mouse');
  const [pendingTouchTile, setPendingTouchTile] = useState<{ x: number; y: number } | null>(null);

  const selectedBuildDef = selectedBuildId ? BUILDING_MAP[selectedBuildId] : null;
  const usesTouchConfirmation =
    toolMode === 'build' &&
    Boolean(selectedBuildDef && !selectedBuildDef.isRoad && selectedBuildDef.id !== 'infra_rail_track');

  useEffect(() => {
    const isTouchMode =
      lastPointerTypeRef.current === 'touch' || detectTouchDevice();
    if (usesTouchConfirmation && isTouchMode && engineRef.current) {
      const center = engineRef.current.getCenterGridTile();
      setPendingTouchTile(center);
      engineRef.current.setHoverTile(center.x, center.y);
    } else if (!usesTouchConfirmation) {
      setPendingTouchTile(null);
    }
  }, [usesTouchConfirmation, selectedBuildId]);

  useEffect(() => {
    if (pendingTouchTile && engineRef.current) {
      engineRef.current.setHoverTile(pendingTouchTile.x, pendingTouchTile.y);
    }
  }, [pendingTouchTile, manualBuildRotation]);

  const handleConfirmTouchBuild = () => {
    if (!pendingTouchTile) return;
    const st = useGameStore.getState();
    if (st.toolMode !== 'build' || !st.selectedBuildId) return;
    const def = BUILDING_MAP[st.selectedBuildId];
    const { w, h } = getBuildingFootprint(def);
    const origin = getCenteredPlacementOrigin(pendingTouchTile.x, pendingTouchTile.y, w, h);
    st.placeBuilding(origin.x, origin.y);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new PixiCityEngine(el, {
      onTileClick: (gx, gy) => {
        const st = useGameStore.getState();
        if (st.toolMode === 'build' && st.selectedBuildId) {
          const def = BUILDING_MAP[st.selectedBuildId];
          const isTouch =
            lastPointerTypeRef.current === 'touch' || detectTouchDevice();
          if (isTouch && def && !def.isRoad && def.id !== 'infra_rail_track') {
            setPendingTouchTile({ x: gx, y: gy });
            engine.setHoverTile(gx, gy);
            return;
          }
          const { w, h } = getBuildingFootprint(def);
          const origin = getCenteredPlacementOrigin(gx, gy, w, h);
          st.placeBuilding(origin.x, origin.y);
        } else if (st.toolMode === 'demolish') {
          st.demolishAt(gx, gy);
        } else if (st.toolMode === 'rotate') {
          const tile = st.tiles[getTileIndex(gx, gy, st.mapSize)];
          if (tile?.buildingUid) {
            st.rotateBuilding(tile.buildingUid, 1);
          }
        } else if (st.toolMode === 'clear_trees') {
          st.clearTreeAt(gx, gy);
        } else if (st.toolMode === 'plant_trees') {
          st.plantTreeAt(gx, gy);
        } else if (st.toolMode === 'edit_terrain') {
          st.editTerrainAt(gx, gy);
        } else if (st.toolMode === 'district') {
          st.paintCustomDistrictAt(gx, gy);
        } else if (st.toolMode === 'move') {
          if (st.movingBuildingUid) {
            const movingB = st.buildings[st.movingBuildingUid];
            const def = movingB ? BUILDING_MAP[movingB.defId] : null;
            const { w, h } = getBuildingFootprint(def);
            const origin = getCenteredPlacementOrigin(gx, gy, w, h);
            st.moveBuildingTo(origin.x, origin.y);
          } else {
            const tile = st.tiles[getTileIndex(gx, gy, st.mapSize)];
            if (tile?.buildingUid) {
              st.startMovingBuilding(tile.buildingUid);
            }
          }
        } else {
          st.selectTile(gx, gy);
        }
      },
      onTileDragAction: (gx, gy) => {
        const st = useGameStore.getState();
        if (st.toolMode === 'build' && st.selectedBuildId) {
          st.placeBuilding(gx, gy);
        } else if (st.toolMode === 'demolish') {
          st.demolishAt(gx, gy);
        } else if (st.toolMode === 'clear_trees') {
          st.clearTreeAt(gx, gy);
        } else if (st.toolMode === 'plant_trees') {
          st.plantTreeAt(gx, gy);
        } else if (st.toolMode === 'edit_terrain') {
          st.editTerrainAt(gx, gy);
        } else if (st.toolMode === 'district') {
          st.paintCustomDistrictAt(gx, gy);
        }
      },
      onEyedropperPick: (gx, gy) => {
        useGameStore.getState().pickBuildingAt(gx, gy);
      },
      onRoadPathCommit: (coords, defId) => {
        useGameStore.getState().placeRoadPath(coords, defId);
      },
      onInfraPathCommit: (coords) => {
        infraDraftHistory.current.push(infraDraftRef.current);
        infraDraftRef.current = mergeNetworkPaths(infraDraftRef.current, coords);
        engineRef.current?.setInfrastructureDraft(infraDraftRef.current);
        reportNetworkPath(infraDraftRef.current);
        setDraftReady(true);
      },
      onDragPathPreview: (coords) => {
        const st = useGameStore.getState();
        if (st.toolMode === 'infra' && st.activeInfraTool) {
          reportNetworkPath(mergeNetworkPaths(infraDraftRef.current, coords));
          setDraftReady(coords.length === 0 && infraDraftRef.current.length > 0);
          return;
        }
        if (coords.length === 0) {
          st.setDragCostPreview(null);
          return;
        }
        const selectedDef = st.selectedBuildId ? BUILDING_MAP[st.selectedBuildId] : undefined;
        if (
          st.toolMode === 'build' &&
          st.selectedBuildId &&
          (selectedDef?.isRoad || st.selectedBuildId === 'infra_rail_track')
        ) {
          const res = st.computeRoadPathCost(coords, st.selectedBuildId);
          st.setDragCostPreview({
            kind: st.selectedBuildId === 'infra_rail_track' ? 'rail' : 'road',
            label: selectedDef?.name ?? 'Trajeto',
            count: res.count,
            blockedCount: res.blockedCount,
            blockedReason: res.blockedReason,
            totalCost: res.totalCost,
            affordable: st.sandboxMode || st.economy.money >= res.totalCost,
          });
        } else {
          st.setDragCostPreview(null);
        }
      },
      onHoverChange: (gx, gy) => {
        useGameStore.getState().broadcastCursor(gx, gy);
      },
      onCameraChange: (cam) => {
        useGameStore.getState().updateCameraState(cam);
      },
      onVehicleCountChange: (count) => {
        useGameStore.getState().setActiveVehicleCount(count);
      },
      canPlaceCheck: (gx, gy, defId) => useGameStore.getState().canPlaceAt(gx, gy, defId),
      canMoveCheck: (gx, gy, uid) => useGameStore.getState().canMoveBuildingTo(gx, gy, uid),
    });

    engineRef.current = engine;
    registerThumbnailProvider(() => engineRef.current?.captureThumbnail() ?? null);
    const initSnap = useGameStore.getState();
    void engine.init({
      mapSize: initSnap.mapSize,
      mapPresetId: initSnap.mapPresetId,
      tiles: initSnap.tiles,
      buildings: initSnap.buildings,
      districts: initSnap.districts,
      toolMode: initSnap.toolMode,
      selectedBuildId: initSnap.selectedBuildId,
      manualBuildRotation: initSnap.manualBuildRotation,
      movingBuildingUid: initSnap.movingBuildingUid,
      selectedTile: initSnap.selectedTile,
      showDistrictsOverlay: initSnap.showDistrictsOverlay,
      showOccupancyOverlay: initSnap.showOccupancyOverlay,
      showCoverageOverlay: initSnap.showCoverageOverlay,
      customDistricts: initSnap.customDistricts,
      activeCustomDistrictId: initSnap.activeCustomDistrictId,
      districtBrushSize: initSnap.districtBrushSize,
      unlockedSectorIds: initSnap.unlockedSectorIds,
      selectedLockedSectorId: initSnap.selectedLockedSectorId,
      utilityNetworks: initSnap.utilityNetworks,
      infraSim: initSnap.infraSim,
      activeInfraLayer: initSnap.activeInfraLayer,
      activeInfraTool: initSnap.activeInfraTool,
      showBuildingAlerts: initSnap.showBuildingAlerts,
      busLines: initSnap.busLines,
      isNightMode: initSnap.isNightMode,
      timeOfDayMinutes: initSnap.timeOfDayMinutes,
      weather: initSnap.weather,
      speed: initSnap.speed,
      population: initSnap.economy.population,
      remotePeers: initSnap.remotePeers,
      terrainBrushSize: initSnap.terrainBrushSize,
    }, value => { if (engineRef.current === engine) onProgressRef.current(value); }).then(
      () => { if (engineRef.current === engine) onReadyRef.current(); },
      () => { if (engineRef.current === engine) onErrorRef.current(); }
    );

    return () => {
      registerThumbnailProvider(null);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.syncState({
      mapSize,
      mapPresetId,
      tiles,
      buildings,
      districts,
      toolMode,
      selectedBuildId,
      manualBuildRotation,
      movingBuildingUid,
      selectedTile,
      showDistrictsOverlay,
      showOccupancyOverlay,
      showCoverageOverlay,
      customDistricts,
      activeCustomDistrictId,
      districtBrushSize,
      unlockedSectorIds,
      selectedLockedSectorId,
      utilityNetworks,
      infraSim,
      activeInfraLayer,
      activeInfraTool,
      showBuildingAlerts,
      busLines,
      isNightMode,
      timeOfDayMinutes,
      weather,
      speed,
      population,
      remotePeers,
      terrainBrushSize,
      activeDisasters,
      pendingDisasters,
      terrainVersion,
    });
  }, [
    mapSize,
    mapPresetId,
    tiles,
    buildings,
    districts,
    toolMode,
    selectedBuildId,
    manualBuildRotation,
    movingBuildingUid,
    selectedTile,
    showDistrictsOverlay,
    showOccupancyOverlay,
    showCoverageOverlay,
    customDistricts,
    activeCustomDistrictId,
    districtBrushSize,
    unlockedSectorIds,
    selectedLockedSectorId,
    utilityNetworks,
    infraSim,
    activeInfraLayer,
    activeInfraTool,
    showBuildingAlerts,
    busLines,
    isNightMode,
    timeOfDayMinutes,
    weather,
    speed,
    population,
    remotePeers,
    terrainBrushSize,
    activeDisasters,
    pendingDisasters,
    terrainVersion,
  ]);

  useEffect(() => {
    if (cameraTargetRequest) {
      engineRef.current?.centerCameraOnGrid(cameraTargetRequest.x, cameraTargetRequest.y);
    }
  }, [cameraTargetRequest]);

  const movingDef =
    movingBuildingUid && buildings[movingBuildingUid]
      ? BUILDING_MAP[buildings[movingBuildingUid].defId]
      : null;
  const activeRoadDef =
    toolMode === 'build' && selectedBuildId && BUILDING_MAP[selectedBuildId]?.isRoad
      ? BUILDING_MAP[selectedBuildId]
      : null;

  const activeToolBanner = (): { icon: React.ReactNode; text: string; tone: string } | null => {
    if (activeRoadDef) {
      return {
        icon: null,
        text: `${activeRoadDef.name}: clique e arraste para traçar com curvas e conexões automáticas • Botão direito move o mapa`,
        tone: 'bg-emerald-950/92 border-emerald-400/55 text-emerald-100',
      };
    }
    if (toolMode === 'build' && selectedBuildDef) {
      return {
        icon: <Compass className="w-3.5 h-3.5 text-amber-300" />,
        text: `${selectedBuildDef.name} · ESC ou Navegar para sair da construção`,
        tone: 'bg-amber-950/92 border-amber-400/55 text-amber-100',
      };
    }
    if (toolMode === 'move') {
      return {
        icon: <Move className="w-3.5 h-3.5 text-sky-300" />,
        text: movingDef
          ? `Movendo ${movingDef.name}: clique em um terreno livre`
          : 'Modo Mover: clique em uma construção para realocar',
        tone: 'bg-sky-950/92 border-sky-400/55 text-sky-100',
      };
    }
    if (toolMode === 'rotate') {
      return {
        icon: <RotateCw className="w-3.5 h-3.5 text-sky-300" />,
        text: 'Modo Girar: clique em qualquer construção no mapa para rotacionar 90°',
        tone: 'bg-sky-950/92 border-sky-400/55 text-sky-100',
      };
    }
    if (toolMode === 'eyedropper') {
      return {
        icon: <Compass className="w-3.5 h-3.5 text-amber-300" />,
        text: 'Conta-gotas: clique em qualquer construção ou rua no mapa para copiar o modelo (ou Alt+Clique)',
        tone: 'bg-amber-950/92 border-amber-400/55 text-amber-100',
      };
    }
    if (toolMode === 'demolish') {
      return {
        icon: <Trash2 className="w-3.5 h-3.5 text-rose-300" />,
        text: 'Modo Demolir: clique em construções, ruas ou árvores para remover',
        tone: 'bg-rose-950/92 border-rose-400/55 text-rose-100',
      };
    }
    if (toolMode === 'clear_trees') {
      return {
        icon: <Axe className="w-3.5 h-3.5 text-amber-300" />,
        text: 'Remover Árvores: clique nos terrenos arborizados para limpar a vegetação',
        tone: 'bg-amber-950/92 border-amber-400/55 text-amber-100',
      };
    }
    if (toolMode === 'plant_trees') {
      return {
        icon: <Trees className="w-3.5 h-3.5 text-emerald-300" />,
        text: 'Adicionar Vegetação: clique em terrenos livres para plantar árvores brasileiras',
        tone: 'bg-emerald-950/92 border-emerald-400/55 text-emerald-100',
      };
    }
    if (toolMode === 'edit_terrain') {
      return {
        icon: <Mountain className="w-3.5 h-3.5 text-cyan-300" />,
        text: 'Pincel de Terreno: clique ou arraste para pintar grama, solo fértil, areia ou água',
        tone: 'bg-cyan-950/92 border-cyan-400/55 text-cyan-100',
      };
    }
    return null;
  };

  const banner = !uiHidden ? activeToolBanner() : null;
  const showBrushControls =
    !uiHidden &&
    (toolMode === 'edit_terrain' || toolMode === 'plant_trees' || toolMode === 'clear_trees');
  const brushOptions: Array<{ id: TerrainBrushType; label: string; dot: string }> = [
    { id: 'grass', label: 'Grama', dot: 'bg-emerald-400' },
    { id: 'fertile', label: 'Fértil', dot: 'bg-lime-500' },
    { id: 'sand', label: 'Areia', dot: 'bg-amber-300' },
    { id: 'water', label: 'Água', dot: 'bg-sky-400' },
  ];

  const todMod = ((timeOfDayMinutes % 1440) + 1440) % 1440;
  const isDawnRays = !isNightMode && weather !== 'rain' && todMod >= 330 && todMod < 450;
  const isGoldenRays = !isNightMode && weather !== 'rain' && todMod >= 990 && todMod < 1140;
  const godRaysAlpha = isDawnRays
    ? Math.max(0, (1 - Math.abs((todMod - 390) / 60)) * 0.22)
    : isGoldenRays
    ? Math.max(0, (1 - Math.abs((todMod - 1065) / 75)) * 0.26)
    : 0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0a1826]">
      {/* Raios de sol diagonais (God Rays) suaves no amanhecer e pôr do sol */}
      {godRaysAlpha > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[4] transition-opacity duration-500"
          style={{
            opacity: godRaysAlpha,
            background: isGoldenRays
              ? 'linear-gradient(122deg, rgba(251,146,60,0.45) 0%, rgba(253,224,71,0.16) 28%, transparent 56%, rgba(251,146,60,0.18) 78%, transparent 100%)'
              : 'linear-gradient(58deg, rgba(251,191,36,0.38) 0%, rgba(254,215,170,0.14) 30%, transparent 62%)',
            mixBlendMode: 'screen',
          }}
        />
      )}
      {/* Clarão atmosférico rápido de relâmpago na chuva */}
      {lightningFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[6] bg-sky-100/25 transition-opacity duration-150"
        />
      )}
      {/* Vinheta sutil de diorama para destacar profundidade e atmosfera */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[5]"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 58%, rgba(4, 12, 24, 0.34) 100%)',
        }}
      />
      <div
        ref={containerRef}
        style={{
          filter: photoMode ? PHOTO_FILTERS[photoFilter].css : 'none',
          transition: 'filter 240ms ease',
        }}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        data-testid="city-canvas-host"
        onPointerDown={(e) => {
          lastPointerTypeRef.current = e.pointerType || 'mouse';
        }}
      />

      {/* Barra flutuante de Confirmação por Toque no Celular (✅ Confirmar / 🔄 Girar / ❌ Cancelar) */}
      {!uiHidden && usesTouchConfirmation && pendingTouchTile && selectedBuildDef && (
        <div
          data-testid="touch-placement-bar"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          style={{ bottom: 'calc(var(--dock-h, 0px) + var(--safe-bottom, 0px) + 56px)' }}
          className="fixed left-1/2 -translate-x-1/2 z-30 game-panel-gold hud-pop-in rounded-2xl px-2.5 py-2 flex items-center gap-2 max-w-[94vw]"
        >
          <div className="leading-tight min-w-0 pr-1 border-r border-amber-400/20 max-w-[130px]">
            <div className="text-[10px] font-black text-amber-300 truncate">
              {selectedBuildDef.name}
            </div>
            <div className="text-[9px] text-slate-300 truncate">
              Toque no mapa p/ mover
            </div>
          </div>
          <button
            type="button"
            onClick={handleConfirmTouchBuild}
            data-testid="touch-confirm-build"
            className="game-btn-success min-h-[44px] px-3 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Check className="w-4 h-4" />
            <span>Construir</span>
          </button>
          <button
            type="button"
            onClick={cycleBuildRotation}
            data-testid="touch-rotate-build"
            title="Girar 90°"
            className="game-btn-3d min-w-[44px] min-h-[44px] px-2.5 rounded-xl text-amber-300 flex items-center justify-center cursor-pointer shrink-0"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          {undoCount > 0 && (
            <button
              type="button"
              onClick={undoLastAction}
              data-testid="touch-undo-build"
              title="Desfazer última construção"
              className="game-btn-3d min-w-[44px] min-h-[44px] px-2.5 rounded-xl text-sky-300 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Undo2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={navigateMap}
            data-testid="touch-cancel-build"
            title="Cancelar"
            className="game-btn-danger min-w-[44px] min-h-[44px] px-2.5 rounded-xl text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Flash cinematográfico instantâneo ao tirar foto */}
      {photoFlash && (
        <div className="fixed inset-0 z-50 bg-white/75 pointer-events-none transition-opacity duration-200" />
      )}

      {/* Prévia ao vivo de custo total e trechos bloqueados ao arrastar vias, trilhos ou redes */}
      {!uiHidden && dragCostPreview && dragCostPreview.kind !== 'infra' && (dragCostPreview.count > 0 || (dragCostPreview.blockedCount ?? 0) > 0) && (
        <div
          data-testid="drag-cost-preview"
          className={`fixed left-1/2 -translate-x-1/2 top-[calc(var(--topbar-h,56px)+46px)] z-30 px-3.5 py-1.5 rounded-full border shadow-2xl backdrop-blur-md text-xs font-extrabold flex items-center gap-2 pointer-events-none ${
            dragCostPreview.count === 0
              ? 'bg-rose-950/95 border-rose-400 text-rose-100'
              : dragCostPreview.affordable
              ? 'bg-[#081326]/95 border-amber-400/60 text-amber-200'
              : 'bg-rose-950/95 border-rose-400 text-rose-100'
          }`}
        >
          <span>{dragCostPreview.label}</span>
          <span className="text-slate-400">•</span>
          <span>
            {dragCostPreview.count} {dragCostPreview.count === 1 ? 'lote' : 'lotes'}
          </span>
          {(dragCostPreview.blockedCount ?? 0) > 0 && (
            <>
              <span className="text-slate-400">•</span>
              <span className="text-rose-300">
                {dragCostPreview.blockedCount} bloqueado{dragCostPreview.blockedCount === 1 ? '' : 's'}
              </span>
            </>
          )}
          <span className="text-slate-400">•</span>
          <span className={dragCostPreview.affordable ? 'text-emerald-300' : 'text-rose-300'}>
            {sandboxMode
              ? 'Gratuito (Modo Livre)'
              : dragCostPreview.affordable
              ? `Total: ${formatUrbanCredits(dragCostPreview.totalCost)}`
              : `Saldo insuficiente (${formatUrbanCredits(dragCostPreview.totalCost)})`}
          </span>
        </div>
      )}

      {!uiHidden && toolMode === 'infra' && activeInfraTool && (
        <div
          aria-label="Instalação de rede"
          data-testid="infrastructure-draft"
          className="fixed left-1/2 -translate-x-1/2 top-[calc(var(--topbar-h,56px)+46px)] z-30 flex max-w-[calc(100vw-1.5rem)] w-max flex-wrap items-center justify-center gap-2 rounded-xl border border-amber-400/55 bg-[#081326]/95 px-3 py-2 text-xs text-slate-100 shadow-xl"
        >
          <strong>{dragCostPreview?.label ?? 'Rede'}</strong>
          <span aria-live="polite" className="text-slate-300">
            {dragCostPreview?.count ?? 0} segmentos · {formatUrbanCredits(dragCostPreview?.totalCost ?? 0)}
          </span>
          <button
            type="button"
            onClick={() => finishInfrastructure(true)}
            disabled={!draftReady || !dragCostPreview?.count || !dragCostPreview.affordable || Boolean(dragCostPreview.blockedReason)}
            className="rounded-lg bg-emerald-700 px-2.5 py-1.5 font-bold hover:bg-emerald-600 disabled:opacity-40"
          >
            Confirmar
          </button>
          <button
            type="button"
            disabled={!draftReady}
            onClick={() => {
              const previous = infraDraftHistory.current.pop() ?? [];
              infraDraftRef.current = previous;
              engineRef.current?.setInfrastructureDraft(previous);
              reportNetworkPath(previous);
              setDraftReady(previous.length > 0);
            }}
            className="rounded-lg border border-slate-500 px-2.5 py-1.5 font-bold hover:bg-slate-700 disabled:opacity-40"
          >
            Desfazer trecho
          </button>
          <button
            type="button"
            onClick={() => finishInfrastructure(false)}
            className="rounded-lg border border-slate-500 px-2.5 py-1.5 font-bold hover:bg-slate-700"
          >
            Cancelar
          </button>
          {(dragCostPreview?.blockedReason || dragCostPreview?.affordable === false) && (
            <small className="basis-full text-center text-amber-200" role="status">
              {dragCostPreview.blockedReason ?? 'Saldo insuficiente.'}
            </small>
          )}
        </div>
      )}

      {/* Legenda discreta quando o modo Cobertura de Serviços estiver ativo */}
      {!uiHidden && showCoverageOverlay && (
        <div
          data-testid="coverage-legend"
          className="fixed left-1/2 -translate-x-1/2 top-[calc(var(--topbar-h,56px)+8px)] z-24 flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-full bg-[#081326]/92 border border-sky-400/35 backdrop-blur-md shadow-xl text-[10px] font-semibold text-slate-200"
        >
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400" />Saúde</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400" />Segurança</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-400" />Bombeiros</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-400" />Educação</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-400" />Parques</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" />Sem cobertura</span>
          <button
            type="button"
            onClick={toggleCoverageOverlay}
            className="ml-0.5 p-0.5 rounded-full hover:bg-white/15 cursor-pointer"
            title="Fechar visão de cobertura"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Banner discreto da ferramenta ativa + sub-barra do Pincel de Terreno (sempre abaixo da barra de câmera em telas menores, zero colisão) */}
      {banner && (
        <div className="fixed left-1/2 -translate-x-1/2 top-[calc(var(--topbar-h,56px)+48px)] xl:top-[calc(var(--topbar-h,56px)+10px)] z-25 pointer-events-auto max-w-[calc(100vw-8rem)] flex flex-col items-center gap-1.5">
          <div
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full border backdrop-blur-md shadow-xl text-[11px] font-semibold ${banner.tone}`}
          >
            {banner.icon}
            <span className="truncate">{banner.text}</span>
            <button
              type="button"
              data-testid="navigate-map"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={navigateMap}
              className="ml-1 flex items-center gap-1 px-2.5 py-2 rounded-full bg-sky-700/85 text-white hover:bg-sky-500 cursor-pointer shrink-0 font-black"
              title="Sair da ferramenta e navegar (ESC)"
            >
              <X className="w-3.5 h-3.5" /> Navegar
            </button>
          </div>

          {showBrushControls && (
            <div
              data-testid="terrain-brush-bar"
              className="flex flex-wrap items-center justify-center gap-1 px-2.5 py-1 rounded-xl bg-[#081326]/95 border border-sky-400/30 shadow-xl backdrop-blur-md text-[11px]"
            >
              {toolMode === 'edit_terrain' && (
                <>
                  {brushOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTerrainBrush(opt.id)}
                      data-testid={`brush-${opt.id}`}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border font-semibold transition cursor-pointer ${
                        terrainBrush === opt.id
                          ? 'bg-sky-500/25 border-sky-400 text-white'
                          : 'bg-[#0d1e3b]/80 border-sky-400/15 text-slate-300 hover:text-white'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${opt.dot}`} />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                  <span className="w-px h-4 bg-sky-400/20 mx-0.5" />
                </>
              )}
              <span className="text-[10px] text-slate-400 px-1">Pincel:</span>
              {([1, 3, 5] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setTerrainBrushSize(sz)}
                  data-testid={`brush-size-${sz}`}
                  className={`px-2 py-1 rounded-lg border font-bold transition cursor-pointer ${
                    terrainBrushSize === sz
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-[#0d1e3b]/80 border-sky-400/15 text-slate-300 hover:text-white'
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Barra compacta e limpa de Câmera & Zoom (apenas Desktop; no celular usa pinça e Menu Rápido) */}
      {!uiHidden && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="hidden md:flex fixed left-[76px] top-[calc(var(--topbar-h,56px)+10px)] z-20 game-panel items-center gap-1 p-1 rounded-2xl"
        >
          <button
            onClick={() => engineRef.current?.zoomByStep(0.79)}
            disabled={cameraZoom <= (mapPresetId === 'tropical_island' ? 0.15 : MIN_ZOOM) + 0.005}
            title="Afastar (Zoom -)"
            data-testid="camera-zoom-out"
            className="flex game-btn-3d w-8 h-8 sm:w-7 sm:h-7 rounded-xl disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 items-center justify-center cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => engineRef.current?.resetCameraView()}
            title="Voltar ao centro e zoom padrão (Tecla 0)"
            data-testid="camera-zoom-badge"
            className="hidden sm:flex game-pill px-2 h-7 rounded-xl text-[10px] font-black text-amber-200 tabular-nums items-center justify-center cursor-pointer"
          >
            {Math.round((cameraZoom / INITIAL_ZOOM) * 100)}%
          </button>
          <button
            onClick={() => engineRef.current?.zoomByStep(1.26)}
            disabled={cameraZoom >= MAX_ZOOM - 0.01}
            title="Aproximar (Zoom +)"
            data-testid="camera-zoom-in"
            className="flex game-btn-3d w-8 h-8 sm:w-7 sm:h-7 rounded-xl disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 items-center justify-center cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => engineRef.current?.setOverviewZoom()}
            title="Visão Geral da ilha"
            data-testid="camera-overview"
            className="game-btn-3d w-8 h-8 sm:w-7 sm:h-7 rounded-xl text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleCycleFollow}
            title="Modo Passeio — Voo Cinematográfico, Carro, Barco ou Avião"
            data-testid="camera-follow-mode"
            className={`h-8 sm:h-7 px-2 rounded-xl flex items-center gap-1 text-[10px] font-bold cursor-pointer ${
              followMode !== 'off'
                ? 'game-btn-active text-cyan-100'
                : 'game-btn-3d text-cyan-300'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            {followMode !== 'off' && (
              <span>
                {followMode === 'cinematic'
                  ? 'Passeio'
                  : followMode === 'car'
                  ? 'Carro'
                  : followMode === 'boat'
                  ? 'Barco'
                  : 'Avião'}
              </span>
            )}
          </button>
          <button
            onClick={enterPhotoMode}
            title="Modo Foto — limpar interface e salvar PNG HD"
            data-testid="camera-photo-mode"
            className="game-btn-gold w-8 h-8 sm:w-7 sm:h-7 rounded-xl flex items-center justify-center cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Estúdio de Modo Foto Cinematográfico (flutuante na base — mantém zoom/pan 100% livres!) */}
      {photoMode && (
        <div
          data-testid="photo-mode-studio"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[96vw] px-3.5 py-2.5 rounded-2xl bg-[#071326]/92 border border-sky-400/30 shadow-2xl backdrop-blur-xl flex flex-wrap items-center justify-center gap-2.5 text-xs text-slate-100"
        >
          <div className="flex items-center gap-1 pr-2 border-r border-sky-400/20">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 mr-1">Sol</span>
            {(
              [
                [390, 'Amanhecer', Sunrise],
                [660, 'Dia', Sun],
                [1065, 'Pôr do Sol', Sunset],
                [1320, 'Noite', Moon],
              ] as const
            ).map(([mins, lbl, Icon]) => {
              const active = Math.abs(timeOfDayMinutes - mins) <= 65;
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setTimeOfDayMinutes(mins)}
                  title={lbl}
                  className={`px-2 py-1 rounded-lg border flex items-center gap-1 font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-amber-400/25 border-amber-400 text-amber-200'
                      : 'bg-[#0d1e3b]/80 border-sky-400/15 text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{lbl}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 pr-2 border-r border-sky-400/20">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 mr-1">Filtro</span>
            {(['natural', 'golden', 'neon', 'miniature'] as const).map((fid) => (
              <button
                key={fid}
                type="button"
                onClick={() => setPhotoFilter(fid)}
                className={`px-2 py-1 rounded-lg border font-semibold transition cursor-pointer ${
                  photoFilter === fid
                    ? 'bg-sky-500/30 border-sky-400 text-white'
                    : 'bg-[#0d1e3b]/80 border-sky-400/15 text-slate-300 hover:text-white'
                }`}
              >
                {PHOTO_FILTERS[fid].label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={photoWatermark}
              onChange={(e) => setPhotoWatermark(e.target.checked)}
              className="accent-amber-400"
            />
            Assinatura
          </label>

          <button
            type="button"
            onClick={handleCapturePhoto}
            data-testid="photo-mode-download"
            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#071326] font-extrabold flex items-center gap-1.5 shadow-lg transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Baixar PNG HD
          </button>

          <button
            type="button"
            onClick={exitPhotoMode}
            data-testid="photo-mode-exit"
            title="Sair do Modo Foto (Esc)"
            className="px-2.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-500/40 text-slate-200 font-bold flex items-center gap-1 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      )}
    </div>
  );
};
