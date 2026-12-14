import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  Cloud,
  Gamepad2,
  HardDrive,
  Maximize,
  Plane,
  Settings,
  Sparkles,
  Trophy,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { image } from './catalog';
import { version } from '../../package.json';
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

interface FeatureHighlight {
  id: string;
  title: string;
  summary: string;
  details: string;
  bullets: string[];
  Icon: typeof Building2;
}

const FEATURE_HIGHLIGHTS: FeatureHighlight[] = [
  {
    id: 'build',
    title: 'Construa e expanda',
    summary: 'Transforme um pequeno território em uma metrópole extraordinária.',
    details:
      'Comece com 4 setores liberados na Ilha Central (240×240 terrenos) e expanda sua cidade entre montanhas, praias, rios e avenidas.',
    bullets: [
      'Mais de 100 construções residenciais, comerciais, industriais e monumentais',
      'Ruas inteligentes com energia, água, esgoto e internet integrados',
      'Modo Construção Livre ou desafio completo em Sobrevivência',
    ],
    Icon: Building2,
  },
  {
    id: 'economy',
    title: 'Gerencie sua economia',
    summary: 'Administre empresas, empregos, receitas e despesas.',
    details:
      'Equilibre impostos por setor, orçamento das secretarias municipais, empregos e manutenção urbana no Livro Financeiro.',
    bullets: [
      'Arrecadação real baseada em moradores, comércios e indústrias ativas',
      'Prefeitura com Secretarias de Saúde, Educação, Segurança e Infraestrutura',
      'Relatórios de saldo diário, empréstimos e valorização imobiliária',
    ],
    Icon: BarChart3,
  },
  {
    id: 'population',
    title: 'Cuide da população',
    summary: 'Desenvolva uma cidade feliz, segura e sustentável.',
    details:
      'Acompanhe a satisfação, saúde, educação e segurança dos habitantes enquanto carros, ônibus e pedestres dão vida aos bairros.',
    bullets: [
      'Cobertura real de hospitais, escolas, polícia, bombeiros e parques',
      'Ciclo automático de dia, pôr do sol, noite e clima dinâmico',
      'Camadas inteligentes de visualização para diagnosticar cada bairro',
    ],
    Icon: Users,
  },
  {
    id: 'missions',
    title: 'Cumpra missões',
    summary: 'Complete objetivos e conquiste recompensas.',
    details:
      'Evolua sua cidade de Vilarejo até Megametrópole desbloqueando novos níveis, marcos populacionais e recompensas diárias.',
    bullets: [
      'Missões municipais conectadas ao crescimento real da sua cidade',
      'Conquistas permanentes e bônus de recompensa diária do prefeito',
      'Coleção Dominium com marcos exclusivos e construções modulares',
    ],
    Icon: Trophy,
  },
  {
    id: 'events',
    title: 'Participe de eventos',
    summary: 'Descubra desafios e oportunidades especiais.',
    details:
      'Acompanhe o Distrito News em tempo real, enfrente tempestades, incêndios e emergências e tome decisões estratégicas como prefeito.',
    bullets: [
      'Jornal dinâmico gerado a partir dos acontecimentos reais da cidade',
      'Eventos urbanos e climáticos que testam sua infraestrutura',
      'Multiplayer experimental para construir junto em salas compartilhadas',
    ],
    Icon: CalendarDays,
  },
];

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
  const messages = city
    ? ['Preparando a partida', 'Carregando construções', 'Organizando os territórios', 'Abrindo a cidade']
    : ['Preparando sua experiência', 'Carregando a paisagem', 'Organizando os territórios', 'Preparando a central do jogador'];
  return (
    <div className="dd-loading dd-scene" role="status">
      <div className="dd-loader">
        <img src={image('marca')} alt="Domínio dos Distritos" />
        <div className="dd-loaderline">
          <span>{messages[Math.min(3, Math.floor(progress / 25))]}</span>
          <b>{progress}%</b>
        </div>
        <progress max="100" value={progress} aria-label="Carregamento" />
        <small>Versão {version} · Domínio dos Distritos</small>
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
    const paths = ['marca', 'cidade', 'vale', 'torres', 'prefeitura', 'supremo'];
    Promise.all(
      paths.map(async (key) => {
        const img = new Image();
        img.src = image(key);
        await img.decode();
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
      </div>
    </div>
  ) : (
    <Loading progress={progress} />
  );
}

interface LoginProps {
  enter: () => void;
  motion?: boolean;
  onChangeMotion?: (enabled: boolean) => void;
}

export function Login({ enter, motion = true, onChangeMotion }: LoginProps) {
  const [entering, setEntering] = useState(false);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);
  const [activeFeature, setActiveFeature] = useState<FeatureHighlight | null>(null);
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
        setActiveFeature(null);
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
    const nx = (e.clientX / window.innerWidth - 0.5) * -14;
    const ny = (e.clientY / window.innerHeight - 0.5) * -10;
    bgRef.current.style.setProperty('--px', `${nx.toFixed(1)}px`);
    bgRef.current.style.setProperty('--py', `${ny.toFixed(1)}px`);
  };

  const handlePlayNow = () => {
    if (entering) return;
    playSound('click');
    titleAmbience.stop();
    setEntering(true);
    window.setTimeout(() => {
      enter();
    }, 210);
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
      {/* Cenário cinematográfico em camadas leves */}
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
            <Plane size={15} color="#fff1d6" />
          </div>
        </>
      )}

      {/* Topo: Configurações Rápidas */}
      <header className="dd-welcome-top">
        <button
          type="button"
          className="dd-welcome-gear"
          aria-label="Configurações rápidas"
          title="Configurações rápidas"
          data-testid="btn-welcome-settings"
          onClick={() => {
            playSound('click');
            setShowSettings(true);
          }}
        >
          <Settings size={20} />
        </button>
      </header>

      {/* Conteúdo Central: Logo à esquerda + Painel Bem-vindo à Ilha à direita */}
      <main className="dd-welcome-main">
        <div className="dd-welcome-brand">
          <div className="dd-welcome-logo-wrap">
            <img src={image('marca')} alt="Domínio dos Distritos" />
            {motion && <span className="dd-welcome-logo-sheen" aria-hidden="true" />}
          </div>
          <p className="dd-welcome-tagline">Seu território. Suas regras. Seu império.</p>
        </div>

        <section className="dd-welcome-card" aria-labelledby="dd-welcome-title">
          <div className="dd-welcome-card-icon" aria-hidden="true">
            <UserRound size={22} />
          </div>
          <h1 id="dd-welcome-title">Bem-vindo à Ilha</h1>
          <p className="dd-welcome-desc">
            Construa cidades extraordinárias, transforme pequenos vilarejos em grandes metrópoles e desenvolva seu próprio império.
          </p>
          <div className="dd-welcome-save-note">
            <HardDrive size={13} aria-hidden="true" />
            <span>Salvamento local automático neste dispositivo</span>
          </div>

          <button
            type="button"
            className="dd-welcome-play"
            onClick={handlePlayNow}
            data-testid="btn-play-guest"
          >
            <Gamepad2 size={21} aria-hidden="true" />
            <span>Jogar Agora</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="dd-welcome-account-btn"
            onClick={() => {
              playSound('click');
              setAccountNotice(
                'O acesso por conta online e sincronização em nuvem estão planejados para uma atualização futura. Por enquanto, clique em Jogar Agora — suas cidades são salvas automaticamente neste dispositivo e você pode exportar backups na Central.'
              );
            }}
          >
            <Cloud size={16} aria-hidden="true" />
            <span>Entrar na conta</span>
            <span className="dd-welcome-soon-pill">Em breve</span>
          </button>

          <div className="dd-welcome-account-links">
            <button
              type="button"
              onClick={() => {
                playSound('click');
                setAccountNotice(
                  'Criação de conta online ainda em desenvolvimento. Você já pode jogar livremente sem cadastro clicando em Jogar Agora.'
                );
              }}
            >
              Criar conta
            </button>
            <span aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => {
                playSound('click');
                setAccountNotice(
                  'A recuperação de acesso será ativada junto com o sistema de contas online. Suas cidades locais continuam disponíveis em Minha Cidade.'
                );
              }}
            >
              Recuperar acesso
            </button>
          </div>

          {accountNotice && (
            <div className="dd-welcome-account-notice" role="status">
              <span>{accountNotice}</span>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => setAccountNotice(null)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', padding: 2 }}
              >
                <X size={14} />
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Rodapé: 5 Cartões Compactos de Funcionalidades */}
      <footer className="dd-welcome-features-wrap">
        <div className="dd-welcome-features" role="list" aria-label="Destaques do jogo">
          {FEATURE_HIGHLIGHTS.map((feat) => {
            const Icon = feat.Icon;
            return (
              <button
                key={feat.id}
                type="button"
                role="listitem"
                className="dd-welcome-feat"
                onClick={() => {
                  playSound('click');
                  setActiveFeature(feat);
                }}
              >
                <span className="dd-welcome-feat-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <strong>{feat.title}</strong>
                <span>{feat.summary}</span>
              </button>
            );
          })}
        </div>
      </footer>

      {/* Modal de Detalhes de Funcionalidade */}
      {activeFeature && (
        <div
          className="dd-welcome-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dd-feat-modal-title"
          onClick={() => setActiveFeature(null)}
        >
          <div className="dd-welcome-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dd-welcome-modal-head">
              <h2 id="dd-feat-modal-title">
                <activeFeature.Icon size={18} />
                <span>{activeFeature.title}</span>
              </h2>
              <button
                type="button"
                className="dd-welcome-modal-close"
                aria-label="Fechar"
                onClick={() => setActiveFeature(null)}
              >
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: 13.5, color: '#cbd5e1', marginBottom: 14 }}>
              {activeFeature.details}
            </p>
            <ul style={{ margin: '0 0 18px', paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12.5, color: '#e2e8f0' }}>
              {activeFeature.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            <button type="button" className="dd-welcome-play" onClick={handlePlayNow}>
              <Sparkles size={17} />
              <span>Entrar e Jogar</span>
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      )}

      {/* Modal de Configurações Rápidas */}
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
                className="dd-welcome-modal-close"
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

              <div className="dd-setting" style={{ padding: '4px 0', borderBottom: 0 }}>
                <span>Idioma</span>
                <strong style={{ fontSize: 12.5, color: '#e2e8f0' }}>Português (Brasil)</strong>
              </div>

              {fsNote && (
                <p role="status" style={{ fontSize: 11.5, color: '#fca5a5' }}>
                  {fsNote}
                </p>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                <small style={{ color: '#94a3b8' }}>v{version}</small>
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
