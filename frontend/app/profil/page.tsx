'use client'
/** Réglages personnels, communs à tous les rôles. */
import Link from 'next/link'
import ProfileForm from '@/components/ProfileForm'
import { useSession } from '@/components/Session'
import Shell from '@/components/Shell'
import Site from '@/components/Site'
import { Empty, Loading } from '@/components/ui'
import { useI18n } from '@/lib/i18n'
export default function Profile() {
  const { me } = useSession(),
    { t } = useI18n()
  if (me && me.role !== 'CLIENT')
    return (
      <Shell title="Profil">
        <ProfileForm />
      </Shell>
    )
  return (
    <Site>
      <div className="stack" style={{ paddingBlock: 18 }}>
        <h1>{t('Profil')}</h1>
        {me === undefined ? (
          <Loading />
        ) : me ? (
          <ProfileForm />
        ) : (
          <Empty>
            <Link className="btn" href="/connexion?retour=/profil">
              {t('Connexion')}
            </Link>
          </Empty>
        )}
      </div>
    </Site>
  )
}
