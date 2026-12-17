import React, { useState } from 'react';
import { CalendarCheck2, Coins, Gift, Sparkles, X } from 'lucide-react';
import {
  DAILY_REWARD_TIERS,
  canClaimDailyReward,
  getNextDailyReward,
  loadDailyRewardState,
  markDailyRewardClaimed,
} from '../data/dailyRewards';
import { formatUrbanCredits } from '../data/economyCatalog';
import { triggerHaptic } from '../engine/haptics';
import { playSound } from '../engine/soundEngine';
import { useGameStore } from '../store/useGameStore';

export const DailyRewardModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [claimedToday, setClaimedToday] = useState<boolean>(() => !canClaimDailyReward());
  const grantCityXp = useGameStore((s) => s.grantCityXp);
  const pushNotification = useGameStore((s) => s.pushNotification);
  const uiHidden = useGameStore((s) => s.uiHidden);

  const busy = useGameStore(s => s.showBuildMenu || s.showMainMenuModal || s.showSettingsModal ||
    s.showCityHallModal || s.showMultiplayerModal || s.showNewspaperModal || s.showRulesModal ||
    s.showNotificationsCenter || s.showEconomyLedgerModal || s.showConstructionCenter ||
    Boolean(s.selectedTile || s.activeCityEvent) || s.toolMode !== 'select');

  React.useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', dismiss, true);
    return () => window.removeEventListener('keydown', dismiss, true);
  }, [open]);

  if (uiHidden || claimedToday || busy) return null;
  if (!open) return (
    <button type="button" aria-label="Abrir recompensa diária" title="Recompensa diária"
      onClick={() => setOpen(true)}
      className="fixed left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full border border-amber-200/60 bg-[#172437]/95 px-3 py-2 text-xs font-bold text-amber-200 shadow-lg cursor-pointer hover:bg-[#28405d]"
      style={{top:'calc(env(safe-area-inset-top, 0px) + 72px)'}}>
      <Gift size={18}/><span className="hidden sm:inline">Bônus diário</span>
    </button>
  );

  const state = loadDailyRewardState();
  const nextReward = getNextDailyReward();

  const handleClaim = () => {
    if (claimedToday || !canClaimDailyReward()) {
      setClaimedToday(true);
      setOpen(false);
      return;
    }
    const reward = markDailyRewardClaimed();
    useGameStore.setState((s) => ({
      economy: {
        ...s.economy,
        money: s.economy.money + reward.credits,
      },
    }));
    grantCityXp(reward.xp, `Recompensa Diária (Dia ${reward.day})`);
    playSound('upgrade');
    triggerHaptic('level_up');
    pushNotification(
      'success',
      `🎁 Bônus Diário Resgatado!`,
      `+${formatUrbanCredits(reward.credits)} e +${reward.xp} XP adicionados à cidade.`
    );
    setClaimedToday(true);
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Recompensa Diária do Prefeito"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-300/35 bg-[#0d192e] text-slate-100 shadow-2xl max-h-[92dvh] overflow-y-auto">
        <div className="px-4 py-3.5 bg-gradient-to-r from-amber-500/20 via-amber-400/10 to-sky-500/15 border-b border-amber-300/25 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-sm font-black text-amber-100">Recompensa Diária do Prefeito</h2>
              <p className="text-[11px] text-slate-300">
                Dia {state.streakDay} de 7 • {nextReward.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            autoFocus aria-label="Fechar recompensa diária"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-4 gap-1.5">
            {DAILY_REWARD_TIERS.map((tier) => {
              const isCurrent = tier.day === state.streakDay;
              const isPast = tier.day < state.streakDay;
              return (
                <div
                  key={tier.day}
                  className={`rounded-xl p-2 text-center border ${
                    isCurrent
                      ? 'border-amber-400 bg-amber-500/20 shadow-md'
                      : isPast
                        ? 'border-emerald-500/35 bg-emerald-950/30 opacity-75'
                        : 'border-slate-700/70 bg-slate-900/60 opacity-80'
                  } ${tier.day === 7 ? 'col-span-2' : ''}`}
                >
                  <div className="text-[10px] font-bold text-slate-300 flex items-center justify-center gap-1">
                    {isPast && <CalendarCheck2 className="w-3 h-3 text-emerald-400" />}
                    <span>Dia {tier.day}</span>
                  </div>
                  <div className="text-xs font-black text-amber-200 mt-0.5">
                    +{formatUrbanCredits(tier.credits)}
                  </div>
                  <div className="text-[10px] text-sky-300 font-semibold">+{tier.xp} XP</div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleClaim}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 text-xs font-black flex items-center justify-center gap-2 shadow-lg cursor-pointer transition"
          >
            <Coins className="w-4 h-4" />
            <span>
              Resgatar +{formatUrbanCredits(nextReward.credits)} e +{nextReward.xp} XP
            </span>
            <Sparkles className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
