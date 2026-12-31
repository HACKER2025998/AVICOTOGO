'use client'
/** Boutique : recherche, catégories et ajout au panier. */
import Link from 'next/link'
import { ProductList } from '@/components/Products'
import { useSession } from '@/components/Session'
import Site from '@/components/Site'
import { useI18n } from '@/lib/i18n'
export default function Shop() {
  const { t } = useI18n(),
    { cart } = useSession()
  return (
    <Site footer>
      <div className="stack" style={{ paddingBlock: 18 }}>
        <h1>{t('Boutique')}</h1>
        <ProductList search />
        {cart.length > 0 && (
          <Link className="btn lime full" href="/panier">
            {t('Voir mon panier')}
          </Link>
        )}
      </div>
    </Site>
  )
}
