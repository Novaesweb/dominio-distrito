import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  Gamepad2,
  HardDrive,
  HelpCircle,
  LayoutGrid,
  Maximize,
  Plane,
  Play,
  Settings,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { image } from './catalog';
import { APP_VERSION } from '../data/appVersion';
import type { CitySummary } from '../engine/saveSystem';
import {
  getAudioSettings,
  playSound,
  setAudioSettings,
  type AudioSettings,
} from '../engine/soundEngine';
import {
  getGraphicsSettings,
  setGraphicsSettings,
  type GraphicsQuality,
  type GraphicsSettings,
} from '../engine/graphicsSettings';
import { titleAmbience } from './titleAmbience';
import './welcome.css';
import './coast.css';

const ABOUT_HIGHLIGHTS = [
  {
    id: 'build',
    title: 'Construa e expanda',
    summary: 'Erga bairros, avenidas, praias e monumentos na Ilha Central (240×240 lotes).',
    Icon: Building2,
  },
  {
    id: 'economy',
    title: 'Gerencie sua economia',
    summary: 'Equilibre impostos, secretarias municipais, empregos e orçamento público.',
    Icon: BarChart3,
  },
  {
    id: 'population',
    title: 'Cuide da população',
    summary: 'Garanta energia, água, esgoto, saúde, educação e lazer para uma cidade feliz.',
    Icon: Users,
  },
  {
    id: 'missions',
    title: 'Cumpra missões e conquistas',
    summary: 'Evolua sua cidade por eras e resgate recompensas diárias e marcos exclusivos.',
    Icon: Trophy,
  },
  {
    id: 'events',
    title: 'Distrito News e eventos',
    summary: 'Enfrente desafios climáticos e emergências reais noticiadas em tempo real.',
    Icon: CalendarDays,
  },
] as const;

const SKYLINE_LIGHTS = [
  { left: '16%', top: '44%', delay: '0s' },
  { left: '24%', top: '38%', delay: '1.1s' },
  { left: '34%', top: '52%', delay: '2.3s' },
  { left: '49%', top: '34%', delay: '0.7s' },
  { left: '57%', top: '46%', delay: '1.8s' },
  { left: '66%', top: '28%', delay: '0.4s' },
  { left: '78%', top: '42%', delay: '2.9s' },
  { left: '84%', top: '54%', delay: '1.5s' },
];

export function Loading({ progress, city = false }: { progress: number; city?: boolean }) {
  const message = city
    ? progress < 35 ? 'Abrindo o simulador' : progress < 65 ? 'Preparando a cidade' : progress < 95 ? 'Carregando a paisagem' : 'Montando o mapa'
    : progress < 100 ? 'Carregando a ilha' : 'Abrindo seus arquivos';
  const [tip,setTip] = useState(0);
  useEffect(() => {
    if (!city) return;
    const timer = setInterval(() => setTip(i => (i+1)%4), 5500);
    return () => clearInterval(timer);
  }, [city]);
  return (
    <div className="dd-loading dd-scene dd-coast-loading" role="status">
      <div className="dd-loader">
        <img src={image('marca')} alt="Domínio dos Distritos" />
        <div className="dd-loaderline">
          <span>{message}</span>
          <b>{progress}%</b>
        </div>
        <progress max="100" value={progress} aria-label="Carregamento" />
        {city ? <p className="dd-loading-tip">{[
          'Ligue a casa à rua e às redes. Os moradores chegam aos poucos.',
          'Selecione uma casa para descobrir qual serviço está faltando.',
          'Arraste para construir vários trechos de rua de uma vez.',
          'Use a busca do catálogo para encontrar casas e serviços.'
        ][tip]}</p> : <small>Domínio dos Distritos · v{APP_VERSION}</small>}
      </div>
    </div>
  );
}

export function Boot({ done }: { done: () => void }) {
  const [progress, set] = useState(0);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    let count = 0;
    let frame = 0;
    const paths = ['marca', 'cidade'];
    Promise.all(
      paths.map(async (key) => {
        const img = new Image();
        img.src = image(key);
        try { await img.decode(); } catch { if (key === 'marca') throw new Error('marca'); }
        if (live) set(Math.round((++count / paths.length) * 100));
      })
    )
      .then(() => {
        if (live) frame = requestAnimationFrame(() => { frame = requestAnimationFrame(done); });
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, [attempt, done]);

  return failed ? (
    <div className="dd-loading">
      <div>
        <p>Não foi possível carregar os arquivos da central.</p>
        <button
          onClick={() => {
            fail(false);
            set(0);
            retry((a) => a + 1);
          }}
        >
          Tentar novamente
        </button>
        <button className="dd-btn" onClick={done}>Continuar sem a imagem</button>
      </div>
    </div>
  ) : (
    <Loading progress={progress} />
  );
}

interface LoginProps {
  createCity: () => void;
  enter: () => void;
  lastCity?: CitySummary;
  resumeCity?: (id: string) => void;
  motion?: boolean;
  onChangeMotion?: (enabled: boolean) => void;
}

export function Login({ createCity, enter, lastCity, resumeCity, motion = true, onChangeMotion }: LoginProps) {
  const [entering, setEntering] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [audio, setAudio] = useState<AudioSettings>(() => getAudioSettings());
  const [gfx, setGfx] = useState<GraphicsSettings>(() => getGraphicsSettings());
  const [fsNote, setFsNote] = useState('');
  const bgRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      titleAmbience.stop();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSettings(false);
        setShowAbout(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleFirstInteraction = () => {
    titleAmbience.startIfAllowed();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!motion || !bgRef.current || e.pointerType === 'touch') return;
    const nx = (e.clientX / window.innerWidth - 0.5) * -12;
    const ny = (e.clientY / window.innerHeight - 0.5) * -8;
    bgRef.current.style.setProperty('--px', `${nx.toFixed(1)}px`);
    bgRef.current.style.setProperty('--py', `${ny.toFixed(1)}px`);
  };

  const runWithTransition = (action: () => void) => {
    if (entering) return;
    playSound('click');
    titleAmbience.stop();
    setEntering(true);
    window.setTimeout(action, motion ? 180 : 0);
  };

  const handleEnterCentral = () => runWithTransition(enter);
  const handleContinueCity = () => {
    if (lastCity && resumeCity) {
      runWithTransition(() => resumeCity(lastCity.id));
    } else {
      handleEnterCentral();
    }
  };

  const updateAudio = (patch: Partial<AudioSettings>) => {
    const next = setAudioSettings(patch);
    setAudio(next);
    titleAmbience.startIfAllowed();
    titleAmbience.syncWithSettings();
  };

  const updateGfx = (patch: Partial<GraphicsSettings>) => {
    const next = setGraphicsSettings(patch);
    setGfx(next);
    playSound('click');
  };

  const qualities: Array<[GraphicsQuality, string]> = [
    ['low', 'Desempenho'],
    ['medium', 'Equilibrado'],
    ['high', 'Qualidade'],
    ['ultra', 'Ultra'],
  ];

  return (
    <div
      className={`dd-welcome${entering ? ' entering' : ''}`}
      onPointerDown={handleFirstInteraction}
      onPointerMove={handlePointerMove}
    >
      {/* Cenário cinematográfico em tela cheia */}
      <div ref={bgRef} className="dd-welcome-bg" aria-hidden="true" />
      <div className="dd-welcome-vignette" aria-hidden="true" />
      {motion && (
        <>
          <div className="dd-welcome-clouds" aria-hidden="true" />
          <div className="dd-welcome-water" aria-hidden="true" />
          <div className="dd-welcome-lights" aria-hidden="true">
            {SKYLINE_LIGHTS.map((pt, idx) => (
              <span
                key={idx}
                className="dd-welcome-light"
                style={{ left: pt.left, top: pt.top, animationDelay: pt.delay }}
              />
            ))}
          </div>
          <div className="dd-welcome-plane" aria-hidden="true">
            <span className="dd-welcome-contrail" />
            <Plane size={14} color="#fff1d6" />
          </div>
        </>
      )}

      {/* Topo limpo: Sobre o Jogo (?) + Configurações */}
      <header inert={showAbout || showSettings} className="dd-welcome-top">
        <button
          type="button"
          className="dd-welcome-icon-btn"
          aria-label="Sobre o jogo"
          title="Sobre o jogo"
          onClick={() => {
            playSound('click');
            setShowAbout(true);
          }}
        >
          <HelpCircle size={18} />
          <span>Sobre</span>
        </button>
        <button
          type="button"
          className="dd-welcome-icon-btn"
          aria-label="Configurações rápidas"
          title="Configurações rápidas"
          data-testid="btn-welcome-settings"
          onClick={() => {
            playSound('click');
            setShowSettings(true);
          }}
        >
          <Settings size={18} />
          <span>Configurações</span>
        </button>
      </header>

      {/* Centro espaçoso: Logo à esquerda + Painel compacto à direita */}
      <main inert={showAbout || showSettings} className="dd-welcome-main">
        <div className="dd-welcome-brand">
          <div className="dd-welcome-logo-wrap">
            <img src={image('marca')} alt="Domínio dos Distritos" />
            {motion && <span className="dd-welcome-logo-sheen" aria-hidden="true" />}
          </div>

        </div>

        <section className="dd-welcome-card" aria-labelledby="dd-welcome-title">
          <div className="dd-postcard">
            <img src={lastCity?.thumbnail || image('ilha-central')} alt="" onError={e => {e.currentTarget.hidden = true;}}/>
            <span><Building2 size={14}/> {lastCity ? 'Última cidade' : 'Estado Litorâneo'}</span>
          </div>
          <h1 id="dd-welcome-title">{lastCity?.name || 'Sua primeira cidade'}</h1>
          {lastCity ? <>
            <div className="dd-save-stats"><span><Users size={15}/>{(lastCity.population ?? 0).toLocaleString('pt-BR')} hab.</span>
              <span>Nível {lastCity.level}</span><span>{(lastCity.cityMode ? lastCity.cityMode === 'free' : lastCity.free) ? 'Livre' : 'Sobrevivência'}</span></div>
            <p className="dd-welcome-desc">Salva em {new Date(lastCity.saved).toLocaleString('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</p>
          </> : <p className="dd-welcome-desc">Comece com uma vila pronta ou desenhe o primeiro bairro do zero.</p>}
          <button type="button" disabled={entering} className="dd-welcome-play"
            onClick={lastCity ? handleContinueCity : () => runWithTransition(createCity)}
            data-testid={lastCity ? 'btn-continue-last-city' : 'btn-play-guest'}>
            <Play size={18} fill="currentColor"/>{lastCity ? 'Continuar cidade' : 'Criar cidade'}<ArrowRight size={18}/>
          </button>
          <div className="dd-entry-actions">
            {lastCity && <button type="button" className="dd-welcome-secondary-btn" disabled={entering} onClick={() => runWithTransition(createCity)}><Building2 size={16}/>Nova cidade</button>}
            <button type="button" className="dd-welcome-secondary-btn" disabled={entering} onClick={handleEnterCentral}>
              <LayoutGrid size={16}/>Central do jogador
            </button>
          </div>
        </section>
      </main>

      {/* Rodapé minimalista — sem estufar a paisagem */}
      <footer className="dd-welcome-footer">
        <span className="dd-welcome-footer-pill">
          <HardDrive size={12} aria-hidden="true" />
          Salvamento local automático
        </span>
        <span className="dd-welcome-footer-pill">v{APP_VERSION}</span>
      </footer>

      {/* Modal: Sobre o Jogo (sob demanda) */}
      {showAbout && (
        <div
          className="dd-welcome-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dd-about-title"
          onClick={() => setShowAbout(false)}
        >
          <div className="dd-welcome-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dd-welcome-modal-head">
              <h2 id="dd-about-title">
                <HelpCircle size={18} />
                <span>Sobre o Domínio dos Distritos</span>
              </h2>
              <button
                type="button"
                autoFocus className="dd-welcome-modal-close"
                aria-label="Fechar"
                onClick={() => setShowAbout(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="dd-about-list">
              {ABOUT_HIGHLIGHTS.map(({ id, title, summary, Icon }) => (
                <div key={id} className="dd-about-item">
                  <span className="dd-about-icon" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <div>
                    <strong>{title}</strong>
                    <p>{summary}</p>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" className="dd-welcome-play" onClick={handleEnterCentral}>
              <Gamepad2 size={18} />
              <span>Entrar na Central</span>
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      )}

      {/* Modal: Configurações Rápidas */}
      {showSettings && (
        <div
          className="dd-welcome-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dd-quick-settings-title"
          onClick={() => setShowSettings(false)}
        >
          <div className="dd-welcome-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dd-welcome-modal-head">
              <h2 id="dd-quick-settings-title">
                <Settings size={18} />
                <span>Configurações Rápidas</span>
              </h2>
              <button
                type="button"
                autoFocus className="dd-welcome-modal-close"
                aria-label="Fechar configurações"
                onClick={() => setShowSettings(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: 12 }}>
              <label className="dd-setting" style={{ padding: '6px 0' }}>
                <span>Áudio ({audio.muted ? 'Silenciado' : 'Ativado'})</span>
                <input
                  type="checkbox"
                  checked={!audio.muted}
                  onChange={(e) =>
                    updateAudio(
                      e.target.checked && audio.masterVolume === 0
                        ? { muted: false, masterVolume: 0.7, musicVolume: 0.4, ambientVolume: 0.65, sfxVolume: 0.75 }
                        : { muted: !e.target.checked }
                    )
                  }
                />
              </label>

              {(
                [
                  ['masterVolume', 'Volume geral'],
                  ['musicVolume', 'Música'],
                  ['sfxVolume', 'Efeitos sonoros'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="dd-setting" style={{ padding: '4px 0' }}>
                  <span>{label}</span>
                  <div className="dd-range">
                    {audio.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audio[key] * 100)}
                      onChange={(e) => updateAudio({ [key]: Number(e.target.value) / 100 })}
                      aria-label={label}
                    />
                    <span>{Math.round(audio[key] * 100)}%</span>
                  </div>
                </div>
              ))}

              <div className="dd-setting" style={{ padding: '8px 0', flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                <span>Qualidade gráfica</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
                  {qualities.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`dd-btn ${gfx.quality === id ? 'gold' : ''}`}
                      style={{ minHeight: 34, padding: '6px 4px', fontSize: 11.5 }}
                      onClick={() => updateGfx({ quality: id })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {onChangeMotion && (
                <label className="dd-setting" style={{ padding: '6px 0' }}>
                  <span>Animações da tela inicial</span>
                  <input
                    type="checkbox"
                    checked={motion}
                    onChange={(e) => {
                      onChangeMotion(e.target.checked);
                      playSound('click');
                    }}
                  />
                </label>
              )}

              <div className="dd-setting" style={{ padding: '6px 0' }}>
                <span>Tela cheia</span>
                <button
                  type="button"
                  className="dd-btn"
                  style={{ minHeight: 34, padding: '6px 12px', fontSize: 12 }}
                  onClick={async () => {
                    try {
                      if (document.fullscreenElement) await document.exitFullscreen();
                      else await document.documentElement.requestFullscreen();
                      setFsNote('');
                    } catch {
                      setFsNote('Tela cheia indisponível neste navegador.');
                    }
                  }}
                >
                  <Maximize size={14} /> Alternar
                </button>
              </div>

              {fsNote && (
                <p role="status" style={{ fontSize: 11.5, color: '#fca5a5' }}>
                  {fsNote}
                </p>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                <small style={{ color: '#94a3b8' }}>v{APP_VERSION}</small>
                <button
                  type="button"
                  className="dd-btn gold"
                  style={{ minHeight: 36, padding: '6px 18px' }}
                  onClick={() => setShowSettings(false)}
                >
                  Concluir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Card({
  title,
  description,
  art,
  status,
  action,
  onClick,
}: {
  title: string;
  description: string;
  art: string;
  status?: string;
  action?: string;
  onClick?: () => void;
}) {
  return (
    <article className="dd-card">
      <img src={image(art)} loading="lazy" alt="" />
      <div>
        {status && <span className={'dd-status ' + (onClick ? 'available' : '')}>{status}</span>}
        <h3>{title}</h3>
        <p>{description}</p>
        {onClick && (
          <button onClick={onClick} className="dd-card-action">
            {action} <ArrowRight size={16} />
          </button>
        )}
      </div>
    </article>
  );
}

export function Back({ onClick }: { onClick: () => void }) {
  return (
    <button className="dd-back" onClick={onClick}>
      <ArrowLeft size={15} /> Voltar
    </button>
  );
}
