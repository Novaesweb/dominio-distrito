import type { WeatherType } from '../types/game';

export type DisasterKind = 'meteor' | 'fire' | 'storm' | 'windstorm';

export interface ActiveDisaster {
  id: string;
  kind: DisasterKind;
  title: string;
  districtName: string;
  x: number;
  y: number;
  buildingUid?: string;
  buildingName?: string;
  startedAt: number;
  expiresAtTick?: number;
  /** Timestamp (ms) em que um incêndio não combatido destrói o prédio por completo. */
  burnDeadlineAt?: number;
  /** Duração total (ms) da janela de combate ao incêndio para renderizar barra de risco. */
  burnDurationMs?: number;
  /** True quando o fogo já destruiu o prédio e restam apenas escombros para limpar. */
  isRubble?: boolean;
  /** Resumo dos danos reais causados (ex.: "2 casas e 3 trechos de rua destruídos"). */
  destroyedSummary?: string;
  /** Timestamp (ms) em que os destroços/cratera são limpos automaticamente. */
  rubbleExpiresAt?: number;
  /** Coordenadas de solo afetadas por cratera/escombros (bloqueiam construção até limpeza). */
  affectedCoords?: Array<{ x: number; y: number }>;
}

export interface PendingDisaster {
  id: string;
  kind: 'meteor';
  districtName: string;
  x: number;
  y: number;
  targetLabel: string;
  impactAt: number;
  createdAt: number;
}

export interface CityNewsArticle {
  id: string;
  day: number;
  category: 'plantao' | 'distritos' | 'economia' | 'clima' | 'cultura';
  urgent?: boolean;
  headline: string;
  summary: string;
  districtName?: string;
  coords?: { x: number; y: number };
  disasterId?: string;
  createdAt: number;
}

export const DISASTER_META: Record<
  DisasterKind,
  {
    label: string;
    emoji: string;
    actionLabel: string;
    headline: (targetName: string, district: string) => string;
    summary: (targetName: string, district: string) => string;
  }
> = {
  meteor: {
    label: 'Queda de Meteoro',
    emoji: '☄️',
    actionLabel: 'Limpar Cratera e Escombros',
    headline: (_target, district) => `PLANTÃO: Meteoro atinge ${district} e destrói quarteirão!`,
    summary: (_target, district) =>
      `Um meteoro cruzou o céu e explodiu em ${district}, abrindo uma cratera fumegante. Limpe os escombros para reconstruir a área.`,
  },
  fire: {
    label: 'Incêndio Urbano',
    emoji: '🔥',
    actionLabel: 'Acionar Bombeiros',
    headline: (target, district) => `URGENTE: Incêndio atinge ${target} em ${district}!`,
    summary: (target, district) =>
      `Chamas consomem ${target} no distrito ${district}. Acione os bombeiros antes que a estrutura desabe!`,
  },
  storm: {
    label: 'Tempestade Elétrica',
    emoji: '⚡',
    actionLabel: 'Estabilizar Rede',
    headline: (_target, district) => `ALERTA CLIMÁTICO: Raios intensos atingem ${district}!`,
    summary: (_target, district) =>
      `Descargas elétricas durante a chuva causam faíscas e risco de incêndio no distrito ${district}.`,
  },
  windstorm: {
    label: 'Vendaval na Ilha',
    emoji: '🌪️',
    actionLabel: 'Emitir Alerta',
    headline: (_target, district) => `PLANTÃO: Vendaval com redemoinho passa por ${district}!`,
    summary: (_target, district) =>
      `Rajadas fortes levantam poeira e sacodem as árvores em ${district}. Recomenda-se cautela aos moradores.`,
  },
};

export function createInitialCityNews(cityName: string): CityNewsArticle[] {
  const now = Date.now();
  return [
    {
      id: `news_init_1_${now}`,
      day: 1,
      category: 'distritos',
      headline: `Ao Vivo: ${cityName} entra no ar no canal Distrito News`,
      summary: `O Diário dos Distritos acompanha em tempo real o clima, as obras e qualquer emergência na ilha.`,
      createdAt: now,
    },
    {
      id: `news_init_2_${now}`,
      day: 1,
      category: 'clima',
      headline: `Previsão do Tempo: brisa costeira suave e visibilidade limpa sobre ${cityName}`,
      summary: `Radares meteorológicos monitoram a aproximação de frentes frias e chuvas na região.`,
      createdAt: now - 1000,
    },
  ];
}

export function buildWeatherNews(weather: WeatherType, cityName: string, day: number): CityNewsArticle {
  const now = Date.now();
  if (weather === 'rain') {
    return {
      id: `news_w_rain_${now.toString(36)}`,
      day,
      category: 'clima',
      headline: `Tempo Muda: frente fria traz chuva para os bairros de ${cityName}`,
      summary: `As avenidas ficam molhadas e a Defesa Civil monitora possíveis rajadas de vento e raios.`,
      createdAt: now,
    };
  }
  if (weather === 'partly_cloudy') {
    return {
      id: `news_w_cloud_${now.toString(36)}`,
      day,
      category: 'clima',
      headline: `Meteorologia: nuvens carregadas avançam sobre a costa de ${cityName}`,
      summary: `O céu fica parcialmente nublado e há possibilidade de pancadas de chuva nas próximas horas.`,
      createdAt: now,
    };
  }
  return {
    id: `news_w_sun_${now.toString(36)}`,
    day,
    category: 'clima',
    headline: `Sol de Volta: tempo firma e abre o céu sobre ${cityName}`,
    summary: `Após a passagem das nuvens, moradores retomam o movimento nas praças e na orla.`,
    createdAt: now,
  };
}

export function buildDailyCityNews(params: {
  day: number;
  cityName: string;
  population: number;
  happiness: number;
  weather: string;
  buildingCount: number;
  netPerTick: number;
  unsuppliedPower?: number;
  unsuppliedWater?: number;
  unemploymentRate?: number;
  municipalLoanDebt?: number;
  approvalPct?: number;
}): CityNewsArticle {
  const {
    day,
    cityName,
    population,
    happiness,
    weather,
    buildingCount,
    netPerTick,
    unsuppliedPower = 0,
    unsuppliedWater = 0,
    unemploymentRate = 0,
    municipalLoanDebt = 0,
    approvalPct,
  } = params;

  // Prioriza notícias 100% causais ligadas ao estado real da simulação
  if (unsuppliedPower >= 2) {
    return {
      id: `news_pow_d${day}_${Date.now().toString(36)}`,
      day,
      createdAt: Date.now(),
      category: 'distritos',
      urgent: true,
      headline: `Alerta de Energia: ${unsuppliedPower} construções sofrem sem energia em ${cityName}`,
      summary: `Moradores cobram ampliação das usinas ou extensão da rede elétrica para normalizar o fornecimento nos bairros.`,
    };
  }
  if (unsuppliedWater >= 2) {
    return {
      id: `news_wat_d${day}_${Date.now().toString(36)}`,
      day,
      createdAt: Date.now(),
      category: 'distritos',
      urgent: true,
      headline: `Abastecimento: ${unsuppliedWater} lotes aguardam conexão de água em ${cityName}`,
      summary: `A Secretaria de Infraestrutura recomenda instalar estações de água ou expandir as tubulações subterrâneas.`,
    };
  }
  if (population >= 20 && unemploymentRate >= 18) {
    return {
      id: `news_jobs_d${day}_${Date.now().toString(36)}`,
      day,
      createdAt: Date.now(),
      category: 'economia',
      headline: `Mercado de Trabalho: desemprego atinge ${Math.round(unemploymentRate)}% em ${cityName}`,
      summary: `Empresários sugerem abrir novas zonas comerciais, indústrias ou serviços públicos para gerar empregos.`,
    };
  }
  if (municipalLoanDebt > 0 && day % 2 === 0) {
    return {
      id: `news_debt_d${day}_${Date.now().toString(36)}`,
      day,
      createdAt: Date.now(),
      category: 'economia',
      headline: `Finanças Públicas: ${cityName} administra dívida municipal de ₡ ${municipalLoanDebt.toLocaleString('pt-BR')}`,
      summary: `O saldo diário está em ${netPerTick >= 0 ? '+' : ''}₡ ${netPerTick.toLocaleString('pt-BR')}. Acompanhe no Livro Financeiro.`,
    };
  }
  if (typeof approvalPct === 'number' && approvalPct >= 82 && day % 3 === 0) {
    return {
      id: `news_app_d${day}_${Date.now().toString(36)}`,
      day,
      createdAt: Date.now(),
      category: 'cultura',
      headline: `Aprovação em Alta: gestão de ${cityName} alcança ${approvalPct}% de aprovação popular`,
      summary: `Moradores destacam a qualidade dos serviços públicos, infraestrutura ativa e organização urbana.`,
    };
  }

  const templates: Array<Omit<CityNewsArticle, 'id' | 'day' | 'createdAt'>> = [
    {
      category: 'economia',
      headline:
        netPerTick >= 0
          ? `Contas no azul: ${cityName} registra superávit municipal no Dia ${day}`
          : `Alerta fiscal: Prefeitura avalia ajustes no orçamento de ${cityName}`,
      summary: `Com ${buildingCount} estruturas ativas, o balanço atual está em ${netPerTick >= 0 ? '+' : ''}₡ ${netPerTick.toLocaleString('pt-BR')}.`,
    },
    {
      category: 'distritos',
      headline: `Censo em Tempo Real: ${cityName} soma ${population.toLocaleString('pt-BR')} moradores`,
      summary: `Índice de satisfação dos bairros marca ${Math.round(happiness)}% segundo levantamento do Distrito News.`,
    },
    {
      category: 'clima',
      headline:
        weather === 'rain'
          ? `Boletim do Tempo: chuva constante exige atenção nas avenidas de ${cityName}`
          : weather === 'partly_cloudy'
          ? `Boletim do Tempo: nuvens passageiras trazem clima ameno aos parques`
          : `Boletim do Tempo: céu aberto movimenta as praias e o comércio local`,
      summary: `Radares da ilha seguem monitorando qualquer mudança brusca no clima ou no espaço aéreo.`,
    },
    {
      category: 'cultura',
      headline: `Vida nos Bairros: trânsito organizado e movimento tranquilo nas praças`,
      summary: `Moradores acompanham a expansão da cidade e elogiam a manutenção das vias.`,
    },
  ];

  const pick = templates[(day + buildingCount) % templates.length];
  return {
    id: `news_d${day}_${Date.now().toString(36)}`,
    day,
    createdAt: Date.now(),
    ...pick,
  };
}
