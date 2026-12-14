import React, { useEffect, useState } from 'react';
import { Check, Crown, Gem, Hammer, PackageCheck, Sparkles, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import {
  getPremiumAccount,
  PREMIUM_PRODUCTS,
  purchasePremiumProduct,
  type PremiumAccount,
} from '../engine/premiumStore';
import { BUILDING_MAP } from '../data/buildings';
import { formatFootprint } from '../engine/footprint';

type StoreTab = 'all' | 'landmarks' | 'decorations' | 'owned';

const DECORATION_IDS = new Set([
  'guardiao-mech-tita',
  'torre-de-fogos',
  'fonte-musical',
]);

export const InGameStoreModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<StoreTab>('all');
  const [account, setAccount] = useState<PremiumAccount>(() => getPremiumAccount());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const onOpen = () => {
      setAccount(getPremiumAccount());
      setFeedback(null);
      setOpen(true);
    };
    const onStorage = () => setAccount(getPremiumAccount());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    window.addEventListener('dd:open-store', onOpen);
    window.addEventListener('storage', onStorage);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('dd:open-store', onOpen);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!open) return null;

  const filtered = PREMIUM_PRODUCTS.filter((p) => {
    const owned = account.owned.includes(p.id);
    if (tab === 'owned') return owned;
    if (tab === 'decorations') return DECORATION_IDS.has(p.id);
    if (tab === 'landmarks') return !DECORATION_IDS.has(p.id);
    return true;
  });

  const handleBuy = (productId: string, productName: string) => {
    try {
      const next = purchasePremiumProduct(productId);
      setAccount(next);
      setFeedback({ type: 'ok', text: `${productName} desbloqueado! Clique em "Construir Agora" para posicionar na cidade.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Não foi possível concluir o resgate.' });
    }
  };

  const handleBuildNow = (buildingId: string) => {
    const st = useGameStore.getState();
    st.selectBuildingToBuild(buildingId);
    st.setShowBuildMenu(false);
    setOpen(false);
  };

  return (
    <div
      data-testid="in-game-store-modal"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
    >
      <div className="game-panel-purple hud-pop-in w-full max-w-4xl max-h-[90dvh] rounded-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-purple-400/25 bg-[#160e33]/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl game-btn-purple flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-amber-200" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white tracking-tight flex items-center gap-1.5">
                <span>Dominium Store</span>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-purple-500/30 border border-purple-300/40 text-purple-200">
                  Exclusivos
                </span>
              </h2>
              <p className="text-[11px] text-purple-200/75 truncate">
                Construções monumentais, conjuntos modulares e decorações animadas para sua cidade.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-950/80 border border-purple-400/40">
              <Gem className="w-4 h-4 text-fuchsia-300" />
              <div className="leading-none">
                <div className="text-[9px] uppercase tracking-wider text-purple-300/80 font-bold">Dominium</div>
                <div className="text-xs sm:text-sm font-black text-amber-300 tabular-nums">
                  {account.balance.toLocaleString('pt-BR')}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar Dominium Store"
              className="game-btn-3d w-9 h-9 rounded-xl flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Abas da Loja */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-purple-400/15 bg-[#120b2a]/85 overflow-x-auto no-scrollbar">
          {[
            { id: 'all' as const, label: 'Todos', count: PREMIUM_PRODUCTS.length },
            {
              id: 'landmarks' as const,
              label: 'Marcos & Conjuntos',
              count: PREMIUM_PRODUCTS.filter((p) => !DECORATION_IDS.has(p.id)).length,
            },
            {
              id: 'decorations' as const,
              label: 'Decorações Animadas',
              count: PREMIUM_PRODUCTS.filter((p) => DECORATION_IDS.has(p.id)).length,
            },
            {
              id: 'owned' as const,
              label: 'Minha Coleção',
              count: account.owned.length,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition ${
                tab === t.id
                  ? 'game-btn-purple text-white'
                  : 'game-pill text-purple-200/80 hover:text-white'
              }`}
            >
              <span>{t.label}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/30 text-amber-200 font-black">
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {feedback && (
          <div
            className={`mx-4 mt-2.5 px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 border ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/70 border-emerald-400/45 text-emerald-200'
                : 'bg-rose-950/70 border-rose-400/45 text-rose-200'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              {feedback.text}
            </span>
            <button type="button" onClick={() => setFeedback(null)} className="text-slate-300 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Grade de Produtos */}
        <div className="flex-1 overflow-y-auto custom-scroll p-3 sm:p-4">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-purple-200/75 text-sm">
              <PackageCheck className="w-10 h-10 mx-auto mb-2 text-purple-400/70" />
              <p className="font-bold text-white">Sua coleção ainda está vazia.</p>
              <p className="text-xs mt-1">Explore a aba &quot;Todos&quot; e resgate construções exclusivas com seu saldo Dominium.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map((product) => {
                const owned = account.owned.includes(product.id);
                const affordable = account.balance >= product.price;
                const building = BUILDING_MAP[product.buildingId];
                return (
                  <article
                    key={product.id}
                    className={`rounded-2xl p-3 flex flex-col justify-between gap-2.5 border transition ${
                      owned
                        ? 'bg-emerald-950/25 border-emerald-400/40'
                        : 'bg-[#19103a]/75 border-purple-400/25 hover:border-purple-300/50'
                    }`}
                  >
                    <div>
                      <div className="relative h-28 rounded-xl bg-gradient-to-b from-purple-900/40 to-[#0d0822] border border-purple-300/20 flex items-center justify-center p-2 overflow-hidden mb-2.5">
                        <img
                          src={`${product.image}?v=hd17`}
                          alt={product.name}
                          className="max-h-full max-w-full object-contain drop-shadow-lg"
                          loading="lazy"
                        />
                        <span
                          className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                            product.rarity === 'Lendário'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-purple-500/90 text-white'
                          }`}
                        >
                          {product.rarity}
                        </span>
                        {building && (
                          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-slate-950/80 border border-slate-600/40 text-[9px] font-bold text-slate-200">
                            {formatFootprint(building)}
                          </span>
                        )}
                      </div>

                      <h3 className="text-xs sm:text-sm font-black text-white leading-snug">{product.name}</h3>
                      <p className="text-[11px] text-purple-100/75 mt-1 leading-relaxed line-clamp-3">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-purple-400/15 flex items-center justify-between gap-2">
                      {owned ? (
                        <>
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-300">
                            <Check className="w-3.5 h-3.5" /> Na coleção
                          </span>
                          <button
                            type="button"
                            onClick={() => handleBuildNow(product.buildingId)}
                            className="game-btn-gold px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 cursor-pointer"
                          >
                            <Hammer className="w-3.5 h-3.5" />
                            <span>Construir</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                            <Gem className="w-3.5 h-3.5 text-fuchsia-300" />
                            {product.price.toLocaleString('pt-BR')}
                          </span>
                          <button
                            type="button"
                            disabled={!affordable}
                            onClick={() => handleBuy(product.id, product.name)}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition ${
                              affordable
                                ? 'game-btn-purple text-white'
                                : 'bg-slate-800/70 text-slate-400 border border-slate-700 cursor-not-allowed'
                            }`}
                          >
                            {affordable ? 'Adquirir' : 'Saldo insuf.'}
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
