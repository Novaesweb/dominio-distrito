import type { MapPresetId } from '../types/game';

export interface MapPresetMeta {
  id: MapPresetId;
  name: string;
  subtitle: string;
  description: string;
  accent: string;
  recommendedSize: number;
}

export const MAP_PRESETS: MapPresetMeta[] = [
  {
    id: 'green_plains',
    name: 'Planície Verde',
    subtitle: 'Equilibrado e amplo',
    description: 'Planície fértil com rio curvo a leste e bosques naturais nas bordas. Ideal para megaconstruções.',
    accent: '#22c55e',
    recommendedSize: 36,
  },
  {
    id: 'mountain_valley',
    name: 'Vale Montanhoso',
    subtitle: 'Colinas e vale central',
    description: 'Vale abrigado por encostas arborizadas e um riacho serpenteante com terrenos planos no centro.',
    accent: '#64748b',
    recommendedSize: 36,
  },
  {
    id: 'coastal_city',
    name: 'Cidade Litorânea',
    subtitle: 'Orla marítima aberta',
    description: 'Extensa faixa costeira voltada para o oceano, ideal para avenidas beira-mar e mansões de luxo.',
    accent: '#0ea5e9',
    recommendedSize: 36,
  },
  {
    id: 'monumental_coast',
    name: 'Costa Monumental',
    subtitle: 'Oceano infinito, cordilheira & delta',
    description: 'Território colossal 100% aberto e natural — toda a área plana do pé da serra até as praias e o mar liberada para você construir livremente.',
    accent: '#06b6d4',
    recommendedSize: 108,
  },
  {
    id: 'tropical_island',
    name: 'Ilha Tropical',
    subtitle: 'Cercada por águas azuis',
    description: 'Ilha cercada por mar cristalino com vegetação exuberante e amplo platô central construtível.',
    accent: '#14b8a6',
    recommendedSize: 36,
  },
  {
    id: 'rural_region',
    name: 'Região Rural',
    subtitle: 'Campos abertos e bosques',
    description: 'Campos abertos com córrego tranquilo e capões de mata nativa, perfeito para estradas rurais e vilas.',
    accent: '#eab308',
    recommendedSize: 36,
  },
  {
    id: 'great_rivers',
    name: 'Território Supremo (Grandes Rios)',
    subtitle: 'Dois rios e muitas pontes',
    description: 'Território cortado por dois grandes rios formando ilhas urbanas conectáveis por pontes e rodovias.',
    accent: '#38bdf8',
    recommendedSize: 36,
  },
  {
    id: 'desert_oasis',
    name: 'Deserto Imperial',
    subtitle: 'Dunas douradas e oásis férteis',
    description: 'Território arenoso ensolarado com dois oásis de águas cristalinas e bordas férteis para grandes projetos.',
    accent: '#f59e0b',
    recommendedSize: 36,
  },
];

export const MAP_SIZE_OPTIONS: Array<{ size: number; label: string; note: string }> = [
  { size: 28, label: 'Compacto (28×28)', note: 'Máximo desempenho em celulares' },
  { size: 36, label: 'Padrão (36×36)', note: 'Equilíbrio ideal' },
  { size: 48, label: 'Amplo (48×48)', note: 'Grandes metrópoles e megaprojetos' },
  { size: 60, label: 'Metrópole (60×60)', note: 'Território grande com 9 setores amplos' },
  { size: 72, label: 'Grande (72×72)', note: 'Escala macro costeira' },
  { size: 96, label: 'Grande (96×96)', note: '9.216 terrenos livres' },
  { size: 108, label: 'Gigante (108×108)', note: '11.664 terrenos (Recomendado)' },
  { size: 120, label: 'Continente (120×120)', note: '14.400 terrenos — escala máxima épica' },
];
