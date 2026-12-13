export interface CityEventChoice {
  id: string;
  label: string;
  description: string;
  moneyDelta: number; // negativo = investimento, positivo = ganho imediato
  happinessDelta: number;
  xpDelta: number;
}

export interface CityEventDefinition {
  id: string;
  badge: string;
  title: string;
  description: string;
  choices: [CityEventChoice, CityEventChoice];
}

export const CITY_EVENTS: CityEventDefinition[] = [
  {
    id: 'beach_music_festival',
    badge: 'TURISMO & CULTURA',
    title: 'Festival de Música na Orla',
    description:
      'Produtores culturais querem organizar um grande festival ao pôr do sol na praia da cidade, atraindo visitantes de toda a região.',
    choices: [
      {
        id: 'sponsor',
        label: 'Patrocinar palco principal',
        description: 'Investe ₡ 500 e gera grande retorno turístico (+₡ 1.150, +10% felicidade, +50 XP).',
        moneyDelta: 650,
        happinessDelta: 10,
        xpDelta: 50,
      },
      {
        id: 'community',
        label: 'Apoiar edição comunitária',
        description: 'Sem custo municipal — moradores celebram na praça (+4% felicidade, +20 XP).',
        moneyDelta: 0,
        happinessDelta: 4,
        xpDelta: 20,
      },
    ],
  },
  {
    id: 'cruise_ship_arrival',
    badge: 'PORTO & MAR',
    title: 'Cruzeiro Turístico na Baía',
    description:
      'Um transatlântico incluiu sua ilha na rota de verão! Centenas de turistas querem conhecer o comércio e os pontos turísticos.',
    choices: [
      {
        id: 'vip_welcome',
        label: 'Organizar recepção especial',
        description: 'Recepção com feira local e passeios (+₡ 1.100 líquidos, +6% felicidade, +45 XP).',
        moneyDelta: 1100,
        happinessDelta: 6,
        xpDelta: 45,
      },
      {
        id: 'standard',
        label: 'Recepção padrão no píer',
        description: 'Fluxo normal de desembarque (+₡ 550, +2% felicidade).',
        moneyDelta: 550,
        happinessDelta: 2,
        xpDelta: 15,
      },
    ],
  },
  {
    id: 'innovation_fair',
    badge: 'ECONOMIA & INOVAÇÃO',
    title: 'Feira de Tecnologia & Startups',
    description:
      'Empreendedores propuseram sediar uma exposição de cidades inteligentes no centro urbano.',
    choices: [
      {
        id: 'host_full',
        label: 'Sedia-la no centro cívico',
        description: 'Atrai negócios e prestígio (+₡ 750 líquidos, +75 XP, +4% felicidade).',
        moneyDelta: 750,
        happinessDelta: 4,
        xpDelta: 75,
      },
      {
        id: 'symbolic',
        label: 'Apenas apoio institucional',
        description: 'Evento enxuto sem gastos extras (+₡ 200, +30 XP).',
        moneyDelta: 200,
        happinessDelta: 2,
        xpDelta: 30,
      },
    ],
  },
  {
    id: 'green_mutirao',
    badge: 'MEIO AMBIENTE',
    title: 'Mutirão Cidade Mais Verde',
    description:
      'Associações de bairro se mobilizaram para plantar mudas nativas e revitalizar praças e calçadas.',
    choices: [
      {
        id: 'fund_trees',
        label: 'Financiar mudas e jardins',
        description: 'Custo de ₡ 250 — eleva muito o bem-estar (+11% felicidade, +55 XP).',
        moneyDelta: -250,
        happinessDelta: 11,
        xpDelta: 55,
      },
      {
        id: 'volunteers',
        label: 'Apoiar voluntários',
        description: 'Sem custo financeiro (+4% felicidade, +20 XP).',
        moneyDelta: 0,
        happinessDelta: 4,
        xpDelta: 20,
      },
    ],
  },
  {
    id: 'gastronomy_week',
    badge: 'COMÉRCIO LOCAL',
    title: 'Semana Gastronômica Municipal',
    description:
      'Padarias, cafés e restaurantes da cidade querem promover um circuito gastronômico aberto ao público.',
    choices: [
      {
        id: 'promote',
        label: 'Divulgar em toda a região',
        description: 'Aquece o comércio e alegra os bairros (+₡ 820 líquidos, +7% felicidade, +35 XP).',
        moneyDelta: 820,
        happinessDelta: 7,
        xpDelta: 35,
      },
      {
        id: 'local_only',
        label: 'Manter circuito local',
        description: 'Movimento tranquilo no comércio (+₡ 350, +3% felicidade).',
        moneyDelta: 350,
        happinessDelta: 3,
        xpDelta: 15,
      },
    ],
  },
  {
    id: 'global_investors',
    badge: 'DESENVOLVIMENTO',
    title: 'Comitiva de Investidores',
    description:
      'Um consórcio interessou-se pelo crescimento da sua cidade e ofereceu um aporte para obras urbanas.',
    choices: [
      {
        id: 'accept_grant',
        label: 'Firmar parceria urbana',
        description: 'Recebe aporte imediato (+₡ 1.500, +50 XP, +2% felicidade).',
        moneyDelta: 1500,
        happinessDelta: 2,
        xpDelta: 50,
      },
      {
        id: 'stay_independent',
        label: 'Priorizar autonomia local',
        description: 'Moradores elogiam o foco comunitário (+7% felicidade, +35 XP).',
        moneyDelta: 0,
        happinessDelta: 7,
        xpDelta: 35,
      },
    ],
  },
];
