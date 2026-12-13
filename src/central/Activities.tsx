import { useEffect, useState } from 'react';
import { Award, Building2, CalendarDays, Camera, Check, ChevronRight, Coins, Flag, Gift, MapPin, Medal, Play, Target, Trophy, UserRound, Users } from 'lucide-react';
import { getXpRequiredForNextLevel, loadGlobalAccountProgression, MAX_CITY_LEVEL } from '../data/economyCatalog';
import { claimCityChallenge, computeAchievements, getCityChallenges, MULTIPLAYER_SESSION_TERRITORY } from '../engine/saveSystem';
import type { CitySummary } from '../engine/saveSystem';

const profileKey = 'dd:playerName';
const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const number = (value: number) => fmt.format(value);
const dateLabel = (date: string) => new Date(date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// oxlint-disable-next-line react/only-export-components -- Portal and profile share the same browser identity.
export function loadPlayerName(): string {
  try { return localStorage.getItem(profileKey)?.trim().slice(0, 32) || 'Convidado'; }
  catch { return 'Convidado'; }
}

const cityModeLabel = (city: CitySummary) => city.free ? 'Construção Livre' : city.cityMode === 'survival' ? 'Sobrevivência' : 'Modo Econômico';

function EmptyCities({ description }: { description: string }) {
  return <div className="dd-empty"><Building2/><h3>Você ainda não possui uma cidade individual</h3><p>{description}</p></div>;
}

function Profile({ cities }: { cities: CitySummary[] }) {
  const [name, setName] = useState(loadPlayerName);
  const [note, setNote] = useState('');
  const achievements = computeAchievements();
  const completed = achievements.filter(a => a.unlocked).length;
  const account = loadGlobalAccountProgression();
  let remaining = account.totalAccountXp;
  for (let lvl = 1; lvl < account.accountLevel; lvl++) remaining -= getXpRequiredForNextLevel(lvl);
  const required = getXpRequiredForNextLevel(account.accountLevel);
  const title = account.accountLevel >= 30 ? 'Governador lendário' : account.accountLevel >= 15 ? 'Governador regional' : account.accountLevel >= 7 ? 'Prefeito experiente' : account.accountLevel >= 3 ? 'Prefeito' : 'Urbanista iniciante';
  const totalPopulation = cities.reduce((sum, c) => sum + c.population, 0);
  const totalBuildings = cities.reduce((sum, c) => sum + c.count, 0);
  const totalSectors = cities.reduce((sum, c) => sum + c.unlockedSectors, 0);
  const highest = Math.max(0, ...cities.map(c => c.level));
  const stats = [
    ['Cidades individuais', cities.length, Building2], ['Habitantes', totalPopulation, Users],
    ['Construções', totalBuildings, Flag], ['Áreas liberadas', totalSectors, MapPin],
    ['Maior nível municipal', highest, Medal], ['Conquistas', `${completed}/${achievements.length}`, Trophy],
  ] as const;
  return <>
    <section className="dd-panel dd-activity-hero">
      <div className="dd-activity-avatar"><UserRound size={38}/></div>
      <div style={{ flex: 1 }}>
        <span className="dd-status available">Perfil local</span><h2 style={{margin:'8px 0'}}>{loadPlayerName()}</h2>
        <p>{title} · Nível de conta {number(account.accountLevel)}</p>
        {account.accountLevel < MAX_CITY_LEVEL && required > 0 ? <>
          <progress aria-label="Experiência até o próximo nível" max={required} value={Math.max(0, Math.min(required, remaining))}/>
          <small>{number(Math.max(0, remaining))} / {number(required)} XP para o nível {account.accountLevel + 1}</small>
        </> : <small>Nível máximo de conta alcançado.</small>}
        <p>Experiência acumulada: <strong>{number(account.totalAccountXp)} XP</strong></p>
      </div>
    </section>
    <div className="dd-activity-stats" style={{marginTop:16}}>{stats.map(([label, value, Icon]) => <div className="dd-panel dd-activity-stat" key={label}><Icon size={18} className="dd-gold"/><small>{label}</small><strong>{typeof value === 'number' ? number(value) : value}</strong></div>)}</div>
    <h2>Identidade do prefeito</h2>
    <form className="dd-panel" onSubmit={e => {
      e.preventDefault();
      const next = name.trim(); if (!next) return;
      try { localStorage.setItem(profileKey, next); setName(next); setNote('Nome atualizado neste navegador.'); window.dispatchEvent(new Event('storage')); }
      catch { setNote('Não foi possível salvar o nome neste navegador.'); }
    }}>
      <label>Nome do jogador<input maxLength={32} required value={name} onChange={e => { setName(e.target.value); setNote(''); }}/></label>
      <div className="dd-actions"><button className="dd-btn gold" disabled={!name.trim()}>Salvar nome</button>{note && <span role="status">{note}</span>}</div>
      <p style={{marginTop:10}}>Este perfil é local, sem login, e as estatísticas das cidades refletem os salvamentos disponíveis neste navegador.</p>
    </form>
    <h2><Award style={{display:'inline',verticalAlign:'middle'}} size={22}/> Medalhas do jogador</h2>
    <div className="dd-grid">{achievements.map(a => <article className="dd-panel" key={a.id}><div className="dd-activity-row"><Trophy size={20} className={a.unlocked ? 'dd-gold' : ''}/><span className={'dd-status '+(a.unlocked?'available':'')}>{a.unlocked?'Desbloqueada':`${number(a.current)}/${number(a.target)}`}</span></div><h3>{a.title}</h3><p>{a.description}</p><progress aria-label={a.title} value={a.current} max={a.target}/></article>)}</div>
  </>;
}

function Challenges({ cities, event, open }: { cities: CitySummary[]; event: boolean; open: (id: string) => void }) {
  const [selected, setSelected] = useState(cities[0]?.id || '');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [, refresh] = useState(0);
  const [today, setToday] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setToday(new Date()), 60_000); return () => window.clearInterval(timer); }, []);
  const city = cities.find(c => c.id === selected) ?? cities[0];
  const challenges = (city ? getCityChallenges(city.id) : []).filter(c => c.kind === (event ? 'event' : 'daily'));
  const deadline = new Date(today);
  deadline.setHours(0, 0, 0, 0);
  deadline.setDate(deadline.getDate() + (event ? 7 - ((deadline.getDay() + 6) % 7) : 1));
  const redeemed = challenges.filter(c => c.claimed).length;
  const Icon = event ? CalendarDays : Target;
  return <>
    <section className="dd-panel dd-activity-hero"><Icon size={35} className="dd-gold"/><div style={{flex:1}}><span className="dd-status available">{event ? 'Evento semanal local' : 'Desafios locais'}</span><h2 style={{margin:'7px 0'}}>{event ? 'Desenvolvimento regional' : 'Objetivos do prefeito'}</h2><p>{event ? 'Desafios de expansão e sustentabilidade para suas cidades.' : 'Construa e desenvolva sua cidade para resgatar recompensas.'}</p><small>O próximo ciclo começa em {deadline.toLocaleDateString('pt-BR')}. O progresso usa o estado das cidades salvas.</small></div></section>
    {city ? <>
      <div className="dd-filters"><label>Cidade participante<select value={city.id} onChange={e => { setSelected(e.target.value); setMessage(''); }} disabled={!!busy}>{cities.map(c => <option key={c.id} value={c.id}>{c.name} · {cityModeLabel(c)}</option>)}</select></label></div>
      <div className="dd-panel dd-activity-row" style={{marginBottom:16}}><div><strong>{city.name}</strong><p>{redeemed} de {challenges.length} recompensas resgatadas no ciclo</p><small>{city.free ? 'Os créditos são registrados, mas neste modo o orçamento já é ilimitado.' : `Saldo municipal: ${number(city.money)} créditos`}</small></div><button className="dd-btn" disabled={!!busy} onClick={() => open(city.id)}><Play size={16}/> Jogar</button></div>
      {message && <div className="dd-info" role="status" style={{marginBottom:12}}><Gift size={19}/><p>{message}</p></div>}
      <div className="dd-grid">{challenges.map(c => <article className="dd-panel dd-activity-mission" key={c.id}><div className="dd-activity-row"><Gift size={21} className="dd-gold"/><span className={'dd-status '+(c.claimed || c.available ? 'available':'')}>{c.claimed ? 'Resgatada' : c.available ? 'Pronta' : 'Em andamento'}</span></div><h3>{c.title}</h3><p>{c.description}</p><progress aria-label={c.title} value={c.current} max={c.target}/><div className="dd-activity-row"><small>{number(c.current)} / {number(c.target)}</small><strong className="dd-gold"><Coins size={14} style={{display:'inline',verticalAlign:'middle'}}/> {number(c.reward)} créditos + {number(c.xpReward)} XP</strong></div><button className={'dd-btn wide '+(c.available ? 'gold':'')} style={{marginTop:16}} disabled={!c.available || !!busy} onClick={async () => {
        setBusy(c.id); setMessage('');
        try { await claimCityChallenge(city.id,c.id); setMessage(`Recompensa de ${number(c.reward)} créditos e ${number(c.xpReward)} XP registrada em ${city.name}.`); refresh(x=>x+1); }
        catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível resgatar. Tente novamente.'); }
        finally { setBusy(''); }
      }}>{c.claimed ? <><Check size={16}/> Resgatada</> : busy === c.id ? 'Resgatando…' : c.available ? 'Resgatar recompensa' : 'Meta ainda não atingida'}</button></article>)}</div>
      <div className="dd-info"><Flag size={20}/><p>Os desafios verificam as condições no salvamento ao resgatar. Cada recompensa pode ser recebida uma única vez por cidade e por ciclo. A experiência aumenta o nível municipal e libera novas construções pelo sistema existente.</p></div>
    </> : <div style={{marginTop:16}}><EmptyCities description="Crie uma cidade em Novo jogo e salve seu progresso para começar."/></div>}
  </>;
}

const rankings = [
  ['population','População'], ['count','Construções'], ['level','Nível municipal'], ['unlockedSectors','Expansão territorial'], ['money','Saldo econômico'],
] as const;
type Ranking = typeof rankings[number][0];
function RankingPage({ cities, open }: { cities: CitySummary[]; open: (id: string) => void }) {
  const [metric, setMetric] = useState<Ranking>('population');
  const relevant = cities.filter(c => metric !== 'money' || !c.free);
  const ordered = [...relevant].sort((a,b) => b[metric]-a[metric] || a.name.localeCompare(b.name,'pt-BR') || a.id.localeCompare(b.id));
  return <>
    <div className="dd-panel dd-activity-hero"><Trophy size={36} className="dd-gold"/><div><h2 style={{margin:'0 0 7px'}}>Comparativo das suas cidades</h2><p>Compare o progresso de todas as cidades individuais salvas no navegador. Este ranking é pessoal, não online.</p></div></div>
    <div className="dd-filters"><label>Classificar por<select value={metric} onChange={e=>setMetric(e.target.value as Ranking)}>{rankings.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>
    {!ordered.length ? <div className="dd-empty"><Trophy/><p>{metric==='money'?'Nenhuma cidade com orçamento limitado nesta lista. Crie uma cidade no modo Sobrevivência para comparar o saldo.':'Ainda não há cidades para comparar.'}</p></div> :
      <div className="dd-rank-list">{ordered.map((city,i)=><article className="dd-panel dd-rank-row" key={city.id}><span className={'dd-status '+(i===0?'available':'')}>#{i+1}</span><div style={{flex:1}}><h3>{city.name}</h3><small>{cityModeLabel(city)} · {city.territory}</small></div><div><small>{rankings.find(([id])=>id===metric)?.[1]}</small><strong style={{display:'block'}}>{number(city[metric])}{metric==='money'?' cr.':''}</strong></div><button className="dd-btn" onClick={()=>open(city.id)} aria-label={`Abrir ${city.name}`}>Abrir <ChevronRight size={16}/></button></article>)}</div>}
  </>;
}

function validThumbnail(thumb: string | undefined): thumb is string { return !!thumb && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(thumb); }
function Gallery({ cities, open }: { cities: CitySummary[]; open: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const captures = cities.filter(c=>validThumbnail(c.thumbnail));
  const visible = captures.filter(c=>c.name.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')));
  return <>
    <div className="dd-panel dd-activity-hero"><Camera size={35} className="dd-gold"/><div><h2 style={{margin:'0 0 7px'}}>Imagens das suas cidades</h2><p>Capturas reais da última miniatura disponível em cada cidade salva. Você pode abrir a partida ou baixar a imagem.</p></div></div>
    {captures.length>0 && <div className="dd-filters"><label>Buscar cidade<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome da cidade"/></label></div>}
    {visible.length ? <div className="dd-grid dd-activity-gallery">{visible.map(city=>{
      const mime = city.thumbnail!.match(/^data:image\/(\w+);/)?.[1] || 'png';
      const filename = city.name.replace(/[^\p{L}\p{N} _-]/gu,'').trim() || 'cidade';
      return <article className="dd-card" key={city.id}><img loading="lazy" src={city.thumbnail} alt={`Miniatura salva de ${city.name}`}/><div><h3>{city.name}</h3><p>Salvamento: {dateLabel(city.saved)}</p><div className="dd-actions"><button className="dd-btn" onClick={()=>open(city.id)}><Play size={15}/> Abrir cidade</button><a className="dd-btn gold" href={city.thumbnail} download={`${filename}.${mime === 'jpeg' ? 'jpg' : mime}`}>Baixar imagem</a></div></div></article>;
    })}</div> : <div className="dd-empty" style={{marginTop:16}}><Camera/><h3>{captures.length?'Nenhuma imagem corresponde à busca':'Nenhuma captura salva ainda'}</h3><p>{captures.length?'Experimente outro nome.':'Entre no mapa da sua cidade, aguarde o carregamento e salve. A miniatura será registrada automaticamente quando a captura estiver disponível.'}</p></div>}
  </>;
}

export function Activities({page,cities,open}: {page: string; cities: CitySummary[]; open: (id: string)=>void}) {
  const individual = cities.filter(c => c.territory !== MULTIPLAYER_SESSION_TERRITORY);
  if (page === 'Perfil do jogador') return <Profile cities={individual}/>;
  if (page === 'Missões diárias' || page === 'Eventos' || page === 'Eventos especiais') return <Challenges cities={individual} event={page!=='Missões diárias'} open={open}/>;
  if (page === 'Ranking pessoal') return <RankingPage cities={individual} open={open}/>;
  if (page === 'Galeria') return <Gallery cities={individual} open={open}/>;
  return null;
}

