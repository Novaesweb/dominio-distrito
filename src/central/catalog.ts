import { Home, Plus, Building2, Users, Store, Package, Trophy, CalendarDays, Newspaper, BookOpen, Settings, LifeBuoy, Map, UserRound, Target, Images, ChartNoAxesColumn, LibraryBig, Download } from 'lucide-react';
export const navigation = [
  ['Início', Home], ['Novo jogo', Plus], ['Minha cidade', Building2], ['Mapa regional', Map], ['Perfil do jogador', UserRound],
  ['Missões diárias', Target], ['Conquistas', Trophy], ['Eventos', CalendarDays], ['Ranking pessoal', ChartNoAxesColumn], ['Galeria', Images],
  ['Catálogo de construções', LibraryBig], ['Minha coleção', Package], ['Loja exclusiva', Store], ['Multiplayer', Users], ['Atualizações', Download], ['Novidades', Newspaper], ['Como jogar', BookOpen], ['Configurações', Settings], ['Suporte', LifeBuoy],
] as const;
export type Page = typeof navigation[number][0] | 'Criar cidade';
export const image = (name: string) => '/central/' + name + '.webp';
export const islandMap = {
  preset: 'tropical_island',
  name: 'Estado Litorâneo',
  size: 240,
  art: 'ilhas',
  description: 'Um amplo estado costeiro com planícies, rios, praias, muralha de pedra, avenidas e terras regionais para expansão.',
} as const;
export const modes = [
  ['Construção Livre','Construa e decore com créditos ilimitados, obras comuns instantâneas e expansão territorial gratuita.','ilha-central'],
  ['Sobrevivência','Comece com 150 mil créditos, conclua as metas do primeiro bairro e gerencie impostos, obras e serviços sem prazo para terminar.','industria'],
] as const;
export const shop = [
  {name:'Empreendimentos de luxo',art:'torres',items:[['Megacondomínios planejados','Conjuntos de torres com áreas comuns.'],['Complexos residenciais gigantes','Grandes quadras de habitação coletiva.'],['Bairros de luxo','Conjuntos residenciais com paisagismo.'],['Resorts','Empreendimentos de hospedagem e lazer.'],['Torres exclusivas','Edifícios altos de arquitetura singular.'],['Complexos empresariais','Conjuntos de escritórios e serviços.']]},
  {name:'Turismo e entretenimento',art:'parque',items:[['Parques de diversões','Atrações para grandes áreas de lazer.'],['Parques aquáticos','Piscinas e atrações aquáticas.'],['Estádios','Arenas para grandes públicos.'],['Hotéis exclusivos','Hospedagem para distritos turísticos.'],['Centros de eventos','Espaços para convenções e encontros.']]},
  {name:'Decoração premium',art:'jardim',items:[['Fontes monumentais','Espelhos d’água e fontes ornamentais.'],['Estátuas','Esculturas para marcos urbanos.'],['Jardins especiais','Conjuntos de paisagismo ornamental.'],['Praças sofisticadas','Áreas de convivência ao ar livre.'],['Iluminação personalizada','Pontos de luz para ruas e praças.']]},
  {name:'Transporte marítimo',art:'marina',items:[['Marinas exclusivas','Áreas de atracação para embarcações.'],['Portos especiais','Instalações portuárias para a orla.'],['Iates','Embarcações de recreio.'],['Navios de luxo','Grandes embarcações de passageiros.']]},
];
export const guide = [
 ['Construir ruas','Em Infraestrutura, escolha uma via e trace o percurso sobre o terreno. Use pontes nas travessias sobre a água.'],
 ['Posicionar casas e apartamentos','Abra Residencial, escolha a categoria e o modelo. Confira a prévia do lote e clique para construir.'],
 ['Mover e girar','Use M para mover uma construção. Selecione o imóvel e depois o terreno de destino. R alterna a orientação durante o posicionamento.'],
 ['Evoluir uma construção','Selecione o imóvel no mapa e consulte o próximo nível no painel da propriedade. Acompanhe o tempo da obra após confirmar.'],
 ['Validar espaços de expansão','Confira o contorno da prévia. O jogo verifica a área ocupada, os limites do mapa e o tipo de terreno antes de aceitar a construção.'],
 ['Construir serviços públicos','Na categoria Serviços, escolha um equipamento, confira a área necessária e posicione no bairro.'],
 ['Mover a câmera e usar o zoom','Arraste o mapa para navegar. Use a roda do mouse ou os botões + e − para ajustar o zoom.'],
 ['Salvar e carregar partidas','Use Salvar no mapa. No menu da cidade, escolha Salvar e voltar à Central. Em Minhas cidades você pode continuar, renomear ou excluir cada partida.'],
];
