import { useEffect, useState } from 'react';
import { ArrowRight, Building2, Check, Crown, Diamond, Gift, LockKeyhole, Sparkles } from 'lucide-react';
import { PREMIUM_PRODUCTS, getPremiumAccount, purchasePremiumProduct } from '../engine/premiumStore';
import { getBuildingPrice, getBuildingRequiredLevel } from '../data/economyCatalog';
import { BUILDING_MAP } from '../data/buildings';
import type { Page } from './catalog';
import { shop, image } from './catalog';
import './premium.css';

const format = (n: number) => n.toLocaleString('pt-BR');

function useCollection() {
  const [account, setAccount] = useState(getPremiumAccount);
  useEffect(() => {
    const sync = () => setAccount(getPremiumAccount());
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  return { account, setAccount };
}

export function PremiumShop({ go }: { go: (p: Page) => void }) {
  const { account, setAccount } = useCollection();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');

  const heroProduct = PREMIUM_PRODUCTS[0];
  const heroOwned = account.owned.includes(heroProduct.id);
  const heroDef = BUILDING_MAP[heroProduct.buildingId];
  const confirmProduct = confirmId ? PREMIUM_PRODUCTS.find((p) => p.id === confirmId) ?? null : null;

  const filteredProducts = PREMIUM_PRODUCTS.filter((p) =>
    `${p.name} ${p.description} ${p.rarity}`.toLowerCase().includes(query.toLowerCase())
  );

  const handleConfirmPurchase = () => {
    if (!confirmProduct) return;
    try {
      setAccount(purchasePremiumProduct(confirmProduct.id));
      setConfirmId(null);
      setNote(
        `${confirmProduct.name} liberado! Abra sua cidade e procure no catálogo de construção (Decoração / Megaconstruções ou na busca).`
      );
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Não foi possível adquirir o produto.');
    }
  };

  return (
    <section className="dd-premium">
      <div className="dd-premium-top">
        <div>
          <span className="dd-premium-kicker">
            <Crown size={15} /> DOMINIUM STORE
          </span>
          <h2>Arquitetura extraordinária & Unidades Especiais</h2>
          <p>Conjuntos modulares montáveis e unidades exclusivas animadas para a sua cidade.</p>
        </div>
        <div className="dd-premium-balance">
          <Diamond size={24} />
          <span>
            <small>Saldo de demonstração</small>
            <strong>{format(account.balance)} Dominium</strong>
          </span>
        </div>
      </div>

      {/* Destaque principal */}
      <div className="dd-premium-hero">
        <div className="dd-premium-copy">
          <span className="dd-premium-rarity">
            <Sparkles size={15} /> DESTAQUE · CONJUNTO MODULAR
          </span>
          <h2>
            Palácio
            <br />
            Celestial
          </h2>
          <p>{heroProduct.description}</p>
          <div className="dd-premium-stats">
            <span>
              <strong>5 peças</strong>
              <small>Modular</small>
            </span>
            <span>
              <strong>1.200</strong>
              <small>Capacidade</small>
            </span>
            <span>
              <strong>+8%</strong>
              <small>Bônus Real</small>
            </span>
          </div>
          <div className="dd-actions">
            {heroOwned ? (
              <button className="dd-btn gold" onClick={() => go('Minha coleção')}>
                <Check size={17} /> Na sua coleção
              </button>
            ) : (
              <button
                className="dd-btn gold"
                onClick={() => {
                  setConfirmId(heroProduct.id);
                  setNote('');
                }}
              >
                <Diamond size={18} /> Adquirir · {format(heroProduct.price)}
              </button>
            )}
            <button className="dd-btn" onClick={() => go('Minha coleção')}>
              Minha coleção <ArrowRight size={15} />
            </button>
          </div>
          <p className="dd-premium-note">
            Aquisição com moeda virtual de teste (sem pagamento real). No modo sobrevivência, a peça central exige nível{' '}
            {getBuildingRequiredLevel(heroDef)} e {format(getBuildingPrice(heroDef))} créditos municipais.
          </p>
        </div>
        <div className="dd-premium-model">
          <img src={heroProduct.image} alt="Palácio Celestial com duas torres, jardins e cascatas" />
        </div>
      </div>

      {/* Modal centralizado de confirmação de compra */}
      {confirmProduct && !account.owned.includes(confirmProduct.id) && (
        <div
          onClick={() => setConfirmId(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            background: 'rgba(3, 10, 20, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            className="dd-panel dd-premium-confirm"
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar aquisição"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 460,
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: 12,
              background: 'linear-gradient(160deg, #10253b, #071423)',
              border: '1px solid rgba(244, 197, 106, 0.5)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.7)',
            }}
          >
            <img
              src={confirmProduct.image}
              alt={confirmProduct.name}
              style={{
                width: 160,
                height: 140,
                objectFit: 'contain',
                borderRadius: 12,
                background: 'radial-gradient(circle, #18385a 0%, #091729 100%)',
                padding: 10,
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#f4c56a', fontSize: 12, fontWeight: 700 }}>
              <Gift size={16} />
              <span>{confirmProduct.rarity.toUpperCase()}</span>
            </div>
            <strong style={{ fontSize: 18, color: '#fff' }}>Desbloquear {confirmProduct.name}?</strong>
            <p style={{ margin: 0, fontSize: 13, color: '#bfd2e0' }}>
              Usar <strong>{format(confirmProduct.price)} Dominium</strong> demonstrativos para liberar este item em
              suas cidades. Saldo restante: <strong>{format(Math.max(0, account.balance - confirmProduct.price))}</strong>.
            </p>
            <div className="dd-actions" style={{ justifyContent: 'center', width: '100%', marginTop: 6 }}>
              <button
                className="dd-btn gold"
                data-testid={`confirm-buy-${confirmProduct.id}`}
                onClick={handleConfirmPurchase}
                disabled={account.balance < confirmProduct.price}
              >
                <Diamond size={16} /> Confirmar aquisição
              </button>
              <button className="dd-btn" onClick={() => setConfirmId(null)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {note && (
        <p className="dd-info" role="status">
          {note}
        </p>
      )}

      {/* Todos os itens disponíveis agora (inclui Guardião Mech Titã, Resort Ilha Privada, Parque Temático, Palácio) */}
      <div className="dd-section-heading" style={{ marginTop: 26 }}>
        <div>
          <span className="dd-premium-kicker">DISPONÍVEIS AGORA</span>
          <h2>Coleções & Unidades Exclusivas ({filteredProducts.length})</h2>
        </div>
        <label>
          Pesquisar
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            placeholder="Pesquisar item ou coleção"
          />
        </label>
      </div>

      <div className="dd-premium-list">
        {filteredProducts.map((p) => {
          const isOwned = account.owned.includes(p.id);
          const bDef = BUILDING_MAP[p.buildingId];
          return (
            <article className="dd-card dd-premium-owned" key={p.id} data-testid={`shop-product-${p.id}`}>
              <img
                src={p.image}
                alt={p.name}
                style={{ objectFit: 'contain', background: 'radial-gradient(circle, #173454 0%, #091829 100%)', padding: 10 }}
              />
              <div>
                <span className="dd-premium-rarity">
                  {p.rarity} · {isOwned ? 'Adquirido' : `${format(p.price)} Dominium`}
                </span>
                <h3>{p.name}</h3>
                <p>{p.description}</p>
                {bDef && (
                  <p className="dd-premium-note" style={{ marginTop: 6 }}>
                    Custo na cidade: ₡ {format(getBuildingPrice(bDef))} · {bDef.footprintW ?? 1}×{bDef.footprintH ?? 1} lotes
                  </p>
                )}
                <div className="dd-actions" style={{ marginTop: 12 }}>
                  {isOwned ? (
                    <button className="dd-btn gold" onClick={() => go('Minha cidade')}>
                      <Check size={16} /> Adquirido · Abrir cidade
                    </button>
                  ) : (
                    <button
                      className="dd-btn gold"
                      data-testid={`buy-product-${p.id}`}
                      onClick={() => {
                        setConfirmId(p.id);
                        setNote('');
                      }}
                    >
                      <Diamond size={16} /> Adquirir · {format(p.price)}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Próximas coleções planejadas */}
      <div className="dd-section-heading" style={{ marginTop: 28 }}>
        <div>
          <span className="dd-premium-kicker">EM DESENVOLVIMENTO</span>
          <h2>Próximas coleções planejadas</h2>
        </div>
      </div>
      <div className="dd-premium-list">
        {shop
          .filter((group) =>
            `${group.name} ${group.items.map((i) => i[0]).join(' ')}`
              .toLowerCase()
              .includes(query.toLowerCase())
          )
          .map((group) => (
            <article className="dd-card dd-premium-future" key={group.name}>
              <img src={image(group.art)} alt="Imagem de referência da coleção" />
              <div>
                <span className="dd-status">
                  <LockKeyhole size={11} style={{ display: 'inline' }} /> Em planejamento
                </span>
                <h3>{group.name}</h3>
                <p>{group.items.slice(0, 3).map((i) => i[0]).join(' · ')}</p>
              </div>
            </article>
          ))}
      </div>
    </section>
  );
}

export function PremiumCollection({ go }: { go: (p: Page) => void }) {
  const { account } = useCollection();
  const owned = PREMIUM_PRODUCTS.filter((p) => account.owned.includes(p.id));
  return (
    <>
      <div className="dd-premium-top">
        <div>
          <span className="dd-premium-kicker">
            <Crown size={15} /> MINHA COLEÇÃO
          </span>
          <h2>Construções & Unidades exclusivas</h2>
          <p>
            {owned.length} de {PREMIUM_PRODUCTS.length} desbloqueadas neste navegador.
          </p>
        </div>
        <button className="dd-btn gold" onClick={() => go('Loja exclusiva')}>
          Visitar loja <ArrowRight size={15} />
        </button>
      </div>
      {!owned.length ? (
        <div className="dd-empty">
          <Diamond />
          <h3>Sua coleção está começando</h3>
          <p>Adquira construções e unidades com Dominium demonstrativo para usá-las no mapa.</p>
        </div>
      ) : (
        <div className="dd-premium-list">
          {owned.map((p) => (
            <article className="dd-card dd-premium-owned" key={p.id}>
              <img
                src={p.image}
                alt={p.name}
                style={{ objectFit: 'contain', background: 'radial-gradient(circle, #173454 0%, #091829 100%)', padding: 10 }}
              />
              <div>
                <span className="dd-premium-rarity">{p.rarity} · Adquirido</span>
                <h3>{p.name}</h3>
                <p>Disponível no menu de construção da cidade (Decoração / Megaconstruções ou pela busca).</p>
                <button className="dd-btn gold" onClick={() => go('Minha cidade')}>
                  <Building2 size={16} /> Abrir minhas cidades
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      <button className="dd-btn" style={{ marginTop: 20 }} onClick={() => go('Catálogo de construções')}>
        Consultar catálogo normal
      </button>
    </>
  );
}
