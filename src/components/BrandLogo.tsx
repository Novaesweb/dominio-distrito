import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Emblema oficial do Domínio dos Distritos:
 * Escudo azul-marinho com borda dourada fina, horizonte isométrico urbano e base esmeralda.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 34, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="Logo oficial Domínio dos Distritos"
    >
      <defs>
        <linearGradient id="ddShieldBg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f2547" />
          <stop offset="100%" stopColor="#071122" />
        </linearGradient>
        <linearGradient id="ddGold" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="ddSky" x1="20" y1="12" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id="ddEmerald" x1="14" y1="42" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>

      {/* Escudo octogonal estratégico */}
      <path
        d="M32 3L55 12V33C55 46.5 45.2 55.8 32 61C18.8 55.8 9 46.5 9 33V12L32 3Z"
        fill="url(#ddShieldBg)"
        stroke="url(#ddGold)"
        strokeWidth="2.4"
      />
      <path
        d="M32 6.8L51.5 14.5V32.8C51.5 44.3 43.2 52.3 32 57C20.8 52.3 12.5 44.3 12.5 32.8V14.5L32 6.8Z"
        stroke="#38bdf8"
        strokeOpacity="0.28"
        strokeWidth="1"
      />

      {/* Base isométrica verde do distrito */}
      <polygon points="32,37 48,45 32,53 16,45" fill="url(#ddEmerald)" fillOpacity="0.9" />
      <polygon points="32,39.5 44.5,45.5 32,51.2 19.5,45.5" fill="#064e3b" fillOpacity="0.35" />

      {/* Torre esquerda */}
      <polygon points="18,41 25,44.5 25,27 18,23.5" fill="#1e3a5f" />
      <polygon points="25,44.5 29,42.5 29,25 25,27" fill="#38bdf8" fillOpacity="0.65" />
      <polygon points="22,21.5 29,25 25,27 18,23.5" fill="#bae6fd" />

      {/* Torre central imperial */}
      <polygon points="26,44 32,47 32,17 26,14" fill="#1d4ed8" />
      <polygon points="32,47 38,44 38,14 32,17" fill="url(#ddSky)" />
      <polygon points="32,11 38,14 32,17 26,14" fill="url(#ddGold)" />
      {/* Antena dourada */}
      <line x1="32" y1="11" x2="32" y2="7.5" stroke="#fde68a" strokeWidth="1.6" strokeLinecap="round" />

      {/* Torre direita */}
      <polygon points="35,42.5 39,44.5 39,27 35,25" fill="#1e3a5f" />
      <polygon points="39,44.5 46,41 46,23.5 39,27" fill="#60a5fa" />
      <polygon points="42,21.5 46,23.5 39,27 35,25" fill="#e0f2fe" />
    </svg>
  );
};
