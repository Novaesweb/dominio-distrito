import { useEffect, useState } from 'react';
import { ArrowRight, ArrowLeft, Eye, EyeOff, Gamepad2, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { image } from './catalog';
import { version } from '../../package.json';

export function Loading({ progress, city = false }: { progress: number; city?: boolean }) {
  const messages = city ? ['Preparando a partida','Carregando construções','Organizando os territórios','Abrindo a cidade'] :
    ['Preparando sua experiência','Carregando a paisagem','Organizando os territórios','Preparando a central do jogador'];
  return <div className="dd-loading dd-scene" role="status"><div className="dd-loader">
    <img src={image('marca')} alt="Domínio dos Distritos" />
    <div className="dd-loaderline"><span>{messages[Math.min(3, Math.floor(progress / 25))]}</span><b>{progress}%</b></div>
    <progress max="100" value={progress} aria-label="Carregamento" />
    <small>Versão {version} · Jogo em desenvolvimento</small>
  </div></div>;
}
export function Boot({ done }: { done: () => void }) {
  const [progress,set] = useState(0), [failed,fail] = useState(false), [attempt,retry] = useState(0);
  useEffect(() => {
    let live = true, count = 0, frame = 0;
    const paths = ['marca','cidade','vale','torres','prefeitura','supremo'];
    Promise.all(paths.map(async key => {
      const img = new Image(); img.src = image(key); await img.decode();
      if (live) set(Math.round(++count / paths.length * 100));
    })).then(() => { if (live) frame = requestAnimationFrame(() => { frame = requestAnimationFrame(done); }); })
      .catch(() => { if (live) fail(true); });
    return () => {live = false; cancelAnimationFrame(frame);};
  }, [attempt,done]);
  return failed ? <div className="dd-loading"><div><p>Não foi possível carregar os arquivos da central.</p><button onClick={() => {fail(false);set(0);retry(a=>a+1);}}>Tentar novamente</button></div></div> : <Loading progress={progress}/>;
}
export function Login({ enter }: { enter: () => void }) {
  const [showAccount, setShowAccount] = useState(false);
  const [show, toggle] = useState(false);
  const [remember, setRemember] = useState(() => !!localStorage.getItem('dd:email'));
  const [email, setEmail] = useState(() => localStorage.getItem('dd:email') ?? '');
  const [help, setHelp] = useState('');

  function guest() {
    if (remember && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) localStorage.setItem('dd:email', email.trim());
    else localStorage.removeItem('dd:email');
    enter();
  }

  return (
    <div className="dd-login dd-scene">
      <div className="dd-login-brand">
        <img src={image('marca')} alt="Domínio dos Distritos" />
        <p>Seu território. Suas regras. Seu império.</p>
      </div>
      <section className="dd-login-card">
        <UserRound className="dd-login-icon" size={30} />
        <h1>Bem-vindo à Ilha</h1>
        <p>
          Construa bairros vivos entre a serra e o mar. Suas cidades ficam salvas automaticamente neste navegador.
        </p>

        <button className="dd-btn gold wide" onClick={guest} data-testid="btn-play-guest">
          <Gamepad2 size={20} /> Jogar Agora <ArrowRight size={17} />
        </button>

        <div className="dd-divider" />

        <button
          type="button"
          className="dd-text"
          onClick={() => {
            setShowAccount((v) => !v);
            setHelp('');
          }}
        >
          {showAccount ? 'Ocultar acesso por conta' : 'Acessar com conta online (em breve)'}
        </button>

        {showAccount && (
          <form onSubmit={(e) => e.preventDefault()} style={{ marginTop: 12 }}>
            <label>
              E-mail
              <span className="dd-input">
                <Mail size={17} />
                <input
                  type="email"
                  value={email}
                  autoComplete="email"
                  placeholder="seu@email.com"
                  onChange={(e) => setEmail(e.target.value)}
                />
              </span>
            </label>
            <label>
              Senha
              <span className="dd-input">
                <LockKeyhole size={17} />
                <input type={show ? 'text' : 'password'} autoComplete="off" placeholder="Sua senha" />
                <button
                  type="button"
                  aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => toggle(!show)}
                >
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
            <div className="dd-login-options">
              <label>
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => {
                    setRemember(e.target.checked);
                    if (!e.target.checked) localStorage.removeItem('dd:email');
                  }}
                />{' '}
                Lembrar e-mail
              </label>
              <button
                type="button"
                onClick={() => setHelp('O sistema de contas online será liberado em uma atualização futura.')}
              >
                Saiba mais
              </button>
            </div>
            <button className="dd-btn muted wide" disabled>
              Entrar · Em desenvolvimento
            </button>
          </form>
        )}

        {help && <p role="status">{help}</p>}
      </section>
    </div>
  );
}
export function Card({title,description,art,status,action,onClick}: {title:string;description:string;art:string;status?:string;action?:string;onClick?:()=>void}) {
  return <article className="dd-card"><img src={image(art)} loading="lazy" alt=""/><div>
    {status && <span className={'dd-status '+(onClick?'available':'')}>{status}</span>}<h3>{title}</h3><p>{description}</p>
    {onClick && <button onClick={onClick} className="dd-card-action">{action} <ArrowRight size={16}/></button>}
  </div></article>;
}
export function Back({onClick}: {onClick:()=>void}) { return <button className="dd-back" onClick={onClick}><ArrowLeft size={15}/> Voltar</button> }
