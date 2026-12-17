import { useRef, useState } from 'react';
import { Building2, CalendarDays, Coins, Diamond, Download, LockKeyhole, Maximize, Package, Play, Plus, Save, Search, Settings2, ShieldCheck, Trophy, Upload, Users, Volume2, VolumeX } from 'lucide-react';
import { getXpRequiredForNextLevel } from '../data/economyCatalog';
import { getGraphicsSettings, getPresetPatch, setGraphicsSettings } from '../engine/graphicsSettings';
import type { GraphicsQuality, GraphicsSettings, TextureQuality } from '../engine/graphicsSettings';
import { computeAchievements, exportCityBackup, importCityBackup, listCities, MULTIPLAYER_SESSION_TERRITORY, removeCity, renameCity } from '../engine/saveSystem';
import type { CitySummary } from '../engine/saveSystem';
import { getAudioSettings, playSound, setAudioSettings } from '../engine/soundEngine';
import type { AudioSettings } from '../engine/soundEngine';
import { Card } from './Entry';
import { guide, image, shop } from './catalog';
import type { Page } from './catalog';

const formatted = (date?:string) => date ? new Date(date).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}) : 'Sem registro';
const searchKey = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
const territoryArt = (t?: string) =>
  t === 'Ilha Tropical' ? 'ilha-central'
  : t === 'Costa Imperial' ? 'costa'
  : t === 'Ilhas Paradisíacas' ? 'ilhas'
  : t === 'Serra Dourada' ? 'serra'
  : t === 'Deserto Imperial' ? 'deserto'
  : t === 'Território Supremo' ? 'supremo'
  : 'vale';
export function Cities({ open, changed, create }: {
  open: (id: string) => void;
  changed: () => void;
  create: () => void;
}) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('all');
  const [sort, setSort] = useState('recent');
  const [edit, setEdit] = useState('');
  const [deleting, setDeleting] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const number = new Intl.NumberFormat('pt-BR');
  const allCities = listCities().filter((entry) => entry.territory !== MULTIPLAYER_SESSION_TERRITORY);
  const [city, ...olderCities] = allCities.filter(entry => {
    const entryMode = entry.cityMode === 'survival' ? 'survival' : entry.free ? 'free' : 'economic';
    return (mode === 'all' || mode === entryMode) && searchKey(entry.name + ' ' + entry.territory).includes(searchKey(query));
  }).sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name, 'pt-BR');
    if (sort === 'population') return b.population - a.population;
    if (sort === 'level') return b.level - a.level || b.xp - a.xp;
    if (sort === 'buildings') return b.count - a.count;
    if (sort === 'saved') return b.saved.localeCompare(a.saved);
    return (b.access ?? b.saved).localeCompare(a.access ?? a.saved);
  });

  async function download(entry: CitySummary) {
    if (busy) return;
    setBusy(true); setError(''); setStatus('');
    try {
      const json = await exportCityBackup(entry.id);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'dominio-dos-distritos-' + (searchKey(entry.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cidade') + '.json';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus('Backup de “' + entry.name + '” preparado para download.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Não foi possível exportar a cidade.');
    } finally { setBusy(false); }
  }

  async function recover(file?: File) {
    if (!file || busy) return;
    setBusy(true); setError(''); setStatus('');
    try {
      if (file.size > 50_000_000) throw new Error('O arquivo excede o máximo permitido de 50 MB.');
      const restored = await importCityBackup(await file.text());
      setQuery(''); setMode('all'); setSort('recent');
      setStatus('“' + restored.name + '” foi importada como uma nova partida. Nenhuma cidade existente foi substituída.');
      changed();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Não foi possível importar o backup.');
    } finally { setBusy(false); }
  }

  function renderCity(entry: CitySummary, primary = false) {
    const xpRequired = getXpRequiredForNextLevel(entry.level);
    return (
      <article className={`dd-card${primary ? ' dd-city-primary' : ''}`} key={entry.id}>
        <img src={entry.thumbnail || image(territoryArt(entry.territory))} alt={entry.thumbnail ? `Captura de ${entry.name}` : ''} />
        <div>
          <span className="dd-status available">{entry.cityMode === 'survival' ? 'Sobrevivência' : entry.free ? 'Construção Livre' : 'Modo Econômico'}</span>
          <h3>{entry.name}</h3>
          <p>{entry.territory} · {entry.size} × {entry.size}</p>
          <dl className="dd-city-stats">
            <dt>População</dt><dd>{number.format(entry.population)}</dd>
            <dt>Nível da cidade</dt><dd>{number.format(entry.level)}</dd>
            <dt>Construções</dt><dd>{number.format(entry.count)}</dd>
            <dt>Saldo</dt><dd>{entry.free ? 'Ilimitado' : number.format(entry.money) + ' créditos'}</dd>
            <dt>Terrenos controlados</dt><dd>{entry.unlockedSectors} / {entry.totalSectors}</dd>
            {typeof entry.happiness === 'number' && <><dt>Felicidade</dt><dd>{Math.round(entry.happiness)}%</dd></>}
            <dt>Dia da partida</dt><dd>{entry.day === undefined ? 'Sem registro' : number.format(entry.day)}</dd>
            <dt>Último acesso</dt><dd>{formatted(entry.access ?? entry.saved)}</dd>
          </dl>
          {primary && (
            <div className="dd-city-progress">
              {xpRequired ? <>
                <label htmlFor="dd-city-xp">Progresso para o nível {entry.level + 1}</label>
                <progress id="dd-city-xp" value={Math.max(0, entry.xp)} max={xpRequired} />
                <small>{number.format(entry.xp)} / {number.format(xpRequired)} XP</small>
              </> : <small>Nível máximo alcançado</small>}
            </div>
          )}
          {edit === entry.id ? (
            <form onSubmit={async (event) => {
              event.preventDefault();
              if (!name.trim() || busy) return;
              setBusy(true);
              setError('');
              try {
                await renameCity(entry.id, name);
                setEdit('');
                changed();
              } catch {
                setError('Não foi possível renomear esta cidade.');
              } finally { setBusy(false); }
            }}>
              <label>Novo nome<input value={name} onChange={(event) => setName(event.target.value)} maxLength={32} autoFocus required /></label>
              <div className="dd-actions"><button className="dd-btn gold" disabled={busy}>Salvar nome</button><button type="button" onClick={() => setEdit('')}>Cancelar</button></div>
            </form>
          ) : deleting === entry.id ? (
            <div role="alert">
              <p>Excluir “{entry.name}” deste navegador? Essa ação é permanente.</p>
              <div className="dd-actions"><button className="dd-btn danger" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { await removeCity(entry.id); setDeleting(''); changed(); } catch { setError('Não foi possível excluir esta cidade.'); } finally { setBusy(false); } }}>Confirmar exclusão</button><button onClick={() => setDeleting('')}>Cancelar</button></div>
            </div>
          ) : (
            <div className="dd-actions">
              <button className={`dd-btn ${primary ? 'gold' : 'primary'}`} disabled={busy} onClick={() => open(entry.id)}><Play size={16} /> Continuar cidade</button>
              <button className="dd-btn" disabled={busy} onClick={() => void download(entry)} title="Exportar backup JSON"><Download size={15}/> Backup</button>
              <button disabled={busy} onClick={() => { setEdit(entry.id); setName(entry.name); }}>Renomear</button>
              <button disabled={busy} onClick={() => setDeleting(entry.id)}>Excluir</button>
            </div>
          )}
        </div>
      </article>
    );
  }

  return <>
    <div className="dd-info">
      <ShieldCheck size={30}/>
      <div style={{flex:1}}><strong>Salvamentos e backups</strong><p>{allCities.length} {allCities.length === 1 ? 'cidade salva' : 'cidades salvas'} neste navegador. Baixe backups para manter suas cidades mesmo se os dados locais forem apagados.</p>
        <div className="dd-actions">
          <button className="dd-btn gold" disabled={busy} onClick={create}><Plus size={17}/> Nova cidade</button>
          <button className="dd-btn" disabled={busy} onClick={() => fileInput.current?.click()}><Upload size={17}/> Importar backup</button>
          <input ref={fileInput} hidden style={{display:'none'}} type="file" accept=".json,application/json" onChange={e => { const file=e.currentTarget.files?.[0]; e.currentTarget.value=''; void recover(file); }}/>
        </div>
      </div>
    </div>
    {error && <p className="dd-alert" role="alert">{error}</p>}
    {status && <div className="dd-info" role="status"><ShieldCheck size={20}/><p>{status}</p></div>}
    {allCities.length > 0 && <div className="dd-filters">
      <label>Buscar cidade<span className="dd-input"><Search size={16}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome ou território"/></span></label>
      <label>Modo de jogo<select value={mode} onChange={e=>setMode(e.target.value)}><option value="all">Todos os modos</option><option value="free">Construção livre</option><option value="survival">Sobrevivência</option><option value="economic">Modo econômico</option></select></label>
      <label>Ordenar por<select value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Último acesso</option><option value="saved">Último salvamento</option><option value="name">Nome (A–Z)</option><option value="population">Maior população</option><option value="level">Maior nível</option><option value="buildings">Mais construções</option></select></label>
    </div>}
    {!city ? <div className="dd-empty"><Building2/><h2>{allCities.length ? 'Nenhuma cidade encontrada' : 'Sua primeira cidade'}</h2><p>{allCities.length ? 'Experimente outros filtros ou um nome diferente.' : 'Crie uma cidade ou importe um backup para começar.'}</p><button className="dd-btn gold" disabled={busy} onClick={allCities.length ? ()=>{setQuery('');setMode('all');setSort('recent');} : create}>{allCities.length ? 'Limpar filtros' : 'Novo jogo'}</button></div> : renderCity(city, true)}
    {olderCities.length > 0 && <section aria-labelledby="dd-older-cities">
      <h2 id="dd-older-cities">Outras cidades salvas</h2>
      <div className="dd-grid cities">{olderCities.map((entry) => renderCity(entry))}</div>
    </section>}
  </>;
}
export function Shop() {
  const [filter,setFilter]=useState('Todos'),[query,setQuery]=useState('');
  const groups=shop.filter(c=>filter==='Todos'||filter===c.name).flatMap(c=>c.items.filter(([n])=>n.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR'))).map(([n,d])=>({n,d,art:c.art})));
  return <><div className="dd-strip" style={{backgroundImage:'linear-gradient(90deg,#091b32ee,transparent), url('+image('marina')+')'}}><h2>Empreendimentos exclusivos</h2><p>Explore os conteúdos planejados para sua cidade.</p></div>
    <div className="dd-filters"><label>Categoria<select value={filter} onChange={e=>setFilter(e.target.value)}>{['Todos',...shop.map(s=>s.name)].map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Buscar produto<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome do produto"/></label></div>
    <div className="dd-grid">{groups.map(({n,d,art})=><Card key={n} title={n} description={d} art={art} status="Em desenvolvimento"/>)}</div>
    {!groups.length && <p>Nenhum produto corresponde à busca.</p>}
    <div className="dd-info"><Coins/> <div><strong>Créditos Urbanos</strong><p>Moeda de administração municipal usada dentro da cidade.</p></div></div>
    <div className="dd-info"><Diamond/><div><strong>Dominium</strong><p>Moeda premium para conteúdos exclusivos · Em desenvolvimento.</p></div></div></>;
}
export function SettingsPage({motion,change}:{motion:boolean;change:(v:boolean)=>void}) {
  const [note,setNote]=useState('');
  const [audio,setAudio]=useState(()=>getAudioSettings());
  const [gfx,setGfx]=useState(()=>getGraphicsSettings());
  const updateAudio=(patch:Partial<AudioSettings>)=>{
    const next=setAudioSettings(patch);
    setAudio(next);
  };
  const updateGfx=(patch:Partial<GraphicsSettings>)=>{
    const next=setGraphicsSettings(patch);
    setGfx(next);
    if(audio.enabled)playSound('click');
  };
  const qualities: [GraphicsQuality,string,string][] = [
    ['low','Baixo','Para celulares simples. 30 FPS, sem sombras ou efeitos pesados.'],
    ['medium','Médio','Equilíbrio entre nitidez HD e desempenho estável no celular.'],
    ['high','Alto','Construções nítidas em HD, sombras, iluminação e água. Recomendado.'],
    ['ultra','Ultra','Máxima densidade de pixels, anisotropia 8× e detalhes completos.'],
  ];
  return <>
    <div className="dd-panel">
      <h2><Settings2 size={20} style={{display:'inline-block',verticalAlign:'middle'}}/> Gráficos e desempenho</h2>
      <p>Escolha um perfil ou personalize individualmente a nitidez, sombras, texturas e FPS.</p>
      <div className="dd-grid" style={{margin:'16px 0',gridTemplateColumns:'repeat(auto-fit,minmax(min(165px,100%),1fr))'}}>
        {qualities.map(([id,title,description])=><button type="button" key={id} aria-pressed={gfx.quality===id} className={'dd-panel'+(gfx.quality===id?' gold':'')} style={{textAlign:'left',padding:15}} onClick={()=>updateGfx(getPresetPatch(id))}><strong>{title}</strong><p style={{fontSize:12,marginTop:6,color:gfx.quality===id?'#352400':undefined}}>{description}</p>{gfx.quality===id&&<small style={{color:'#352400'}}>Selecionado ✓</small>}</button>)}
      </div>
      <div className="dd-setting"><span>Resolução de renderização</span><div className="dd-range"><input type="range" min={75} max={125} step={5} value={Math.round(gfx.resolutionScale*100)} onChange={e=>updateGfx({resolutionScale:Number(e.target.value)/100})} aria-label="Resolução de renderização"/><span>{Math.round(gfx.resolutionScale*100)}%</span></div></div>
      <div className="dd-setting"><span>Qualidade das texturas</span><select value={gfx.textureQuality} onChange={e=>updateGfx({textureQuality:e.target.value as TextureQuality})} style={{width:'auto',minWidth:140}}><option value="standard">Padrão (2×)</option><option value="high">Alta (4×)</option><option value="ultra">Ultra (8×)</option></select></div>
      <div className="dd-setting"><span>Limite de FPS</span><div style={{display:'flex',gap:8}}>{([30,60] as const).map(fps=><button key={fps} type="button" className={'dd-btn'+(gfx.maxFps===fps?' gold':'')} style={{minHeight:34,padding:'5px 12px'}} onClick={()=>updateGfx({maxFps:fps})}>{fps} FPS</button>)}</div></div>
      <div className="dd-setting"><span>Sensibilidade do zoom</span><div className="dd-range"><input type="range" min={50} max={200} step={10} value={Math.round(gfx.zoomSensitivity*100)} onChange={e=>updateGfx({zoomSensitivity:Number(e.target.value)/100})} aria-label="Sensibilidade do zoom"/><span>{Math.round(gfx.zoomSensitivity*100)}%</span></div></div>
      {([['adaptiveQuality','Qualidade adaptativa (mantém FPS estável no celular)'],['antialias','Suavização de bordas (antialias nas ruas e prédios)'],['lightingEffects','Iluminação cinematográfica e luzes noturnas'],['visualEffects','Efeitos visuais (clima, partículas e marcos)'],['buildingShadows','Sombras projetadas das construções'],['waterEffects','Efeitos animados de espuma e reflexos na água'],['vegetationDetails','Detalhes de vegetação natural'],['groundTraffic','Exibição do trânsito terrestre e ferroviário'],['citizenThoughts','Pensamentos dos cidadãos']] as const).map(([key,label])=><label key={key} className="dd-setting"><span>{label}</span><input type="checkbox" checked={gfx[key]} onChange={e=>updateGfx({[key]:e.target.checked})}/></label>)}
      <label className="dd-setting"><span>Animações da central</span><input type="checkbox" checked={motion} onChange={e=>change(e.target.checked)}/></label>
    </div>
    <div className="dd-panel" style={{marginTop:16}}>
      <h2><Volume2 size={20} style={{display:'inline-block',verticalAlign:'middle'}}/> Som e ambiente</h2>
      <label className="dd-setting"><span>Áudio do jogo ({audio.muted?'Silenciado':'Ativado'})</span><input type="checkbox" checked={!audio.muted} onChange={e=>updateAudio(e.target.checked && audio.masterVolume===0 && audio.musicVolume===0 && audio.ambientVolume===0 && audio.sfxVolume===0 ? {muted:false,masterVolume:.7,musicVolume:.35,ambientVolume:.65,sfxVolume:.75} : {muted:!e.target.checked})}/></label>
      {([['masterVolume','Volume geral'],['musicVolume','Música da cidade'],['ambientVolume','Sons da natureza e da cidade'],['sfxVolume','Efeitos sonoros']] as const).map(([key,label])=><div key={key} className="dd-setting"><span>{label}</span><div className="dd-range">{audio.muted?<VolumeX size={15}/>:<Volume2 size={15}/>}<input type="range" min={0} max={100} value={Math.round(audio[key]*100)} onChange={e=>updateAudio({[key]:Number(e.target.value)/100})} aria-label={label}/><span>{Math.round(audio[key]*100)}%</span></div></div>)}
      <button className="dd-btn" disabled={audio.muted||audio.masterVolume===0||audio.sfxVolume===0} onClick={()=>playSound('build')}><Volume2 size={15}/> Testar efeitos</button>
    </div>
    <div className="dd-panel" style={{marginTop:16}}>
      <h2>Interface e controles</h2>
      <div className="dd-setting"><span>Tela cheia</span><button className="dd-btn" onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{setNote('Tela cheia indisponível neste navegador.');}}}><Maximize size={15}/> Alternar</button></div>
      <div className="dd-setting"><span>Idioma</span><b>Português brasileiro</b></div>
      <div className="dd-setting"><span>Controles</span><span>R · girar / M · mover / Espaço · pausar / H · ocultar HUD</span></div>
      <div className="dd-setting"><span>Restaurar preferências recomendadas</span><button className="dd-btn" onClick={()=>{updateGfx({quality:'high',zoomSensitivity:1,citizenThoughts:true,waterEffects:true,vegetationDetails:true,groundTraffic:true,buildingShadows:true});updateAudio({muted:true,masterVolume:.7,musicVolume:.35,ambientVolume:.65,sfxVolume:.75});change(true);setNote('Preferências recomendadas restauradas. Suas cidades não foram alteradas.');}}>Restaurar</button></div>
      {note && <p role="status">{note}</p>}
    </div>
  </>;
}
export function Information({page,go,openMultiplayer}:{page:Page;go:(p:Page)=>void;openMultiplayer?:()=>void}) {
  if(page==='Como jogar')return <div className="dd-panel">{[...guide,
    ['Comprar terrenos','No mapa, selecione Expansão e escolha uma região disponível. O modo Sobrevivência usa créditos da cidade; no modo Livre a expansão é gratuita.'],
    ['Criar e restaurar backups','Entre em Minha cidade na Central para baixar o backup JSON de qualquer partida individual. Use Importar backup para restaurá-lo como uma nova cidade sem substituir os salvamentos existentes.'],
    ['Melhorar o desempenho','Na Central, abra Configurações e experimente o perfil Desempenho ou Equilibrado. A qualidade reduz a densidade de detalhes naturais, animações e efeitos de água.'],
  ].map(([q,a],i)=><details key={q} open={i===0}><summary>{q}</summary><p>{a}</p></details>)}<p>Em Sobrevivência, abra Metas para acompanhar o primeiro bairro, e consulte o extrato para conferir impostos e manutenção.</p></div>;
  if(page==='Minha coleção')return <div className="dd-empty"><Package/><h2>Sua coleção</h2><p>Os empreendimentos adquiridos aparecerão aqui quando a loja for liberada.</p><button className="dd-btn glass" onClick={()=>go('Loja exclusiva')}>Conhecer o catálogo</button></div>;
  if(page==='Conquistas'){const list=computeAchievements();const done=list.filter(a=>a.unlocked).length;return <><div className="dd-info"><Trophy/><div><strong>{done} de {list.length} conquistas desbloqueadas</strong><p>Seu progresso é atualizado automaticamente com base nas cidades salvas neste navegador.</p></div></div><div className="dd-grid" style={{marginTop:16}}>{list.map(a=><div className="dd-panel" key={a.id}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}><Trophy className={a.unlocked?'dd-gold':''} size={20}/><span className={'dd-status '+(a.unlocked?'available':'')}>{a.unlocked?'Desbloqueada':`${a.current}/${a.target}`}</span></div><h3>{a.title}</h3><p style={{fontSize:12,marginBottom:10}}>{a.description}</p><progress max={a.target} value={a.current} style={{width:'100%',height:6}}/></div>)}</div></>;}
  if(page==='Eventos')return <div className="dd-empty"><CalendarDays/><h3>Nenhum evento anunciado</h3><p>O calendário de eventos e suas recompensas estão em desenvolvimento.</p></div>;
  if(page==='Novidades')return <>
    <div className="dd-strip" style={{backgroundImage:'linear-gradient(90deg,#091b32ee,transparent), url('+image('cidade')+')'}}><span className="dd-status available">Atualização de dezembro de 2026</span><h2 style={{marginTop:12}}>Uma nova Central para governar suas cidades</h2><p>Acompanhe as funcionalidades já disponíveis e as próximas etapas.</p></div>
    <div className="dd-panel" style={{marginTop:16}}>
      {[
        ['Gerenciador de cidades e backups','Busca sem distinção de acentos, filtros por modo, ordenação, detalhes municipais, exportação e restauração de backups JSON sem substituir cidades existentes.'],
        ['Novo Estado Litorâneo','O mapa de 240 × 240 reúne áreas costeiras, planícies, rios, natureza e regiões disponíveis para expansão.'],
        ['Armazenamento ampliado','As cidades são salvas no armazenamento IndexedDB do navegador, mais adequado a mapas grandes do que o armazenamento anterior.'],
        ['Gráficos, ambiente e áudio','Quatro perfis de qualidade, sensibilidade de zoom, pensamentos de cidadãos e controles individuais de som, música e ambiente na Central.'],
        ['Catálogo e natureza','O mapa reúne moradias, comércio, serviços, transporte, infraestrutura e decoração com visual isométrico.'],
      ].map(([n,d])=><section className="dd-story" key={n}><span className="dd-status available">Disponível</span><h3>{n}</h3><p>{d}</p></section>)}
      <section className="dd-story"><span className="dd-status">Planejado</span><h3>Conta online e loja premium</h3><p>Sincronização de cidades entre dispositivos, compras e eventos compartilhados dependem de serviços online. Não estão habilitados nesta versão local.</p></section>
    </div>
  </>;
  if(page==='Suporte')return <div className="dd-panel"><h3>Ajuda com sua cidade</h3><p>O progresso fica neste navegador. Guarde backups em uma pasta do computador ou armazenamento de sua escolha, especialmente antes de trocar de dispositivo ou limpar dados de navegação.</p><div className="dd-actions"><button className="dd-btn" onClick={()=>go('Minha cidade')}><Download size={16}/> Gerenciar backups</button><button className="dd-btn" onClick={()=>go('Como jogar')}><Save size={16}/> Consultar guia</button></div><div className="dd-info"><LockKeyhole/><p>Atendimento por conta · Em desenvolvimento.</p></div></div>;
  if(page==='Multiplayer')return <>
    <div className="dd-strip" style={{backgroundImage:'linear-gradient(90deg,#091b32ee,transparent), url('+image('cidade')+')'}}>
      <span className="dd-status">Acesso experimental</span>
      <h2>Construa em uma cidade compartilhada</h2>
      <p>Crie uma sala ou entre com o código de um amigo pelo painel de salas do jogo.</p>
      <div className="dd-actions">{openMultiplayer && <button className="dd-btn gold" onClick={openMultiplayer}><Users size={17}/> Abrir painel de salas</button>}</div>
    </div>
    <div className="dd-panel">
      <h2>Como conectar</h2>
      <p>Use Abas Locais para testar no mesmo navegador. Para outros computadores, selecione Rede / Online e informe o endereço do servidor multiplayer.</p>
      <p>As salas do servidor experimental ficam em memória. O salvamento compartilhado permanente será tratado em uma próxima etapa.</p>
    </div>
  </>;
  return null;
}
