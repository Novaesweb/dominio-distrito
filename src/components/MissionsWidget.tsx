import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Coins, Gift, Sparkles, X } from 'lucide-react';
import { evaluateCityMissions } from '../engine/missions';
import { useGameStore } from '../store/useGameStore';
import {
  IconAchievementsTrophy,
  IconEventsCalendar,
  IconMissionsTarget,
  IconRewardsGift,
} from './GameHudIcons';

type LeftTab = 'missions' | 'achievements' | 'rewards' | 'events' | null;

const MILESTONE_LABELS: Record<string, { title: string; desc: string }> = {
  pop_10: { title: 'Primeiros Moradores', desc: 'Atingiu 10 habitantes na cidade.' },
  pop_50: { title: 'Vila em Crescimento', desc: 'Atingiu 50 habitantes.' },
  pop_100: { title: 'Bairro Próspero', desc: 'Atingiu 100 habitantes.' },
  pop_250: { title: 'Centro Urbano', desc: 'Atingiu 250 habitantes.' },
  pop_500: { title: 'Cidade Movimentada', desc: 'Atingiu 500 habitantes.' },
  pop_1000: { title: 'Metrópole Regional', desc: 'Ultrapassou 1.000 habitantes.' },
};

export const MissionsWidget: React.FC = () => {
  const uiHidden = useGameStore((s) => s.uiHidden);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const survival = useGameStore((s) => s.cityMode === 'survival');
  const reports = useGameStore((s) => survival ? s.infraSim.reports : undefined);
  const showBuildMenu = useGameStore((s) => s.showBuildMenu);
  const buildings = useGameStore((s) => s.buildings);
  const economy = useGameStore((s) => s.economy);
  const cityLevel = useGameStore((s) => s.cityLevel);
  const claimedPopulationMilestones = useGameStore((s) => s.claimedPopulationMilestones);
  const claimedMissionIds = useGameStore((s) => s.claimedMissionIds);
  const claimMissionReward = useGameStore((s) => s.claimMissionReward);

  const [collapsed, setCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [activeTab, setActiveTab] = useState<LeftTab>(null);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 768) {
        setCollapsed(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const missions = useMemo(
    () => evaluateCityMissions(buildings, economy, claimedMissionIds, survival, reports),
    [buildings, economy, claimedMissionIds, survival, reports]
  );

  if (uiHidden) return null;

  const claimedCount = missions.filter((m) => m.claimed).length;
  const readyMissions = missions.filter((m) => m.completed && !m.claimed);
  const readyCount = sandboxMode ? 0 : readyMissions.length;
  const unlockedMilestones: string[] = claimedPopulationMilestones ?? [];

  const toggleTab = (tab: Exclude<LeftTab, null>) => {
    setActiveTab((cur) => (cur === tab ? null : tab));
  };

  return (
    <div
      data-testid="missions-widget"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{
        top: 'calc(var(--topbar-h, 56px) + 10px)',
        left: 'max(10px, var(--safe-left, 0px))',
      }}
      className={`fixed z-25 items-start gap-2 pointer-events-none ${
        sandboxMode || showBuildMenu ? 'hidden md:flex' : 'flex'
      }`}
    >
      {/* Coluna vertical de ícones 3D independentes (recolhível) */}
      <div className="pointer-events-auto flex flex-col items-start gap-1.5">
        {collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            data-testid="btn-missions-toggle"
            title="Expandir Missões, Conquistas, Recompensas e Eventos"
            className={`relative game-btn-3d w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer ${
              readyCount > 0 ? 'border-amber-400/80' : ''
            }`}
          >
            <IconMissionsTarget className="w-6 h-6" />
            {readyCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 border border-amber-100 text-slate-950 text-[10px] font-black flex items-center justify-center animate-bounce shadow">
                {readyCount}
              </span>
            )}
            <ChevronRight className="w-3 h-3 text-sky-300 absolute -right-1 bottom-0.5 bg-[#081326] rounded-full" />
          </button>
        ) : (
          <div className="flex flex-col gap-1.5 hud-pop-in">
            {/* 1. Missões */}
            <button
              type="button"
              onClick={() => toggleTab('missions')}
              data-testid="btn-missions-toggle"
              title={`Missões (${claimedCount}/${missions.length})`}
              className={`relative w-12 sm:w-14 py-1.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[48px] ${
                activeTab === 'missions'
                  ? 'game-btn-active'
                  : readyCount > 0
                  ? 'game-btn-gold'
                  : 'game-btn-3d'
              }`}
            >
              <IconMissionsTarget className="w-6 h-6" />
              <span className={`text-[9px] font-extrabold leading-none ${readyCount > 0 && activeTab !== 'missions' ? 'text-slate-950' : 'text-slate-100'}`}>
                Missões
              </span>
              {readyCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 border border-white text-white text-[9px] font-black flex items-center justify-center shadow">
                  {readyCount}
                </span>
              )}
            </button>

            {/* 2. Conquistas */}
            <button
              type="button"
              onClick={() => toggleTab('achievements')}
              data-testid="btn-achievements-toggle"
              title="Conquistas e marcos da cidade"
              className={`relative w-12 sm:w-14 py-1.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[48px] ${
                activeTab === 'achievements' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <IconAchievementsTrophy className="w-6 h-6" />
              <span className="text-[9px] font-extrabold leading-none text-slate-100">Marcos</span>
              {unlockedMilestones.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black flex items-center justify-center shadow">
                  {unlockedMilestones.length}
                </span>
              )}
            </button>

            {/* 3. Recompensas */}
            <button
              type="button"
              onClick={() => toggleTab('rewards')}
              data-testid="btn-rewards-toggle"
              title="Recompensas prontas para resgate"
              className={`relative w-12 sm:w-14 py-1.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[48px] ${
                activeTab === 'rewards' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <IconRewardsGift className="w-6 h-6" />
              <span className="text-[9px] font-extrabold leading-none text-slate-100">Prêmios</span>
              {readyCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
              )}
            </button>

            {/* 4. Eventos */}
            <button
              type="button"
              onClick={() => toggleTab('events')}
              data-testid="btn-events-toggle"
              title="Eventos da cidade"
              className={`relative w-12 sm:w-14 py-1.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-h-[48px] ${
                activeTab === 'events' ? 'game-btn-active' : 'game-btn-3d'
              }`}
            >
              <IconEventsCalendar className="w-6 h-6" />
              <span className="text-[9px] font-extrabold leading-none text-slate-100">Eventos</span>
            </button>

            {/* Botão discreto para recolher a coluna esquerda */}
            <button
              type="button"
              onClick={() => {
                setActiveTab(null);
                setCollapsed(true);
              }}
              title="Recolher barra esquerda"
              className="game-pill w-12 sm:w-14 py-1 rounded-xl flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Painel contextual aberto ao lado da coluna esquerda */}
      {activeTab && (
        <div
          data-testid="missions-panel"
          style={{
            maxHeight: 'calc(100dvh - var(--topbar-h, 56px) - var(--dock-h, 0px) - 86px)',
          }}
          className="pointer-events-auto game-panel-gold hud-pop-in w-72 sm:w-80 max-w-[calc(100vw-5.5rem)] overflow-y-auto custom-scroll rounded-2xl p-3 space-y-2.5"
        >
          {activeTab === 'missions' && (
            <>
              <div className="flex items-center justify-between border-b border-amber-400/20 pb-2">
                <div>
                  <h3 className="text-xs font-black text-white tracking-wide flex items-center gap-1.5">
                    <IconMissionsTarget className="w-4 h-4" />
                    Missões da Cidade
                  </h3>
                  <p className="text-[10px] text-slate-300">
                    {sandboxMode
                      ? 'No Modo Livre as recompensas são desativadas, mas você acompanha o progresso real.'
                      : survival
                      ? 'As metas do primeiro bairro são opcionais e podem ser cumpridas no seu ritmo.'
                      : 'Cumpra metas urbanas e resgate Créditos Urbanos.'}
                  </p>
                </div>
                <button type="button" onClick={() => setActiveTab(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                {missions.map((m) => {
                  const pct = Math.min(100, Math.round((m.current / Math.max(1, m.target)) * 100));
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-2.5 transition ${
                        m.claimed
                          ? 'bg-emerald-950/40 border-emerald-500/30 opacity-80'
                          : m.completed
                          ? 'bg-amber-950/45 border-amber-400/60 shadow-md'
                          : 'bg-[#0b1b36]/85 border-sky-400/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {m.claimed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                            <span className="text-[11px] font-bold text-white truncate">{m.title}</span>
                          </div>
                          <p className="text-[10px] text-slate-300 mt-0.5 leading-snug">{m.description}</p>
                        </div>
                        <span className="shrink-0 flex items-center gap-0.5 text-[10px] font-black text-amber-300 bg-amber-500/15 border border-amber-400/30 px-1.5 py-0.5 rounded-lg tabular-nums">
                          <Coins className="w-2.5 h-2.5" />+{m.rewardMoney.toLocaleString('pt-BR')}
                        </span>
                      </div>

                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              m.claimed ? 'bg-emerald-400' : m.completed ? 'bg-amber-400' : 'bg-sky-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-bold tabular-nums text-slate-300">
                          {m.current}/{m.target}
                        </span>
                      </div>

                      {!sandboxMode && m.completed && !m.claimed && (
                        <button
                          type="button"
                          onClick={() => claimMissionReward(m.id)}
                          data-testid={`claim-mission-${m.id}`}
                          className="mt-2 w-full game-btn-gold py-1.5 px-2 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Gift className="w-3.5 h-3.5" />
                          Resgatar +R$ {m.rewardMoney.toLocaleString('pt-BR')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {activeTab === 'achievements' && (
            <>
              <div className="flex items-center justify-between border-b border-amber-400/20 pb-2">
                <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                  <IconAchievementsTrophy className="w-4 h-4" />
                  Conquistas & Marcos Reais
                </h3>
                <button type="button" onClick={() => setActiveTab(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="game-pill rounded-xl p-2">
                  <div className="text-[10px] text-slate-400">Nível da Cidade</div>
                  <div className="font-black text-amber-300">Nível {cityLevel}</div>
                </div>
                <div className="game-pill rounded-xl p-2">
                  <div className="text-[10px] text-slate-400">Obras Ativas</div>
                  <div className="font-black text-sky-300">{Object.keys(buildings).length}</div>
                </div>
              </div>
              {unlockedMilestones.length === 0 ? (
                <div className="game-pill rounded-xl p-3 text-center text-[11px] text-slate-300">
                  Construa moradias conectadas à rede para desbloquear seus primeiros marcos de população!
                </div>
              ) : (
                <div className="space-y-1.5">
                  {unlockedMilestones.map((id) => {
                    const meta = MILESTONE_LABELS[id] ?? { title: id, desc: 'Marco alcançado na cidade.' };
                    return (
                      <div key={id} className="game-pill rounded-xl p-2 flex items-center gap-2 border-emerald-400/35">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div className="leading-tight">
                          <div className="text-[11px] font-bold text-white">{meta.title}</div>
                          <div className="text-[10px] text-slate-300">{meta.desc}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'rewards' && (
            <>
              <div className="flex items-center justify-between border-b border-amber-400/20 pb-2">
                <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                  <IconRewardsGift className="w-4 h-4" />
                  Recompensas Disponíveis
                </h3>
                <button type="button" onClick={() => setActiveTab(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {sandboxMode ? (
                <div className="game-pill rounded-xl p-3 text-[11px] text-slate-300">
                  Você está no <strong>Modo Livre</strong> com créditos ilimitados. No Modo Gestão, recompensas de metas concluídas aparecem aqui para resgate.
                </div>
              ) : readyMissions.length === 0 ? (
                <div className="game-pill rounded-xl p-3 text-center text-[11px] text-slate-300">
                  Nenhuma recompensa pendente no momento. Complete missões para liberar novos bônus!
                </div>
              ) : (
                <div className="space-y-2">
                  {readyMissions.map((m) => (
                    <div key={m.id} className="game-pill rounded-xl p-2.5 border-amber-400/50 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-white">{m.title}</span>
                        <span className="text-[11px] font-black text-amber-300">
                          +R$ {m.rewardMoney.toLocaleString('pt-BR')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => claimMissionReward(m.id)}
                        className="w-full game-btn-gold py-1.5 rounded-xl text-[11px] font-black cursor-pointer"
                      >
                        Resgatar agora
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'events' && (
            <>
              <div className="flex items-center justify-between border-b border-amber-400/20 pb-2">
                <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                  <IconEventsCalendar className="w-4 h-4" />
                  Eventos da Cidade
                </h3>
                <button type="button" onClick={() => setActiveTab(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="game-pill rounded-xl p-3 space-y-1.5 text-[11px] text-slate-200">
                <div className="flex items-center gap-1.5 text-amber-300 font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Temporadas & Festivais (Em breve)</span>
                </div>
                <p className="text-[10px] text-slate-300 leading-relaxed">
                  Espaço reservado para futuros eventos sazonais, festivais na orla e desafios cooperativos do Domínio dos Distritos.
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
