import React, { useEffect, useMemo, useRef, useState } from 'react';
import { hasPremiumProduct } from '../engine/premiumStore';
import { getRailwayLayout } from '../engine/railway';
import {
  Building2,
  BusFront,
  Check,
  ChevronDown,
  ChevronUp,
  Droplets,
  Eraser,
  Factory,
  Flower2,
  Grid,
  HeartPulse,
  Home,
  Landmark,
  Link2,
  Lock,
  Radio,
  Recycle,
  Route,
  Search,
  Shield,
  Siren,
  Sparkles,
  Star,
  Store,
  Trees,
  TrainFront,
  TrainTrack,
  Waves,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDINGS,
  LEISURE_SUBCATEGORY_META,
  RESIDENTIAL_SUBCATEGORY_META,
  getBuildingConnectionGuide,
  getBuildingDisplayCategory,
  getBuildingPurpose,
} from '../data/buildings';
import {
  formatUrbanCredits,
  getBuildingPrice,
  getBuildingRequiredLevel,
  getTitleForLevel,
} from '../data/economyCatalog';
import {
  INFRA_NETWORK_TOOL_CATALOG,
  NEED_LABELS,
  getBuildingResourceProfile,
  getRequiredNeedsForLevel,
  type InfraNetworkToolCatalogItem,
} from '../data/infrastructureConfig';
import {
  getBuildingPopulationSpec,
  getResidentialCapacityForLevel,
  getStaffCapacityForLevel,
} from '../data/populationConfig';
import { EMERGENCY_FLEET_CONFIG } from '../engine/emergencyServices';
import { formatFootprint } from '../engine/footprint';
import { useGameStore } from '../store/useGameStore';
import type {
  BuildingCategory,
  BuildingDefinition,
  InfrastructureSubcategory,
  LeisureSubcategory,
  ResidentialSubcategory,
} from '../types/game';
import {
  IconBuildHelmet,
  IconFactory3D,
  IconHouse3D,
  IconLeisure3D,
  IconMoreGrid3D,
  IconNature3D,
  IconRoad3D,
  IconServices3D,
  IconShop3D,
} from './GameHudIcons';

type MenuTabId =
  | 'infra_roads'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'services'
  | 'infrastructure'
  | 'leisure'
  | 'megastructures'
  | 'military'
  | 'decoration'
  | 'favorites';

interface MenuTabSpec {
  id: MenuTabId;
  label: string;
  category?: BuildingCategory;
  infraSub?: InfrastructureSubcategory;
  icon: React.ReactNode;
  accent: string;
}

const MENU_TABS: MenuTabSpec[] = [
  {
    id: 'infra_roads',
    label: 'Vias',
    category: 'infrastructure',
    infraSub: 'roads',
    icon: <Route className="w-3.5 h-3.5" />,
    accent: '#94a3b8',
  },
  {
    id: 'residential',
    label: 'Moradias',
    category: 'residential',
    icon: <Home className="w-3.5 h-3.5" />,
    accent: '#34d399',
  },
  {
    id: 'commercial',
    label: 'Comércio',
    category: 'commercial',
    icon: <Store className="w-3.5 h-3.5" />,
    accent: '#3b82f6',
  },
  {
    id: 'industrial',
    label: 'Indústrias',
    category: 'industrial',
    icon: <Factory className="w-3.5 h-3.5" />,
    accent: '#f97316',
  },
  {
    id: 'services',
    label: 'Serviços',
    category: 'services',
    icon: <HeartPulse className="w-3.5 h-3.5" />,
    accent: '#06b6d4',
  },
  {
    id: 'infrastructure',
    label: 'Infra',
    category: 'infrastructure',
    icon: <Zap className="w-3.5 h-3.5" />,
    accent: '#facc15',
  },
  {
    id: 'leisure',
    label: 'Lazer',
    category: 'leisure',
    icon: <Trees className="w-3.5 h-3.5" />,
    accent: '#ec4899',
  },
  {
    id: 'megastructures',
    label: 'Mega',
    category: 'megastructures',
    icon: <Landmark className="w-3.5 h-3.5" />,
    accent: '#facc15',
  },
  {
    id: 'military',
    label: 'Militar',
    category: 'military',
    icon: <Shield className="w-3.5 h-3.5" />,
    accent: '#ef4444',
  },
  {
    id: 'decoration',
    label: 'Decoração',
    category: 'decoration',
    icon: <Flower2 className="w-3.5 h-3.5" />,
    accent: '#14b8a6',
  },
  {
    id: 'favorites',
    label: '★',
    icon: <Star className="w-3.5 h-3.5" />,
    accent: '#facc15',
  },
];

const INFRA_GROUP_SUBS: Array<{
  id: Exclude<InfrastructureSubcategory, 'roads'>;
  label: string;
  accent: string;
  icon: React.ReactNode;
}> = [
  { id: 'railway', label: 'Ferrovia', accent: '#fbbf24', icon: <TrainFront className="w-3 h-3" /> },
  { id: 'transport', label: 'Transportes', accent: '#2dd4bf', icon: <BusFront className="w-3 h-3" /> },
  { id: 'energy', label: 'Energia', accent: '#facc15', icon: <Zap className="w-3 h-3" /> },
  { id: 'water', label: 'Água', accent: '#38bdf8', icon: <Droplets className="w-3 h-3" /> },
  { id: 'sewage', label: 'Esgoto', accent: '#a855f7', icon: <Wrench className="w-3 h-3" /> },
  { id: 'waste', label: 'Resíduos', accent: '#22c55e', icon: <Recycle className="w-3 h-3" /> },
  { id: 'telecom', label: 'Telecom', accent: '#fb923c', icon: <Radio className="w-3 h-3" /> },
];

const RESIDENTIAL_SUBS: ResidentialSubcategory[] = ['popular', 'medium', 'high', 'mansion', 'apartment'];
const LEISURE_SUBS: LeisureSubcategory[] = ['parks', 'amusement', 'pools_sports', 'monuments'];

const RoadThumbnail: React.FC<{ variant?: BuildingDefinition['roadVariant']; large?: boolean }> = ({
  variant,
  large = false,
}) => {
  const isDirt = variant === 'dirt';
  const isRural = variant === 'rural';
  const isResidential = variant === 'residential';
  const isHighway = variant === 'highway';
  const isAvenue = variant === 'avenue';
  const isDualAvenue = variant === 'dual_avenue';
  const isBridge = variant === 'bridge';
  const isConnector = variant === 'connector';
  const isBoardwalk = variant === 'boardwalk';

  const kitPreview = isBridge ? '/sprites/kits/kenney-blocks-bridge-long-low-railing.webp' :
    variant === 'street' ? '/sprites/kits/kenney-roads-road-straight.webp' :
    isBoardwalk ? '/sprites/kits/kenney-blocks-pavement-river-bridge.webp' :
    undefined;
  if (kitPreview) return <div className={`${large ? 'w-20 h-20' : 'w-12 h-10'} rounded-lg bg-slate-800/90 border border-slate-700/80 flex items-center justify-center overflow-hidden shrink-0`}><img src={kitPreview} alt="" className="w-full h-full object-contain" /></div>;

  const baseFill = isDirt
    ? '#748c4d'
    : isRural
    ? '#6c8a47'
    : isBoardwalk
    ? '#e6d3a7'
    : isBridge
    ? '#94a3b8'
    : isHighway
    ? '#4b5563'
    : isResidential
    ? '#c7c1b5'
    : '#b8b4aa';

  return (
    <div
      className={`${
        large ? 'w-20 h-20' : 'w-12 h-10'
      } rounded-lg bg-slate-800/90 border border-slate-700/80 flex items-center justify-center overflow-hidden shrink-0`}
    >
      <svg viewBox="0 0 64 40" className="w-full h-full">
        <polygon points="32,4 60,20 32,36 4,20" fill={baseFill} />
        {isConnector ? (
          <>
            <path d="M14,29 L50,11 M14,11 L50,29" stroke="#262d38" strokeWidth="10" strokeLinecap="round" />
            <ellipse cx="32" cy="20" rx="14" ry="8" fill="#262d38" stroke="#cbd5e1" strokeWidth="1" />
            <ellipse cx="32" cy="20" rx="6.5" ry="3.6" fill="#4f943e" stroke="#e2e8f0" strokeWidth="1.2" />
          </>
        ) : isDirt || isRural ? (
          <>
            <path
              d="M12,30 L52,10"
              stroke={isRural ? '#a8845d' : '#96724b'}
              strokeWidth={isRural ? 11 : 9}
              strokeLinecap="round"
            />
            <path
              d="M12,30 L52,10"
              stroke="#c2a074"
              strokeWidth={isRural ? 5 : 4}
              strokeDasharray="3 4"
            />
            {isRural && (
              <>
                <path d="M9,24 L45,6" stroke="#854d0e" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M19,34 L55,16" stroke="#854d0e" strokeWidth="1.4" strokeLinecap="round" />
              </>
            )}
          </>
        ) : isBoardwalk ? (
          <>
            <path d="M10,31 L54,9" stroke="#e7decb" strokeWidth="16" strokeLinecap="round" />
            <path d="M10,31 L54,9" stroke="#b98956" strokeWidth="10" strokeLinecap="round" />
            <path d="M12,30 L52,10" stroke="#e6c496" strokeWidth="6" strokeDasharray="2 3" />
          </>
        ) : isDualAvenue ? (
          <>
            <path d="M12,30 L52,10" stroke="#212834" strokeWidth="16" strokeLinecap="round" />
            <path d="M12,30 L52,10" stroke="#4d8f3f" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M12,30 L52,10" stroke="#86efac" strokeWidth="1" strokeDasharray="2 3" />
          </>
        ) : (
          <>
            <path
              d="M14,29 L50,11"
              stroke={
                isHighway
                  ? '#1a202c'
                  : isAvenue
                  ? '#252b36'
                  : isResidential
                  ? '#38414e'
                  : '#2f3642'
              }
              strokeWidth={isHighway ? 14 : isAvenue ? 11.5 : isResidential ? 7.5 : 9}
              strokeLinecap="round"
            />
            <path
              d="M14,29 L50,11"
              stroke={isHighway ? '#f97316' : isAvenue ? '#fbbf24' : '#e2e8f0'}
              strokeWidth={isHighway ? 2.2 : isAvenue ? 1.8 : 1.3}
              strokeDasharray={isHighway || isAvenue ? undefined : '4 3'}
            />
            {isBridge && (
              <>
                <path d="M10,24 L46,6" stroke="#e2e8f0" strokeWidth="1.5" />
                <path d="M18,34 L54,16" stroke="#e2e8f0" strokeWidth="1.5" />
              </>
            )}
          </>
        )}
      </svg>
    </div>
  );
};

/**
 * Miniatura vetorial clara para cada ferramenta de rede (Poste, Cabo, Torre, Cano Azul, Cano Roxo, Antena, Fibra, Vala, Borracha).
 */
const NetworkToolThumbnail: React.FC<{ item: InfraNetworkToolCatalogItem; large?: boolean }> = ({
  item,
  large = false,
}) => {
  const sizeClass = large ? 'w-20 h-20 rounded-xl' : 'w-12 h-10 rounded-md';

  return (
    <div
      className={`${sizeClass} bg-[#09172e] border flex items-center justify-center overflow-hidden shrink-0`}
      style={{ borderColor: `${item.accent}55` }}
    >
      <svg viewBox="0 0 64 44" className="w-full h-full">
        {/* Base isométrica */}
        <polygon points="32,8 58,22 32,36 6,22" fill="#0f2342" stroke={`${item.accent}44`} strokeWidth="1" />

        {item.isEraser ? (
          <>
            <line x1="20" y1="12" x2="44" y2="32" stroke="#fb7185" strokeWidth="4" strokeLinecap="round" />
            <line x1="44" y1="12" x2="20" y2="32" stroke="#fb7185" strokeWidth="4" strokeLinecap="round" />
          </>
        ) : item.tool === 'power_pole' ? (
          <>
            <line x1="12" y1="22" x2="52" y2="12" stroke="#fde047" strokeWidth="1.6" strokeDasharray="3 2" />
            <line x1="32" y1="30" x2="32" y2="8" stroke="#cbd5e1" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="23" y1="12" x2="41" y2="12" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="24" cy="11" r="2" fill="#facc15" />
            <circle cx="40" cy="11" r="2" fill="#facc15" />
          </>
        ) : item.tool === 'power_tower' ? (
          <>
            <polygon points="32,6 24,31 40,31" fill="none" stroke="#f59e0b" strokeWidth="2.2" />
            <line x1="19" y1="13" x2="45" y2="13" stroke="#f59e0b" strokeWidth="2.2" />
            <line x1="22" y1="21" x2="42" y2="21" stroke="#f59e0b" strokeWidth="1.8" />
            <circle cx="19" cy="13" r="2" fill="#fef08a" />
            <circle cx="45" cy="13" r="2" fill="#fef08a" />
          </>
        ) : item.tool === 'power_cable' ? (
          <>
            <path d="M10,27 Q32,12 54,17" fill="none" stroke="#facc15" strokeWidth="3" strokeLinecap="round" />
            <path d="M10,30 Q32,17 54,21" fill="none" stroke="#fef08a" strokeWidth="1.5" strokeDasharray="3 2" />
          </>
        ) : item.tool === 'power_underground' ? (
          <>
            <path d="M12,28 L52,16" stroke="#eab308" strokeWidth="4" strokeDasharray="5 3" strokeLinecap="round" />
            <circle cx="22" cy="25" r="2.5" fill="#fef08a" />
            <circle cx="42" cy="19" r="2.5" fill="#fef08a" />
          </>
        ) : item.tool === 'power_substation' ? (
          <>
            <rect x="20" y="13" width="24" height="16" rx="2" fill="#1e293b" stroke="#fbbf24" strokeWidth="2" />
            <polygon points="33,15 27,22 32,22 30,28 37,20 32,20" fill="#facc15" />
          </>
        ) : item.tool === 'water_pipe' ? (
          <>
            <path d="M10,28 L32,18 L54,26" fill="none" stroke="#38bdf8" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M10,28 L32,18 L54,26" fill="none" stroke="#bae6fd" strokeWidth="2" strokeLinecap="round" strokeDasharray="4 4" />
            <circle cx="32" cy="18" r="3.5" fill="#0284c7" stroke="#e0f2fe" strokeWidth="1.5" />
          </>
        ) : item.tool === 'sewage_pipe' ? (
          <>
            <path d="M10,28 L32,18 L54,26" fill="none" stroke="#9333ea" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M10,28 L32,18 L54,26" fill="none" stroke="#e9d5ff" strokeWidth="2" strokeLinecap="round" strokeDasharray="4 4" />
            <circle cx="32" cy="18" r="3.5" fill="#7e22ce" stroke="#f3e8ff" strokeWidth="1.5" />
          </>
        ) : item.tool === 'internet_antenna' ? (
          <>
            <line x1="32" y1="33" x2="32" y2="11" stroke="#fb923c" strokeWidth="3" strokeLinecap="round" />
            <path d="M23,13 Q32,6 41,13" fill="none" stroke="#fdba74" strokeWidth="2" strokeLinecap="round" />
            <path d="M17,17 Q32,6 47,17" fill="none" stroke="#fb923c" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
            <circle cx="32" cy="11" r="2.6" fill="#fff7ed" />
          </>
        ) : item.tool === 'internet_fiber' ? (
          <>
            <path d="M10,28 L32,18 L54,26" fill="none" stroke="#f97316" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M10,28 L32,18 L54,26" fill="none" stroke="#ffedd5" strokeWidth="1.8" strokeDasharray="3 3" />
          </>
        ) : (
          /* utility_trench (Vala Completa 3 em 1) */
          <>
            <path d="M12,24 L52,14" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
            <path d="M12,28 L52,18" stroke="#a855f7" strokeWidth="3" strokeLinecap="round" />
            <path d="M12,32 L52,22" stroke="#f97316" strokeWidth="2.5" strokeLinecap="round" />
          </>
        )}
      </svg>
    </div>
  );
};

/**
 * Janela informativa flutuante (hover no PC / toque no celular) para FERRAMENTAS DE REDE.
 */
const NetworkToolInfoCard: React.FC<{
  item: InfraNetworkToolCatalogItem;
  sandboxMode: boolean;
  cityLevel: number;
  money: number;
  isMobilePreview: boolean;
  onConfirmMobile: () => void;
  onCloseMobile: () => void;
}> = ({ item, sandboxMode, cityLevel, money, isMobilePreview, onConfirmMobile, onCloseMobile }) => {
  const isLevelLocked = !sandboxMode && !item.isEraser && cityLevel < item.requiredLevel;
  const isUnaffordable = !sandboxMode && !item.isEraser && !isLevelLocked && money < item.unitPrice;

  return (
    <div
      data-testid="network-tool-hover-tooltip"
      className={`mb-2 mx-auto w-[min(480px,calc(100vw-1.5rem))] rounded-2xl bg-slate-950/96 border border-sky-400/50 shadow-2xl backdrop-blur-xl p-3.5 text-slate-100 ${
        isMobilePreview ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      <div className="flex items-start gap-3">
        <NetworkToolThumbnail item={item} large />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-black text-white leading-tight truncate">{item.name}</div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span
                  className="px-2 py-0.5 rounded-md border text-[10px] font-bold"
                  style={{
                    backgroundColor: `${item.accent}22`,
                    borderColor: `${item.accent}66`,
                    color: item.accent,
                  }}
                >
                  Ferramenta de Rede • {item.badge}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-bold tabular-nums">
                  {item.isEraser
                    ? 'Gratuito'
                    : sandboxMode
                    ? `Grátis (Ref. ${formatUrbanCredits(item.unitPrice)}/trecho)`
                    : `${formatUrbanCredits(item.unitPrice)}/trecho`}
                </span>
                {!item.isEraser && (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                      isLevelLocked
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                        : 'bg-slate-800 border-slate-600 text-slate-200'
                    }`}
                  >
                    Nível {item.requiredLevel}
                  </span>
                )}
              </div>
              {(isLevelLocked || isUnaffordable) && (
                <div className="mt-1.5 rounded-lg bg-rose-950/60 border border-rose-400/45 px-2 py-1 text-[10px] text-rose-100 flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-rose-300 shrink-0" />
                  <span>
                    {isLevelLocked
                      ? `Bloqueado: alcance o Nível ${item.requiredLevel} (${getTitleForLevel(item.requiredLevel)}).`
                      : `Saldo insuficiente por trecho (${formatUrbanCredits(item.unitPrice)}).`}
                  </span>
                </div>
              )}
            </div>
            {isMobilePreview && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer shrink-0"
                aria-label="Fechar detalhes"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-200 leading-snug">
            <span className="font-bold text-sky-300">Para que serve: </span>
            {item.purpose}
          </p>
          <p className="text-[11px] text-slate-400 leading-snug">{item.description}</p>

          <div className="grid grid-cols-2 gap-1 text-[10px] pt-1 border-t border-sky-400/15">
            <div className="rounded bg-[#081326] px-2 py-1">
              <span className="text-slate-400 block text-[9px]">Capacidade / Alcance</span>
              <span className="font-bold text-emerald-300">{item.capacityLabel}</span>
            </div>
            <div className="rounded bg-[#081326] px-2 py-1">
              <span className="text-slate-400 block text-[9px]">Funcionários</span>
              <span className="font-bold text-slate-200">0 (automático)</span>
            </div>
          </div>

          <div className="text-[10px] space-y-0.5 text-slate-300">
            <div>
              <span className="font-semibold text-emerald-300">Produz / Faz: </span>
              {item.producesLabel} • <span className="font-semibold text-amber-300">Consome: </span>
              {item.consumesLabel}
            </div>
            <div>
              <span className="font-semibold text-slate-200">Requisitos: </span>
              <span className="text-slate-400">{item.requirementsLabel}</span>
            </div>
          </div>

          <div className="rounded-lg bg-sky-950/55 border border-sky-400/35 px-2 py-1.5 text-[10px] text-sky-100 flex items-start gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
            <span>
              <strong className="text-sky-200">Como conectar: </strong>
              {item.connectionGuide}
            </span>
          </div>

          {isMobilePreview && (
            <button
              type="button"
              onClick={onConfirmMobile}
              className="mt-1.5 w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 shadow cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Ativar {item.shortLabel} e Arrastar no Mapa
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Janela informativa flutuante (hover no PC / toque no celular) aplicada a TODAS as construções.
 * Exibe claramente: Nome, Imagem, Para que serve, Preço, Nível, Capacidade, Funcionários,
 * Recursos produzidos/consumidos, Requisitos e Como conectar à infraestrutura.
 */
const BuildingInfoCard: React.FC<{
  building: BuildingDefinition;
  sandboxMode: boolean;
  cityLevel: number;
  money: number;
  isMobilePreview: boolean;
  onConfirmMobile: () => void;
  onCloseMobile: () => void;
}> = ({ building, sandboxMode, cityLevel, money, isMobilePreview, onConfirmMobile, onCloseMobile }) => {
  const footprint = formatFootprint(building);
  const price = getBuildingPrice(building);
  const reqLevel = getBuildingRequiredLevel(building);
  const isLevelLocked = !sandboxMode && cityLevel < reqLevel;
  const isUnaffordable = !sandboxMode && !isLevelLocked && money < price;
  const canEvolve =
    !building.isRoad &&
    building.canEvolve !== false &&
    (building.maxLevel ?? 1) > 1 &&
    !building.comingSoon;
  const maxLv = canEvolve ? (building.maxLevel ?? 5) : 1;
  const displayCat = getBuildingDisplayCategory(building);
  const purpose = getBuildingPurpose(building);
  const connectionGuide = getBuildingConnectionGuide(building);
  const emergencySpec = building.emergencyVehicleType
    ? EMERGENCY_FLEET_CONFIG[building.emergencyVehicleType]
    : null;
  const resCapLv1 = getResidentialCapacityForLevel(building, 1);
  const resCapMax = canEvolve ? getResidentialCapacityForLevel(building, maxLv) : resCapLv1;
  const staffCapLv1 = getStaffCapacityForLevel(building, 1);
  const staffCapMax = canEvolve ? getStaffCapacityForLevel(building, maxLv) : staffCapLv1;
  const resProfile = getBuildingResourceProfile(building, 1);
  const popSpec = getBuildingPopulationSpec(building);
  const reqNeedsLv1 = getRequiredNeedsForLevel(building, 1);

  const producesParts: string[] = [];
  if (resProfile.powerCapacity > 0) producesParts.push(`+${resProfile.powerCapacity} MW energia`);
  if (resProfile.waterCapacity > 0) producesParts.push(`+${resProfile.waterCapacity} m³ água`);
  if (resProfile.sewageCapacity > 0) producesParts.push(`+${resProfile.sewageCapacity} m³ esgoto`);
  if (resProfile.wasteCapacity > 0) producesParts.push(`+${resProfile.wasteCapacity} t lixo`);
  if (resProfile.serviceCapacity > 0) {
    producesParts.push(`Atende ${resProfile.serviceCapacity} imóveis (raio ${resProfile.serviceRadius})`);
  }
  if (resCapLv1 > 0) {
    producesParts.push(`Abriga ${resCapLv1}${canEvolve && resCapMax > resCapLv1 ? `→${resCapMax}` : ''} moradores`);
  }

  const consumesParts: string[] = [];
  if (resProfile.powerDemand > 0) consumesParts.push(`${resProfile.powerDemand} MW energia`);
  if (resProfile.waterDemand > 0) consumesParts.push(`${resProfile.waterDemand} m³ água`);
  if (resProfile.sewageGenerated > 0) consumesParts.push(`${resProfile.sewageGenerated} m³ esgoto`);
  if (resProfile.wasteGenerated > 0) consumesParts.push(`${resProfile.wasteGenerated} t lixo`);

  return (
    <div
      data-testid="building-hover-tooltip"
      className={`mb-2 mx-auto w-[min(500px,calc(100vw-1.5rem))] rounded-2xl bg-slate-950/96 border border-sky-400/50 shadow-2xl backdrop-blur-xl p-3.5 text-slate-100 ${
        isMobilePreview ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Miniatura ampliada */}
        {building.isRoad ? (
          <RoadThumbnail variant={building.roadVariant} large />
        ) : building.id === 'infra_rail_track' ? (
          <div className="w-20 h-20 grid place-items-center shrink-0 rounded-xl bg-amber-950/60 border border-amber-400/30">
            <TrainTrack className="w-10 h-10 text-amber-300" aria-hidden="true" />
          </div>
        ) : building.spritePath ? (
          <div className="w-20 h-20 rounded-xl bg-slate-900 border border-slate-700/80 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
            <img
              src={`${building.spritePath}?v=hd17`}
              alt={building.name}
              className="max-w-full max-h-full object-contain drop-shadow-md"
            />
          </div>
        ) : (
          <div className="w-20 h-20 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0 text-slate-500">
            <Building2 className="w-8 h-8" />
          </div>
        )}

        {/* Dados principais */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <div className="text-sm font-black text-white leading-tight truncate">
                  {building.name}
                </div>
                {building.isNew && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[9px] font-black uppercase tracking-wider shrink-0 shadow">
                    NOVO
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[10px] font-bold">
                  {displayCat}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/45 text-amber-200 text-[10px] font-bold flex items-center gap-1">
                  <Grid className="w-3 h-3" />
                  {footprint}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-bold tabular-nums">
                  {sandboxMode ? `Grátis (Ref. ${formatUrbanCredits(price)})` : formatUrbanCredits(price)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                    isLevelLocked
                      ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                      : 'bg-slate-800 border-slate-600 text-slate-200'
                  }`}
                >
                  Nível {reqLevel}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                    canEvolve
                      ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                      : 'bg-slate-800 border-slate-600 text-slate-300'
                  }`}
                >
                  {canEvolve ? `Evolução: Nív. 1→${maxLv}` : 'Porte definitivo'}
                </span>
              </div>
              {(isLevelLocked || isUnaffordable) && (
                <div className="mt-1.5 rounded-lg bg-rose-950/60 border border-rose-400/45 px-2 py-1 text-[10px] text-rose-100 flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-rose-300 shrink-0" />
                  <span>
                    {isLevelLocked
                      ? `Bloqueado: alcance o Nível ${reqLevel} (${getTitleForLevel(reqLevel)}) para desbloquear.`
                      : `Saldo insuficiente: necessário ${formatUrbanCredits(price)} (você possui ${formatUrbanCredits(money)}).`}
                  </span>
                </div>
              )}
            </div>
            {isMobilePreview && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer shrink-0"
                aria-label="Fechar detalhes"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-200 leading-snug">
            <span className="font-bold text-sky-300">Para que serve: </span>
            {purpose}
          </p>
          <p className="text-[10.5px] text-slate-400 leading-snug">{building.description}</p>

          {/* Capacidade, Funcionários e Frota */}
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            {resCapLv1 > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/35 text-emerald-300 font-semibold">
                Moradores: {resCapLv1}
                {canEvolve && resCapMax > resCapLv1 ? ` → ${resCapMax}` : ''}
              </span>
            )}
            {staffCapLv1 > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-sky-950/70 border border-sky-500/35 text-sky-300 font-semibold">
                Funcionários: {staffCapLv1}
                {canEvolve && staffCapMax > staffCapLv1 ? ` → ${staffCapMax}` : ''}
              </span>
            )}
            {!resProfile.serviceCapacity && building.serviceRadius && (
              <span className="px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/30 text-cyan-300">
                Cobertura: raio {building.serviceRadius}
              </span>
            )}
            {emergencySpec && (
              <span className="px-1.5 py-0.5 rounded bg-rose-950/70 border border-rose-500/35 text-rose-200 flex items-center gap-1">
                <Siren className="w-3 h-3 text-rose-400" />
                Frota: {emergencySpec.label}
              </span>
            )}
          </div>

          {/* Produz / Atende vs Consome + Requisitos */}
          {!building.isRoad && building.id !== 'infra_rail_track' && building.category !== 'decoration' && (
            <div className="pt-1 border-t border-sky-400/15 space-y-1 text-[10px]">
              {producesParts.length > 0 && (
                <div className="text-emerald-200 leading-snug">
                  <span className="font-bold text-emerald-300">Produz / Atende: </span>
                  {producesParts.join(' • ')}
                </div>
              )}
              {consumesParts.length > 0 && (
                <div className="text-amber-200/95 leading-snug">
                  <span className="font-bold text-amber-300">Consome: </span>
                  {consumesParts.join(' • ')}
                </div>
              )}
              {reqNeedsLv1.length > 0 && (
                <div className="text-slate-300 leading-snug">
                  <span className="font-bold text-slate-200">Requisitos: </span>
                  {reqNeedsLv1.map((k) => NEED_LABELS[k]).join(', ')}
                </div>
              )}
            </div>
          )}

          {/* Como conectar à infraestrutura da cidade */}
          <div className="rounded-lg bg-sky-950/55 border border-sky-400/35 px-2 py-1.5 text-[10px] text-sky-100 flex items-start gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
            <span>
              <strong className="text-sky-200">Como conectar: </strong>
              {connectionGuide}
            </span>
          </div>

          {!building.isRoad &&
            building.category !== 'decoration' &&
            (popSpec.maxHourlyRevenue > 0 ||
              popSpec.hourlyWagePerWorker > 0 ||
              popSpec.hourlyMaintenanceCost > 0) && (
              <div className="text-[9.5px] text-amber-200/75">
                Financeiro por hora (Receita, Salários e Manutenção): ativação na Parte 03.
              </div>
            )}

          {isMobilePreview && !building.comingSoon && (
            <button
              type="button"
              onClick={onConfirmMobile}
              data-testid="btn-confirm-mobile-build"
              className="mt-1.5 w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 shadow cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Confirmar e Posicionar ({footprint})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const BuildMenu: React.FC = () => {
  const activeCategory = useGameStore((s) => s.activeCategory);
  const activeResidentialSub = useGameStore((s) => s.activeResidentialSubcategory);
  const activeLeisureSub = useGameStore((s) => s.activeLeisureSubcategory);
  const activeInfraSub = useGameStore((s) => s.activeInfraSubcategory);
  const activeInfraTool = useGameStore((s) => s.activeInfraTool);
  const activeInfraLayer = useGameStore((s) => s.activeInfraLayer);
  const toolMode = useGameStore((s) => s.toolMode);
  const selectedBuildId = useGameStore((s) => s.selectedBuildId);
  const money = useGameStore((s) => s.economy.money);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const cityLevel = useGameStore((s) => s.cityLevel);
  const uiHidden = useGameStore((s) => s.uiHidden);
  const showBuildMenu = useGameStore((s) => s.showBuildMenu);
  const railwayBuildings = useGameStore((s) => (
    showBuildMenu && activeCategory === 'infrastructure' && activeInfraSub === 'railway' ? s.buildings : null
  ));
  const mapSize = useGameStore((s) => s.mapSize);
  const railServices = useMemo(() => railwayBuildings
    ? getRailwayLayout(Object.values(railwayBuildings), mapSize).routes.length
    : 0, [railwayBuildings, mapSize]);
  const favoriteBuildingIds = useGameStore((s) => s.favoriteBuildingIds);

  const setActiveCategory = useGameStore((s) => s.setActiveCategory);
  const setActiveResidentialSub = useGameStore((s) => s.setActiveResidentialSubcategory);
  const setActiveLeisureSub = useGameStore((s) => s.setActiveLeisureSubcategory);
  const setActiveInfraSub = useGameStore((s) => s.setActiveInfraSubcategory);
  const setActiveInfraLayer = useGameStore((s) => s.setActiveInfraLayer);
  const setActiveInfraTool = useGameStore((s) => s.setActiveInfraTool);
  const selectBuildingToBuild = useGameStore((s) => s.selectBuildingToBuild);
  const toggleBuildMenu = useGameStore((s) => s.toggleBuildMenu);
  const setShowBuildMenu = useGameStore((s) => s.setShowBuildMenu);
  const toggleFavoriteBuilding = useGameStore((s) => s.toggleFavoriteBuilding);

  const [hoveredBuilding, setHoveredBuilding] = useState<BuildingDefinition | null>(null);
  const [hoveredNetTool, setHoveredNetTool] = useState<InfraNetworkToolCatalogItem | null>(null);
  const [mobilePreviewBuilding, setMobilePreviewBuilding] = useState<BuildingDefinition | null>(null);
  const [mobilePreviewNetTool, setMobilePreviewNetTool] = useState<InfraNetworkToolCatalogItem | null>(null);
  const [showFavoritesTab, setShowFavoritesTab] = useState(false);
  const [moreGroupOpen, setMoreGroupOpen] = useState(false);
  const [dockMinimized, setDockMinimized] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const lastPointerTypeRef = useRef<string>('mouse');
  const dockRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = dockRef.current;
    if (!el || uiHidden) {
      document.documentElement.style.setProperty('--dock-h', '0px');
      return;
    }
    const updateH = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--dock-h', `${h + 8}px`);
      }
    };
    updateH();
    const ro = new ResizeObserver(updateH);
    ro.observe(el);
    return () => ro.disconnect();
  }, [uiHidden, showBuildMenu, dockMinimized, activeCategory, activeInfraSub, showFavoritesTab, moreGroupOpen, searchQuery]);

  if (uiHidden) return null;

  const activeTabId: MenuTabId = showFavoritesTab
    ? 'favorites'
    : activeCategory === 'infrastructure'
    ? activeInfraSub === 'roads'
      ? 'infra_roads'
      : 'infrastructure'
    : activeCategory;

  const isMoreCategoryActive =
    activeTabId === 'infrastructure' ||
    activeTabId === 'megastructures' ||
    activeTabId === 'military' ||
    activeTabId === 'favorites';

  const handleSelectTab = (tab: MenuTabSpec) => {
    setSearchQuery('');
    if (tab.id === 'favorites') {
      setShowFavoritesTab(true);
      setMoreGroupOpen(true);
    } else if (tab.category) {
      setShowFavoritesTab(false);
      setActiveCategory(tab.category);
      if (tab.infraSub) {
        setActiveInfraSub(tab.infraSub);
      } else if (tab.id === 'infrastructure' && activeInfraSub === 'roads') {
        setActiveInfraSub('railway');
      }
      setMoreGroupOpen(
        tab.id === 'infrastructure' || tab.id === 'megastructures' || tab.id === 'military'
      );
    }
    setDockMinimized(false);
    setShowBuildMenu(true);
    setHoveredBuilding(null);
    setHoveredNetTool(null);
    setMobilePreviewBuilding(null);
    setMobilePreviewNetTool(null);
  };

  const handleDockButton = (target: 'build' | 'residential' | 'commercial' | 'industrial' | 'services' | 'leisure' | 'infra_roads' | 'decoration' | 'more') => {
    setDockMinimized(false);
    if (target === 'build') {
      toggleBuildMenu();
      return;
    }
    if (target === 'more') {
      if (showBuildMenu && isMoreCategoryActive) {
        setShowBuildMenu(false);
        setMoreGroupOpen(false);
        return;
      }
      setMoreGroupOpen(true);
      if (!isMoreCategoryActive) {
        setShowFavoritesTab(false);
        setActiveCategory('infrastructure');
        if (activeInfraSub === 'roads') setActiveInfraSub('energy');
      }
      setShowBuildMenu(true);
      return;
    }
    const tab = MENU_TABS.find((t) => t.id === target);
    if (!tab) return;
    if (showBuildMenu && activeTabId === tab.id && !searchQuery.trim()) {
      setShowBuildMenu(false);
      return;
    }
    handleSelectTab(tab);
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Construções filtradas (busca ou aba atual — ocultando modelos legados cartoon e destacando novidades primeiro)
  const visibleBuildings = BUILDINGS.filter((b) => !b.hiddenFromBuildMenu && (!b.premiumProductId || hasPremiumProduct(b.premiumProductId)));

  const tabHasNew = (tab: MenuTabSpec): boolean => {
    if (!tab.category) return false;
    return visibleBuildings.some((b) => {
      if (!b.isNew || b.category !== tab.category) return false;
      if (tab.infraSub) return b.infraSubcategory === tab.infraSub;
      if (tab.id === 'infrastructure') return b.infraSubcategory !== 'roads';
      return true;
    });
  };

  const infraSubHasNew = (sub: InfrastructureSubcategory): boolean =>
    visibleBuildings.some((b) => b.isNew && b.category === 'infrastructure' && b.infraSubcategory === sub);

  const leisureSubHasNew = (sub: LeisureSubcategory): boolean =>
    visibleBuildings.some((b) => b.isNew && b.category === 'leisure' && b.leisureSubcategory === sub);

  const rawItems = normalizedQuery
    ? visibleBuildings.filter(
        (b) =>
          b.name.toLowerCase().includes(normalizedQuery) ||
          b.description.toLowerCase().includes(normalizedQuery) ||
          (b.purpose ?? '').toLowerCase().includes(normalizedQuery) ||
          getBuildingDisplayCategory(b).toLowerCase().includes(normalizedQuery)
      )
    : showFavoritesTab
    ? visibleBuildings.filter((b) => favoriteBuildingIds.includes(b.id))
    : visibleBuildings.filter((b) => {
        if (b.category !== activeCategory) return false;
        if (activeCategory === 'residential') {
          return b.residentialSubcategory === activeResidentialSub;
        }
        if (activeCategory === 'leisure') {
          return b.leisureSubcategory === activeLeisureSub;
        }
        if (activeCategory === 'infrastructure') {
          return b.infraSubcategory === activeInfraSub;
        }
        return true;
      });

  const filteredItems = onlyAvailable
    ? rawItems.filter((b) => !b.comingSoon && (sandboxMode || cityLevel >= getBuildingRequiredLevel(b)))
    : rawItems;

  // Mantém novidades ("NOVO") logo no início de cada categoria para acesso imediato
  const items = [...filteredItems].sort((a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)));

  // Ferramentas de rede filtradas (aparecem diretamente em Energia, Água, Esgoto, Telecomunicações e na Busca!)
  const networkTools: InfraNetworkToolCatalogItem[] = normalizedQuery
    ? INFRA_NETWORK_TOOL_CATALOG.filter(
        (t) =>
          !t.isEraser &&
          (t.name.toLowerCase().includes(normalizedQuery) ||
            t.description.toLowerCase().includes(normalizedQuery) ||
            t.purpose.toLowerCase().includes(normalizedQuery) ||
            t.badge.toLowerCase().includes(normalizedQuery))
      )
    : !showFavoritesTab && activeCategory === 'infrastructure'
    ? INFRA_NETWORK_TOOL_CATALOG.filter((t) => t.infraSubcategory === activeInfraSub)
    : [];

  const renderThumb = (b: BuildingDefinition) => {
    if (b.isRoad) return <RoadThumbnail variant={b.roadVariant} />;
    if (b.id === 'infra_rail_track') {
      return (
        <div className="w-12 h-10 grid place-items-center shrink-0 rounded-md bg-amber-950/60 border border-amber-400/30">
          <TrainTrack className="w-6 h-6 text-amber-300" aria-hidden="true" />
        </div>
      );
    }
    if (b.spritePath) {
      return (
        <div className="w-12 h-10 rounded-md bg-gradient-to-b from-slate-600/40 to-[#0c1b36] border border-sky-300/25 flex items-center justify-center p-0.5 overflow-hidden shrink-0">
          <img
            src={`${b.spritePath}?v=hd17`}
            alt={b.name}
            className="max-w-full max-h-full object-contain drop-shadow"
            loading="lazy"
          />
        </div>
      );
    }
    return (
      <div className="w-12 h-10 rounded-md bg-[#0d1f3d] border border-sky-400/20 flex items-center justify-center text-slate-500 shrink-0">
        <Building2 className="w-5 h-5" />
      </div>
    );
  };

  const activateNetTool = (item: InfraNetworkToolCatalogItem) => {
    const isAlreadyActive =
      toolMode === 'infra' &&
      activeInfraTool === item.tool &&
      (!item.isEraser || activeInfraLayer === item.layer);
    if (isAlreadyActive) {
      setActiveInfraTool(null);
      return;
    }
    setActiveInfraLayer(item.layer);
    setActiveInfraTool(item.tool);
  };

  const handleCardClick = (b: BuildingDefinition) => {
    const isTouch = lastPointerTypeRef.current === 'touch' || (typeof window !== 'undefined' && window.innerWidth < 768);
    if (isTouch) {
      if (mobilePreviewBuilding?.id === b.id && !b.comingSoon) {
        selectBuildingToBuild(b.id);
        setMobilePreviewBuilding(null);
        setShowBuildMenu(false);
      } else {
        setMobilePreviewNetTool(null);
        setMobilePreviewBuilding(b);
      }
      return;
    }
    selectBuildingToBuild(b.id);
  };

  const handleNetToolClick = (item: InfraNetworkToolCatalogItem) => {
    const isTouch = lastPointerTypeRef.current === 'touch' || (typeof window !== 'undefined' && window.innerWidth < 768);
    if (isTouch) {
      if (mobilePreviewNetTool?.id === item.id) {
        activateNetTool(item);
        setMobilePreviewNetTool(null);
        setShowBuildMenu(false);
      } else {
        setMobilePreviewBuilding(null);
        setMobilePreviewNetTool(item);
      }
      return;
    }
    activateNetTool(item);
  };

  const activeInfoBuilding = mobilePreviewBuilding ?? (!mobilePreviewNetTool ? hoveredBuilding : null);
  const activeInfoNetTool = mobilePreviewNetTool ?? (!activeInfoBuilding ? hoveredNetTool : null);

  const getCompactSummaryBadge = (b: BuildingDefinition): string => {
    const prof = getBuildingResourceProfile(b, 1);
    const resCap = getResidentialCapacityForLevel(b, 1);
    const staffCap = getStaffCapacityForLevel(b, 1);
    if (b.isRoad) return 'Via • por quadrado';
    if (b.id === 'infra_rail_track') return 'Trilho • por quadrado';
    if (prof.powerCapacity > 0) return `+${prof.powerCapacity} MW • ${staffCap} func`;
    if (prof.waterCapacity > 0) return `+${prof.waterCapacity} m³ água • ${staffCap} func`;
    if (b.infraSubcategory === 'waste' && prof.wasteCapacity > 0) {
      return `+${prof.wasteCapacity} t lixo • ${staffCap} func`;
    }
    if (prof.sewageCapacity > 0) return `+${prof.sewageCapacity} m³ esg. • ${staffCap} func`;
    if (prof.wasteCapacity > 0) return `+${prof.wasteCapacity} t lixo • ${staffCap} func`;
    if (prof.serviceCapacity > 0) return `Atende ${prof.serviceCapacity} • ${staffCap} func`;
    if (resCap > 0 && staffCap > 0) return `${resCap} mor • ${staffCap} func`;
    if (resCap > 0) return `${resCap} moradores`;
    if (staffCap > 0) return `${staffCap} funcionários`;
    return b.category === 'leisure' ? 'Lazer & Valor' : 'Paisagismo';
  };

  const dockButtons: Array<{
    id: 'build' | 'residential' | 'commercial' | 'industrial' | 'services' | 'leisure' | 'infra_roads' | 'decoration' | 'more';
    label: string;
    icon: React.ReactNode;
    active: boolean;
    gold?: boolean;
    hasNew?: boolean;
  }> = [
    {
      id: 'build',
      label: 'Construir',
      icon: <IconBuildHelmet className="w-6 h-6" />,
      active: showBuildMenu,
      gold: true,
    },
    {
      id: 'residential',
      label: 'Moradias',
      icon: <IconHouse3D className="w-6 h-6" />,
      active: showBuildMenu && activeTabId === 'residential',
      hasNew: tabHasNew(MENU_TABS.find((t) => t.id === 'residential')!),
    },
    {
      id: 'commercial',
      label: 'Comércio',
      icon: <IconShop3D className="w-6 h-6" />,
      active: showBuildMenu && activeTabId === 'commercial',
      hasNew: tabHasNew(MENU_TABS.find((t) => t.id === 'commercial')!),
    },
    {
      id: 'industrial',
      label: 'Indústrias',
      icon: <IconFactory3D className="w-6 h-6" />,
      active: showBuildMenu && activeTabId === 'industrial',
      hasNew: tabHasNew(MENU_TABS.find((t) => t.id === 'industrial')!),
    },
    {
      id: 'services',
      label: 'Serviços',
      icon: <IconServices3D className="w-6 h-6" />,
      active: showBuildMenu && activeTabId === 'services',
      hasNew: tabHasNew(MENU_TABS.find((t) => t.id === 'services')!),
    },
    {
      id: 'leisure',
      label: 'Lazer',
      icon: <IconLeisure3D className="w-6 h-6" />,
      active: showBuildMenu && activeTabId === 'leisure',
      hasNew: tabHasNew(MENU_TABS.find((t) => t.id === 'leisure')!),
    },
    {
      id: 'infra_roads',
      label: 'Ruas',
      icon: <IconRoad3D className="w-6 h-6" />,
      active: showBuildMenu && activeTabId === 'infra_roads',
      hasNew: tabHasNew(MENU_TABS.find((t) => t.id === 'infra_roads')!),
    },
    {
      id: 'decoration',
      label: 'Natureza',
      icon: <IconNature3D className="w-6 h-6" />,
      active: showBuildMenu && activeTabId === 'decoration',
      hasNew: tabHasNew(MENU_TABS.find((t) => t.id === 'decoration')!),
    },
    {
      id: 'more',
      label: 'Mais',
      icon: <IconMoreGrid3D className="w-6 h-6" />,
      active: showBuildMenu && isMoreCategoryActive,
      hasNew:
        tabHasNew(MENU_TABS.find((t) => t.id === 'infrastructure')!) ||
        tabHasNew(MENU_TABS.find((t) => t.id === 'megastructures')!) ||
        tabHasNew(MENU_TABS.find((t) => t.id === 'military')!),
    },
  ];

  const moreSubTabs = MENU_TABS.filter((t) =>
    t.id === 'infrastructure' || t.id === 'megastructures' || t.id === 'military' || t.id === 'favorites'
  );

  return (
    <section
      ref={dockRef}
      data-testid="build-menu"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{
        bottom: 'max(8px, var(--safe-bottom, 0px))',
      }}
      className={`game-construction-dock fixed left-2 right-2 z-30 pointer-events-none flex flex-col items-center gap-1.5 ${activeCategory === 'infrastructure' && activeInfraSub === 'railway' ? 'game-railway-dock' : ''}`}
    >
      {/* Tooltip rico ao passar o mouse (PC) ou cartão de confirmação ao tocar (Celular) */}
      {showBuildMenu && !dockMinimized && activeInfoBuilding && (
        <BuildingInfoCard
          building={activeInfoBuilding}
          sandboxMode={sandboxMode}
          cityLevel={cityLevel}
          money={money}
          isMobilePreview={Boolean(mobilePreviewBuilding)}
          onConfirmMobile={() => {
            if (mobilePreviewBuilding) {
              selectBuildingToBuild(mobilePreviewBuilding.id);
              setMobilePreviewBuilding(null);
              setShowBuildMenu(false);
            }
          }}
          onCloseMobile={() => setMobilePreviewBuilding(null)}
        />
      )}
      {showBuildMenu && !dockMinimized && !activeInfoBuilding && activeInfoNetTool && (
        <NetworkToolInfoCard
          item={activeInfoNetTool}
          sandboxMode={sandboxMode}
          cityLevel={cityLevel}
          money={money}
          isMobilePreview={Boolean(mobilePreviewNetTool)}
          onConfirmMobile={() => {
            if (mobilePreviewNetTool) {
              activateNetTool(mobilePreviewNetTool);
              setMobilePreviewNetTool(null);
              setShowBuildMenu(false);
            }
          }}
          onCloseMobile={() => setMobilePreviewNetTool(null)}
        />
      )}

      {/* ===== CATÁLOGO RETRÁTIL DE CONSTRUÇÕES (abre acima do dock flutuante) ===== */}
      {showBuildMenu && !dockMinimized && (
      <div className="pointer-events-auto game-panel-gold hud-sheet-up w-full max-w-5xl rounded-2xl overflow-hidden">
        {/* Cabeçalho do catálogo: Sub-abas extras (quando em Mais) + Busca (PC e Celular) + Fechar */}
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-amber-400/20 bg-[#0b1a33]/90">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0 pr-1">
            {isMoreCategoryActive || moreGroupOpen ? (
              moreSubTabs.map((tab) => {
                const active = !normalizedQuery && activeTabId === tab.id;
                const hasNew = tabHasNew(tab);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectTab(tab)}
                    data-testid={`cat-tab-${tab.id}`}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'game-btn-active text-white'
                        : 'game-pill text-slate-300 hover:text-white'
                    }`}
                  >
                    <span style={{ color: tab.accent }}>{tab.icon}</span>
                    <span>{tab.id === 'favorites' ? 'Favoritos ★' : tab.label}</span>
                    {hasNew && (
                      <span
                        data-testid={`cat-new-badge-${tab.id}`}
                        className="px-1.5 py-0.2 rounded-full bg-emerald-400 text-slate-950 text-[8px] font-black uppercase tracking-wider leading-tight"
                      >
                        NOVO
                      </span>
                    )}
                    {tab.id === 'favorites' &&
                      visibleBuildings.filter((b) => favoriteBuildingIds.includes(b.id)).length > 0 && (
                        <span className="text-[9px] px-1 rounded bg-amber-400/25 text-amber-200 font-black">
                          {visibleBuildings.filter((b) => favoriteBuildingIds.includes(b.id)).length}
                        </span>
                      )}
                  </button>
                );
              })
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-black text-amber-300 tracking-wide truncate">
                  {normalizedQuery
                    ? `Busca: "${searchQuery}"`
                    : MENU_TABS.find((t) => t.id === activeTabId)?.label ?? 'Catálogo'}
                </span>
                <span className="text-[10px] font-semibold text-slate-400 hidden sm:inline">
                  • {items.length + networkTools.length} opções
                </span>
              </div>
            )}
          </div>

          {/* Filtro Disponíveis + Pesquisa rápida + Botão Fechar catálogo */}
          <div className="flex items-center gap-1.5 shrink-0 pl-1.5 border-l border-sky-400/20">
            {!sandboxMode && (
              <button
                type="button"
                onClick={() => setOnlyAvailable((v) => !v)}
                data-testid="btn-filter-available"
                title="Mostrar apenas construções já liberadas no seu nível atual"
                className={`px-2 py-1 rounded-xl text-[10px] font-bold transition cursor-pointer shrink-0 ${
                  onlyAvailable
                    ? 'bg-emerald-500/25 border border-emerald-400/60 text-emerald-200'
                    : 'game-btn-3d text-slate-300'
                }`}
              >
                Disponíveis
              </button>
            )}
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar..."
                data-testid="build-search-input"
                className="w-28 sm:w-40 pl-7 pr-6 py-1 rounded-xl bg-[#071021] border border-sky-400/25 focus:border-amber-400/70 focus:outline-none text-[11px] text-slate-100 placeholder:text-slate-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Limpar busca"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowBuildMenu(false)}
              data-testid="btn-collapse-build-menu"
              title="Fechar catálogo"
              className="game-btn-3d flex items-center gap-1 px-2 py-1 rounded-xl text-slate-200 text-[11px] font-bold cursor-pointer"
            >
              <X className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Fechar</span>
            </button>
          </div>
        </div>

        {/* Sub-abas de Infraestrutura (Ferrovia, Transportes, Energia, Água, Esgoto, Resíduos, Telecom) */}
        {!normalizedQuery && !showFavoritesTab && activeTabId === 'infrastructure' && (
          <div
            className="flex items-center justify-between gap-2 px-2.5 py-1 bg-[#0a172e]/85 border-b border-amber-400/15 overflow-x-auto custom-scroll"
            role="group"
            aria-label="Tipos de infraestrutura"
          >
            <div className="flex items-center gap-1.5">
              {INFRA_GROUP_SUBS.map((sub) => {
                const active = activeInfraSub === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setActiveInfraSub(sub.id);
                      setHoveredBuilding(null);
                      setHoveredNetTool(null);
                    }}
                    aria-pressed={active}
                    data-testid={`infra-sub-${sub.id}`}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap border ${
                      active
                        ? 'bg-amber-400/20 text-amber-100 border-amber-400/60'
                        : 'bg-[#071021]/70 text-slate-400 hover:text-slate-200 border-sky-400/15'
                    }`}
                  >
                    <span style={{ color: sub.accent }}>{sub.icon}</span>
                    <span>{sub.label}</span>
                    {infraSubHasNew(sub.id) && (
                      <span className="px-1 py-0.2 rounded-full bg-emerald-400 text-slate-950 text-[7.5px] font-black uppercase leading-tight">
                        NOVO
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeInfraSub === 'railway' && railServices > 0 && (
                <span role="status" className="text-[10px] font-bold text-emerald-300">
                  {railServices} {railServices === 1 ? 'VLT rodando' : 'VLTs rodando'}
                </span>
              )}
              {toolMode === 'infra' && activeInfraTool && (
                <button
                  type="button"
                  onClick={() => setActiveInfraTool(null)}
                  className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/45 text-rose-100 text-[9.5px] font-bold cursor-pointer"
                >
                  Parar (ESC)
                </button>
              )}
            </div>
          </div>
        )}

        {!normalizedQuery && !showFavoritesTab && activeCategory === 'residential' && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#0a172e]/85 border-b border-sky-400/15 overflow-x-auto custom-scroll" role="group" aria-label="Tipos de moradia">
            {RESIDENTIAL_SUBS.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => {
                  setActiveResidentialSub(sub);
                  setHoveredBuilding(null);
                  setMobilePreviewBuilding(null);
                }}
                aria-pressed={activeResidentialSub === sub}
                data-testid={`residential-sub-${sub}`}
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap border ${
                  activeResidentialSub === sub
                    ? 'bg-teal-500/20 text-teal-50 border-teal-300/60'
                    : 'bg-[#071021]/70 text-slate-400 hover:text-slate-200 border-sky-400/15'
                }`}
              >
                {RESIDENTIAL_SUBCATEGORY_META[sub].label}
              </button>
            ))}
          </div>
        )}

        {/* Subcategorias de Parques e Lazer */}
        {!normalizedQuery && !showFavoritesTab && activeCategory === 'leisure' && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#0a172e]/85 border-b border-sky-400/15 overflow-x-auto custom-scroll" role="group" aria-label="Tipos de lazer">
            <span className="text-[10px] uppercase tracking-wider font-bold text-pink-300/80 mr-1 shrink-0">
              Lazer:
            </span>
            {LEISURE_SUBS.map((sub) => {
              const meta = LEISURE_SUBCATEGORY_META[sub];
              const active = activeLeisureSub === sub;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setActiveLeisureSub(sub)}
                  data-testid={`leisure-sub-${sub}`}
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap border ${
                    active
                      ? 'bg-sky-500/20 text-white border-pink-400/60'
                      : 'bg-[#071021]/70 text-slate-400 hover:text-slate-200 border-sky-400/15'
                  }`}
                >
                  {sub === 'pools_sports' ? (
                    <Waves className="w-3 h-3 text-sky-400" />
                  ) : sub === 'amusement' ? (
                    <Sparkles className="w-3 h-3 text-rose-400" />
                  ) : sub === 'monuments' ? (
                    <Landmark className="w-3 h-3 text-amber-400" />
                  ) : (
                    <Trees className="w-3 h-3 text-emerald-400" />
                  )}
                  <span>{meta.label}</span>
                  {leisureSubHasNew(sub) && (
                    <span className="px-1.5 py-0.2 rounded-full bg-emerald-400 text-slate-950 text-[8px] font-black uppercase tracking-wider leading-tight">
                      NOVO
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Lista de Construções + Ferramentas de Rede da Categoria / Busca / Favoritos */}
        <div
          className="flex items-stretch gap-2 p-2 overflow-x-auto custom-scroll"
          onMouseLeave={() => {
            setHoveredBuilding(null);
            setHoveredNetTool(null);
          }}
        >
          {items.length === 0 && networkTools.length === 0 ? (
            <div className="w-full py-4 text-center text-xs text-slate-400">
              {showFavoritesTab
                ? 'Nenhuma construção favoritada ainda. Clique na estrela ★ em qualquer cartão para salvar aqui.'
                : `Nenhuma construção ou ferramenta encontrada para "${searchQuery}".`}
            </div>
          ) : (
            <>
              {/* 1. Construções / Instalações da categoria */}
              {items.map((b) => {
                const isSelected = toolMode === 'build' && selectedBuildId === b.id;
                const isFav = favoriteBuildingIds.includes(b.id);
                const price = getBuildingPrice(b);
                const reqLevel = getBuildingRequiredLevel(b);
                const levelLocked = !sandboxMode && cityLevel < reqLevel;
                const affordable = sandboxMode || money >= price;
                const footprint = formatFootprint(b);
                const canEvolve = !b.isRoad && b.canEvolve !== false && (b.maxLevel ?? 1) > 1;
                const compactStat = getCompactSummaryBadge(b);

                return (
                  <div
                    key={b.id}
                    onPointerDown={(e) => {
                      lastPointerTypeRef.current = e.pointerType || 'mouse';
                    }}
                    onMouseMove={() => {
                      lastPointerTypeRef.current = 'mouse';
                    }}
                    onMouseEnter={() => {
                      if (lastPointerTypeRef.current !== 'touch') {
                        setHoveredNetTool(null);
                        setHoveredBuilding(b);
                      }
                    }}
                    data-testid={`build-item-${b.id}`}
                    className={`relative group shrink-0 w-48 sm:w-52 text-left rounded-xl border transition flex flex-col justify-between ${
                      isSelected
                        ? 'bg-emerald-950/75 border-emerald-400 ring-1 ring-emerald-400/40'
                        : b.comingSoon || levelLocked
                        ? 'bg-[#0b1830]/65 border-rose-400/25 opacity-80 hover:opacity-100'
                        : 'bg-[#0c1c38]/90 hover:bg-[#13294d] border-sky-400/15 hover:border-sky-400/40'
                    }`}
                  >
                    {/* Botão Favoritar ★ */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavoriteBuilding(b.id);
                      }}
                      title={isFav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                      aria-label={isFav ? `Remover ${b.name} dos favoritos` : `Favoritar ${b.name}`}
                      className="absolute top-1.5 right-1.5 z-10 p-0.5 rounded hover:bg-white/10 transition cursor-pointer"
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          isFav
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-500 hover:text-amber-300'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCardClick(b)}
                      className="w-full h-full p-2 text-left flex flex-col justify-between cursor-pointer rounded-xl"
                    >
                    <div className="flex items-center gap-2 pr-4">
                      <div className="relative shrink-0">
                        {renderThumb(b)}
                        {levelLocked && (
                          <span
                            title={`Requer Nível ${reqLevel}`}
                            className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-rose-600 border border-rose-200 flex items-center justify-center text-white shadow"
                          >
                            <Lock className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold text-slate-100 leading-tight line-clamp-2">
                          {b.name}
                        </div>
                        <div className="mt-1 flex items-center gap-1 flex-wrap">
                          {b.isNew && (
                            <span
                              data-testid={`card-new-badge-${b.id}`}
                              className="px-1.5 py-0.2 rounded-full bg-emerald-400 text-slate-950 text-[8px] font-black uppercase tracking-wider leading-tight"
                            >
                              NOVO
                            </span>
                          )}
                          {b.canBuildOnWater && !b.isRoad && (
                            <span className="px-1.5 py-0.2 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-[8px] font-black uppercase tracking-wider leading-tight">
                              ÁGUA
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-[#071021] border border-sky-400/20 text-[9px] font-bold text-amber-300 tabular-nums">
                            {footprint}
                          </span>
                          {b.comingSoon ? (
                            <span className="text-[9px] font-semibold text-amber-400">Futuro</span>
                          ) : levelLocked ? (
                            <span className="text-[9px] font-bold text-rose-300 flex items-center gap-0.5">
                              <Lock className="w-2.5 h-2.5" /> Nv.{reqLevel}
                            </span>
                          ) : (
                            <span className="text-[9px] font-semibold text-emerald-400">
                              {canEvolve ? `Nív. 1→${b.maxLevel}` : b.isRoad ? 'Via' : `Nv.${reqLevel}`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-300 gap-1">
                      <span className="truncate font-medium text-sky-200/90">
                        {b.comingSoon
                          ? 'Em breve'
                          : levelLocked
                          ? `Libera Nv.${reqLevel}`
                          : compactStat}
                      </span>
                      {!b.comingSoon && (
                        <span
                          className={`text-[10px] font-extrabold tabular-nums shrink-0 ${
                            sandboxMode
                              ? 'text-emerald-300/90'
                              : !affordable
                              ? 'text-rose-400'
                              : 'text-amber-300'
                          }`}
                        >
                          {formatUrbanCredits(price)}
                        </span>
                      )}
                    </div>
                    </button>
                  </div>
                );
              })}

              {/* Separador visual entre Instalações e Ferramentas de Rede */}
              {items.length > 0 && networkTools.length > 0 && (
                <div className="w-px self-stretch bg-sky-400/25 mx-0.5 shrink-0" />
              )}

              {/* 2. Ferramentas de Rede (Postes, Cabos, Canos de Água, Canos de Esgoto, Antenas, Fibra Óptica, Vala) */}
              {networkTools.map((nt) => {
                const isActive =
                  toolMode === 'infra' &&
                  activeInfraTool === nt.tool &&
                  (!nt.isEraser || activeInfraLayer === nt.layer);
                const levelLocked = !sandboxMode && !nt.isEraser && cityLevel < nt.requiredLevel;
                const affordable = sandboxMode || nt.isEraser || money >= nt.unitPrice;

                return (
                  <div
                    key={nt.id}
                    onPointerDown={(e) => {
                      lastPointerTypeRef.current = e.pointerType || 'mouse';
                    }}
                    onMouseMove={() => {
                      lastPointerTypeRef.current = 'mouse';
                    }}
                    onMouseEnter={() => {
                      if (lastPointerTypeRef.current !== 'touch') {
                        setHoveredBuilding(null);
                        setHoveredNetTool(nt);
                      }
                    }}
                    onClick={() => handleNetToolClick(nt)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleNetToolClick(nt);
                      }
                    }}
                    data-testid={`build-net-tool-${nt.id}`}
                    className={`relative group shrink-0 w-48 sm:w-52 text-left rounded-xl p-2 border transition cursor-pointer flex flex-col justify-between ${
                      isActive
                        ? 'bg-sky-950/90 border-amber-400 ring-1 ring-amber-400/50'
                        : levelLocked
                        ? 'bg-[#0b1830]/65 border-rose-400/25 opacity-80 hover:opacity-100'
                        : nt.isEraser
                        ? 'bg-rose-950/35 hover:bg-rose-950/60 border-rose-400/25 hover:border-rose-400/55'
                        : 'bg-[#0b1c36]/95 hover:bg-[#132c52] border-sky-400/25 hover:border-sky-300/55'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="relative shrink-0">
                        <NetworkToolThumbnail item={nt} />
                        {levelLocked && (
                          <span
                            title={`Requer Nível ${nt.requiredLevel}`}
                            className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-rose-600 border border-rose-200 flex items-center justify-center text-white shadow"
                          >
                            <Lock className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold text-white leading-tight line-clamp-2">
                          {nt.shortLabel}
                        </div>
                        <div className="mt-1 flex items-center gap-1 flex-wrap">
                          <span
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold border"
                            style={{
                              backgroundColor: `${nt.accent}20`,
                              borderColor: `${nt.accent}55`,
                              color: nt.accent,
                            }}
                          >
                            {nt.isEraser ? (
                              <span className="inline-flex items-center gap-0.5">
                                <Eraser className="w-2.5 h-2.5" /> Remover
                              </span>
                            ) : (
                              nt.badge
                            )}
                          </span>
                          {!nt.isEraser && (
                            <span
                              className={`text-[9px] font-bold ${
                                levelLocked ? 'text-rose-300' : 'text-slate-300'
                              }`}
                            >
                              Nv.{nt.requiredLevel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[10px] gap-1">
                      <span className="truncate text-sky-200/90 font-medium">
                        {isActive
                          ? 'Ativo • Arraste no mapa'
                          : levelLocked
                          ? `Libera Nv.${nt.requiredLevel}`
                          : nt.isEraser
                          ? 'Apagar trechos'
                          : 'Clique e arraste'}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold tabular-nums shrink-0 ${
                          nt.isEraser
                            ? 'text-rose-300'
                            : sandboxMode
                            ? 'text-emerald-300/90'
                            : !affordable
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }`}
                      >
                        {nt.isEraser ? 'Grátis' : `${formatUrbanCredits(nt.unitPrice)}/un`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
      )}

      {/* ===== SETA SUPERIOR PARA RECOLHER / EXPANDIR O MENU INFERIOR ===== */}
      <button
        type="button"
        onClick={() => {
          if (dockMinimized) {
            setDockMinimized(false);
          } else if (showBuildMenu) {
            setShowBuildMenu(false);
          } else {
            setDockMinimized(true);
          }
        }}
        data-testid={dockMinimized ? 'btn-expand-build-menu' : 'btn-toggle-dock'}
        title={
          dockMinimized
            ? 'Expandir menu inferior'
            : showBuildMenu
            ? 'Recolher catálogo de construções'
            : 'Recolher menu inferior'
        }
        className="pointer-events-auto game-panel px-4 py-0.5 rounded-full text-amber-300 hover:text-amber-200 flex items-center justify-center cursor-pointer transition hover:scale-105"
      >
        {dockMinimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {/* ===== MENU PRINCIPAL INFERIOR (DOCK FLUTUANTE AZUL-MARINHO + DOURADO) ===== */}
      {!dockMinimized && (
        <nav
          aria-label="Categorias principais de construção"
          data-testid="bottom-main-dock"
          className="pointer-events-auto game-panel-gold max-w-full rounded-2xl px-1.5 sm:px-2 py-1.5 flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar"
        >
          {dockButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => handleDockButton(btn.id)}
              data-testid={btn.id === 'build' ? 'btn-expand-build-menu' : `cat-tab-${btn.id}`}
              className={`relative shrink-0 min-w-[48px] sm:min-w-[66px] min-h-[44px] sm:min-h-[54px] px-1.5 sm:px-2 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                btn.gold
                  ? 'game-btn-gold'
                  : btn.active
                  ? 'game-btn-active text-white'
                  : 'game-btn-3d text-slate-100'
              }`}
            >
              {btn.icon}
              <span
                className={`text-[9.5px] sm:text-[10px] font-black leading-none tracking-tight whitespace-nowrap ${
                  btn.gold ? 'text-slate-950' : 'text-slate-100'
                }`}
              >
                {btn.label}
              </span>
              {btn.hasNew && (
                <span
                  aria-label="Contém novidades"
                  className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[#081326] shadow"
                />
              )}
            </button>
          ))}
        </nav>
      )}
    </section>
  );
};
