'use client'
/** Accueil public : la photo de la ferme, les produits et le fonctionnement en quatre étapes. */
import { Banknote, Bike, Egg, MapPin } from 'lucide-react'
import Link from 'next/link'
import { ProductList } from '@/components/Products'
import Site from '@/components/Site'
import { useI18n } from '@/lib/i18n'

export default function Home() {
  const { t } = useI18n()
  return (
    <Site footer>
      <section className="hero">
        <img src="/photos/elevage.jpg" alt="" />
        <div>
          <h1>{t('Des œufs frais, chaque matin')}</h1>
          <p>
            {t(
              'Notre spécialité, ce sont les œufs. Nous élevons aussi volaille, lapins, moutons et porcs, et nous vous livrons au Togo.',
            )}
          </p>
          <div className="row wrap">
            <Link className="btn lime" href="/boutique">
              {t('Commander')}
            </Link>
            <Link className="btn" style={{ background: '#ffffff2b' }} href="/commandes">
              {t('Suivre ma commande')}
            </Link>
          </div>
        </div>
      </section>
      <section className="section">
        <h2>{t('Nos produits')}</h2>
        <ProductList only={8} />
        <div style={{ marginTop: 18 }}>
          <Link className="btn" href="/boutique">
            {t('Voir toute la boutique')}
          </Link>
        </div>
      </section>
      <section className="section" style={{ paddingTop: 0 }}>
        <h2>{t('Comment ça marche')}</h2>
        <ul className="grid steps" style={{ ['--min' as string]: '230px' }}>
          {(
            [
              [Egg, 'Choisissez', 'Œufs, volaille, bétail ou récoltes : vous voyez ce qui est vraiment disponible.'],
              [
                MapPin,
                'Placez votre adresse',
                'Posez le point sur la carte. Le prix de la livraison s’affiche tout de suite.',
              ],
              [Banknote, 'Payez comme vous voulez', 'Mobile money, virement bancaire ou à la livraison.'],
              [Bike, 'Suivez le livreur', 'Vous le voyez arriver sur la carte et vous lui donnez votre code.'],
            ] as const
          ).map(([I, a, b]) => (
            <li key={a}>
              <span className="bubble lime">
                <I size={22} />
              </span>
              <h3>{t(a)}</h3>
              <p className="muted">{t(b)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="split">
        <img src="/photos/champ.jpg" alt="" loading="lazy" />
        <div className="card dark stack" style={{ borderRadius: 28, padding: 28, alignContent: 'center' }}>
          <h2 style={{ fontSize: 'clamp(26px,5vw,38px)' }}>{t('De nos champs à nos animaux')}</h2>
          <p>
            {t(
              'Nous cultivons le maïs, le soja et le mil. Nos animaux sont suivis par un agronome, et la température de chaque chambre est surveillée jour et nuit.',
            )}
          </p>
          <div>
            <Link className="btn lime" href="/connexion">
              {t('Créer un compte')}
            </Link>
          </div>
        </div>
      </section>
    </Site>
  )
}
