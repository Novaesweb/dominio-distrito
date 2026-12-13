import type { BuildingInfraReport, NeedKey } from '../types/game';

type ThoughtTone = 'positive' | 'concern' | 'complaint' | 'information' | 'neutral';

export interface CitizenThought {
  text: string;
  tone: ThoughtTone;
}

const needs: Partial<Record<NeedKey, readonly [ThoughtTone, ...string[]]>> = {
  power: ['complaint', 'Minha casa está sem energia!', 'Precisamos ligar a rede elétrica.'],
  water: ['complaint', 'Falta água em casa.', 'O abastecimento está falhando.'],
  sewage: ['complaint', 'Minha casa está sem rede de esgoto.', 'O esgoto precisa de tratamento.'],
  waste: ['complaint', 'Minha casa está sem coleta de lixo.', 'O lixo está acumulando. Cadê a coleta?'],
  security: ['concern', 'Faz falta uma delegacia por aqui.', 'Queria me sentir mais seguro.'],
  health: ['concern', 'Falta atendimento de saúde perto de casa.', 'Onde posso receber atendimento?'],
  education: ['concern', 'A escola fica longe de casa.', 'O bairro precisa de mais escolas.'],
  commerce_leisure: ['concern', 'Faz falta um lugar para passear.', 'Um parque seria bem-vindo.'],
  transit: ['information', 'Falta transporte perto de casa.', 'Seria bom ter uma parada por aqui.'],
};

export function chooseCitizenThought(
  report: BuildingInfraReport,
  pollution: number,
  congestion: number,
  rotation: number
): CitizenThought {
  const candidates: Array<readonly [ThoughtTone, ...string[]]> = [];
  for (const need of report.needs) {
    const messages = needs[need.key];
    if (messages && need.status === 'unmet') candidates.push(messages);
    else if (messages && need.status === 'partial') {
      const adjective = need.key === 'power' ? 'A luz oscila no bairro.'
        : need.key === 'water' ? 'A água está chegando com dificuldade.'
        : need.key === 'sewage' ? 'A rede de esgoto está sobrecarregada.'
        : need.key === 'waste' ? 'A coleta não está dando conta do lixo.'
        : `O atendimento de ${need.label.toLocaleLowerCase('pt-BR')} ainda é parcial.`;
      candidates.push(['concern', adjective]);
    }
  }
  if (pollution >= 35) candidates.push(['concern', 'O ar está pesado perto de casa.', 'Queria respirar um ar mais limpo.']);
  if (congestion >= 1) candidates.push(['concern', 'O trânsito está carregado nesta rua.', 'Está demorando passar por aqui.']);

  if (candidates.length === 0) {
    const basics = report.needs.filter((need) => need.key === 'power' || need.key === 'water');
    const leisure = report.needs.some((need) => need.key === 'commerce_leisure' && need.status === 'met');
    const waste = report.needs.some((need) => need.key === 'waste' && need.status === 'met');
    if (basics.length === 2 && basics.every((need) => need.status === 'met')) {
      candidates.push(['positive', 'Tem água e energia em casa.', 'O abastecimento está em dia.']);
    }
    if (leisure) candidates.push(['positive', 'Gosto de ter lazer perto de casa.', 'Bom ter um lugar para passear.']);
    if (waste) candidates.push(['positive', 'A coleta está em dia por aqui.', 'O lixo de casa está sendo recolhido.']);
    if (candidates.length === 0) candidates.push(['neutral', 'Vou caminhar pelo bairro.']);
  }
  const [tone, ...phrases] = candidates[rotation % candidates.length];
  return { tone, text: phrases[Math.floor(rotation / candidates.length) % phrases.length] };
}
