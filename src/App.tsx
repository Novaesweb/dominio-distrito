import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Camera, Eye } from 'lucide-react';
import { ActiveWorksPanel } from './components/ActiveWorksPanel';
import { BuildMenu } from './components/BuildMenu';
import { CityCanvas } from './components/CityCanvas';
import { CityOverviewPanel } from './components/CityOverviewPanel';
import { DistrictsPanel } from './components/DistrictsPanel';
import { DistritoNewsTicker } from './components/DistritoNewsTicker';
import { ExpansionPanel } from './components/ExpansionPanel';
import { LeftToolbar } from './components/LeftToolbar';
import { Minimap } from './components/Minimap';
import { MissionsWidget } from './components/MissionsWidget';
import { EraLevelUpBanner } from './components/EraLevelUpBanner';
import { Notifications } from './components/Notifications';
import { PropertyPanel } from './components/PropertyPanel';
import { RoomChatWidget } from './components/RoomChatWidget';
import { TimeBar } from './components/TimeBar';
import { TopBar } from './components/TopBar';

const CityHallModal = lazy(() =>
  import('./components/CityHallModal').then((m) => ({ default: m.CityHallModal }))
);
const CityHistoryModal = lazy(() =>
  import('./components/CityHistoryModal').then((m) => ({ default: m.CityHistoryModal }))
);
const ConstructionCenterModal = lazy(() =>
  import('./components/ConstructionCenterModal').then((m) => ({ default: m.ConstructionCenterModal }))
);
const EconomyLedgerModal = lazy(() =>
  import('./components/EconomyLedgerModal').then((m) => ({ default: m.EconomyLedgerModal }))
);
const MainMenuModal = lazy(() =>
  import('./components/MainMenuModal').then((m) => ({ default: m.MainMenuModal }))
);
const MultiplayerModal = lazy(() =>
  import('./components/MultiplayerModal').then((m) => ({ default: m.MultiplayerModal }))
);
const NotificationCenterModal = lazy(() =>
  import('./components/NotificationCenterModal').then((m) => ({ default: m.NotificationCenterModal }))
);
const RulesModal = lazy(() =>
  import('./components/RulesModal').then((m) => ({ default: m.RulesModal }))
);
const CityEventModal = lazy(() =>
  import('./components/CityEventModal').then((m) => ({ default: m.CityEventModal }))
);
const CityNewspaperModal = lazy(() =>
  import('./components/CityNewspaperModal').then((m) => ({ default: m.CityNewspaperModal }))
);
const DailyRewardModal = lazy(() =>
  import('./components/DailyRewardModal').then((m) => ({ default: m.DailyRewardModal }))
);
const InGameStoreModal = lazy(() =>
  import('./components/InGameStoreModal').then((m) => ({ default: m.InGameStoreModal }))
);
const InfraXRayPanel = lazy(() =>
  import('./components/InfraXRayPanel').then((m) => ({ default: m.InfraXRayPanel }))
);
const CityGovernanceModal = lazy(() =>
  import('./components/CityGovernanceModal').then((m) => ({ default: m.CityGovernanceModal }))
);

import { useGameStore } from './store/useGameStore';



export function App({ onProgress, onReady, onError, onExit }: { onProgress: (progress: number) => void; onReady: () => void; onError: () => void; onExit: () => void }) {
  const [mapReady,setMapReady] = useState(false);
  const previousSpeed = useRef<1 | 2 | 4 | 8>(1);
  const speed = useGameStore((s) => s.speed);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const setUiHidden = useGameStore((s) => s.setUiHidden);
  const showNotificationsCenter = useGameStore((s) => s.showNotificationsCenter);
  const showConstructionCenter = useGameStore((s) => s.showConstructionCenter);
  const showMainMenuOrSettings = useGameStore((s) => s.showMainMenuModal || s.showSettingsModal);
  const showRulesModal = useGameStore((s) => s.showRulesModal);
  const showCityHallModal = useGameStore((s) => s.showCityHallModal);
  const showHistoryModal = useGameStore((s) => s.showHistoryModal);
  const showEconomyLedgerModal = useGameStore((s) => s.showEconomyLedgerModal);
  const showMultiplayerModal = useGameStore((s) => s.showMultiplayerModal);
  const hasActiveCityEvent = useGameStore((s) => Boolean(s.activeCityEvent));
  const showNewspaperModal = useGameStore((s) => s.showNewspaperModal);

  // Tentar manter orientação horizontal (landscape) em celulares ao entrar na cidade
  useEffect(() => {
    try {
      const ori = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
      void ori?.lock?.('landscape')?.catch(() => {});
    } catch {
      // Ignora em navegadores desktop sem suporte a lock de orientação
    }
  }, []);

  // Auto-save e pausa automática ao minimizar o app ou bloquear a tela no celular
  useEffect(() => {
    let speedBeforeHidden: 0 | 1 | 2 | 4 | 8 | null = null;
    const onVisibilityChange = () => {
      const st = useGameStore.getState();
      if (document.hidden) {
        if (st.speed > 0) {
          speedBeforeHidden = st.speed;
          st.setSpeed(0);
        }
        void st.saveGame(true);
      } else if (speedBeforeHidden && speedBeforeHidden > 0) {
        st.setSpeed(speedBeforeHidden);
        speedBeforeHidden = null;
      }
    };
    const onPageHide = () => {
      void useGameStore.getState().saveGame(true);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  // Botão/gesto Voltar inteligente no Android: fecha modais/menus ou abre Menu Principal com segurança
  useEffect(() => {
    const onAndroidBack = () => {
      const st = useGameStore.getState();
      if (st.uiHidden) {
        st.setUiHidden(false);
      } else if (st.showMainMenuModal) {
        st.toggleMainMenuModal();
      } else if (st.showSettingsModal) {
        st.toggleSettingsModal();
      } else if (st.showNewspaperModal) {
        st.toggleNewspaperModal();
      } else if (st.showNotificationsCenter) {
        st.toggleNotificationsCenter();
      } else if (st.showConstructionCenter) {
        st.toggleConstructionCenter();
      } else if (st.showHistoryModal) {
        st.toggleHistoryModal();
      } else if (st.showEconomyLedgerModal) {
        st.toggleEconomyLedgerModal();
      } else if (st.showCityHallModal) {
        st.closeCityHall();
      } else if (st.showMultiplayerModal) {
        st.toggleMultiplayerModal();
      } else if (st.showRulesModal) {
        st.toggleRulesModal();
      } else if (st.showBuildMenu) {
        st.setShowBuildMenu(false);
      } else if (st.selectedTile || st.toolMode !== 'select') {
        st.clearSelection();
        st.setToolMode('select');
      } else {
        st.toggleMainMenuModal();
      }
    };
    window.addEventListener('dd:android-back', onAndroidBack);
    return () => window.removeEventListener('dd:android-back', onAndroidBack);
  }, []);

  // Notificar saída limpa da sala multiplayer ao fechar aba
  useEffect(() => {
    const onBeforeUnload = () => {
      const st = useGameStore.getState();
      if (st.multiplayerStatus === 'connected') {
        st.leaveMultiplayerRoom();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Verificação contínua de obras/evoluções em tempo real (respeita velocidade 0x/1x/2x/4x/8x)
  useEffect(() => {
    if (!mapReady) return;
    const upgradeTimer = window.setInterval(() => {
      useGameStore.getState().tickUpgrades();
    }, 1000);
    return () => window.clearInterval(upgradeTimer);
  }, [mapReady]);

  // Salvamento automático discreto a cada 2 minutos no slot ativo da cidade
  useEffect(() => {
    const autoSaveTimer = window.setInterval(() => {
      void useGameStore.getState().saveGame(true);
    }, 120_000);
    return () => window.clearInterval(autoSaveTimer);
  }, []);

  // Loop de tempo/relógio/crescimento controlado pela velocidade (1x, 2x, 4x, 8x)
  useEffect(() => {
    if (!mapReady || speed === 0) return;
    const intervalMs = speed === 1 ? 2400 : speed === 2 ? 1200 : speed === 4 ? 650 : 350;
    const timer = window.setInterval(() => {
      useGameStore.getState().advanceSimulation();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [speed,mapReady]);

  // Atalhos de teclado úteis
  useEffect(() => {
    if (!mapReady) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || e.repeat || e.altKey || e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable) ||
        (e.key === ' ' && e.target instanceof HTMLButtonElement)) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const st = useGameStore.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        st.undoLastAction();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void st.saveGame(false);
        return;
      }
      if (e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (st.uiHidden) {
          st.setUiHidden(false);
        } else if (st.showMainMenuModal) {
          st.toggleMainMenuModal();
        } else if (st.showSettingsModal) {
          st.toggleSettingsModal();
        } else if (st.showNotificationsCenter) {
          st.toggleNotificationsCenter();
        } else if (st.showConstructionCenter) {
          st.toggleConstructionCenter();
        } else if (st.showHistoryModal) {
          st.toggleHistoryModal();
        } else if (st.showEconomyLedgerModal) {
          st.toggleEconomyLedgerModal();
        } else if (st.showCityHallModal) {
          st.closeCityHall();
        } else if (st.showMultiplayerModal) {
          st.toggleMultiplayerModal();
        } else if (st.showNewspaperModal) {
          st.toggleNewspaperModal();
        } else if (st.showRulesModal) {
          st.toggleRulesModal();
        } else {
          st.clearSelection();
          st.setShowBuildMenu(false);
          if (st.activeInfraTool) st.setActiveInfraTool(null);
          st.setToolMode('select');
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        if (st.speed !== 0) previousSpeed.current = st.speed;
        st.setSpeed(st.speed === 0 ? previousSpeed.current : 0);
      } else if (e.key.toLowerCase() === 'h') {
        st.toggleUiHidden();
      } else if (e.key.toLowerCase() === 'b') {
        st.setToolMode(st.toolMode === 'demolish' ? 'select' : 'demolish');
      } else if (e.key.toLowerCase() === 'm') {
        st.setToolMode(st.toolMode === 'move' ? 'select' : 'move');
      } else if (e.key.toLowerCase() === 'n') {
        st.toggleNightMode(false);
      } else if (e.key.toLowerCase() === 'd') {
        st.toggleDistrictsOverlay();
      } else if (e.key.toLowerCase() === 'r') {
        st.cycleBuildRotation();
      } else if (e.key.toLowerCase() === 'o') {
        if (st.showCityHallModal) st.closeCityHall();
        else st.openCityHall('overview');
      } else if (e.key.toLowerCase() === 'p') {
        st.toggleMultiplayerModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapReady]);

  return (
    <main inert={!mapReady} className="game-screen relative w-full h-dvh overflow-hidden bg-[#0a1826] select-none">
      <CityCanvas onProgress={onProgress} onReady={()=>{setMapReady(true);onReady();}} onError={onError} />
      {mapReady && <>
      <TopBar onExit={onExit} />
      <LeftToolbar />
      <MissionsWidget />
      <Notifications />
      <EraLevelUpBanner />
      <CityOverviewPanel />
      <DistrictsPanel />
      <ExpansionPanel />
      <ActiveWorksPanel />
      <PropertyPanel />
      <TimeBar />
      <Minimap />
      <RoomChatWidget />
      <DistritoNewsTicker />
      <BuildMenu />
      <Suspense fallback={null}>
        {showNotificationsCenter && <NotificationCenterModal />}
        {showConstructionCenter && <ConstructionCenterModal />}
        {showMainMenuOrSettings && <MainMenuModal onExit={onExit} />}
        {showRulesModal && <RulesModal />}
        {showCityHallModal && <CityHallModal />}
        {showHistoryModal && <CityHistoryModal />}
        {showEconomyLedgerModal && <EconomyLedgerModal />}
        {showMultiplayerModal && <MultiplayerModal />}
        {hasActiveCityEvent && <CityEventModal />}
        {showNewspaperModal && <CityNewspaperModal />}
        <DailyRewardModal />
        <InGameStoreModal />
        <InfraXRayPanel />
        <CityGovernanceModal />
      </Suspense>

      {/* Botão flutuante discreto para restaurar interface no Modo Cinematográfico */}
      {uiHidden && (
        <div
          style={{ top: 'calc(var(--safe-top, 0px) + 12px)', right: 'max(12px, var(--safe-right, 0px))' }}
          className="fixed z-50 flex items-center gap-2"
        >
          <button
            type="button"
            data-testid="btn-capture-city-photo"
            onClick={() => {
              const canvas = document.querySelector('canvas');
              if (!canvas) return;
              const citySlug = (useGameStore.getState().cityName || "cidade").toLowerCase().replace(/[^a-z0-9]+/g, "-");
              try {
                const url = canvas.toDataURL('image/png');
                const a = document.createElement('a');
                a.href = url;
                a.download = `dominio-dos-distritos-${citySlug}.png`;
                a.click();
                useGameStore.getState().pushNotification('success', 'Foto salva!', 'Imagem limpa da sua cidade baixada em PNG.');
              } catch {
                useGameStore.getState().pushNotification('warning', 'Captura indisponível', 'Não foi possível exportar a imagem neste navegador.');
              }
            }}
            className="game-btn-3d flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-black text-white cursor-pointer min-h-[40px]"
          >
            <Camera className="w-4 h-4 text-amber-300" />
            <span>Foto da Cidade</span>
          </button>
          <button
            type="button"
            onClick={() => setUiHidden(false)}
            data-testid="btn-restore-ui"
            className="game-btn-gold flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-black cursor-pointer min-h-[40px]"
          >
            <Eye className="w-4 h-4" />
            <span>Mostrar Interface (H)</span>
          </button>
        </div>
      )}
      </>}
    </main>
  );
}

export default App;
