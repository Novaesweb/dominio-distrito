import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { ArrowRight, Bell, BookOpen, CalendarDays, ChevronRight, Diamond, Download, LogOut, Menu, Newspaper, PanelLeftClose, Play, Plus, Settings, Store, UserRound, Users, X } from 'lucide-react';
import { AppUpdatesPanel } from '../components/AppUpdatesPanel';
import { closeSlot, initializeCityStorage, listCities, markAccess, MULTIPLAYER_SESSION_TERRITORY, openSlot, setPendingTerritory } from '../engine/saveSystem';
import type { CitySummary } from '../engine/saveSystem';
import { loadGlobalAccountProgression } from '../data/economyCatalog';
import { Back, Boot, Card, Loading, Login } from './Entry';
import { Cities, Information, SettingsPage } from './Pages';
import { PremiumShop, PremiumCollection } from './PremiumShop';
import { getPremiumAccount } from '../engine/premiumStore';
import { Activities, loadPlayerName } from './Activities';
import { ConstructionCatalog, Dashboard, Notifications, RegionMap } from './Dashboard';
import { noticeCount } from './notices';
import { image, islandMap, modes, navigation } from './catalog';
import type { Page } from './catalog';
import type { CityMode } from '../types/game';
import './central.css';

type Phase = 'boot'|'login'|'central'|'loading'|'game';
type GameView = ComponentType<{onProgress:(value:number)=>void;onReady:()=>void;onError:()=>void;onExit:()=>void}>;
const quick = [
  ['Loja exclusiva', Store, 'Coleção Dominium e arquitetura épica'],
  ['Atualizações', Download, 'Baixe novas versões do app pelo GitHub'],
  ['Novidades', Newspaper, 'Acompanhe as mudanças do jogo'],
  ['Eventos', CalendarDays, 'Consulte os anúncios de eventos'],
  ['Como jogar', BookOpen, 'Controles e construções'],
] as const;

function Home({ go, resume, lastCity, cities }: { go: (p: Page) => void; resume: (id: string) => void; lastCity?: CitySummary; cities:CitySummary[] }) {
  return <>
    <section className="dd-hero" aria-labelledby="dd-home-title">
      <div className="dd-hero-copy">
        <p className="dd-location">{islandMap.name} · {islandMap.size} × {islandMap.size}</p>
        <h1 id="dd-home-title">Domínio dos<br/> Distritos</h1>
        <p>Erga sua cidade entre a serra e o mar.</p>
        <div className="dd-actions">
          {lastCity
            ? <button className="dd-btn gold" onClick={() => resume(lastCity.id)}><Play size={17} aria-hidden="true" /> Continuar cidade</button>
            : <button className="dd-btn glass" disabled title="Crie e salve uma cidade para habilitar"><Play size={17} aria-hidden="true" /> Continuar cidade</button>}
          <button className={'dd-btn ' + (lastCity ? 'glass' : 'gold')} onClick={() => go('Novo jogo')}><Plus size={19} aria-hidden="true" /> Novo jogo</button>
          <button className="dd-btn glass" onClick={() => go('Multiplayer')}><Users size={18} aria-hidden="true" /> Multiplayer</button>
        </div>
        {lastCity
          ? <p className="dd-recent">Última cidade <strong>{lastCity.name}</strong></p>
          : <p className="dd-recent">Escolha <strong>Construção Livre</strong> para criar sem limites ou <strong>Sobrevivência</strong> para gerenciar o orçamento.</p>}
      </div>
    </section>
    <Dashboard go={go} cities={cities} open={resume}/>
    <section className="dd-quick dd-home-links" aria-label="Mais opções">
      {quick.map(([label, Icon, description]) => <button key={label} onClick={() => go(label)}>
        <span className="dd-quick-icon"><Icon size={22} aria-hidden="true" /></span>
        <span className="dd-quick-copy"><strong>{label}</strong><small>{description}</small></span>
        <ChevronRight className="dd-chevron" size={16} aria-hidden="true" />
      </button>)}
    </section>
  </>;
}
export default function Portal(){
 const [phase,setPhase]=useState<Phase>('boot'), [page,setPage]=useState<Page>('Início'), [collapsed,collapse]=useState(false), [drawer,showDrawer]=useState(false),
 [notice,showNotice]=useState(false),[error,setError]=useState(''),[name,setName]=useState(''),[progress,setProgress]=useState(0),
 [Game,setGame]=useState<GameView|null>(null),[,refresh]=useState(0),[motion,setMotion]=useState(()=> (localStorage.getItem('dd:motion') ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on')) !== 'off');
 const [cityMode, setCityMode] = useState<CityMode>('free');
 const [starterVillage, setStarterVillage] = useState(true);
 const opening=useRef(false), content=useRef<HTMLElement>(null);
 const bootDone=useCallback(()=>{void initializeCityStorage().catch(()=>setError('Não foi possível preparar o armazenamento das cidades.')).finally(()=>{refresh(x=>x+1);setPhase('login');});},[]);
 const go=(p:Page)=>{setPage(p);showDrawer(false);showNotice(false);setError('');content.current?.scrollTo(0,0);};
 useEffect(()=>{const handler=()=>refresh(x=>x+1);window.addEventListener('storage',handler);return()=>window.removeEventListener('storage',handler);},[]);
 const ready=useCallback(()=>{setProgress(100);setPhase('game');opening.current=false;},[]);
 const mapError=useCallback(()=>{opening.current=false;closeSlot();setGame(null);setPhase('central');setError('Não foi possível iniciar o mapa. Sua cidade salva continua disponível.');},[]);
 async function launch(id?:string,opts?:{openMultiplayer?:boolean;defaultName?:string}){
   if(opening.current)return;
   opening.current=true;setError('');setProgress(0);setPhase('loading');
   try{
     const [{default:View},{useGameStore}] = await Promise.all([import('../App'),import('../store/useGameStore')]);
     setProgress(35);await initializeCityStorage();setPendingTerritory(opts?.openMultiplayer ? MULTIPLAYER_SESSION_TERRITORY : islandMap.name);await openSlot(id);setProgress(50);
     useGameStore.setState(useGameStore.getInitialState(),true);
     if(id){if(!await useGameStore.getState().loadGame(true))throw new Error('Não foi possível carregar esta cidade.');}
     else {
       const cityTitle = opts?.defaultName || name.trim() || 'Cidade Cooperativa';
       useGameStore.getState().resetCity(cityTitle,islandMap.preset,islandMap.size,opts?.openMultiplayer ? true : starterVillage,opts?.openMultiplayer ? undefined : cityMode);
       await useGameStore.getState().saveGame(true,true);
     }
     if(opts?.openMultiplayer){useGameStore.setState({showMultiplayerModal:true});}
     await markAccess();setProgress(65);setGame(()=>View);
   }catch(e){mapError();setError(e instanceof Error ? 'Falha ao abrir a cidade. '+e.message : 'Falha ao abrir a cidade.');}
 }
 async function exit(){
   if(opening.current)return;opening.current=true;
   try{const {useGameStore}=await import('../store/useGameStore');const state=useGameStore.getState();await state.saveGame(true,true);
     if(state.multiplayerStatus==='connected')state.leaveMultiplayerRoom();closeSlot();setGame(null);setPhase('central');setName('');go('Início');
   }catch{setError('Não foi possível salvar o progresso. A cidade continua aberta; tente novamente ou exporte uma cópia pelo menu da cidade.');}
   finally{opening.current=false;}
 }
 if(phase==='game'||phase==='loading')return <>{Game && <Game onProgress={setProgress} onReady={ready} onError={mapError} onExit={()=>void exit()}/>}
 {phase==='loading' && <div className={motion?"dd":"dd still"}><Loading progress={progress} city/></div>}
 {error && <button className="dd-game-error" onClick={()=>setError('')}>{error} ×</button>}</>;
 const cities=(phase==='central'||phase==='login')?listCities():[];
 const soloCities=cities.filter(city=>city.territory!==MULTIPLAYER_SESSION_TERRITORY);
 const multiplayerCity=cities.find(city=>city.territory===MULTIPLAYER_SESSION_TERRITORY);
 const accountLevel=phase==='central'?loadGlobalAccountProgression().accountLevel:1;
 const totalNotices=phase==='central'?noticeCount(soloCities):0;
 const navPage=page==='Criar cidade'?'Novo jogo':page;
 return <div className={'dd'+(!motion?' still':'')}>
 {phase==='boot'?<Boot done={bootDone}/>:phase==='login'?<Login createCity={()=>{setName('');go('Novo jogo');setPhase('central');}} lastCity={soloCities[0]} resumeCity={id=>void launch(id)} motion={motion} onChangeMotion={v=>{localStorage.setItem('dd:motion',v?'on':'off');setMotion(v);}} enter={()=>{go('Início');setPhase('central');}}/>:
 <div className={'dd-shell'+(collapsed?' compact':'')+(drawer?' drawer-open':'')}>
 {drawer&&<button className="dd-scrim" aria-label="Fechar navegação" onClick={()=>showDrawer(false)}/>}
 <aside className="dd-side"><div className="dd-sidebrand"><img src={image('marca')} alt="Domínio dos Distritos"/><button aria-label="Fechar navegação" className="dd-mobile" onClick={()=>showDrawer(false)}><X/></button></div>
 <nav aria-label="Menu principal">{navigation.map(([p,Icon],i)=>{const groupLabel=i===0?'Jogar':i===5?'Atividades':i===10?'Loja & Coleção':i===14?'Sistema':null;return <div key={p}>{groupLabel&&<span className="dd-nav-group">{groupLabel}</span>}<button title={p} aria-label={p} className={(navPage===p?'active ':'')+([5,10,14].includes(i)?'split':'')} aria-current={navPage===p?'page':undefined} onClick={()=>go(p)}><i className="dd-nav-icon" aria-hidden="true"><Icon size={17}/></i><span>{p}</span></button></div>;})}</nav>
 <button className="dd-logout" title="Sair" onClick={()=>{setPhase('login');go('Início');}}><LogOut size={17}/><span>Sair</span></button></aside>
 <section className="dd-main"><header className="dd-top"><button className="dd-desktop" aria-label={collapsed?'Expandir menu':'Recolher menu'} onClick={()=>collapse(!collapsed)}><PanelLeftClose size={19}/></button>
 <button className="dd-mobile" aria-label="Abrir navegação" onClick={()=>showDrawer(true)}><Menu size={20}/></button>
 {collapsed && <img src={image('marca')} alt="Domínio dos Distritos"/>}<span className="dd-top-name">Central do Jogador</span><div className="dd-top-actions">
 <button className="dd-wallet" onClick={()=>go('Loja exclusiva')} aria-label="Saldo Dominium de demonstração" title="Dominium de demonstração, sem dinheiro real"><Diamond size={15}/> <span>Dominium</span> {getPremiumAccount().balance.toLocaleString('pt-BR')}</button>
 <button className="dd-notice-trigger" aria-label={`Notificações: ${totalNotices}`} aria-expanded={notice} onClick={()=>showNotice(!notice)}><Bell size={18}/>{totalNotices>0&&<b>{Math.min(totalNotices,99)}</b>}</button>
 <button aria-label="Abrir configurações" onClick={()=>go('Configurações')}><Settings size={18}/></button>
 <button className="dd-user" onClick={()=>go('Perfil do jogador')} aria-label="Abrir perfil"><UserRound size={17}/><span>{loadPlayerName()}<small>Nv. {accountLevel}</small></span></button></div>
 {notice&&<div className="dd-pop dd-notice-pop"><div className="dd-section-heading"><strong>Notificações da cidade</strong><button aria-label="Fechar notificações" onClick={()=>showNotice(false)}><X size={17}/></button></div><Notifications cities={soloCities} go={go}/></div>}</header>
 <main className="dd-content" ref={content}><div className={'dd-inner' + (page === 'Início' ? ' dd-home' : '')} key={page}>
 {error&&<p className="dd-alert" role="alert">{error}</p>}
 {page==='Início'?<Home go={go} cities={soloCities} lastCity={soloCities[0]} resume={id=>void launch(id)}/>:
 <>{['Novo jogo','Criar cidade'].includes(page)&&<Back onClick={()=>go(page==='Criar cidade'?'Novo jogo':'Início')}/>}
 <h1>{page}</h1>
 {page==='Novo jogo'?<div className="dd-mode-grid">{modes.map(([n,d,a],i)=><Card key={n} title={n} description={d} art={a} status="Disponível" action={`Escolher ${n}`} onClick={()=>{setCityMode(i ? 'survival' : 'free');go('Criar cidade');}}/>)}</div>:
 page==='Criar cidade'?<div className="dd-setup"><div className="dd-setup-map" aria-hidden="true"/><form onSubmit={e=>{e.preventDefault();if(name.trim())void launch();}}>
 <h2>{islandMap.name}</h2><p>{islandMap.description}</p><dl><dt>Modo</dt><dd>{cityMode === 'survival' ? 'Sobrevivência' : 'Construção Livre'}</dd><dt>Território</dt><dd>{islandMap.size}×{islandMap.size} terrenos</dd><dt>Área total</dt><dd>57.600 lotes</dd><dt>Setores</dt><dd>144 de 20 × 20</dd><dt>Áreas iniciais</dt><dd>4 setores liberados</dd></dl>
 {soloCities.length > 0 && <p role="note">A nova cidade será criada em um novo arquivo. Seu progresso atual ficará em Minha cidade.</p>}
 <label>Nome da cidade<input autoComplete="off" value={name} required maxLength={32} placeholder="Ex.: Baía das Palmeiras" onChange={e=>setName(e.target.value)}/></label>
 <div className="dd-name-tools">
   <button type="button" onClick={()=>{
     const names=['Porto das Flores','Vila dos Ipês','Costa Dourada','Serra Azul','Ilha Serena','Baía do Sol','Ponta Verde'];
     const pool=names.filter(n=>n!==name && !soloCities.some(city=>city.name===n));
     setName(pool.length ? pool[Math.floor(Math.random()*pool.length)] : 'Nova Vila '+(soloCities.length+1));
   }}>Sugerir nome</button>
   <small>{name.length}/32</small>
 </div>
 {soloCities.some(c=>c.name.toLocaleLowerCase('pt-BR')===name.trim().toLocaleLowerCase('pt-BR')) && <p role="status">Já existe uma cidade com esse nome. As duas serão salvas separadamente.</p>}
 <div className="dd-size-group" role="group" aria-label="Início da cidade">
   <button type="button" aria-pressed={starterVillage} className={'dd-size-btn'+(starterVillage?' active':'')} onClick={()=>setStarterVillage(true)}>Vila Inicial Pronta<small>Casas + água + luz ligados</small></button>
   <button type="button" aria-pressed={!starterVillage} className={'dd-size-btn'+(!starterVillage?' active':'')} onClick={()=>setStarterVillage(false)}>Terreno Virgem<small>Começar 100% do zero</small></button>
 </div>
 <button className="dd-btn gold" disabled={!name.trim()}>Iniciar nova cidade <ArrowRight size={16}/></button>
 </form></div>:
 page==='Minha cidade'?<Cities open={id=>void launch(id)} create={()=>go('Novo jogo')} changed={()=>refresh(x=>x+1)}/>:
 page==='Mapa regional'?<RegionMap cities={soloCities} open={id=>void launch(id)} create={()=>go('Novo jogo')}/>:
 page==='Catálogo de construções'?<ConstructionCatalog cities={soloCities}/>:
 page==='Minha coleção'?<PremiumCollection go={go}/>:
 ['Perfil do jogador','Missões diárias','Eventos','Ranking pessoal','Galeria'].includes(page)?<Activities page={page} cities={soloCities} open={id=>void launch(id)}/>:
 page==='Atualizações'?<AppUpdatesPanel/>:page==='Loja exclusiva'?<PremiumShop go={go}/>:page==='Configurações'?<SettingsPage motion={motion} change={v=>{localStorage.setItem('dd:motion',v?'on':'off');setMotion(v);}}/>:
 <Information page={page} go={go} openMultiplayer={()=>void launch(multiplayerCity?.id,{openMultiplayer:true,defaultName:'Cidade Cooperativa'})}/>}</>}
 </div></main></section></div>}</div>;
}

