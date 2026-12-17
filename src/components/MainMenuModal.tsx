import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  EyeOff,
  FolderOpen,
  Grid3X3,
  Keyboard,
  Map as MapIcon,
  Maximize,
  Moon,
  Play,
  Save,
  Settings,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import {
  getAudioSettings,
  playSound,
  setAudioSettings,
  type AudioSettings,
} from '../engine/soundEngine';
import {
  getGraphicsSettings,
  getPresetPatch,
  setGraphicsSettings,
  type GraphicsQuality,
  type GraphicsSettings,
  type TextureQuality,
} from '../engine/graphicsSettings';
import { AppUpdatesPanel } from './AppUpdatesPanel';
import { useGameStore } from '../store/useGameStore';

export const MainMenuModal: React.FC<{ onExit: () => void }> = ({ onExit }) => {
  const cityMode = useGameStore((s) => s.cityMode);
  const showMainMenu = useGameStore((s) => s.showMainMenuModal);
  const showSettings = useGameStore((s) => s.showSettingsModal);
  const cityName = useGameStore((s) => s.cityName);
  const isNightMode = useGameStore((s) => s.isNightMode);
  const showDistrictsOverlay = useGameStore((s) => s.showDistrictsOverlay);
  const showOccupancyOverlay = useGameStore((s) => s.showOccupancyOverlay);
  const urbanNeedsEnabled = useGameStore((s) => s.urbanNeedsEnabled);
  const populationSimEnabled = useGameStore((s) => s.populationSimEnabled);
  const showBuildingAlerts = useGameStore((s) => s.showBuildingAlerts);
  const economicTestMode = useGameStore((s) => s.economicTestMode);
  const mpStatus = useGameStore((s) => s.multiplayerStatus);
  const roomCode = useGameStore((s) => s.roomCode);
  const peerCount = useGameStore((s) => Object.keys(s.remotePeers).length);

  const toggleMainMenu = useGameStore((s) => s.toggleMainMenuModal);
  const toggleMultiplayerModal = useGameStore((s) => s.toggleMultiplayerModal);
  const toggleSettings = useGameStore((s) => s.toggleSettingsModal);
  const toggleRulesModal = useGameStore((s) => s.toggleRulesModal);
  const toggleNightMode = useGameStore((s) => s.toggleNightMode);
  const toggleDistrictsOverlay = useGameStore((s) => s.toggleDistrictsOverlay);
  const toggleOccupancyOverlay = useGameStore((s) => s.toggleOccupancyOverlay);
  const setUrbanNeedsEnabled = useGameStore((s) => s.setUrbanNeedsEnabled);
  const setPopulationSimEnabled = useGameStore((s) => s.setPopulationSimEnabled);
  const toggleBuildingAlerts = useGameStore((s) => s.toggleBuildingAlerts);
  const setEconomicTestMode = useGameStore((s) => s.setEconomicTestMode);
  const toggleEconomyLedgerModal = useGameStore((s) => s.toggleEconomyLedgerModal);
  const toggleUiHidden = useGameStore((s) => s.toggleUiHidden);
  const saveGame = useGameStore((s) => s.saveGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const exportCityJson = useGameStore((s) => s.exportCityJson);
  const importCityJson = useGameStore((s) => s.importCityJson);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [audio, setAudio] = useState(() => getAudioSettings());
  const [gfx, setGfx] = useState<GraphicsSettings>(() => getGraphicsSettings());

  const updateGfx = (patch: Partial<GraphicsSettings>) => {
    const next = setGraphicsSettings(patch);
    setGfx(next);
    playSound('click');
  };
  const applyQuality = (q: GraphicsQuality) => {
    updateGfx(getPresetPatch(q));
  };

  const handleShareCity = async () => {
    const raw = exportCityJson();
    const filename = `${cityName.toLowerCase().replace(/\s+/g, '-')}-dominio-dos-distritos.json`;
    try {
      const file = new File([raw], filename, { type: 'application/json' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `Backup da cidade ${cityName}`,
          text: `Backup da minha cidade em Domínio dos Distritos.`,
          files: [file],
        });
        return;
      }
    } catch {
      // Usuário cancelou ou fallback para download
    }
    handleExport();
  };

  const updateAudio = (patch: Partial<AudioSettings>) => {
    const next = setAudioSettings(patch);
    setAudio(next);
    if (!next.muted) playSound('click');
  };

  if (!showMainMenu && !showSettings) return null;

  const isSettingsView = showSettings && !showMainMenu;
  const closeModal = () => {
    if (showMainMenu) toggleMainMenu();
    if (showSettings) toggleSettings();
  };

  const handleExport = () => {
    const raw = exportCityJson();
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cityName.toLowerCase().replace(/\s+/g, '-')}-dominio-dos-distritos.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const ok = importCityJson(reader.result);
        if (ok) closeModal();
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      data-testid={isSettingsView ? 'settings-modal' : 'main-menu-modal'}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={closeModal}
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl bg-[#081326] border border-sky-400/30 shadow-2xl text-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho Oficial */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-sky-400/20 bg-[#0c1c38]">
          <div className="flex items-center gap-3">
            <img
              src="/central/marca.webp"
              alt="Domínio dos Distritos"
              className="h-11 w-auto object-contain drop-shadow"
            />
            <div>
              <h2 className="text-base font-extrabold text-white tracking-tight">
                {isSettingsView ? 'Configurações & Controles' : 'Menu Principal — Domínio dos Distritos'}
              </h2>
              <p className="text-xs text-sky-300/80">
                {isSettingsView
                  ? 'Visualização, tela cheia, modo cinematográfico e atalhos'
                  : 'Continuar cidade, salvar/importar ou escolher novo território'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-sky-500/15 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
          {isSettingsView ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <Maximize className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">Tela Cheia</div>
                    <div className="text-[10px] text-slate-400">Expandir jogo para a tela inteira</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeModal();
                    toggleUiHidden();
                  }}
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <EyeOff className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">Modo Cinematográfico</div>
                    <div className="text-[10px] text-slate-400">Ocultar todos os painéis (Tecla H)</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleNightMode(false)}
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  {isNightMode ? (
                    <Moon className="w-4 h-4 text-indigo-300 shrink-0" />
                  ) : (
                    <Sun className="w-4 h-4 text-amber-300 shrink-0" />
                  )}
                  <div>
                    <div className="text-xs font-bold text-white">
                      Iluminação: {isNightMode ? 'Noite' : 'Dia'}
                    </div>
                    <div className="text-[10px] text-slate-400">Alternar ciclo visual (Tecla N)</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={toggleDistrictsOverlay}
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <MapIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Distritos no Mapa: {showDistrictsOverlay ? 'Visíveis' : 'Ocultos'}
                    </div>
                    <div className="text-[10px] text-slate-400">Mostrar fronteiras dos distritos (D)</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => updateAudio({ muted: !audio.muted })}
                  data-testid="btn-audio-mute-all"
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  {!audio.muted ? (
                    <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <div>
                    <div className="text-xs font-bold text-white">
                      Silenciar Todos os Sons: {audio.muted ? 'Silenciado' : 'Ativo'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Volume geral atual: {Math.round(audio.masterVolume * 100)}%
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={cityMode === 'survival'} title={cityMode === 'survival' ? 'Regra definida ao criar a partida' : undefined}
                  onClick={() => setUrbanNeedsEnabled(!urbanNeedsEnabled)}
                  data-testid="settings-toggle-urban-needs"
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <Settings className={`w-4 h-4 shrink-0 ${urbanNeedsEnabled ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Ativar Necessidades Urbanas: {urbanNeedsEnabled ? 'Ativo' : 'Desativado'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {urbanNeedsEnabled
                        ? 'Energia, água, esgoto, capacidade e evolução exigidos'
                        : 'Modo Livre: construções e evoluções sem exigências'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={toggleBuildingAlerts}
                  data-testid="settings-toggle-building-alerts"
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <EyeOff className={`w-4 h-4 shrink-0 ${showBuildingAlerts ? 'text-amber-400' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Avisos sobre Construções: {showBuildingAlerts ? 'Visíveis' : 'Ocultos'}
                    </div>
                    <div className="text-[10px] text-slate-400">Exibir ícone do problema mais urgente sobre o prédio</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={toggleOccupancyOverlay}
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <Grid3X3 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Terrenos Ocupados: {showOccupancyOverlay ? 'Ativo' : 'Desativado'}
                    </div>
                    <div className="text-[10px] text-slate-400">Destacar lotes ocupados e livres</div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={Boolean(cityMode)} title={cityMode ? 'Regra definida ao criar a partida' : undefined}
                  onClick={() => setEconomicTestMode(!economicTestMode)}
                  data-testid="settings-toggle-economic-test"
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-amber-400/35 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <Settings className={`w-4 h-4 shrink-0 ${economicTestMode ? 'text-amber-400' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Teste Interno — Economia (Parte 01): {economicTestMode ? 'Ativo' : 'Modo Livre'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {economicTestMode
                        ? 'Saldo $ 150.000, preços, níveis 1–50, XP e patrimônio ativos'
                        : 'Ativar para testar compras, desbloqueios e histórico sem apagar saves'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={cityMode === 'survival'} title={cityMode === 'survival' ? 'Regra definida ao criar a partida' : undefined}
                  onClick={() => setPopulationSimEnabled(!populationSimEnabled)}
                  data-testid="settings-toggle-population-sim"
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-emerald-400/35 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <Settings className={`w-4 h-4 shrink-0 ${populationSimEnabled ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Simulação de População e Empregos (Parte 02): {populationSimEnabled ? 'Ativo' : 'Desativado'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {populationSimEnabled
                        ? 'Ocupação gradual, 60/25/15, contratação automática, eficiência e satisfação ativos'
                        : 'Modo Livre: sem exigência de funcionários ou ocupação progressiva'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeModal();
                    toggleEconomyLedgerModal();
                  }}
                  data-testid="settings-open-economy-ledger"
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">Patrimônio & Extrato Financeiro</div>
                    <div className="text-[10px] text-slate-400">Consultar moedas, bens, histórico e níveis 1–50</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeModal();
                    toggleRulesModal();
                  }}
                  className="p-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/20 flex items-center gap-2.5 text-left transition cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-sky-300 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">Regras Urbanas</div>
                    <div className="text-[10px] text-slate-400">Consultar guia completo da cidade</div>
                  </div>
                </button>
              </div>

              {/* Mixer Independente de Áudio & Sons Ambientais */}
              <div
                data-testid="audio-mixer-box"
                className="rounded-xl bg-[#0c1c38]/90 border border-sky-400/25 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    {audio.muted ? (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-emerald-400" />
                    )}
                    Controles de Áudio & Sons Ambientais
                  </div>
                  <button
                    type="button"
                    onClick={() => updateAudio({ muted: !audio.muted })}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                      audio.muted
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                        : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    }`}
                  >
                    {audio.muted ? 'Reativar áudio' : 'Silenciar todos os sons'}
                  </button>
                </div>

                {(
                  [
                    ['masterVolume', 'Volume geral', audio.masterVolume],
                    ['musicVolume', 'Música', audio.musicVolume],
                    ['ambientVolume', 'Sons ambientais (natureza e cidade)', audio.ambientVolume],
                    ['sfxVolume', 'Efeitos sonoros', audio.sfxVolume],
                  ] as const
                ).map(([field, label, val]) => (
                  <label key={field} className="flex items-center justify-between gap-3 text-[11px]">
                    <span className="text-slate-300 font-medium w-52 shrink-0">{label}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={audio.muted}
                      value={Math.round(val * 100)}
                      onChange={(e) =>
                        updateAudio({ [field]: Number(e.target.value) / 100 } as Partial<AudioSettings>)
                      }
                      data-testid={`slider-${field}`}
                      className="flex-1 accent-sky-400 cursor-pointer disabled:opacity-40"
                    />
                    <span className="w-9 text-right font-mono font-bold text-sky-200 tabular-nums">
                      {Math.round(val * 100)}%
                    </span>
                  </label>
                ))}
              </div>

              <div className="rounded-xl bg-[#0c1c38]/80 border border-sky-400/20 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white mb-2">
                  <Keyboard className="w-3.5 h-3.5 text-sky-400" />
                  Atalhos de Teclado
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-300">
                  {[
                    ['ESC', 'Selecionar / Cancelar'],
                    ['H', 'Ocultar interface'],
                    ['R', 'Girar construção'],
                    ['M', 'Mover'],
                    ['B', 'Demolir'],
                    ['N', 'Dia / Noite'],
                    ['D', 'Distritos'],
                    ['Espaço', 'Pausar / Retomar'],
                    ['Setas', 'Mover câmera'],
                    ['+ / - / 0', 'Zoom / Padrão'],
                    ['Ctrl+Z', 'Desfazer'],
                  ].map(([k, desc]) => (
                    <span
                      key={k}
                      className="px-2 py-1 rounded bg-[#071021] border border-sky-400/20"
                    >
                      <b className="text-sky-300">{k}</b> {desc}
                    </span>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Ações rápidas da cidade atual */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="py-2.5 px-3 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Continuar
                </button>
                <button
                  type="button"
                  onClick={() => void saveGame(false)}
                  className="py-2.5 px-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-400" />
                  Salvar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void loadGame(false);
                    closeModal();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                  Carregar
                </button>
                <button
                  type="button"
                  onClick={handleExport}
                  className="py-2.5 px-3 rounded-xl bg-[#0c1c38] hover:bg-[#13294d] border border-sky-400/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  Exportar JSON
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0c1c38]/70 border border-sky-400/15">
                <span className="text-[11px] text-slate-300">
                  Importar cidade salva em arquivo <code>.json</code>
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  Importar
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={handleImportFile}
                />
              </div>

              <button
                type="button"
                data-testid="btn-multiplayer"
                onClick={() => {
                  closeModal();
                  toggleMultiplayerModal();
                }}
                className={`w-full rounded-xl border p-3 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                  mpStatus === 'connected' && roomCode
                    ? 'bg-emerald-950/50 border-emerald-400/50 text-emerald-200'
                    : 'bg-[#0c1c38] hover:bg-[#13294d] border-sky-400/25 text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-bold">
                  <Wifi className={`w-4 h-4 ${mpStatus === 'connected' ? 'text-emerald-400' : 'text-sky-400'}`} />
                  <span>Multiplayer Online — Salas Cooperativas</span>
                </span>
                <span className="text-[10px] font-bold text-sky-300">
                  {mpStatus === 'connected' && roomCode
                    ? `Sala ${roomCode} (${peerCount + 1})`
                    : 'Abrir salas'}
                </span>
              </button>

              <button type="button" onClick={onExit} className="w-full rounded-xl border border-sky-400/40 p-3 text-sky-100 cursor-pointer">Salvar e voltar à Central</button>

            </>
          )}
          {/* Gráficos Mobile HD, Perfis & Controles Individuais */}
          <div className="rounded-xl border border-sky-400/25 bg-slate-900/80 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-100">Gráficos Mobile HD & Desempenho</span>
              <span className="text-[10px] font-mono text-sky-300">
                {gfx.maxFps} FPS • {gfx.quality.toUpperCase()} • {Math.round(gfx.resolutionScale * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ['low', 'Baixo'],
                  ['medium', 'Médio'],
                  ['high', 'Alto'],
                  ['ultra', 'Ultra'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyQuality(id)}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                    gfx.quality === id
                      ? 'bg-amber-400/25 border-amber-400 text-amber-100'
                      : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-200 pt-1">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400">Resolução ({Math.round(gfx.resolutionScale * 100)}%)</span>
                <input
                  type="range"
                  min={75}
                  max={125}
                  step={5}
                  value={Math.round(gfx.resolutionScale * 100)}
                  onChange={(e) => updateGfx({ resolutionScale: Number(e.target.value) / 100 })}
                  className="accent-amber-400 cursor-pointer"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400">Texturas & FPS</span>
                <div className="flex gap-1">
                  <select
                    value={gfx.textureQuality}
                    onChange={(e) => updateGfx({ textureQuality: e.target.value as TextureQuality })}
                    className="flex-1 rounded-md bg-slate-800 border border-slate-600 px-1.5 py-1 text-[10px] text-slate-100"
                  >
                    <option value="standard">Tex Padrão</option>
                    <option value="high">Tex Alta</option>
                    <option value="ultra">Tex Ultra</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => updateGfx({ maxFps: gfx.maxFps === 60 ? 30 : 60 })}
                    className="px-2 py-1 rounded-md bg-slate-800 border border-slate-600 text-[10px] font-bold text-sky-200 cursor-pointer"
                  >
                    {gfx.maxFps}fps
                  </button>
                </div>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10.5px] text-slate-200">
              {(
                [
                  ['adaptiveQuality', 'Adaptativo'],
                  ['antialias', 'Suavização'],
                  ['lightingEffects', 'Iluminação'],
                  ['visualEffects', 'Efeitos'],
                  ['buildingShadows', 'Sombras'],
                  ['vegetationDetails', 'Vegetação'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-slate-800/70 border border-slate-700/70 cursor-pointer">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={gfx[key]}
                    onChange={(e) => updateGfx({ [key]: e.target.checked })}
                    className="accent-amber-400"
                  />
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleShareCity()}
              className="w-full py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-100 text-xs font-bold cursor-pointer transition"
            >
              📤 Compartilhar Backup da Cidade (WhatsApp / Drive)
            </button>
          </div>
          <AppUpdatesPanel compact />
        </div>

        {/* Rodapé rápido para alternar entre Menu Principal e Configurações */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-sky-400/15 bg-[#060f1f] text-[11px]">
          <button
            type="button"
            onClick={() => {
              if (isSettingsView) {
                toggleSettings();
                toggleMainMenu();
              } else {
                toggleMainMenu();
                toggleSettings();
              }
            }}
            className="flex items-center gap-1.5 text-sky-300 hover:text-sky-200 font-semibold cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            {isSettingsView ? 'Ir para Menu Principal / Mapas' : 'Abrir Configurações & Atalhos'}
          </button>
          <span className="text-slate-500">Domínio dos Distritos • Modo Livre</span>
        </div>
      </div>
    </div>
  );
};
