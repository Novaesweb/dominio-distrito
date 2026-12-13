import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  EyeOff,
  Hammer,
  Home,
  Maximize,
  Maximize2,
  Minimize,
  Newspaper,
  PanelRight,
  Save,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { BUILDING_MAP } from '../data/buildings';
import {
  formatUrbanCredits,
  getTitleForLevel,
  getXpRequiredForNextLevel,
} from '../data/economyCatalog';
import { useGameStore } from '../store/useGameStore';
import {
  IconBellAlert,
  IconCitizens,
  IconCoinsGold,
  IconEnergyBolt,
  IconGearSettings,
  IconHappinessFace,
  IconSewagePipe,
  IconStarLevel,
  IconWasteRecycle,
  IconWaterDrop,
} from './GameHudIcons';

type TopPopover = 'citizens' | 'infra' | 'happiness' | 'mobile_menu' | null;

function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.', ',')}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1).replace('.', ',')}k`;
  return value.toLocaleString('pt-BR');
}

export const TopBar: React.FC<{ onExit: () => void }> = ({ onExit }) => {
  const cityName = useGameStore((s) => s.cityName);
  const economy = useGameStore((s) => s.economy);
  const buildings = useGameStore((s) => s.buildings);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const populationSimEnabled = useGameStore((s) => s.populationSimEnabled);
  const popSim = useGameStore((s) => s.popSim);
  const cityLevel = useGameStore((s) => s.cityLevel);
  const cityXp = useGameStore((s) => s.cityXp);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const showCityPanel = useGameStore((s) => s.showCityPanel);
  const showInfraCenter = useGameStore((s) => s.showBuildMenu && s.activeCategory === 'infrastructure');
  const notificationHistory = useGameStore((s) => s.notificationHistory);
  const infraSim = useGameStore((s) => s.infraSim);

  const toggleCityPanel = useGameStore((s) => s.toggleCityPanel);
  const openInfrastructureTools = () => {
    const state = useGameStore.getState();
    state.setActiveCategory('infrastructure');
    state.setShowBuildMenu(true);
  };
  const toggleEconomyLedgerModal = useGameStore((s) => s.toggleEconomyLedgerModal);
  const activeDisastersCount = useGameStore((s) => s.activeDisasters.length);
  const toggleNewspaperModal = useGameStore((s) => s.toggleNewspaperModal);
  const toggleNotificationsCenter = useGameStore((s) => s.toggleNotificationsCenter);
  const toggleConstructionCenter = useGameStore((s) => s.toggleConstructionCenter);
  const toggleSettingsModal = useGameStore((s) => s.toggleSettingsModal);
  const toggleMainMenuModal = useGameStore((s) => s.toggleMainMenuModal);
  const toggleUiHidden = useGameStore((s) => s.toggleUiHidden);
  const saveGame = useGameStore((s) => s.saveGame);
  const generateShowcaseCity = useGameStore((s) => s.generateShowcaseCity);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [openPopover, setOpenPopover] = useState<TopPopover>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || uiHidden) {
      document.documentElement.style.setProperty('--topbar-h', '0px');
      return;
    }
    const updateH = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--topbar-h', `${h}px`);
      }
    };
    updateH();
    const ro = new ResizeObserver(updateH);
    ro.observe(el);
    return () => ro.disconnect();
  }, [uiHidden]);

  // Fecha popover ao apertar ESC
  useEffect(() => {
    if (!openPopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPopover]);

  if (uiHidden) return null;

  const allBuildings = Object.values(buildings);
  const activeUpgradesCount = allBuildings.filter(
    (b) => Boolean(b.upgradeStartedAt && b.upgradeDurationMs)
  ).length;
  const powerFacilities = allBuildings.filter((b) => (BUILDING_MAP[b.defId]?.powerDelta ?? 0) > 0).length;
  const waterFacilities = allBuildings.filter((b) => (BUILDING_MAP[b.defId]?.waterDelta ?? 0) > 0).length;
  const sanitationFacilities = allBuildings.filter(
    (b) => (BUILDING_MAP[b.defId]?.sanitationDelta ?? 0) > 0
  ).length;
  const recyclingFacilities = allBuildings.filter(
    (b) => BUILDING_MAP[b.defId]?.infraSubcategory === 'waste'
  ).length;

  const hasAnyBuildings = allBuildings.some((b) => !BUILDING_MAP[b.defId]?.isRoad);
  const powerOk = !infraSim.power.overloaded && infraSim.power.produced >= infraSim.power.consumed;
  const waterOk = !infraSim.water.overloaded && infraSim.water.produced >= infraSim.water.consumed;
  const sewageOk = !infraSim.sewage.overloaded && infraSim.sewage.produced >= infraSim.sewage.consumed;
  const wasteOk = !infraSim.waste.overloaded && infraSim.waste.unsuppliedBuildings === 0;
  const infraAlertCount = hasAnyBuildings
    ? [!powerOk, !waterOk, !sewageOk, !wasteOk].filter(Boolean).length
    : 0;

  const hasResidents = economy.population > 0;
  const satisfactionPct = populationSimEnabled ? popSim.satisfactionPct : economy.happiness;
  const happinessLevel: 'good' | 'mid' | 'bad' =
    satisfactionPct >= 70 ? 'good' : satisfactionPct >= 45 ? 'mid' : 'bad';

  const xpRequired = getXpRequiredForNextLevel(cityLevel);
  const xpPct = xpRequired > 0 ? Math.min(100, Math.round((cityXp / xpRequired) * 100)) : 100;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const togglePop = (p: TopPopover) => setOpenPopover((cur) => (cur === p ? null : p));

  return (
    <header
      ref={headerRef}
      data-testid="top-bar"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{ paddingTop: 'var(--safe-top, 0px)' }}
      className="fixed top-0 left-0 right-0 z-30 pointer-events-none px-1.5 sm:px-2.5 pt-1.5"
    >
      <div className="pointer-events-auto game-panel-gold hud-landscape-compact rounded-2xl px-2 sm:px-3 py-1 sm:py-1.5 flex items-center justify-between gap-1.5 sm:gap-2">
        {/* Esquerda: Marca + Voltar à Central + Cidade + Nível/XP */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
          <button
            type="button"
            onClick={onExit}
            data-testid="btn-exit-map"
            title="Salvar a cidade e voltar à Central do Jogador"
            className="hidden sm:flex game-btn-3d shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-bold text-slate-100 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden xl:inline">Central</span>
          </button>

          <div
            onClick={toggleCityPanel}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && toggleCityPanel()}
            title={`${cityName} — ${economy.cityTier}. Toque para abrir Minha Cidade.`}
            className="flex items-center gap-1.5 min-w-0 cursor-pointer group"
          >
            <img
              src="/central/marca.webp"
              alt="Domínio dos Distritos"
              className="hidden sm:block h-7 sm:h-8 w-auto object-contain shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] group-hover:scale-105 transition-transform"
            />
            <div className="hidden sm:flex flex-col leading-tight min-w-0">
              <h1 className="text-xs sm:text-[13px] font-black text-white tracking-tight truncate max-w-[96px] md:max-w-[115px] lg:max-w-[145px] xl:max-w-[165px]">
                {cityName}
              </h1>
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300/90 truncate">
                {economy.cityTier}
              </span>
            </div>
          </div>

          {/* Nível + Barra de XP */}
          <button
            type="button"
            onClick={toggleEconomyLedgerModal}
            data-testid="hud-level-pill"
            title={`Nível ${cityLevel} — ${getTitleForLevel(cityLevel)} • ${cityXp.toLocaleString('pt-BR')} / ${xpRequired.toLocaleString('pt-BR')} XP`}
            className="game-pill flex items-center gap-1.5 rounded-xl px-2 py-1 hover:border-amber-400/60 transition cursor-pointer shrink-0 min-h-[34px]"
          >
            <IconStarLevel className="w-5 h-5 shrink-0" />
            <div className="leading-none text-left min-w-[42px] sm:min-w-[56px]">
              <div className="text-[11px] font-black text-amber-300 tabular-nums">
                Nv.{cityLevel}
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-900/90 border border-amber-400/20 overflow-hidden mt-0.5">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 transition-all duration-300"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </button>
        </div>

        {/* Centro: Indicadores Principais (Habitantes, Créditos, Energia, Água, Esgoto, Lixo, Felicidade) */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
          {/* Habitantes */}
          <button
            type="button"
            onClick={() => togglePop('citizens')}
            data-testid="hud-population"
            title={`Habitantes: ${economy.population.toLocaleString('pt-BR')} / ${economy.populationCap.toLocaleString('pt-BR')}`}
            className={`game-pill flex items-center gap-1.5 rounded-xl px-2 py-1 transition cursor-pointer min-h-[34px] ${
              openPopover === 'citizens' ? 'border-emerald-400/80 ring-1 ring-emerald-400/40' : 'hover:border-sky-400/50'
            }`}
          >
            <IconCitizens className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <div className="leading-none text-left">
              <div className="text-[11px] sm:text-xs font-black text-white tabular-nums">
                {formatCompactNumber(economy.population)}
              </div>
              <div className="hidden xl:block text-[8.5px] font-bold text-slate-400 mt-0.5">
                Habitantes
              </div>
            </div>
          </button>

          {/* Créditos Urbanos */}
          <button
            type="button"
            onClick={toggleEconomyLedgerModal}
            data-testid="hud-money-pill"
            title={
              sandboxMode
                ? 'Modo Livre: Créditos ilimitados. Toque para abrir Patrimônio & Extrato.'
                : `Créditos disponíveis: ${formatUrbanCredits(economy.money)}. Toque para abrir Extrato.`
            }
            className="game-pill flex items-center gap-1.5 rounded-xl px-2 py-1 hover:border-amber-400/60 transition cursor-pointer min-h-[34px]"
          >
            <IconCoinsGold className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <div className="leading-none text-left">
              <div className="text-[11px] sm:text-xs font-black text-amber-300 tabular-nums whitespace-nowrap">
                {sandboxMode ? '∞ Livre' : formatUrbanCredits(economy.money)}
              </div>
              <div className="hidden xl:block text-[8.5px] font-bold text-slate-400 mt-0.5">
                Créditos
              </div>
            </div>
          </button>

          {/* Desktop (lg+): 5 indicadores de infraestrutura e felicidade individuais */}
          <div className="hidden xl:flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => togglePop('infra')}
              title={`Energia: ${infraSim.power.produced}/${infraSim.power.consumed} MW`}
              aria-label={`Energia: ${infraSim.power.produced} de ${infraSim.power.consumed} MW`}
              className={`game-pill flex items-center gap-1 rounded-xl px-2 py-1 transition cursor-pointer min-h-[34px] ${
                !powerOk && hasAnyBuildings ? 'border-rose-400/80 animate-pulse' : 'hover:border-yellow-400/50'
              }`}
            >
              <IconEnergyBolt className="w-4 h-4 shrink-0" />
              <span className={`text-[11px] font-extrabold tabular-nums ${!powerOk && hasAnyBuildings ? 'text-rose-300' : 'text-yellow-200'}`}>
                {infraSim.power.produced}/{infraSim.power.consumed}
              </span>
            </button>

            <button
              type="button"
              onClick={() => togglePop('infra')}
              title={`Água: ${infraSim.water.produced}/${infraSim.water.consumed} m³`}
              aria-label={`Água: ${infraSim.water.produced} de ${infraSim.water.consumed} m³`}
              className={`game-pill flex items-center gap-1 rounded-xl px-2 py-1 transition cursor-pointer min-h-[34px] ${
                !waterOk && hasAnyBuildings ? 'border-rose-400/80 animate-pulse' : 'hover:border-sky-400/50'
              }`}
            >
              <IconWaterDrop className="w-4 h-4 shrink-0" />
              <span className={`text-[11px] font-extrabold tabular-nums ${!waterOk && hasAnyBuildings ? 'text-rose-300' : 'text-sky-200'}`}>
                {infraSim.water.produced}/{infraSim.water.consumed}
              </span>
            </button>

            <button
              type="button"
              onClick={() => togglePop('infra')}
              title={`Esgoto: ${infraSim.sewage.produced}/${infraSim.sewage.consumed} m³`}
              aria-label={`Esgoto: ${infraSim.sewage.produced} de ${infraSim.sewage.consumed} m³`}
              className={`game-pill flex items-center gap-1 rounded-xl px-2 py-1 transition cursor-pointer min-h-[34px] ${
                !sewageOk && hasAnyBuildings ? 'border-rose-400/80 animate-pulse' : 'hover:border-teal-400/50'
              }`}
            >
              <IconSewagePipe className="w-4 h-4 shrink-0" />
              <span className={`text-[11px] font-extrabold tabular-nums ${!sewageOk && hasAnyBuildings ? 'text-rose-300' : 'text-teal-200'}`}>
                {infraSim.sewage.produced}/{infraSim.sewage.consumed}
              </span>
            </button>

            <button
              type="button"
              onClick={() => togglePop('infra')}
              title={`Resíduos: ${infraSim.waste.produced}/${infraSim.waste.consumed} t`}
              aria-label={`Resíduos: ${infraSim.waste.produced} de ${infraSim.waste.consumed} t`}
              className={`hidden 2xl:flex game-pill items-center gap-1 rounded-xl px-2 py-1 transition cursor-pointer min-h-[34px] ${
                !wasteOk && hasAnyBuildings ? 'border-rose-400/80 animate-pulse' : 'hover:border-emerald-400/50'
              }`}
            >
              <IconWasteRecycle className="w-4 h-4 shrink-0" />
              <span className={`text-[11px] font-extrabold tabular-nums ${!wasteOk && hasAnyBuildings ? 'text-rose-300' : 'text-emerald-200'}`}>
                {infraSim.waste.produced}/{infraSim.waste.consumed}
              </span>
            </button>

            <button
              type="button"
              onClick={() => togglePop('happiness')}
              data-testid="hud-satisfaction"
              title={hasResidents ? `Felicidade da população: ${satisfactionPct}%` : 'Felicidade: sem moradores'}
              aria-label={hasResidents ? `Felicidade da população: ${satisfactionPct}%` : 'Felicidade: sem moradores'}
              className={`game-pill flex items-center gap-1 rounded-xl px-2 py-1 transition cursor-pointer min-h-[34px] ${
                openPopover === 'happiness' ? 'border-emerald-400/80' : 'hover:border-emerald-400/50'
              }`}
            >
              <IconHappinessFace level={happinessLevel} className="w-4 h-4 shrink-0" />
              <span
                className={`text-[11px] font-black tabular-nums ${
                  happinessLevel === 'good'
                    ? 'text-emerald-300'
                    : happinessLevel === 'mid'
                    ? 'text-amber-300'
                    : 'text-rose-300'
                }`}
              >
                {hasResidents ? `${satisfactionPct}%` : '—'}
              </span>
            </button>
          </div>

          {/* Mobile / Tablet (< lg): Botão compacto de Status & Infra com alerta pulsante */}
          <button
            type="button"
            onClick={() => togglePop('infra')}
            data-testid="hud-mobile-status"
            title="Status de Energia, Água, Esgoto, Resíduos e Felicidade"
            aria-label={hasResidents ? `Status de infraestrutura e felicidade: ${satisfactionPct}%` : 'Status de infraestrutura e felicidade'}
            className={`xl:hidden relative game-pill flex items-center gap-1 rounded-xl px-2 py-1 min-h-[34px] shrink-0 cursor-pointer transition ${
              infraAlertCount > 0 ? 'border-rose-400/80' : 'hover:border-sky-400/50'
            }`}
          >
            <IconHappinessFace level={happinessLevel} className="w-4 h-4 shrink-0" />
            <span className="text-[11px] font-black text-white tabular-nums">{hasResidents ? `${satisfactionPct}%` : '—'}</span>
            <span
              className={`w-2 h-2 rounded-full ${
                infraAlertCount > 0
                  ? 'bg-rose-400 animate-ping'
                  : happinessLevel === 'good'
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
              }`}
            />
          </button>

          {/* Modo Livre: Botão Vitrine */}
          {sandboxMode && (
            <button
              type="button"
              onClick={generateShowcaseCity}
              data-testid="btn-generate-showcase"
              title="Montar Cidade Vitrine completa com todas as categorias"
              aria-label="Montar Cidade Vitrine"
              className="hidden lg:flex game-btn-gold items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-xl text-[11px] font-black cursor-pointer min-h-[34px] shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden 2xl:inline">Vitrine</span>
            </button>
          )}
        </div>

        {/* Direita: Notificações, Ações Desktop e Menu/Configurações */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Desktop utilidades diretas */}
          <div className="hidden md:flex items-center gap-1">
            <button
              type="button"
              onClick={() => openInfrastructureTools()}
              data-testid="btn-infra-tools"
              title="Ferramentas de infraestrutura"
              className={`game-btn-3d px-2 py-1.5 rounded-xl flex items-center gap-1 text-[11px] font-bold cursor-pointer ${
                showInfraCenter ? 'game-btn-active text-white' : 'text-slate-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-yellow-300" />
              <span className="hidden 2xl:inline">Infra</span>
            </button>

            <button
              type="button"
              onClick={toggleConstructionCenter}
              data-testid="btn-construction-center"
              title="Central de Obras"
              className="game-btn-3d relative px-2 py-1.5 rounded-xl flex items-center gap-1 text-[11px] font-bold text-slate-200 cursor-pointer"
            >
              <Hammer className="w-3.5 h-3.5 text-amber-300" />
              {activeUpgradesCount > 0 && (
                <span className="px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black">
                  {activeUpgradesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleCityPanel}
              data-testid="btn-city-panel"
              title="Painel Minha Cidade"
              className={`game-btn-3d px-2 py-1.5 rounded-xl flex items-center gap-1 text-[11px] font-bold cursor-pointer ${
                showCityPanel ? 'game-btn-active text-white' : 'text-slate-200'
              }`}
            >
              <PanelRight className="w-3.5 h-3.5 text-sky-300" />
              <span className="hidden xl:inline">Cidade</span>
            </button>

            <button
              type="button"
              onClick={() => void saveGame(false)}
              data-testid="btn-save-game"
              title="Salvar cidade"
              className="game-btn-success px-2.5 py-1.5 rounded-xl flex items-center gap-1 text-[11px] font-black cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Salvar</span>
            </button>
          </div>

          {/* Jornal Diário dos Distritos */}
          <button
            type="button"
            onClick={toggleNewspaperModal}
            data-testid="btn-newspaper"
            title="Jornal Diário dos Distritos"
            className="flex game-btn-3d relative w-8 h-8 rounded-xl items-center justify-center text-amber-200 hover:text-amber-100 cursor-pointer"
          >
            <Newspaper className="w-4 h-4" />
            {activeDisastersCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-red-600 border border-red-200 text-white text-[9px] font-black flex items-center justify-center animate-pulse shadow">
                {activeDisastersCount}
              </span>
            )}
          </button>

          {/* Sino de Notificações (Desktop — no celular fica dentro do Menu Rápido) */}
          <button
            type="button"
            onClick={toggleNotificationsCenter}
            data-testid="btn-notifications-center"
            title="Central de Notificações"
            className="hidden md:flex game-btn-3d relative w-8 h-8 rounded-xl items-center justify-center cursor-pointer"
          >
            <IconBellAlert className="w-5 h-5" />
            {notificationHistory.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 border border-rose-200 text-white text-[9px] font-black flex items-center justify-center shadow">
                {Math.min(99, notificationHistory.length)}
              </span>
            )}
          </button>

          {/* Desktop: Tela cheia + Configurações + Menu Principal */}
          <button
            type="button"
            onClick={toggleFullscreen}
            data-testid="btn-fullscreen"
            title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            className="hidden md:flex game-btn-3d w-8 h-8 rounded-xl items-center justify-center text-slate-200 cursor-pointer"
          >
            {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={toggleSettingsModal}
            data-testid="btn-settings"
            title="Configurações e atalhos"
            className="hidden md:flex game-btn-3d w-8 h-8 rounded-xl items-center justify-center cursor-pointer"
          >
            <IconGearSettings className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={toggleMainMenuModal}
            data-testid="btn-main-menu"
            title="Menu Principal"
            className="hidden md:flex game-btn-3d w-8 h-8 rounded-xl items-center justify-center text-amber-300 cursor-pointer"
          >
            <Home className="w-4 h-4" />
          </button>

          {/* Mobile (< md): Botão Engrenagem/Menu Rápido (com indicador de notificações/alertas) */}
          <button
            type="button"
            onClick={() => togglePop('mobile_menu')}
            data-testid="btn-mobile-menu"
            title="Menu Rápido (Salvar, Notificações, Minha Cidade, Configurações, Tela Cheia)"
            className={`relative md:hidden game-btn-3d w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
              openPopover === 'mobile_menu' ? 'game-btn-active' : ''
            }`}
          >
            <IconGearSettings className="w-5 h-5" />
            {(notificationHistory.length > 0 || infraAlertCount > 0) && (
              <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 border border-rose-200 text-white text-[8.5px] font-black flex items-center justify-center">
                {infraAlertCount > 0 ? '!' : Math.min(99, notificationHistory.length)}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ===== POPOVERS COMPACTOS COM DADOS REAIS ===== */}
      {openPopover && (
        <div
          className="pointer-events-auto mt-1.5 flex justify-center sm:justify-end"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {openPopover === 'citizens' && (
            <div className="game-panel hud-pop-in w-72 max-w-[94vw] rounded-2xl p-3 text-xs text-slate-100 space-y-2">
              <div className="flex items-center justify-between border-b border-sky-400/20 pb-1.5">
                <div className="flex items-center gap-1.5 font-extrabold text-emerald-300">
                  <IconCitizens className="w-4 h-4" />
                  <span>População & Empregos</span>
                </div>
                <button type="button" onClick={() => setOpenPopover(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="game-pill rounded-xl p-2">
                  <div className="text-[10px] text-slate-400">Habitantes</div>
                  <div className="text-sm font-black text-white tabular-nums">
                    {economy.population.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="game-pill rounded-xl p-2">
                  <div className="text-[10px] text-slate-400">Capacidade</div>
                  <div className="text-sm font-black text-emerald-300 tabular-nums">
                    {economy.populationCap.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="game-pill rounded-xl p-2">
                  <div className="text-[10px] text-slate-400">Empregos</div>
                  <div className="text-sm font-black text-sky-300 tabular-nums">
                    {economy.jobs.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="game-pill rounded-xl p-2">
                  <div className="text-[10px] text-slate-400">Satisfação</div>
                  <div className="text-sm font-black text-amber-300 tabular-nums">
                    {hasResidents ? `${satisfactionPct}%` : '—'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpenPopover(null);
                  toggleCityPanel();
                }}
                className="w-full game-btn-3d py-1.5 rounded-xl text-[11px] font-bold text-sky-200 cursor-pointer"
              >
                Abrir Painel Minha Cidade
              </button>
            </div>
          )}

          {(openPopover === 'infra' || openPopover === 'happiness') && (
            <div className="game-panel hud-pop-in w-80 max-w-[94vw] rounded-2xl p-3 text-xs text-slate-100 space-y-2.5">
              <div className="flex items-center justify-between border-b border-sky-400/20 pb-1.5">
                <span className="font-extrabold text-amber-300">
                  {openPopover === 'happiness' ? 'Satisfação da População' : 'Status da Infraestrutura'}
                </span>
                <button type="button" onClick={() => setOpenPopover(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {[
                  {
                    icon: <IconEnergyBolt className="w-4 h-4" />,
                    label: 'Energia',
                    val: `${infraSim.power.produced} / ${infraSim.power.consumed} MW`,
                    sub: `${powerFacilities} usina(s)`,
                    ok: powerOk || !hasAnyBuildings,
                  },
                  {
                    icon: <IconWaterDrop className="w-4 h-4" />,
                    label: 'Água',
                    val: `${infraSim.water.produced} / ${infraSim.water.consumed} m³`,
                    sub: `${waterFacilities} estação(ões)`,
                    ok: waterOk || !hasAnyBuildings,
                  },
                  {
                    icon: <IconSewagePipe className="w-4 h-4" />,
                    label: 'Esgoto',
                    val: `${infraSim.sewage.produced} / ${infraSim.sewage.consumed} m³`,
                    sub: `${sanitationFacilities} ETE(s)`,
                    ok: sewageOk || !hasAnyBuildings,
                  },
                  {
                    icon: <IconWasteRecycle className="w-4 h-4" />,
                    label: 'Resíduos',
                    val: `${infraSim.waste.produced} / ${infraSim.waste.consumed} t`,
                    sub: `${recyclingFacilities} central(is)`,
                    ok: wasteOk || !hasAnyBuildings,
                  },
                  {
                    icon: <IconHappinessFace level={happinessLevel} className="w-4 h-4" />,
                    label: 'Felicidade',
                    val: hasResidents ? `${satisfactionPct}%` : 'Sem moradores',
                    sub: populationSimEnabled
                      ? `Saúde ${popSim.satisfactionFactors.health}% • Lazer ${popSim.satisfactionFactors.leisure}%`
                      : 'Índice urbano',
                    ok: satisfactionPct >= 50,
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className={`game-pill rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                      !row.ok ? 'border-rose-400/60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {row.icon}
                      <div className="leading-tight min-w-0">
                        <div className="font-bold text-white">{row.label}</div>
                        <div className="text-[10px] text-slate-400 truncate">{row.sub}</div>
                      </div>
                    </div>
                    <span className={`font-black tabular-nums shrink-0 ${row.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {row.val}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    openInfrastructureTools();
                  }}
                  className="flex-1 game-btn-gold py-1.5 rounded-xl text-[11px] font-black cursor-pointer"
                >
                  Ferramentas de rede
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    toggleCityPanel();
                  }}
                  className="flex-1 game-btn-3d py-1.5 rounded-xl text-[11px] font-bold text-slate-100 cursor-pointer"
                >
                  Minha Cidade
                </button>
              </div>
            </div>
          )}

          {openPopover === 'mobile_menu' && (
            <div className="game-panel-gold hud-pop-in w-72 max-w-[94vw] rounded-2xl p-3 text-xs text-slate-100 space-y-2">
              <div className="flex items-center justify-between border-b border-amber-400/25 pb-1.5">
                <span className="font-black text-amber-300">{cityName}</span>
                <button type="button" onClick={() => setOpenPopover(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void saveGame(false);
                    setOpenPopover(null);
                  }}
                  className="game-btn-success py-2.5 px-2 rounded-xl font-black flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleCityPanel();
                    setOpenPopover(null);
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <PanelRight className="w-4 h-4 text-sky-300" />
                  <span>Minha Cidade</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openInfrastructureTools();
                    setOpenPopover(null);
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <Zap className="w-4 h-4 text-yellow-300" />
                  <span>Infra</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleConstructionCenter();
                    setOpenPopover(null);
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <Hammer className="w-4 h-4 text-amber-300" />
                  <span>Obras</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleFullscreen();
                    setOpenPopover(null);
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  {isFullscreen ? <Minimize className="w-4 h-4 text-sky-300" /> : <Maximize className="w-4 h-4 text-sky-300" />}
                  <span>{isFullscreen ? 'Sair Cheia' : 'Tela Cheia'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleUiHidden();
                    setOpenPopover(null);
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <EyeOff className="w-4 h-4 text-teal-300" />
                  <span>Modo Limpo</span>
                </button>
                {sandboxMode && (
                  <button
                    type="button"
                    onClick={() => {
                      generateShowcaseCity();
                      setOpenPopover(null);
                    }}
                    className="col-span-2 game-btn-gold py-2.5 px-2 rounded-xl font-black flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Montar Cidade Vitrine</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    toggleNotificationsCenter();
                    setOpenPopover(null);
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <IconBellAlert className="w-4 h-4" />
                  <span>
                    Avisos{notificationHistory.length > 0 ? ` (${Math.min(99, notificationHistory.length)})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    window.dispatchEvent(new CustomEvent('dd:camera-overview'));
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4 text-sky-300" />
                  <span>Visão Geral</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    window.dispatchEvent(new CustomEvent('dd:enter-photo-mode'));
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-amber-300" />
                  <span>Modo Foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleSettingsModal();
                    setOpenPopover(null);
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <IconGearSettings className="w-4 h-4" />
                  <span>Ajustes</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    toggleMainMenuModal();
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold text-amber-200 flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>Territórios</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onExit();
                  }}
                  className="game-btn-3d py-2.5 px-2 rounded-xl font-bold text-rose-200 flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Central</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
