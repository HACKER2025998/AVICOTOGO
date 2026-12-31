import test from 'node:test'
import assert from 'node:assert/strict'
const API = process.env.API,
  PW = process.env.PW
const jar = {}
async function call(who, method, path, body, headers = {}) {
  const r = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Avico': '1',
      ...(jar[who] ? { Cookie: jar[who] } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const c = r.headers.get('set-cookie')
  if (c && who) jar[who] = c.split(';')[0]
  const t = await r.text()
  let d = null
  try {
    d = t ? JSON.parse(t) : null
  } catch {
    d = t
  }
  return { s: r.status, d }
}
async function login(who, email, staff = true) {
  const a = await call(
    null,
    'POST',
    staff ? '/api/auth/staff' : '/api/auth/login',
    staff ? { email, password: PW } : { email },
  )
  assert.equal(a.s, 200, JSON.stringify(a.d))
  assert.match(a.d.demoCode, /^\d{6}$/)
  const v = await call(who, 'POST', '/api/auth/verify', { id: a.d.id, code: a.d.demoCode })
  assert.equal(v.s, 200, JSON.stringify(v.d))
}
const D = '@demo.avicotogo'
test('connexion : code obligatoire, mauvais codes limités', async () => {
  assert.equal((await call(null, 'POST', '/api/auth/staff', { email: 'admin' + D, password: 'mauvais-mdp' })).s, 401)
  const a = await call(null, 'POST', '/api/auth/login', { email: 'client' + D })
  const wrong = a.d.demoCode === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++)
    assert.equal((await call(null, 'POST', '/api/auth/verify', { id: a.d.id, code: wrong })).s, 400)
  assert.equal(
    (await call(null, 'POST', '/api/auth/verify', { id: a.d.id, code: a.d.demoCode })).s,
    400,
    'bloqué après 5 essais',
  )
  const ghost = await call(null, 'POST', '/api/auth/login', { email: 'inconnu@example.com' })
  assert.equal(ghost.s, 200)
  assert.ok(!ghost.d.demoCode)
  for (const [w, e] of [
    ['admin', 'admin'],
    ['dg', 'dg'],
    ['agro', 'agronome'],
    ['compta', 'comptable'],
    ['driver', 'livreur'],
  ])
    await login(w, e + D)
  await login('client', 'client' + D, false)
})
test('protections : session, en-tête, clé d’appareil', async () => {
  assert.equal((await call(null, 'GET', '/api/farm/overview')).s, 401)
  const r = await fetch(API + '/api/farm/tasks/1/toggle', { method: 'POST', headers: { Cookie: jar.admin } })
  assert.equal(r.status, 403)
  assert.equal((await call(null, 'POST', '/api/iot/readings', { temp: 25 }, { 'X-Device-Key': 'faux' })).s, 401)
})
test('chaque rôle reste à sa place', async () => {
  const no = [
    ['client', 'GET', '/api/farm/overview'],
    ['client', 'GET', '/api/finance/summary'],
    ['client', 'GET', '/api/admin/data/users'],
    ['driver', 'GET', '/api/farm/rooms'],
    ['driver', 'GET', '/api/finance/summary'],
    ['agro', 'GET', '/api/finance/summary'],
    ['agro', 'GET', '/api/admin/audit'],
    ['compta', 'GET', '/api/farm/overview'],
    ['compta', 'POST', '/api/farm/tasks/1/toggle'],
    ['compta', 'GET', '/api/admin/presence'],
    ['client', 'GET', '/api/delivery'],
    ['client', 'GET', '/api/media/12/index.m3u8'],
  ]
  for (const [w, m, p] of no) assert.equal((await call(w, m, p)).s, 403, `${w} ${p}`)
})
test('le DG voit tout mais ne modifie rien', async () => {
  for (const p of [
    '/api/farm/overview',
    '/api/farm/rooms',
    '/api/farm/batches',
    '/api/farm/devices',
    '/api/farm/parcels',
    '/api/farm/feeding',
    '/api/farm/events',
    '/api/stock',
    '/api/stock/movements',
    '/api/finance/summary',
    '/api/finance/orders',
    '/api/finance/sales',
    '/api/admin/presence',
    '/api/admin/audit',
  ])
    assert.equal((await call('dg', 'GET', p)).s, 200, p)
  assert.ok(!('ip' in (await call('dg', 'GET', '/api/admin/presence')).d[0]))
  for (const [p, b] of [
    ['/api/farm/batches/1/events', { kind: 'MORT', qty: 1 }],
    ['/api/stock/movements', { itemId: 1, direction: 'IN', qty: 1, reason: 'x' }],
    ['/api/finance/ledger', { direction: 'OUT', category: 'X', label: 'x', amount: 5, method: 'ESPECES' }],
    ['/api/farm/drones/1/start', {}],
    ['/api/admin/data/species', { name: 'x' }],
    ['/api/delivery/1/accept', {}],
    ['/api/orders', {}],
  ])
    assert.equal((await call('dg', 'POST', p, b)).s, 403, p)
})
test('élevage : morts, malades, œufs vers le stock', async () => {
  const b0 = (await call('agro', 'GET', '/api/farm/batches')).d.find(b => b.id === 1)
  assert.equal((await call('agro', 'POST', '/api/farm/batches/1/events', { kind: 'MORT', qty: 3 })).s, 200)
  assert.equal((await call('agro', 'POST', '/api/farm/batches/1/events', { kind: 'MALADE', qty: 5 })).s, 200)
  const b1 = (await call('agro', 'GET', '/api/farm/batches')).d.find(b => b.id === 1)
  assert.equal(b1.count, b0.count - 3)
  assert.equal(b1.sick, Math.max(0, b0.sick - 3) + 5)
  assert.equal((await call('agro', 'POST', '/api/farm/batches/1/events', { kind: 'MORT', qty: 99999 })).s, 400)
  const q = async () => (await call('agro', 'GET', '/api/stock')).d.find(i => i.id === 1).qty
  const s0 = await q()
  await call('agro', 'POST', '/api/farm/eggs', { roomId: 1, itemId: 1, good: 100, broken: 2 })
  assert.equal(await q(), s0 + 100)
  assert.equal(
    (await call('agro', 'POST', '/api/stock/movements', { itemId: 1, direction: 'OUT', qty: 9999999, reason: 'x' })).s,
    409,
  )
})
test('alimentation : le distributeur confirme', async () => {
  assert.equal(
    (await call('agro', 'POST', '/api/farm/feeding', { roomId: 5, itemId: 5, at: '08:00', qty: 5, automatic: true })).s,
    400,
  )
  assert.equal((await call('agro', 'POST', '/api/farm/feeding/serve', { roomId: 1, itemId: 3, qty: 10 })).s, 200)
  assert.equal((await call('agro', 'GET', '/api/farm/feeding')).d.runs[0].status, 'ENVOYE')
  assert.equal(
    (await call('agro', 'POST', '/api/farm/feeding/serve', { roomId: 1, itemId: 1, qty: 10 })).s,
    400,
    'des œufs ne sont pas un aliment',
  )
})
test('caisse : prix de la base, stock, reçu, comptabilité', async () => {
  const before = (await call('compta', 'GET', '/api/finance/summary')).d.today.income
  assert.equal(
    (
      await call('compta', 'POST', '/api/finance/sales', {
        lines: [{ productId: 1, qty: 2 }],
        method: 'ESPECES',
        given: 100,
      })
    ).s,
    400,
  )
  const r = await call('compta', 'POST', '/api/finance/sales', {
    lines: [
      { productId: 1, qty: 2 },
      { productId: 4, qty: 1 },
    ],
    method: 'ESPECES',
    given: 10000,
    price: 1,
  })
  assert.equal(r.s, 200, JSON.stringify(r.d))
  assert.equal(r.d.total, 9500)
  assert.match(r.d.receipt_no, /^R-\d{4}-\d{6}$/)
  assert.equal((await call('compta', 'GET', '/api/finance/summary')).d.today.income, before + 9500)
})
test('commande, livraison et code de remise', async () => {
  const o = await call('client', 'POST', '/api/orders', {
    lines: [{ productId: 1, qty: 1 }],
    name: 'Ama',
    phone: '+228 00000007',
    address: 'Lomé',
    lat: 6.16,
    lng: 1.25,
    payment: 'LIVRAISON',
  })
  assert.equal(o.s, 200, JSON.stringify(o.d))
  const id = o.d.id
  assert.equal(
    (
      await call('client', 'POST', '/api/orders', {
        lines: [{ productId: 1, qty: 1 }],
        name: 'Ama',
        phone: '+228 00000007',
        address: 'x',
        lat: 48,
        lng: 2,
        payment: 'LIVRAISON',
      })
    ).s,
    400,
    'trop loin',
  )
  assert.equal(
    (
      await call('client', 'POST', '/api/orders', {
        lines: [{ productId: 1, qty: 1 }],
        name: 'Ama',
        phone: '+228 00000007',
        address: 'x',
        lat: 6.16,
        lng: 1.25,
        payment: 'MOBILE',
      })
    ).s,
    400,
    'mobile non configuré',
  )
  assert.equal((await call('admin', 'GET', '/api/orders/' + id)).s, 404, 'commande d’un autre compte')
  assert.equal((await call('driver', 'POST', `/api/delivery/${id}/accept`)).s, 409, 'pas encore prête')
  assert.equal((await call('compta', 'POST', `/api/finance/orders/${id}/ready`)).s, 200)
  const av = (await call('driver', 'GET', '/api/delivery')).d.available.find(x => x.id === id)
  assert.ok(av && !('phone' in av) && !('pin' in av))
  const both = await Promise.all([
    call('driver', 'POST', `/api/delivery/${id}/accept`),
    call('admin', 'POST', `/api/delivery/${id}/accept`),
  ])
  assert.deepEqual(both.map(x => x.s).sort(), [200, 409])
  const w = both[0].s === 200 ? 'driver' : 'admin'
  assert.equal((await call(w, 'POST', `/api/delivery/${id}/start`)).s, 200)
  await call(w, 'POST', '/api/delivery/position', { lat: 6.2, lng: 1.2 })
  const mine = (await call('client', 'GET', '/api/orders/' + id)).d
  assert.equal(mine.driver_lat, 6.2)
  assert.ok(!JSON.stringify((await call(w, 'GET', '/api/delivery')).d.mine).includes('"pin"'))
  assert.equal(
    (await call(w, 'POST', `/api/delivery/${id}/deliver`, { pin: mine.pin === '0000' ? '1111' : '0000' })).s,
    400,
  )
  assert.equal((await call(w, 'POST', `/api/delivery/${id}/deliver`, { pin: mine.pin })).s, 200)
  const done = (await call('client', 'GET', '/api/orders/' + id)).d
  assert.equal(done.status, 'LIVREE')
  assert.equal(done.payment_status, 'PAYE')
  assert.equal((await call('compta', 'POST', `/api/finance/orders/${id}/cancel`)).s, 409)
})
test('annulation : le stock revient', async () => {
  const av = async id => (await call(null, 'GET', '/api/public/products')).d.find(p => p.id === id).available
  const a1 = await av(1),
    a4 = await av(4)
  const o = await call('client', 'POST', '/api/orders', {
    lines: [
      { productId: 4, qty: 2 },
      { productId: 1, qty: 3 },
    ],
    name: 'Ama',
    phone: '+228 00000007',
    address: 'Lomé',
    lat: 6.16,
    lng: 1.25,
    payment: 'LIVRAISON',
  })
  assert.equal(await av(4), a4 - 2)
  assert.equal(await av(1), a1 - 3)
  assert.equal((await call('client', 'POST', `/api/orders/${o.d.id}/cancel`)).s, 200)
  assert.equal(await av(4), a4)
  assert.equal(await av(1), a1)
})
test('administrateur : gestion complète sans exposer de secret', async () => {
  const t = (await call('admin', 'GET', '/api/admin/data')).d
  assert.equal(t.length, 23)
  for (const x of t) {
    const r = await call('admin', 'GET', '/api/admin/data/' + x.name)
    assert.equal(r.s, 200, x.name)
    assert.ok(!/password_hash|key_hash|"pin"/.test(JSON.stringify(r.d)), x.name)
    assert.equal((await call('admin', 'GET', '/api/admin/options/' + x.name)).s, 200, x.name)
  }
  assert.equal((await call('admin', 'GET', '/api/admin/data/otp')).s, 404)
  assert.equal((await call('admin', 'PUT', '/api/admin/data/users/1', { password_hash: 'x' })).s, 400)
  const y = new Date(Date.now() - 864e5 * 2).toISOString().slice(0, 10)
  const u = await call('admin', 'POST', '/api/admin/data/users', {
    email: 'Stage@example.com',
    name: 'Stage',
    role: 'AGRONOMIST',
    contract: 'STAGE',
    password: 'mot-de-passe-1',
  })
  assert.equal(u.s, 200, JSON.stringify(u.d))
  assert.equal(
    (await call(null, 'POST', '/api/auth/staff', { email: 'stage@example.com', password: 'mot-de-passe-1' })).s,
    200,
  )
  assert.equal((await call('admin', 'PUT', '/api/admin/data/users/' + u.d.id, { expires_at: y })).s, 200)
  assert.equal(
    (await call(null, 'POST', '/api/auth/staff', { email: 'stage@example.com', password: 'mot-de-passe-1' })).s,
    403,
    'compte expiré',
  )
  assert.equal((await call('admin', 'DELETE', '/api/admin/data/users/' + u.d.id)).s, 200)
  assert.equal(
    (await call('admin', 'PUT', '/api/admin/data/users/1', { role: 'CLIENT' })).s,
    400,
    'ne se retire pas ses droits',
  )
  assert.equal((await call('admin', 'DELETE', '/api/admin/data/rooms/1')).s, 409)
  const s = await call('admin', 'POST', '/api/admin/data/species', { name: 'Pintades', family: 'VOLAILLE' })
  assert.equal(s.s, 200)
  assert.equal((await call('admin', 'DELETE', '/api/admin/data/species/' + s.d.id)).s, 200)
})
test('capteur réel : sa clé, sa mesure, son alerte', async () => {
  const d = await call('admin', 'POST', '/api/admin/data/devices', { name: 'Capteur test', kind: 'SENSOR', room_id: 5 })
  const k = (await call('admin', 'POST', `/api/admin/devices/${d.d.id}/key`)).d.key
  assert.equal((await call(null, 'POST', '/api/iot/readings', { temp: 45, hum: 60 }, { 'X-Device-Key': k })).s, 200)
  assert.ok(
    (await call('agro', 'GET', '/api/farm/alerts')).d.some(
      a => a.title === 'Température trop haute' && a.room === 'Clapier',
    ),
  )
  assert.equal(
    (
      await call(
        null,
        'POST',
        '/api/iot/telemetry',
        { battery: 5, lat: 1, lng: 1, alt: 1, speed: 1 },
        { 'X-Device-Key': k },
      )
    ).s,
    400,
  )
})
test('drone et caméras', async () => {
  const dr = (await call('agro', 'GET', '/api/farm/devices?kind=DRONE')).d[0],
    cam = (await call('agro', 'GET', '/api/farm/devices?kind=CAMERA')).d[0]
  assert.equal((await call('agro', 'POST', `/api/farm/drones/${dr.id}/start`)).s, 200)
  assert.equal((await call('agro', 'POST', `/api/farm/drones/${dr.id}/start`)).s, 409)
  let r
  for (let i = 0; i < 15; i++) {
    r = await call('dg', 'GET', `/api/media/${cam.id}/index.m3u8`)
    if (r.s === 200) break
    await new Promise(f => setTimeout(f, 1000))
  }
  assert.equal(r.s, 200, JSON.stringify(r.d))
  assert.match(r.d, /#EXTM3U/)
  assert.equal((await call('agro', 'POST', `/api/farm/drones/${dr.id}/land`)).s, 200)
})
