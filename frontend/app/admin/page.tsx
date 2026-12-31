'use client'
/**
 * Administration : ajouter, modifier et supprimer dans toutes les tables.
 * Les formulaires sont construits d'après le schéma envoyé par l'API (Catalog.java) : une nouvelle colonne y apparaît seule.
 */
import { Copy, ImagePlus, KeyRound, Pencil, Plus, Trash2, Video } from 'lucide-react'
import { useState } from 'react'
import Shell from '@/components/Shell'
import { Card, Empty, Field, Form, Loading, Sheet, useAction, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label, L } from '@/lib/labels'
type Col = { name: string; type: string; required: boolean; choices: string[] | null; ref: string | null }
type Table = { name: string; pk: string; label: string; columns: Col[] }
// Noms affichés : T pour les tables, N pour les colonnes, S pour les réglages.
const T: Record<string, string> = {
  users: 'Comptes',
  species: 'Espèces',
  rooms: 'Chambres',
  batches: 'Lots',
  batch_events: 'Déclarations',
  egg_collections: 'Ramassages d’œufs',
  items: 'Articles en stock',
  movements: 'Mouvements de stock',
  parcels: 'Parcelles',
  crop_events: 'Actions sur les cultures',
  tasks: 'Tâches',
  devices: 'Appareils',
  alerts: 'Alertes',
  feed_plans: 'Repas programmés',
  feed_runs: 'Repas servis',
  products: 'Produits',
  orders: 'Commandes',
  order_lines: 'Lignes de commande',
  sales: 'Ventes en caisse',
  sale_lines: 'Lignes de vente',
  ledger: 'Journal comptable',
  budgets: 'Budgets',
  settings: 'Réglages',
}
const N: Record<string, string> = {
  name: 'Nom',
  email: 'E-mail',
  phone: 'Téléphone',
  country: 'Pays',
  role: 'Rôle',
  lang: 'Langue',
  contract: 'Contrat',
  expires_at: 'Fin du compte',
  active: 'Actif',
  address: 'Adresse',
  created_at: 'Créé le',
  family: 'Famille',
  icon: 'Icône',
  species_id: 'Espèce',
  room_id: 'Chambre',
  capacity: 'Capacité',
  temp_min: 'Température min',
  temp_max: 'Température max',
  hum_min: 'Humidité min',
  hum_max: 'Humidité max',
  code: 'Code',
  arrived_on: 'Arrivé le',
  source: 'Provenance',
  initial_count: 'Nombre au départ',
  count: 'Nombre actuel',
  sick: 'Malades',
  unit_cost: 'Prix unitaire',
  kind: 'Type',
  qty: 'Quantité',
  note: 'Note',
  user_id: 'Par',
  at: 'Date',
  batch_id: 'Lot',
  collected_on: 'Jour',
  good: 'Bons',
  broken: 'Cassés',
  item_id: 'Article',
  category: 'Catégorie',
  unit: 'Unité',
  min_qty: 'Alerte sous',
  direction: 'Sens',
  balance: 'Reste',
  reason: 'Motif',
  ref: 'Référence',
  crop: 'Culture',
  area_ha: 'Surface (ha)',
  sown_on: 'Semé le',
  harvest_on: 'Récolte prévue',
  stage: 'Stade',
  parcel_id: 'Parcelle',
  score: 'Score',
  title: 'Titre',
  due_on: 'Jour',
  due_time: 'Heure',
  hours: 'Heures',
  done_at: 'Fait le',
  assignee_id: 'Pour qui',
  stream_path: 'Nom du flux vidéo',
  source_url: 'Adresse RTSP de la caméra',
  simulated: 'Simulé',
  state: 'État',
  last_seen: 'Vu le',
  battery: 'Batterie',
  alt: 'Altitude',
  speed: 'Vitesse',
  key: 'Clé',
  value: 'Valeur',
  level: 'Niveau',
  detail: 'Détail',
  at_time: 'Heure',
  automatic: 'Automatique',
  price: 'Prix',
  description: 'Description',
  per_unit: 'Quantité par unité',
  photo: 'Photo',
  sort: 'Ordre',
  status: 'État',
  payment_method: 'Paiement',
  payment_status: 'État du paiement',
  payment_ref: 'Référence de l’opération',
  total: 'Total',
  subtotal: 'Sous-total',
  fee: 'Livraison',
  customer: 'Client',
  method: 'Paiement',
  given: 'Reçu du client',
  label: 'Libellé',
  amount: 'Montant',
  month: 'Mois',
  lat: 'Latitude',
  lng: 'Longitude',
  driver_id: 'Livreur',
  receipt_no: 'Reçu',
  moisture: 'Humidité',
  om: 'Mat. org.',
  ph: 'pH',
  n: 'N',
  p: 'P',
  k: 'K',
}
const S: Record<string, string> = {
  farm_name: 'Nom de la ferme',
  farm_phone: 'Téléphone de la ferme',
  farm_email: 'E-mail de la ferme',
  farm_address: 'Adresse de la ferme',
  farm_lat: 'Latitude de la ferme',
  farm_lng: 'Longitude de la ferme',
  delivery_base: 'Livraison : prix de départ',
  delivery_per_km: 'Livraison : prix par km',
  delivery_max_km: 'Livraison : distance maximum',
  mobile_yas: 'Numéro Mixx by Yas',
  mobile_moov: 'Numéro Flooz',
  bank_name: 'Banque',
  bank_holder: 'Titulaire du compte',
  bank_iban: 'Numéro de compte',
}
const nice = (k: string) => N[k] ?? k.replaceAll('_', ' '),
  time = (c: Col) => c.type.startsWith('timestamp')

export default function Admin() {
  const { t, n, date } = useI18n(),
    toast = useToast(),
    { run, busy } = useAction(),
    { data: tables, error } = useApi<Table[]>('/admin/data'),
    [name, setName] = useState('users'),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [edit, setEdit] = useState<Row | null>(null),
    [secret, setSecret] = useState<{ title: string; note: string; value: string } | null>(null),
    [pw, setPw] = useState<Row | null>(null)
  const tb = tables?.find(x => x.name === name),
    { data, reload } = useApi<{ rows: Row[]; total: number }>(
      tb ? `/admin/data/${name}?q=${encodeURIComponent(q)}&page=${page}` : null,
    )
  const show = (c: Col, v: any) =>
    v === null || v === '' ? (
      '–'
    ) : c.type === 'boolean' ? (
      t(v ? 'Oui' : 'Non')
    ) : time(c) ? (
      date(v)
    ) : c.name === 'photo' ? (
      <img src={v} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 10 }} />
    ) : typeof v === 'number' && !c.name.endsWith('_id') && c.name !== 'id' ? (
      n(v, 5)
    ) : name === 'settings' && c.name === 'key' ? (
      t(S[v] ?? v)
    ) : c.choices || c.name === 'action' ? (
      t(label(String(v)))
    ) : (
      String(v)
    )
  const cols = tb?.columns.filter(c => !['lat', 'lng', 'description', 'source_url'].includes(c.name)).slice(0, 9)
  return (
    <Shell title="Administration">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !tables ? (
        <Loading />
      ) : (
        <div className="stack">
          <div className="grid" style={{ ['--min' as string]: '240px' }}>
            <Field name={t('Données à gérer')}>
              <select
                value={name}
                onChange={e => {
                  setName(e.target.value)
                  setPage(0)
                  setQ('')
                }}
              >
                {tables.map(x => (
                  <option key={x.name} value={x.name}>
                    {t(T[x.name] ?? x.name)}
                  </option>
                ))}
              </select>
            </Field>
            <Field name={t('Chercher')}>
              <input
                value={q}
                onChange={e => {
                  setQ(e.target.value)
                  setPage(0)
                }}
              />
            </Field>
          </div>
          <Card
            title={t(T[name] ?? name)}
            side={
              name !== 'settings' && (
                <button className="btn sm lime" onClick={() => setEdit({})}>
                  <Plus size={17} />
                  {t(name === 'users' ? 'Nouveau compte' : 'Ajouter')}
                </button>
              )
            }
          >
            {!data || !cols ? (
              <Loading />
            ) : !data.rows.length ? (
              <Empty>{t('Rien ici pour le moment.')}</Empty>
            ) : (
              <>
                <div className="scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th />
                        {cols.map(c => (
                          <th key={c.name}>{t(nice(c.name))}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map(r => (
                        <tr key={r[tb!.pk]}>
                          <td style={{ whiteSpace: 'nowrap', paddingBlock: 4 }}>
                            <button
                              className="icon-btn flat"
                              style={{ display: 'inline-grid' }}
                              onClick={() => setEdit(r)}
                              aria-label={t('Modifier')}
                            >
                              <Pencil size={18} />
                            </button>
                            {name === 'users' && r.role !== 'CLIENT' && (
                              <button
                                className="icon-btn flat"
                                style={{ display: 'inline-grid' }}
                                onClick={() => setPw(r)}
                                aria-label={t('Mot de passe')}
                              >
                                <KeyRound size={18} />
                              </button>
                            )}
                            {name === 'devices' && (
                              <button
                                className="icon-btn flat"
                                style={{ display: 'inline-grid' }}
                                aria-label={t('Clé de l’appareil')}
                                onClick={() =>
                                  confirm(t('Créer une nouvelle clé ? L’ancienne ne marchera plus.')) &&
                                  run(async () => {
                                    const d = await api(`/admin/devices/${r.id}/key`, 'POST')
                                    setSecret({
                                      title: r.name,
                                      note: 'Copiez cette clé dans l’appareil. Elle ne sera plus affichée.',
                                      value: d.key,
                                    })
                                    await reload()
                                  })
                                }
                              >
                                <KeyRound size={18} />
                              </button>
                            )}
                            {name === 'devices' && r.stream_path && (
                              <button
                                className="icon-btn flat"
                                style={{ display: 'inline-grid' }}
                                aria-label={t('Adresse d’envoi vidéo')}
                                onClick={() =>
                                  run(async () => {
                                    const d = await api(`/admin/devices/${r.id}/stream`)
                                    setSecret({
                                      title: r.name,
                                      note: 'Adresse à saisir dans l’application du drone ou de la caméra (diffusion RTMP). Gardez-la secrète.',
                                      value: `rtmp://${location.hostname}:1935/${d.path}${d.query}`,
                                    })
                                  })
                                }
                              >
                                <Video size={18} />
                              </button>
                            )}
                            {name !== 'settings' && (
                              <button
                                className="icon-btn flat"
                                style={{ display: 'inline-grid', color: '#9c2010' }}
                                disabled={busy}
                                aria-label={t('Supprimer')}
                                onClick={() =>
                                  confirm(t('Supprimer définitivement ?')) &&
                                  run(async () => {
                                    await api(`/admin/data/${name}/${encodeURIComponent(r[tb!.pk])}`, 'DELETE')
                                    await reload()
                                  }, 'Supprimé')
                                }
                              >
                                <Trash2 size={18} />
                              </button>
                            )}
                          </td>
                          {cols.map(c => (
                            <td key={c.name} className="num" style={{ maxWidth: 260, overflowWrap: 'break-word' }}>
                              {show(c, r[c.name])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="row between" style={{ marginTop: 14 }}>
                  <button className="btn sm ghost" disabled={!page} onClick={() => setPage(page - 1)}>
                    {t('Précédent')}
                  </button>
                  <span className="small muted num">
                    {page * 50 + 1}–{page * 50 + data.rows.length} / {n(data.total)}
                  </span>
                  <button
                    className="btn sm ghost"
                    disabled={(page + 1) * 50 >= data.total}
                    onClick={() => setPage(page + 1)}
                  >
                    {t('Suivant')}
                  </button>
                </div>
              </>
            )}
          </Card>
          {edit && tb && (
            <Editor
              tb={tb}
              row={edit}
              onClose={() => setEdit(null)}
              onDone={async () => {
                setEdit(null)
                toast('Enregistré')
                await reload()
              }}
            />
          )}
          {pw && (
            <Sheet title={`${t('Mot de passe')} · ${pw.name}`} onClose={() => setPw(null)}>
              <Form
                submit={t('Changer')}
                onSave={async v => {
                  await api(`/admin/users/${pw.id}/password`, 'POST', v)
                  setPw(null)
                  toast('Mot de passe changé')
                }}
              >
                <Field name={t('Nouveau mot de passe')} hint={t('10 caractères au minimum')}>
                  <input name="password" type="text" autoComplete="off" required minLength={10} maxLength={72} />
                </Field>
              </Form>
            </Sheet>
          )}
          {secret && (
            <Sheet title={secret.title} onClose={() => setSecret(null)}>
              <p>{t(secret.note)}</p>
              <p className="card tint num" style={{ overflowWrap: 'anywhere' }}>
                {secret.value}
              </p>
              <button
                className="btn"
                onClick={() => navigator.clipboard?.writeText(secret.value).then(() => toast('Copié'))}
              >
                <Copy size={18} />
                {t('Copier')}
              </button>
            </Sheet>
          )}
        </div>
      )}
    </Shell>
  )
}

/** Formulaire construit d'après le schéma de la base. */
function Editor({
  tb,
  row,
  onClose,
  onDone,
}: {
  tb: Table
  row: Row
  onClose: () => void
  onDone: () => Promise<void>
}) {
  const { t } = useI18n(),
    isNew = row[tb.pk] === undefined,
    fields = tb.columns.filter(
      c =>
        c.name !== 'id' &&
        !(tb.name === 'users' && c.name === 'created_at') &&
        !(isNew && c.name === 'last_seen') &&
        !(tb.name === 'settings' && c.name === 'key'),
    ),
    [photo, setPhoto] = useState<string>(row.photo ?? ''),
    [role, setRole] = useState<string>(row.role ?? 'AGRONOMIST')
  // Valeur de la base → valeur attendue par le champ du formulaire.
  const val = (c: Col) => {
    const v = row[c.name]
    if (v === null || v === undefined) return ''
    if (time(c)) {
      const d = new Date(v)
      return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
    }
    return String(v)
  }
  // La photo est réduite et convertie en JPEG sur l'appareil : envoi rapide, et la position GPS cachée dans la photo disparaît.
  const upload = async (f: File) => {
    const b = await createImageBitmap(f),
      k = Math.min(1, 1400 / Math.max(b.width, b.height)),
      c = document.createElement('canvas')
    c.width = b.width * k
    c.height = b.height * k
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(b, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob>(r => c.toBlob(x => r(x!), 'image/jpeg', 0.85)),
      d = new FormData()
    d.append('file', blob, 'photo.jpg')
    setPhoto((await api('/admin/files', 'POST', d)).url)
  }
  return (
    <Sheet
      wide
      title={isNew ? t('Ajouter') : tb.name === 'settings' ? t(S[row.key] ?? row.key) : t('Modifier')}
      onClose={onClose}
    >
      <Form
        submit={t('Enregistrer')}
        onSave={async v => {
          // On n'envoie que les champs modifiés.
          const out: Row = {}
          for (const c of fields) {
            let x: string | null = c.name === 'photo' ? photo : (v[c.name] ?? '')
            if (time(c) && x) x = new Date(x).toISOString()
            if ((!isNew && x === (c.name === 'photo' ? (row.photo ?? '') : val(c))) || (isNew && x === '')) continue
            if (time(c) && !isNew && v[c.name] === val(c)) continue
            out[c.name] = x === '' ? null : x
          }
          if (tb.name === 'settings' && out.value === null) out.value = ''
          if (v.password) out.password = v.password
          if (Object.keys(out).length)
            await api(
              `/admin/data/${tb.name}${isNew ? '' : '/' + encodeURIComponent(row[tb.pk])}`,
              isNew ? 'POST' : 'PUT',
              out,
            )
          await onDone()
        }}
      >
        <div className="grid" style={{ ['--min' as string]: '230px' }}>
          {fields.map(c => (
            <Field
              key={c.name}
              name={
                (tb.name === 'settings' ? t('Valeur') : t(nice(c.name))) +
                (c.required && tb.name !== 'settings' ? ' *' : '')
              }
              hint={
                c.name === 'expires_at' && tb.name === 'users'
                  ? t('Vide : compte sans limite. Sinon le compte se ferme tout seul.')
                  : c.name === 'per_unit'
                    ? t('Exemple : 30 pour un plateau de 30 œufs')
                    : c.name === 'stream_path'
                      ? t('Lettres minuscules, chiffres et tirets : cam-poulailler-a')
                      : undefined
              }
            >
              {c.ref ? (
                <Ref c={c} value={val(c)} />
              ) : c.name === 'role' ? (
                <select name="role" value={role} onChange={e => setRole(e.target.value)}>
                  {c.choices!.map(x => (
                    <option key={x} value={x}>
                      {t(label(x))}
                    </option>
                  ))}
                </select>
              ) : c.choices ? (
                <select name={c.name} defaultValue={val(c)} required={c.required}>
                  {!c.required && isNew && <option value="">–</option>}
                  {c.choices.map(x => (
                    <option key={x} value={x}>
                      {t(L[x] ?? x)}
                    </option>
                  ))}
                </select>
              ) : c.type === 'boolean' ? (
                <select name={c.name} defaultValue={val(c)}>
                  {isNew && <option value="">{t('Par défaut')}</option>}
                  <option value="true">{t('Oui')}</option>
                  <option value="false">{t('Non')}</option>
                </select>
              ) : c.name === 'photo' ? (
                <span className="row">
                  {photo && (
                    <img src={photo} alt="" style={{ width: 62, height: 48, objectFit: 'cover', borderRadius: 12 }} />
                  )}
                  <span className="btn sm ghost" style={{ position: 'relative' }}>
                    <ImagePlus size={17} />
                    {t('Choisir une photo')}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ position: 'absolute', inset: 0, opacity: 0, minHeight: 0 }}
                      onChange={e => e.target.files?.[0] && upload(e.target.files[0])}
                    />
                  </span>
                </span>
              ) : c.type === 'text' && ['description', 'note', 'detail'].includes(c.name) ? (
                <textarea name={c.name} defaultValue={val(c)} />
              ) : (
                <input
                  name={c.name}
                  defaultValue={val(c)}
                  required={c.required && tb.name !== 'settings'}
                  {...(time(c)
                    ? { type: 'datetime-local' }
                    : c.type === 'date'
                      ? { type: 'date' }
                      : c.type.startsWith('time ')
                        ? { type: 'time' }
                        : c.type === 'text'
                          ? { type: c.name === 'email' ? 'email' : 'text' }
                          : { type: 'number', step: 'any', inputMode: 'decimal' as const })}
                />
              )}
            </Field>
          ))}
          {tb.name === 'users' && isNew && role !== 'CLIENT' && (
            <Field name={t('Mot de passe') + ' *'} hint={t('10 caractères au minimum')}>
              <input name="password" required minLength={10} maxLength={72} autoComplete="off" />
            </Field>
          )}
        </div>
      </Form>
    </Sheet>
  )
}
// Menu déroulant vers une autre table (une chambre, une espèce…).
function Ref({ c, value }: { c: Col; value: string }) {
  const { data } = useApi<Row[]>('/admin/options/' + c.ref)
  return (
    <select key={data ? 1 : 0} name={c.name} defaultValue={value} required={c.required}>
      <option value="">–</option>
      {data?.map(o => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
