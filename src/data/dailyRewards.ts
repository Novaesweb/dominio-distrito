export interface DailyRewardTier {
  day: number;
  credits: number;
  xp: number;
  title: string;
}

export const DAILY_REWARD_TIERS: DailyRewardTier[] = [
  { day: 1, credits: 1500, xp: 80, title: 'Boas-vindas do Prefeito' },
  { day: 2, credits: 2200, xp: 110, title: 'Fundo de Obras' },
  { day: 3, credits: 3000, xp: 140, title: 'Incentivo Comercial' },
  { day: 4, credits: 4000, xp: 180, title: 'Expansão dos Bairros' },
  { day: 5, credits: 5200, xp: 220, title: 'Superávit Municipal' },
  { day: 6, credits: 6500, xp: 260, title: 'Metrópole em Alta' },
  { day: 7, credits: 10000, xp: 400, title: 'Grande Prêmio Semanal' },
];

const STORAGE_KEY = 'dd:daily_reward_state_v1';

export interface DailyRewardState {
  lastClaimDate: string | null; // YYYY-MM-DD
  streakDay: number; // 1..7
}

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function loadDailyRewardState(): DailyRewardState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { lastClaimDate: null, streakDay: 1 };
    const parsed = JSON.parse(raw) as Partial<DailyRewardState>;
    const streak =
      typeof parsed.streakDay === 'number' && parsed.streakDay >= 1 && parsed.streakDay <= 7
        ? Math.floor(parsed.streakDay)
        : 1;
    return {
      lastClaimDate: typeof parsed.lastClaimDate === 'string' ? parsed.lastClaimDate : null,
      streakDay: streak,
    };
  } catch {
    return { lastClaimDate: null, streakDay: 1 };
  }
}

export function canClaimDailyReward(): boolean {
  const state = loadDailyRewardState();
  return state.lastClaimDate !== getTodayIso();
}

export function getNextDailyReward(): DailyRewardTier {
  const state = loadDailyRewardState();
  const idx = Math.max(0, Math.min(DAILY_REWARD_TIERS.length - 1, state.streakDay - 1));
  return DAILY_REWARD_TIERS[idx];
}

export function markDailyRewardClaimed(): DailyRewardTier {
  const current = loadDailyRewardState();
  const reward = getNextDailyReward();
  const nextStreak = current.streakDay >= 7 ? 1 : current.streakDay + 1;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        lastClaimDate: getTodayIso(),
        streakDay: nextStreak,
      })
    );
  } catch {
    // ignore quota errors
  }
  return reward;
}
