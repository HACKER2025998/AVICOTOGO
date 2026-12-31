'use client'
/** Appels à l'API et rafraîchissement automatique des données. */
import { useCallback, useEffect, useRef, useState } from 'react'

export type Row = Record<string, any>
export class ApiFail extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

// Appel à l'API. L'en-tête X-Avico prouve que la demande vient de notre site : un autre site ne peut pas l'ajouter.
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch('/api' + path, {
      method,
      cache: 'no-store',
      headers: {
        'X-Avico': '1',
        ...(body instanceof FormData || body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiFail(0, 'Pas de connexion. Vérifiez votre réseau.')
  }
  const text = await r.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    /* réponse non JSON */
  }
  if (!r.ok) throw new ApiFail(r.status, data?.error ?? 'Une erreur est survenue. Réessayez.')
  return data
}

/** Charge une ressource, et la recharge toutes les "every" secondes tant que l'onglet est visible. */
export function useApi<T = any>(path: string | null, every = 0) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiFail | null>(null)
  const seq = useRef(0)
  // Recharge les données sans faire clignoter l'écran.
  const reload = useCallback(async () => {
    if (!path) return
    const n = ++seq.current
    try {
      const d = await api<T>(path)
      if (n === seq.current) {
        setData(d)
        setError(null)
      }
    } catch (e) {
      if (n === seq.current) setError(e as ApiFail)
    }
  }, [path])
  useEffect(() => {
    reload()
    if (!every) return
    const id = setInterval(() => {
      if (!document.hidden) reload()
    }, every * 1000)
    return () => clearInterval(id)
  }, [reload, every])
  return { data, error, reload }
}
