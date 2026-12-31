'use client'
/** Carte d'un produit et boutons de quantité. */
import { Minus, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
import { useSession } from './Session'
import { Empty, Loading, Tabs } from './ui'

// Boutons − et +, limités au stock disponible.
export function Qty({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  const { t } = useI18n()
  return (
    <span className="qty">
      <button type="button" onClick={() => onChange(value - 1)} aria-label={t('Moins')}>
        <Minus size={17} />
      </button>
      <b className="num">{value}</b>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={t('Plus')}>
        <Plus size={17} />
      </button>
    </span>
  )
}
// Un produit : photo, prix et ajout au panier.
export function ProductCard({ p }: { p: Row }) {
  const { t, money } = useI18n(),
    { cart, setQty } = useSession(),
    q = cart.find(l => l.id === p.id)?.qty ?? 0,
    out = p.available < 1
  return (
    <article className="product">
      <div className="ph">
        {p.photo && <img src={p.photo} alt="" loading="lazy" />}
        {out && (
          <span className="tag warn" style={{ position: 'absolute', top: 8, insetInlineStart: 8 }}>
            {t('Épuisé')}
          </span>
        )}
      </div>
      <div className="in">
        <div>
          <h3>{t(p.name)}</h3>
          <p className="small muted">{t(p.description)}</p>
        </div>
        <div className="foot">
          <span>
            <b className="num">{money(p.price)}</b>
            <br />
            <span className="small muted">/ {t(p.unit)}</span>
          </span>
          {q ? (
            <Qty value={q} max={p.available} onChange={n => setQty(p.id, n)} />
          ) : (
            <button
              className="add"
              disabled={out}
              onClick={() => setQty(p.id, 1)}
              aria-label={t('Ajouter au panier') + ' : ' + t(p.name)}
            >
              <Plus size={21} />
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
// Grille de produits, avec recherche et catégories si « search » est demandé.
export function ProductList({ only, search }: { only?: number; search?: boolean }) {
  const { data, error } = useApi<Row[]>('/public/products'),
    { t } = useI18n(),
    [cat, setCat] = useState('TOUT'),
    [q, setQ] = useState('')
  if (error) return <Empty>{t(error.message)}</Empty>
  if (!data) return <Loading />
  const list = data
    .filter(
      p =>
        (cat === 'TOUT' || p.category === cat) && (t(p.name) + p.name).toLowerCase().includes(q.trim().toLowerCase()),
    )
    .slice(0, only)
  return (
    <div className="stack">
      {search && (
        <>
          <label className="row input" style={{ borderRadius: 99, paddingBlock: 0 }}>
            <Search size={18} aria-hidden />
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder={t('Chercher un produit')}
              aria-label={t('Chercher un produit')}
              style={{ border: 0, outline: 0, background: 'none', flex: 1, minWidth: 0, minHeight: 44 }}
            />
          </label>
          <Tabs
            value={cat}
            onChange={setCat}
            items={[
              ['TOUT', t('Tout')],
              ...[...new Set(data.map(p => p.category as string))].map(c => [c, t(label(c))] as [string, string]),
            ]}
          />
        </>
      )}
      {list.length ? (
        <div className="products">
          {list.map(p => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      ) : (
        <Empty>{t('Aucun produit pour le moment.')}</Empty>
      )}
    </div>
  )
}
