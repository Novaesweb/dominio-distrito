import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Kit de ícones tridimensionais coloridos exclusivos do Domínio dos Distritos.
 * Estética de city-builder comercial (gradiente + volume + brilho especular + sombra suave).
 */

export const IconStarLevel: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-star" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="52%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
    </defs>
    <path
      d="M16 2.5L20.1 10.6L29 11.9L22.5 18.2L24.1 27.1L16 22.8L7.9 27.1L9.5 18.2L3 11.9L11.9 10.6Z"
      fill="url(#g-star)"
      stroke="#fef9c3"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M16 4.8L18.8 11.1L25.8 12.1L16 14.5Z" fill="#fffbeb" opacity="0.45" />
  </svg>
);

export const IconCitizens: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-cit1" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#67e8f9" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
      <linearGradient id="g-cit2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#6ee7b7" />
        <stop offset="100%" stopColor="#059669" />
      </linearGradient>
    </defs>
    {/* Pessoa de trás */}
    <circle cx="21.5" cy="11" r="4" fill="url(#g-cit1)" stroke="#cffafe" strokeWidth="1" />
    <path d="M15.5 26C15.5 20.5 18.5 17.5 22 17.5C25.5 17.5 28.5 20.5 28.5 26Z" fill="url(#g-cit1)" stroke="#a5f3fc" strokeWidth="1" />
    {/* Pessoa da frente */}
    <circle cx="12.5" cy="10" r="4.8" fill="url(#g-cit2)" stroke="#d1fae5" strokeWidth="1.2" />
    <path d="M4.5 27.5C4.5 21 8 17.5 12.5 17.5C17 17.5 20.5 21 20.5 27.5Z" fill="url(#g-cit2)" stroke="#a7f3d0" strokeWidth="1.2" />
    <ellipse cx="11" cy="8.5" rx="1.6" ry="1" fill="#ecfdf5" opacity="0.55" />
  </svg>
);

export const IconCoinsGold: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-coin" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="50%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
    </defs>
    <ellipse cx="13" cy="23" rx="9" ry="4" fill="#92400e" />
    <ellipse cx="13" cy="21" rx="9" ry="4" fill="url(#g-coin)" stroke="#fef3c7" strokeWidth="1" />
    <ellipse cx="13" cy="16.5" rx="9" ry="4" fill="url(#g-coin)" stroke="#fef3c7" strokeWidth="1" />
    <circle cx="21" cy="14" r="7.5" fill="url(#g-coin)" stroke="#fef9c3" strokeWidth="1.3" />
    <circle cx="21" cy="14" r="5" fill="none" stroke="#b45309" strokeWidth="1" opacity="0.7" />
    <text x="21" y="17.2" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#78350f">
      $
    </text>
  </svg>
);

export const IconEnergyBolt: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(250,204,21,0.45)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-bolt" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fef9c3" />
        <stop offset="45%" stopColor="#facc15" />
        <stop offset="100%" stopColor="#ea580c" />
      </linearGradient>
    </defs>
    <path
      d="M18.5 2.5L6.5 17.5H15L12.5 29.5L25.5 14H17L18.5 2.5Z"
      fill="url(#g-bolt)"
      stroke="#fefce8"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconWaterDrop: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(56,189,248,0.45)]`} aria-hidden="true">
    <defs>
      <radialGradient id="g-drop" cx="35%" cy="35%" r="70%">
        <stop offset="0%" stopColor="#e0f2fe" />
        <stop offset="40%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#0369a1" />
      </radialGradient>
    </defs>
    <path
      d="M16 3C16 3 6.5 13.8 6.5 20C6.5 25.3 10.8 29 16 29C21.2 29 25.5 25.3 25.5 20C25.5 13.8 16 3 16 3Z"
      fill="url(#g-drop)"
      stroke="#bae6fd"
      strokeWidth="1.2"
    />
    <ellipse cx="12.5" cy="18.5" rx="2.2" ry="3.8" transform="rotate(-18 12.5 18.5)" fill="#ffffff" opacity="0.55" />
  </svg>
);

export const IconSewagePipe: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-pipe" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#5eead4" />
        <stop offset="55%" stopColor="#0d9488" />
        <stop offset="100%" stopColor="#115e59" />
      </linearGradient>
    </defs>
    <rect x="4" y="11" width="24" height="10" rx="3" fill="url(#g-pipe)" stroke="#99f6e4" strokeWidth="1.2" />
    <rect x="3" y="9" width="5" height="14" rx="2" fill="#2dd4bf" stroke="#ccfbf1" strokeWidth="1.1" />
    <rect x="24" y="9" width="5" height="14" rx="2" fill="#2dd4bf" stroke="#ccfbf1" strokeWidth="1.1" />
    <path d="M10 14H22" stroke="#ccfbf1" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
  </svg>
);

export const IconWasteRecycle: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-rec" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#86efac" />
        <stop offset="100%" stopColor="#15803d" />
      </linearGradient>
    </defs>
    <rect x="7" y="10" width="18" height="18" rx="3" fill="url(#g-rec)" stroke="#dcfce7" strokeWidth="1.2" />
    <rect x="5" y="6.5" width="22" height="4.5" rx="2" fill="#4ade80" stroke="#dcfce7" strokeWidth="1.1" />
    <rect x="12" y="3.5" width="8" height="3.5" rx="1.5" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1" />
    <path d="M12 15V23M16 15V23M20 15V23" stroke="#dcfce7" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
  </svg>
);

export const IconHappinessFace: React.FC<IconProps & { level?: 'good' | 'mid' | 'bad' }> = ({
  className = 'w-5 h-5',
  level = 'good',
}) => {
  const topCol = level === 'good' ? '#86efac' : level === 'mid' ? '#fde047' : '#fda4af';
  const botCol = level === 'good' ? '#16a34a' : level === 'mid' ? '#d97706' : '#e11d48';
  const strokeCol = level === 'good' ? '#dcfce7' : level === 'mid' ? '#fef9c3' : '#ffe4e6';
  const mouth =
    level === 'good' ? 'M10.5 18.5C12 22 20 22 21.5 18.5' : level === 'mid' ? 'M11 20H21' : 'M11 21.5C13 18.5 19 18.5 21 21.5';
  const gid = `g-hap-${level}`;
  return (
    <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={topCol} />
          <stop offset="100%" stopColor={botCol} />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="12.5" fill={`url(#${gid})`} stroke={strokeCol} strokeWidth="1.3" />
      <circle cx="11.8" cy="13.2" r="1.8" fill="#0f172a" />
      <circle cx="20.2" cy="13.2" r="1.8" fill="#0f172a" />
      <path d={mouth} fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
};

export const IconBellAlert: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-bell" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="55%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
    </defs>
    <path
      d="M16 4C11 4 8 8 8 13.5V19L5.5 22.5H26.5L24 19V13.5C24 8 21 4 16 4Z"
      fill="url(#g-bell)"
      stroke="#fef9c3"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <circle cx="16" cy="25.5" r="3" fill="#d97706" stroke="#fef08a" strokeWidth="1" />
  </svg>
);

export const IconGearSettings: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-gear" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#e2e8f0" />
        <stop offset="55%" stopColor="#94a3b8" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
    </defs>
    <path
      d="M13.5 3.5H18.5L19.4 7C20.5 7.4 21.5 8 22.4 8.7L25.8 7.5L28.3 11.8L25.6 14.3C25.8 15.4 25.8 16.6 25.6 17.7L28.3 20.2L25.8 24.5L22.4 23.3C21.5 24 20.5 24.6 19.4 25L18.5 28.5H13.5L12.6 25C11.5 24.6 10.5 24 9.6 23.3L6.2 24.5L3.7 20.2L6.4 17.7C6.2 16.6 6.2 15.4 6.4 14.3L3.7 11.8L6.2 7.5L9.6 8.7C10.5 8 11.5 7.4 12.6 7L13.5 3.5Z"
      fill="url(#g-gear)"
      stroke="#f8fafc"
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <circle cx="16" cy="16" r="5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.5" />
  </svg>
);

/* ===== Left Rail 3D Progression Icons ===== */

export const IconMissionsTarget: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]`} aria-hidden="true">
    <circle cx="16" cy="16" r="12.5" fill="#ef4444" stroke="#fecaca" strokeWidth="1.3" />
    <circle cx="16" cy="16" r="8.5" fill="#f8fafc" />
    <circle cx="16" cy="16" r="4.8" fill="#dc2626" />
    <circle cx="16" cy="16" r="2" fill="#facc15" />
    <path d="M22 10L28 4M28 4H24M28 4V8" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconAchievementsTrophy: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-trophy" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="55%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
    </defs>
    <path d="M8 7H4.5C4.5 12 6.5 15 10 15.5M24 7H27.5C27.5 12 25.5 15 22 15.5" fill="none" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M8.5 5.5H23.5V12.5C23.5 17 20.2 20.5 16 20.5C11.8 20.5 8.5 17 8.5 12.5V5.5Z" fill="url(#g-trophy)" stroke="#fef9c3" strokeWidth="1.2" />
    <rect x="13.5" y="20" width="5" height="4.5" fill="#d97706" />
    <rect x="9.5" y="24" width="13" height="3.5" rx="1.5" fill="url(#g-trophy)" stroke="#fef08a" strokeWidth="1" />
  </svg>
);

export const IconRewardsGift: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-gift" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fb7185" />
        <stop offset="100%" stopColor="#be123c" />
      </linearGradient>
    </defs>
    <rect x="6" y="13" width="20" height="14.5" rx="2.5" fill="url(#g-gift)" stroke="#fecdd3" strokeWidth="1.1" />
    <rect x="4.5" y="9.5" width="23" height="4.8" rx="2" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1.1" />
    <rect x="13.8" y="9.5" width="4.4" height="18" fill="#facc15" />
    <path d="M16 9.5C13 5 8.5 6 10 9.5M16 9.5C19 5 23.5 6 22 9.5" fill="none" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const IconEventsCalendar: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]`} aria-hidden="true">
    <rect x="4.5" y="6.5" width="23" height="21" rx="3.5" fill="#1e3a8a" stroke="#93c5fd" strokeWidth="1.2" />
    <path d="M4.5 10C4.5 8 6 6.5 8 6.5H24C26 6.5 27.5 8 27.5 10V13H4.5V10Z" fill="#ec4899" />
    <rect x="9.5" y="3.5" width="2.8" height="5.5" rx="1.4" fill="#f8fafc" />
    <rect x="19.7" y="3.5" width="2.8" height="5.5" rx="1.4" fill="#f8fafc" />
    <path d="M16 15.5L17.6 18.8L21.2 19.3L18.6 21.8L19.2 25.2L16 23.5L12.8 25.2L13.4 21.8L10.8 19.3L14.4 18.8Z" fill="#fde047" />
  </svg>
);

/* ===== Right Rail 3D Map Tools Icons ===== */

export const IconMapFold: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <polygon points="3.5,8 11.5,5 11.5,24 3.5,27" fill="#34d399" stroke="#d1fae5" strokeWidth="1.1" strokeLinejoin="round" />
    <polygon points="11.5,5 20.5,8 20.5,27 11.5,24" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.1" strokeLinejoin="round" />
    <polygon points="20.5,8 28.5,5 28.5,24 20.5,27" fill="#4ade80" stroke="#dcfce7" strokeWidth="1.1" strokeLinejoin="round" />
    <circle cx="16" cy="14" r="2.6" fill="#facc15" stroke="#ffffff" strokeWidth="1" />
  </svg>
);

export const IconLayersEye: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <polygon points="16,18 28,22.5 16,27 4,22.5" fill="#6366f1" stroke="#c7d2fe" strokeWidth="1" />
    <polygon points="16,12.5 28,17 16,21.5 4,17" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1" />
    <polygon points="16,7 28,11.5 16,16 4,11.5" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1.1" />
  </svg>
);

export const IconTerrainShovel: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <path d="M3 25L12.5 10L18.5 18.5L22.5 13L29 25Z" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M9.5 14.8L12.5 10L15.2 14L12.5 15.5Z" fill="#f8fafc" />
    <circle cx="23.5" cy="8.5" r="3.2" fill="#facc15" />
  </svg>
);

export const IconMoveCross: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <path
      d="M16 4L20.5 9H17.8V14.2H23V11.5L28 16L23 20.5V17.8H17.8V23H20.5L16 28L11.5 23H14.2V17.8H9V20.5L4 16L9 11.5V14.2H14.2V9H11.5L16 4Z"
      fill="#38bdf8"
      stroke="#e0f2fe"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconDemolishHammer: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]`} aria-hidden="true">
    <rect x="6" y="10" width="20" height="17" rx="3" fill="#ef4444" stroke="#fecaca" strokeWidth="1.2" />
    <rect x="4.5" y="6.5" width="23" height="4.2" rx="1.8" fill="#f87171" stroke="#fee2e2" strokeWidth="1.1" />
    <rect x="12" y="3.5" width="8" height="3.2" rx="1.3" fill="#dc2626" />
    <path d="M12 15L20 23M20 15L12 23" stroke="#fff1f2" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

/* ===== Bottom Dock 3D Category Icons ===== */

export const IconBuildHelmet: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]`} aria-hidden="true">
    <defs>
      <linearGradient id="g-helm" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fef9c3" />
        <stop offset="55%" stopColor="#facc15" />
        <stop offset="100%" stopColor="#d97706" />
      </linearGradient>
    </defs>
    <path d="M6 19C6 12 10.2 7.5 16 7.5C21.8 7.5 26 12 26 19Z" fill="url(#g-helm)" stroke="#78350f" strokeWidth="1.3" />
    <rect x="13.5" y="6" width="5" height="11" rx="2" fill="#fef08a" stroke="#92400e" strokeWidth="1.1" />
    <rect x="3.5" y="18.5" width="25" height="4.5" rx="2.2" fill="#f59e0b" stroke="#78350f" strokeWidth="1.3" />
  </svg>
);

export const IconHouse3D: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <polygon points="16,4 28.5,14.5 25.5,14.5 25.5,27 6.5,27 6.5,14.5 3.5,14.5" fill="#fef3c7" stroke="#fde68a" strokeWidth="1" />
    <polygon points="16,3.5 29,14.5 3,14.5" fill="#ef4444" stroke="#fecaca" strokeWidth="1.2" strokeLinejoin="round" />
    <rect x="13.5" y="18.5" width="5" height="8.5" rx="1" fill="#b45309" />
    <rect x="8.5" y="17.5" width="3.5" height="3.5" rx="0.6" fill="#38bdf8" />
    <rect x="20" y="17.5" width="3.5" height="3.5" rx="0.6" fill="#38bdf8" />
  </svg>
);

export const IconShop3D: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <rect x="5.5" y="12" width="21" height="15" rx="2" fill="#60a5fa" stroke="#dbeafe" strokeWidth="1.1" />
    <path d="M4 13L7 6.5H25L28 13Z" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M10 6.5L9 13M16 6.5V13M22 6.5L23 13" stroke="#fff1f2" strokeWidth="2.1" />
    <rect x="9" y="17.5" width="7" height="6" rx="1" fill="#fef08a" />
    <rect x="18.5" y="17.5" width="5" height="9.5" rx="1" fill="#1e3a8a" />
  </svg>
);

export const IconFactory3D: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <rect x="21" y="5" width="4.5" height="12" rx="1" fill="#cbd5e1" stroke="#f8fafc" strokeWidth="1" />
    <rect x="21" y="7.5" width="4.5" height="2.2" fill="#ef4444" />
    <path d="M4.5 27V13L12.5 17.5V13L20.5 17.5V14H27.5V27Z" fill="#f97316" stroke="#ffedd5" strokeWidth="1.1" strokeLinejoin="round" />
    <rect x="8" y="20" width="3.5" height="3.5" rx="0.5" fill="#fef08a" />
    <rect x="14" y="20" width="3.5" height="3.5" rx="0.5" fill="#fef08a" />
    <rect x="20" y="20" width="4" height="7" rx="0.8" fill="#1e293b" />
  </svg>
);

export const IconServices3D: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <polygon points="16,4 28,11 4,11" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.1" strokeLinejoin="round" />
    <rect x="6" y="11" width="20" height="13.5" fill="#e2e8f0" stroke="#ffffff" strokeWidth="1" />
    <rect x="4" y="24" width="24" height="3.5" rx="1.2" fill="#0284c7" />
    <rect x="9" y="13.5" width="2.5" height="9" rx="0.8" fill="#64748b" />
    <rect x="14.75" y="13.5" width="2.5" height="9" rx="0.8" fill="#64748b" />
    <rect x="20.5" y="13.5" width="2.5" height="9" rx="0.8" fill="#64748b" />
  </svg>
);

export const IconLeisure3D: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <circle cx="16" cy="14" r="9.5" fill="none" stroke="#f472b6" strokeWidth="2.4" />
    <circle cx="16" cy="14" r="3" fill="#facc15" />
    <path d="M16 4.5V23.5M6.5 14H25.5M9.5 7.5L22.5 20.5M22.5 7.5L9.5 20.5" stroke="#fbcfe8" strokeWidth="1.2" />
    <path d="M11 27.5L16 14L21 27.5" fill="none" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="16" cy="4.5" r="2.2" fill="#facc15" />
    <circle cx="25.5" cy="14" r="2.2" fill="#38bdf8" />
    <circle cx="6.5" cy="14" r="2.2" fill="#34d399" />
  </svg>
);

export const IconRoad3D: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <polygon points="11,5 21,5 28,27 4,27" fill="#475569" stroke="#cbd5e1" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M16 7.5V11.5M16 14.5V19M16 22V25.5" stroke="#facc15" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const IconNature3D: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <rect x="14.2" y="19" width="3.6" height="9" rx="1.2" fill="#92400e" />
    <circle cx="16" cy="12" r="8" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1.1" />
    <circle cx="10.5" cy="16.5" r="5.2" fill="#16a34a" stroke="#86efac" strokeWidth="1" />
    <circle cx="21.5" cy="16.5" r="5.2" fill="#4ade80" stroke="#dcfce7" strokeWidth="1" />
    <circle cx="13.5" cy="9.5" r="1.8" fill="#facc15" />
    <circle cx="19" cy="12.5" r="1.6" fill="#fde047" />
  </svg>
);

export const IconMoreGrid3D: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]`} aria-hidden="true">
    <rect x="5" y="5" width="9.5" height="9.5" rx="2.5" fill="#facc15" stroke="#fef9c3" strokeWidth="1.1" />
    <rect x="17.5" y="5" width="9.5" height="9.5" rx="2.5" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.1" />
    <rect x="5" y="17.5" width="9.5" height="9.5" rx="2.5" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1.1" />
    <rect x="17.5" y="17.5" width="9.5" height="9.5" rx="2.5" fill="#a855f7" stroke="#f3e8ff" strokeWidth="1.1" />
  </svg>
);
