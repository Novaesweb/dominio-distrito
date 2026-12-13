import { computeAchievements, getCityChallenges } from '../engine/saveSystem';
import type { CitySummary } from '../engine/saveSystem';
import type { Page } from './catalog';
const fmt = (value: number) => value.toLocaleString('pt-BR');
const time = (value: string) => new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export function collectNotices(cities:CitySummary[]) {
 const result: {title:string;desc:string;page:Page;type:string}[]=[];
 for(const c of cities){
   if(!c.free && c.alerts.power)result.push({title:`${c.name} · Energia`,desc:`${fmt(c.alerts.power)} imóveis sem energia.`,page:'Minha cidade',type:'warn'});
   if(!c.free && c.alerts.water)result.push({title:`${c.name} · Água`,desc:`${fmt(c.alerts.water)} imóveis sem abastecimento.`,page:'Minha cidade',type:'warn'});
   if(!c.free && c.alerts.road)result.push({title:`${c.name} · Acesso`,desc:`${fmt(c.alerts.road)} imóveis sem conexão viária.`,page:'Minha cidade',type:'warn'});
   const ready=getCityChallenges(c.id).filter(v=>v.available&&!v.claimed);
   if(ready.length)result.push({title:`${c.name} · Recompensas`,desc:`${ready.length} objetivo(s) pronto(s) para resgatar.`,page:ready.some(v=>v.kind==='daily')?'Missões diárias':'Eventos',type:'reward'});
 }
 const done=computeAchievements().filter(a=>a.unlocked).length;
 if(done)result.push({title:'Conquistas desbloqueadas',desc:`${done} medalha(s) em sua coleção.`,page:'Conquistas',type:'reward'});
 if(cities[0])result.push({title:`${cities[0].name} · Progresso salvo`,desc:time(cities[0].saved),page:'Minha cidade',type:'save'});
 return result;
}
export function noticeCount(cities:CitySummary[]){return collectNotices(cities).length;}

