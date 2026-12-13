import { Suspense, lazy, useState } from 'react';
import { ArrowRight, Box, Building2, Coins, Flag, Map, MapPin, Play, Search, ShieldCheck, Smile, Users, Zap, Camera, Trophy, Bell, Gift } from 'lucide-react';
import { BUILDINGS } from '../data/buildings';
import { hasPremiumProduct } from '../engine/premiumStore';
import { getBuildingPrice, getBuildingRequiredLevel } from '../data/economyCatalog';
import { getExpansionSectors, getStarterSectorIds } from '../engine/territorialExpansion';
import { computeAchievements } from '../engine/saveSystem';
import type { CitySummary } from '../engine/saveSystem';
import type { Page } from './catalog';
import { islandMap } from './catalog';
import { collectNotices } from './notices';
import type { BuildingDefinition } from '../types/game';

const Model3DViewerModal = lazy(() => import('../components/Model3DViewerModal').then((m) => ({ default: m.Model3DViewerModal })));

const fmt = (value: number) => value.toLocaleString('pt-BR');
const time = (value: string) => new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const nameOfCategory: Record<string, string> = { residential:'Moradias', megastructures:'Megaconstruções', commercial:'Comércio', industrial:'Indústria', services:'Serviços públicos', leisure:'Lazer', infrastructure:'Infraestrutura', military:'Segurança e defesa', decoration:'Decoração' };
const subcategory: Record<string,string> = { roads:'Vias', railway:'Ferrovia', transport:'Transporte', energy:'Energia', water:'Água', sewage:'Esgoto', waste:'Resíduos', telecom:'Telecomunicações' };
const category = (b: typeof BUILDINGS[number]) => b.category === 'infrastructure' && b.infraSubcategory ? subcategory[b.infraSubcategory] : nameOfCategory[b.category];
export function Dashboard({cities,go,open}:{cities:CitySummary[];go:(p:Page)=>void;open:(id:string)=>void}) {
  const last=cities[0];
  const achievements=computeAchievements();
  const tiles = [
    { label:'Habitantes', value:fmt(cities.reduce((v,c)=>v+c.population,0)), Icon:Users },
    { label:'Construções', value:fmt(cities.reduce((v,c)=>v+c.count,0)), Icon:Building2 },
    { label:'Cidades salvas', value:fmt(cities.length), Icon:MapPin },
    { label:'Conquistas', value:`${achievements.filter(a=>a.unlocked).length}/${achievements.length}`, Icon:Trophy },
  ];
  return <section className="dd-dashboard"><div className="dd-section-heading"><div><span className="dd-eyebrow">ADMINISTRAÇÃO MUNICIPAL</span><h2>Painel do prefeito</h2></div><button className="dd-btn" onClick={()=>go('Perfil do jogador')}>Meu perfil <ArrowRight size={15}/></button></div>
    <div className="dd-activity-stats">{tiles.map(({label,value,Icon})=><div key={label} className="dd-panel dd-activity-stat"><Icon size={19} className="dd-gold"/><small>{label}</small><strong>{value}</strong></div>)}</div>
    {last ? <div className="dd-mayor-grid"><article className="dd-panel dd-mayor-city"><div className="dd-section-heading"><div><span className="dd-eyebrow">ÚLTIMA CIDADE</span><h3>{last.name}</h3></div><span className="dd-status available">Nível {last.level}</span></div>{last.thumbnail && <img className="dd-mayor-thumb" src={last.thumbnail} alt={`Captura salva de ${last.name}`}/>}
       <div className="dd-mayor-metrics"><div><Coins size={18}/><small>Saldo</small><b>{last.free?'Ilimitado':fmt(last.money)}</b></div><div><Smile size={18}/><small>Felicidade</small><b>{last.happiness===undefined?'—':`${Math.round(last.happiness)}%`}</b></div><div><Map size={18}/><small>Áreas liberadas</small><b>{last.unlockedSectors}/{last.totalSectors}</b></div></div><progress aria-label="Território liberado" value={last.unlockedSectors} max={Math.max(1,last.totalSectors)}/><p>Último salvamento: {time(last.saved)}</p><div className="dd-actions"><button className="dd-btn gold" onClick={()=>open(last.id)}><Play size={15}/> Continuar</button><button className="dd-btn" onClick={()=>go('Mapa regional')}>Mapa regional</button></div></article><article className="dd-panel"><div className="dd-section-heading"><h3>Radar da cidade</h3><Bell size={18}/></div><Notifications cities={[last]} go={go} compact/></article></div> : <div className="dd-info"><Flag/><div><strong>Seu primeiro município espera por você</strong><p>Os indicadores municipais aparecerão após o primeiro salvamento.</p></div><button className="dd-btn gold" onClick={()=>go('Novo jogo')}>Criar cidade</button></div>}
    <div className="dd-dashboard-links">{([['Missões diárias',Flag,'Ganhe créditos por objetivos reais'],['Mapa regional',Map,'Planeje sua expansão'],['Catálogo de construções',Building2,'Conheça todos os empreendimentos'],['Galeria',Camera,'Veja suas capturas salvas']] as const).map(([label,Icon,description])=><button key={label} onClick={()=>go(label)}><Icon size={22}/><div><strong>{label}</strong><small>{description}</small></div><ArrowRight size={16}/></button>)}</div>
  </section>;
}
export function Notifications({cities,go,compact=false}:{cities:CitySummary[];go:(p:Page)=>void;compact?:boolean}){
 const notices=collectNotices(cities);
 return <div className={'dd-notice-list'+(compact?' compact-notices':'')}>{notices.length?notices.slice(0,compact?5:25).map((n,i)=><button key={`${n.title}-${i}`} onClick={()=>go(n.page)}><span className={'dd-notice-icon '+n.type}>{n.type==='warn'?<Zap size={16}/>:n.type==='reward'?<Gift size={16}/>:<ShieldCheck size={16}/>}</span><span><strong>{n.title}</strong><small>{n.desc}</small></span><ArrowRight size={14}/></button>):<p>Sem avisos no momento. Os dados aparecem quando suas cidades forem salvas.</p>}</div>;
}
export function RegionMap({cities,open,create}:{cities:CitySummary[];open:(id:string)=>void;create:()=>void}){
 const [selected,setSelected]=useState(cities[0]?.id??''); const [tile,setTile]=useState('');
 const city=cities.find(c=>c.id===selected)??cities[0]; const size=city?.size??islandMap.size;
 const sectors=getExpansionSectors(size); const unlocked=new Set(city?.unlockedSectorIds??getStarterSectorIds(size));
 const chosen=sectors.find(s=>s.id===tile)??sectors.find(s=>unlocked.has(s.id))??sectors[0]; const cols=Math.max(...sectors.map(s=>s.col))+1;
 const neighbor=(s:typeof chosen)=>sectors.some(o=>unlocked.has(o.id)&&Math.abs(o.row-s.row)+Math.abs(o.col-s.col)===1);
 return <><div className="dd-strip dd-region-banner"><span className="dd-eyebrow">PLANEJAMENTO TERRITORIAL</span><h2>{city?.name??islandMap.name}</h2><p>{size} × {size} lotes · {fmt(size*size)} células · {sectors.length} setores de expansão</p></div>{cities.length>0&&<div className="dd-filters"><label>Cidade<select value={city?.id} onChange={e=>{setSelected(e.target.value);setTile('');}}>{cities.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>}
 <div className="dd-region-layout"><section className="dd-panel"><div className="dd-section-heading"><h3>Terrenos da região</h3><span className="dd-status available">{unlocked.size}/{sectors.length}</span></div><div className="dd-region-grid" style={{gridTemplateColumns:`repeat(${cols},minmax(0,1fr))`}}>{sectors.map(s=><button key={s.id} aria-label={`${s.name}: ${unlocked.has(s.id)?'liberado':'bloqueado'}`} title={s.name} aria-pressed={chosen.id===s.id} className={`${unlocked.has(s.id)?'owned':neighbor(s)?'adjacent':'locked'} ${chosen.id===s.id?'selected':''}`} onClick={()=>setTile(s.id)}>{cols===12?`${String.fromCharCode(65+s.row)}${s.col+1}`:s.name}</button>)}</div><div className="dd-region-legend"><span><i className="owned"/> Liberado</span><span><i className="adjacent"/> Vizinho</span><span><i className="locked"/> Bloqueado</span></div><p>Visão esquemática dos setores. O terreno real e as regras de compra são consultados no mapa da partida.</p></section>
 <article className="dd-panel"><MapPin className="dd-gold"/><h2>{chosen.name}</h2><span className={'dd-status '+(unlocked.has(chosen.id)?'available':'')}>{unlocked.has(chosen.id)?'Já liberado':neighbor(chosen)?'Terreno vizinho':'Expansão futura'}</span><dl><dt>Área</dt><dd>{chosen.width} × {chosen.height}</dd><dt>Classe</dt><dd>{chosen.tierLabel}</dd><dt>Preço base</dt><dd>{city?.free?'Grátis':fmt(chosen.futureRequirements.moneyCost)}</dd><dt>Nível</dt><dd>{chosen.futureRequirements.minLevel}</dd><dt>População</dt><dd>{chosen.futureRequirements.minPopulation}</dd></dl>{city&&<><p>Área terrestre: {fmt(city.landTiles)} lotes · Água: {fmt(city.waterTiles)} lotes</p><button className="dd-btn gold wide" style={{marginTop:16}} onClick={()=>open(city.id)}>Abrir cidade para expandir <ArrowRight size={15}/></button></>}{!city&&<button className="dd-btn gold" onClick={create}>Criar cidade</button>}</article></div></>;
}
export function ConstructionCatalog({cities,collection=false}:{cities:CitySummary[];collection?:boolean}){
 const [query,setQuery]=useState('');const [filter,setFilter]=useState('Todas');const [page,setPage]=useState(1);const [preview3D,setPreview3D]=useState<BuildingDefinition|null>(null);
 const level=Math.max(1,...cities.map(c=>c.level));
 const buildings=BUILDINGS.filter(b=>!b.hiddenFromBuildMenu && (!b.premiumProductId || hasPremiumProduct(b.premiumProductId)));const categories=['Todas',...Array.from(new Set(buildings.map(category)))];
 const normalized=(x:string)=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
 const visible=buildings.filter(b=>(!collection||(!b.comingSoon&&getBuildingRequiredLevel(b)<=level))&&(filter==='Todas'||category(b)===filter)&&normalized(`${b.name} ${b.description}`).includes(normalized(query.trim())));
 const limit=30; const maxPage=Math.max(1,Math.ceil(visible.length/limit)); const current=Math.min(page,maxPage);
 return <><div className="dd-strip dd-catalog-banner"><span className="dd-eyebrow">CATÁLOGO REAL DO JOGO</span><h2>{collection?'Construções liberadas por nível':'Biblioteca de empreendimentos'}</h2><p>{buildings.length} modelos cadastrados. {collection?`Referência: maior nível municipal ${level}. Não inclui compras premium.`:'Consulte os preços base, requisitos de nível e ocupação dos terrenos.'}</p></div><div className="dd-filters"><label><span><Search size={14} style={{display:'inline'}}/> Buscar</span><input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} placeholder="Casa, aeroporto, trem..."/></label><label>Categoria<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(1);}}>{categories.map(c=><option key={c}>{c}</option>)}</select></label></div><p className="dd-catalog-count">{visible.length} resultado(s) · página {current} de {maxPage}</p><div className="dd-catalog-grid">{visible.slice((current-1)*limit,current*limit).map(b=><article className="dd-card dd-catalog-card" key={b.id}><div className="dd-catalog-art">{b.spritePath?<img loading="lazy" src={b.spritePath} alt="" onError={e=>{e.currentTarget.hidden=true;}}/>:<Building2 size={44}/>}</div><div><span className={'dd-status '+(b.comingSoon?'':'available')}>{b.comingSoon?'Em desenvolvimento':category(b)}</span><h3>{b.name}</h3><p>{b.description}</p><dl><dt>Preço base</dt><dd>{fmt(getBuildingPrice(b))}</dd><dt>Nível</dt><dd>{getBuildingRequiredLevel(b)}</dd><dt>Lotes</dt><dd>{b.footprintW??1} × {b.footprintH??1}</dd>{b.populationCap>0&&<><dt>Moradores</dt><dd>{b.populationCap}</dd></>}{b.jobs>0&&<><dt>Empregos</dt><dd>{b.jobs}</dd></>}</dl><button type="button" className="dd-btn" style={{marginTop:10,width:'100%',minHeight:34,padding:'6px 10px',fontSize:12}} onClick={()=>setPreview3D(b)}><Box size={14}/> Ver em 3D</button></div></article>)}</div><Suspense fallback={null}>{preview3D&&<Model3DViewerModal building={preview3D} onClose={()=>setPreview3D(null)}/>}</Suspense>{!visible.length&&<div className="dd-empty">Nenhuma construção encontrada.</div>}<div className="dd-actions dd-catalog-pagination"><button className="dd-btn" disabled={current<=1} onClick={()=>setPage(current-1)}>Anterior</button><strong>{current} / {maxPage}</strong><button className="dd-btn" disabled={current>=maxPage} onClick={()=>setPage(current+1)}>Próxima</button></div></>;
}



