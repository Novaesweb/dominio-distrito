import React, { useState } from 'react';
import { Calendar, Cloud, CloudRain, Moon, Pause, Play, Sun, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import type { GameSpeed, WeatherType } from '../types/game';

function formatCityClock(minutes: number): string {
  const safe = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const TimeBar: React.FC = () => {
  const day = useGameStore((s) => s.day);
  const timeOfDayMinutes = useGameStore((s) => s.timeOfDayMinutes);
  const speed = useGameStore((s) => s.speed);
  const isNightMode = useGameStore((s) => s.isNightMode);
  const dayNightMode = useGameStore((s) => s.dayNightMode);
  const weather = useGameStore((s) => s.weather);
  const showBuildMenu = useGameStore((s) => s.showBuildMenu);
  const uiHidden = useGameStore((s) => s.uiHidden);

  const setSpeed = useGameStore((s) => s.setSpeed);
  const setWeather = useGameStore((s) => s.setWeather);
  const setDayNightMode = useGameStore((s) => s.setDayNightMode);

  const [showClimateMenu, setShowClimateMenu] = useState(false);

  if (uiHidden) return null;

  const speeds: Array<{ value: GameSpeed; label: string }> = [
    { value: 0, label: 'Pausar' },
    { value: 1, label: 'Normal' },
  ];

  const weatherOptions: Array<{ id: WeatherType; label: string; icon: React.ReactNode }> = [
    { id: 'sunny', label: 'Sol', icon: <Sun className="w-3.5 h-3.5 text-amber-300" /> },
    { id: 'partly_cloudy', label: 'Nublado', icon: <Cloud className="w-3.5 h-3.5 text-slate-300" /> },
    { id: 'rain', label: 'Chuva', icon: <CloudRain className="w-3.5 h-3.5 text-sky-300" /> },
  ];

  const currentWeatherIcon =
    weather === 'rain' ? (
      <CloudRain className="w-3.5 h-3.5 text-sky-300" />
    ) : weather === 'partly_cloudy' ? (
      <Cloud className="w-3.5 h-3.5 text-slate-300" />
    ) : (
      <Sun className="w-3.5 h-3.5 text-amber-300" />
    );

  const cycleSpeedMobile = () => {
    setSpeed(speed === 0 ? 1 : 0);
  };

  return (
    <div
      data-testid="time-bar"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{
        bottom: 'calc(var(--dock-h, 0px) + var(--safe-bottom, 0px) + 10px)',
        left: 'max(10px, var(--safe-left, 0px))',
      }}
      className={`game-clock fixed z-25 flex-col items-start gap-1.5 transition-all duration-200 ${
        showBuildMenu ? 'hidden md:flex' : 'flex'
      }`}
    >
      {/* Popover compacto de Clima & Ciclo Dia/Noite */}
      {showClimateMenu && (
        <div className="game-panel-gold hud-pop-in rounded-2xl p-2.5 w-52 text-xs text-slate-100 space-y-2">
          <div className="flex items-center justify-between border-b border-sky-400/20 pb-1">
            <span className="font-black text-amber-300">Clima & Iluminação</span>
            <button
              type="button"
              onClick={() => setShowClimateMenu(false)}
              className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => setDayNightMode('auto')}
              title="Ciclo automático: amanhecer, dia, pôr do sol e noite conforme o relógio"
              className={`py-1.5 px-1.5 rounded-xl font-bold flex items-center justify-center gap-1 cursor-pointer text-[11px] ${
                dayNightMode === 'auto' ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
              }`}
            >
              <span>Auto</span>
            </button>
            <button
              type="button"
              onClick={() => setDayNightMode('day')}
              data-testid="timebar-day-night"
              title="Travar sempre de dia"
              className={`py-1.5 px-1.5 rounded-xl font-bold flex items-center justify-center gap-1 cursor-pointer text-[11px] ${
                dayNightMode === 'day' ? 'game-btn-gold' : 'game-btn-3d text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Dia</span>
            </button>
            <button
              type="button"
              onClick={() => setDayNightMode('night')}
              title="Travar sempre de noite"
              className={`py-1.5 px-1.5 rounded-xl font-bold flex items-center justify-center gap-1 cursor-pointer text-[11px] ${
                dayNightMode === 'night' ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
              }`}
            >
              <Moon className="w-3.5 h-3.5 text-indigo-300" />
              <span>Noite</span>
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {weatherOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={opt.id === weather ? 'timebar-weather' : `weather-${opt.id}`}
                onClick={() => setWeather(opt.id)}
                className={`py-1.5 px-1 rounded-xl text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer ${
                  weather === opt.id ? 'game-btn-active text-white' : 'game-btn-3d text-slate-300'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Cápsula flutuante principal de Tempo & Velocidade */}
      <div className="game-panel rounded-2xl px-2 sm:px-2.5 py-1.5 flex items-center gap-1.5 text-slate-100">
        {/* Dia + Relógio */}
        <div
          className="flex items-center gap-1.5 pr-1.5 sm:pr-2 border-r border-sky-400/20"
          title="Dia e horário simulado da cidade"
        >
          <Calendar className="w-3.5 h-3.5 text-sky-400 shrink-0 hidden sm:block" />
          <span className="text-[11px] font-extrabold text-white whitespace-nowrap tabular-nums">
            D{day}
          </span>
          <span className="text-[11px] font-mono font-black text-amber-300 tabular-nums">
            {formatCityClock(timeOfDayMinutes)}
          </span>
        </div>

        {/* Velocidades Desktop (sm+): Pausar, 1x, 2x, 4x, 8x */}
        <div className="hidden sm:flex items-center gap-0.5 game-pill rounded-xl p-0.5">
          {speeds.map((sp) => {
            const active = speed === sp.value;
            return (
              <button
                key={sp.value}
                type="button"
                onClick={() => setSpeed(sp.value)}
                data-testid={`speed-btn-${sp.value}`}
                title={sp.value === 0 ? 'Pausar (Espaço)' : `Velocidade ${sp.label}`}
                className={`px-2 py-1 rounded-lg text-[10px] font-black transition flex items-center justify-center cursor-pointer min-w-[26px] ${
                  active
                    ? sp.value === 0
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'bg-sky-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-sky-500/15'
                }`}
              >
                {sp.value === 0 ? (
                  <Pause className="w-3 h-3" />
                ) : sp.value === 1 ? (
                  <Play className="w-3 h-3" />
                ) : (
                  sp.label
                )}
              </button>
            );
          })}
        </div>

        {/* Velocidades Mobile (< sm): Pausar/Play + Botão de Ciclo 1x/2x/4x/8x */}
        <div className="flex sm:hidden items-center gap-1">
          <button
            type="button"
            onClick={() => setSpeed(speed === 0 ? 1 : 0)}
            title={speed === 0 ? 'Continuar' : 'Pausar'}
            className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer ${
              speed === 0 ? 'game-btn-gold' : 'game-btn-3d text-sky-300'
            }`}
          >
            {speed === 0 ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={cycleSpeedMobile}
            title="Alternar velocidade (1x, 2x, 4x, 8x)"
            className="game-btn-3d h-8 px-2 rounded-xl text-[11px] font-black text-amber-300 tabular-nums cursor-pointer"
          >
            {speed === 0 ? '1x' : `${speed}x`}
          </button>
        </div>

        {/* Botão Clima & Dia/Noite */}
        <button
          type="button"
          onClick={() => setShowClimateMenu((v) => !v)}
          title="Clima e iluminação (Dia/Noite)"
          className={`w-8 h-8 sm:w-auto sm:h-7 sm:px-2 rounded-xl flex items-center justify-center gap-1 text-[10px] font-bold cursor-pointer ${
            showClimateMenu ? 'game-btn-active text-white' : 'game-btn-3d text-slate-200'
          }`}
        >
          {isNightMode ? <Moon className="w-3.5 h-3.5 text-indigo-300" /> : currentWeatherIcon}
        </button>
      </div>
    </div>
  );
};
