import React from 'react';
import { BarChart3, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import type { CityHistoryPoint } from '../types/game';

interface SeriesSpec {
  label: string;
  color: string;
  values: number[];
}

const MiniLineChart: React.FC<{
  title: string;
  unit: string;
  days: number[];
  series: SeriesSpec[];
}> = ({ title, unit, days, series }) => {
  const width = 320;
  const height = 112;
  const padL = 32;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = series.flatMap((s) => s.values);
  const maxVal = Math.max(10, ...allVals);
  const count = Math.max(2, days.length);

  const toX = (idx: number) => padL + (idx / Math.max(1, count - 1)) * plotW;
  const toY = (val: number) => padT + plotH - (Math.max(0, val) / maxVal) * plotH;

  return (
    <div className="rounded-xl bg-[#0c1c38]/90 border border-sky-400/20 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-white">{title}</span>
        <div className="flex items-center gap-2.5 text-[10px]">
          {series.map((s) => {
            const latest = s.values[s.values.length - 1] ?? 0;
            return (
              <span key={s.label} className="flex items-center gap-1 text-slate-300">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                <span>{s.label}:</span>
                <strong className="text-white tabular-nums">
                  {latest.toLocaleString('pt-BR')}
                  {unit}
                </strong>
              </span>
            );
          })}
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-28 overflow-visible">
        {[0, 0.5, 1].map((frac) => {
          const y = padT + plotH * (1 - frac);
          const lbl = Math.round(maxVal * frac);
          return (
            <g key={frac}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(148,163,184,0.18)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 5}
                y={y + 3}
                textAnchor="end"
                fontSize="9"
                fill="rgba(148,163,184,0.8)"
              >
                {lbl}
              </text>
            </g>
          );
        })}

        {series.map((s) => {
          const pts = s.values.map((v, idx) => `${toX(idx).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
          return (
            <g key={s.label}>
              <polyline
                fill="none"
                stroke={s.color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={pts}
              />
              {s.values.length <= 16 &&
                s.values.map((v, idx) => (
                  <circle
                    key={idx}
                    cx={toX(idx)}
                    cy={toY(v)}
                    r="2.4"
                    fill={s.color}
                  />
                ))}
            </g>
          );
        })}

        <text x={padL} y={height - 4} fontSize="9" fill="rgba(148,163,184,0.75)">
          Dia {days[0] ?? 1}
        </text>
        <text x={width - padR} y={height - 4} textAnchor="end" fontSize="9" fill="rgba(148,163,184,0.75)">
          Dia {days[days.length - 1] ?? 1}
        </text>
      </svg>
    </div>
  );
};

export const CityHistoryModal: React.FC = () => {
  const show = useGameStore((s) => s.showHistoryModal);
  const toggle = useGameStore((s) => s.toggleHistoryModal);
  const cityName = useGameStore((s) => s.cityName);
  const day = useGameStore((s) => s.day);
  const population = useGameStore((s) => s.economy.population);
  const infraSim = useGameStore((s) => s.infraSim);
  const cityHistory = useGameStore((s) => s.cityHistory);

  if (!show) return null;

  const livePt: CityHistoryPoint = {
    day,
    population,
    powerProduced: infraSim.power.produced,
    powerConsumed: infraSim.power.consumed,
    waterProduced: infraSim.water.produced,
    waterConsumed: infraSim.water.consumed,
    sewageProduced: infraSim.sewage.produced,
    sewageConsumed: infraSim.sewage.consumed,
    avgPollution: infraSim.avgPollution,
    avgLandValue: infraSim.avgLandValue,
  };

  const points: CityHistoryPoint[] =
    cityHistory.length >= 2
      ? [...cityHistory, livePt]
      : [
          { ...livePt, day: Math.max(1, day - 1) },
          livePt,
        ];

  const days = points.map((p) => p.day);

  return (
    <div
      data-testid="city-history-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={toggle}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] overflow-y-auto custom-scroll rounded-2xl bg-[#081326] border border-sky-400/35 shadow-2xl p-5 text-slate-100 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-sky-400/20">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Relatório Histórico — {cityName}
              </h2>
              <p className="text-xs text-slate-400">
                Evolução diária de população, energia, água, esgoto, valorização do solo e poluição ({cityHistory.length} registros salvos)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggle}
            data-testid="btn-close-history-modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <MiniLineChart
            title="Crescimento Populacional"
            unit=""
            days={days}
            series={[
              {
                label: 'Moradores',
                color: '#34d399',
                values: points.map((p) => p.population),
              },
            ]}
          />

          <MiniLineChart
            title="Rede Elétrica (Produção × Consumo)"
            unit=" MW"
            days={days}
            series={[
              {
                label: 'Prod.',
                color: '#facc15',
                values: points.map((p) => p.powerProduced),
              },
              {
                label: 'Cons.',
                color: '#fb923c',
                values: points.map((p) => p.powerConsumed),
              },
            ]}
          />

          <MiniLineChart
            title="Água & Saneamento"
            unit=" m³"
            days={days}
            series={[
              {
                label: 'Água',
                color: '#38bdf8',
                values: points.map((p) => p.waterProduced),
              },
              {
                label: 'Demanda',
                color: '#0ea5e9',
                values: points.map((p) => p.waterConsumed),
              },
              {
                label: 'Esgoto',
                color: '#a855f7',
                values: points.map((p) => p.sewageProduced),
              },
            ]}
          />

          <MiniLineChart
            title="Valorização do Solo × Poluição"
            unit=""
            days={days}
            series={[
              {
                label: 'Valor Solo',
                color: '#fbbf24',
                values: points.map((p) => p.avgLandValue),
              },
              {
                label: 'Poluição',
                color: '#f87171',
                values: points.map((p) => p.avgPollution),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
};
