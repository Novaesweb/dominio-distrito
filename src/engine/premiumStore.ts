/** Protótipo local de coleção: Dominium demonstrativo, sem pagamento real ou conversão. */
export const PREMIUM_PRODUCTS = [
  {
    id: 'palacio-celestial', buildingId: 'mega_palacio_celestial', name: 'Palácio Celestial', rarity: 'Épico',
    description: 'Conjunto Modular exclusivo com 5 peças montáveis (Salão Real, Ala Lateral, Pórtico, Jardins e Torre Mirante). Monte seu palácio do seu jeito e ative o Bônus de Conjunto!',
    image: '/sprites/mega/premium_palacio_celestial.webp', price: 1800,
  },
  {
    id: 'resort-ilha-privada', buildingId: 'mega_resort_central', name: 'Resort Ilha Privada', rarity: 'Épico',
    description: 'Conjunto Modular costeiro com 4 peças (Hotel Central, Bangalôs sobre a Água, Deck com Piscina Infinita e Clube Náutico). Monte sobre a praia e o mar para ativar o Bônus Turístico!',
    image: '/sprites/mega/mega_condo_oasis.png', price: 1200,
  },
  {
    id: 'parque-tematico-modular', buildingId: 'mega_parque_portal', name: 'Parque Temático Modular', rarity: 'Épico',
    description: 'Conjunto Modular de entretenimento com 4 peças (Portal Central, Roda-Gigante, Lago dos Cisnes e Vila Gastronômica). Monte seu parque de diversões e ative o Bônus de Diversão!',
    image: '/sprites/mega/mega_amusement_park.png', price: 1100,
  },
  {
    id: 'guardiao-mech-tita', buildingId: 'mega_mech_guardiao', name: 'Guardião Mech Titã (Animado)', rarity: 'Lendário',
    description: 'Peça decorativa exclusiva em 3D com animação de cruzar os braços para deixar sua cidade ainda mais estilosa. Apenas enfeite: não precisa de energia, água nem funcionários.',
    image: '/sprites/kits/mech-robot-hd.webp', price: 900,
  },
] as const;
const KEY = 'dd:premium_collection_demo_v1';
const STARTING_BALANCE = 5500;
export interface PremiumAccount { balance: number; owned: string[] }
export function getPremiumAccount(): PremiumAccount {
  let owned: string[] = [];
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (Array.isArray(data)) owned = [...new Set(data.filter(id => typeof id === 'string' && PREMIUM_PRODUCTS.some(p => p.id === id)))];
  } catch { /* O catálogo continua acessível, mesmo sem armazenamento. */ }
  return { owned, balance: STARTING_BALANCE - PREMIUM_PRODUCTS.filter(p => owned.includes(p.id)).reduce((sum,p)=>sum+p.price,0) };
}
export function hasPremiumProduct(id:string):boolean {
  return getPremiumAccount().owned.includes(id);
}
export function purchasePremiumProduct(id:string):PremiumAccount {
  const product = PREMIUM_PRODUCTS.find(p=>p.id===id);
  if (!product) throw new Error('Produto indisponível.');
  const account = getPremiumAccount();
  if (account.owned.includes(id)) return account;
  if (account.balance < product.price) throw new Error('Saldo de demonstração insuficiente.');
  const owned = [...account.owned, id];
  try { localStorage.setItem(KEY, JSON.stringify(owned)); }
  catch { throw new Error('Não foi possível salvar a coleção neste navegador.'); }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('storage'));
  return getPremiumAccount();
}
