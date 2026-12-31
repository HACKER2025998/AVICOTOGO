/** Page HTML commune à tout le site : titre, icônes, manifeste de l'application installable. */
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import Providers from '@/components/Session'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'AVICOTOGO', template: '%s · AVICOTOGO' },
  description: 'Œufs frais, volaille, bétail et récoltes, livrés depuis notre ferme au Togo.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'AVICOTOGO', statusBarStyle: 'default' },
  icons: { icon: '/icon.svg', apple: '/apple-icon.png' },
}
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#dfe9cc',
}
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
