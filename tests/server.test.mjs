import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { profiles } from '../seed.mjs'
import sharp from 'sharp'
import { searchPeers } from '../client/search.js'

const dir = mkdtempSync(join(tmpdir(), 'skillloop-'))
const root = 'http://127.0.0.1:5398'
let server,
  logs = ''
async function start() {
  server = spawn(process.execPath, ['server.mjs', '--production'], {
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: '5398',
      NODE_ENV: 'test',
      DATA_DIR: dir,
      APP_ORIGIN: '',
      TRUSTED_PROXY: '',
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
    },
  })
  server.stderr.on('data', (b) => (logs += b))
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error(logs)
    }),
  ])
}
async function stop() {
  if (server.exitCode === null) {
    server.kill()
    await once(server, 'exit')
  }
}
before(start)
after(async () => {
  await stop()
  rmSync(dir, { recursive: true, force: true })
})
function request(path, body, cookie = '', origin = root) {
  return fetch(root + '/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { cookie, 'content-type': 'application/json', ...(origin ? { origin } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
}
const cookies = (r) =>
  r.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
async function create(path, data) {
  const res = await request(path, data)
  assert.equal(res.status, 200)
  return { cookie: cookies(res), actor: (await res.json()).uid }
}
const state = async (a) => (await request('state', null, a.cookie)).json()
const save = async (a, data) => request('profile', { ...data, actor: a.actor }, a.cookie)
const credentials = { email: 'first@example.test', password: randomUUID() }
test('same-origin JSON, limits, headers and anonymous access', async () => {
  for (const origin of ['', 'https://example.org', 'null'])
    assert.equal((await request('demo', { id: 1 }, '', origin)).status, 403)
  const res = await request('state')
  assert.equal(res.status, 401)
  assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal((await request('profile', { actor: 1 })).status, 401)
  assert.equal((await request('login', { x: 'x'.repeat(13000) })).status, 413)
})
test('demo spaces never mutate another space or expose real students', async () => {
  const a = await create('demo', { id: 1 }),
    b = await create('demo', { id: 1 })
  assert.equal((await save(a, { ...profiles[0], name: 'Temporary' })).status, 200)
  assert.equal((await state(a)).students[0].name, 'Temporary')
  assert.equal((await state(b)).students[0].name, profiles[0].name)
  assert.equal(
    (
      await request(
        'state',
        null,
        a.cookie.split('; ').find((c) => c.startsWith('sl=')),
      )
    ).status,
    401,
  )
})
test('independent registrations, photo privacy, edited search, agreement and restart', async () => {
  const a = await create('register', credentials)
  const b = await create('register', { ...credentials, email: 'peer@example.test' })
  assert.equal((await request('register', credentials)).status, 409)
  assert.equal((await save(a, profiles[0])).status, 200)
  assert.deepEqual((await state(b)).students, [])
  const photo =
    'data:image/webp;base64,' +
    (
      await sharp({ create: { width: 256, height: 256, channels: 3, background: 'red' } })
        .webp()
        .toBuffer()
    ).toString('base64')
  assert.equal((await save(b, { ...profiles[1], name: 'New Person', photo })).status, 200)
  const peers = (await state(a)).students
  assert.equal(peers.length, 2)
  assert.equal(searchPeers(peers, 'Pyhton', 'teach')[0].name, 'New Person')
  assert.ok(peers.every((s) => !s.email && !s.hash && !s.demo))
  const url = peers[1].photo.slice(5)
  assert.equal((await request(url, null, a.cookie)).status, 200)
  await save(b, { ...profiles[1], hidden: true })
  assert.equal((await state(a)).students.length, 1)
  assert.equal((await request(url, null, a.cookie)).status, 404)
  const proposal = {
    actor: a.actor,
    recipient: b.actor,
    teach: 'Graphic Design',
    learn: 'Python Programming',
    objective: 'Poster',
    message: 'Hi',
    when: 'Friday',
    duration: 45,
  }
  assert.equal((await request('swaps', proposal, a.cookie)).status, 403)
  await save(b, profiles[1])
  const swap = (await (await request('swaps', proposal, a.cookie)).json()).swaps[0]
  for (const [who, action] of [
    [b, 'accept'],
    [b, 'confirm'],
    [a, 'confirm'],
  ]) {
    assert.equal((await request('swaps/' + swap.id, { actor: who.actor, action }, who.cookie)).status, 200)
  }
  await save(b, { ...profiles[1], offer: ['JavaScript'] })
  assert.equal(searchPeers((await state(a)).students, 'python', 'teach').length, 0)
  assert.equal((await request('swaps', proposal, a.cookie)).status, 400)
  await stop()
  await start()
  const restored = await state(a)
  assert.equal(restored.swaps[0].learn, 'Python Programming')
  assert.equal(restored.swaps[0].status, 'Completed')
  assert.equal((await request(url, null, a.cookie)).status, 200)
  assert.deepEqual(restored.students[1].offer, ['JavaScript'])
})
test('rotation, cookie attributes, logout, expiration and redaction', async () => {
  const a = await create('login', credentials)
  const res = await request('login', credentials, a.cookie)
  assert.match(res.headers.getSetCookie().at(-1), /HttpOnly.*SameSite=Strict/)
  assert.notEqual(cookies(res), a.cookie)
  assert.equal((await request('state', null, a.cookie)).status, 401)
  await request('logout', {}, cookies(res))
  assert.equal((await request('state', null, cookies(res))).status, 401)
  const b = await create('login', credentials)
  const db = new DatabaseSync(join(dir, 'skillloop.sqlite'))
  db.prepare('UPDATE sessions SET expires=0 WHERE uid=?').run(b.actor)
  db.close()
  assert.equal((await request('state', null, b.cookie)).status, 401)
  assert.ok(!logs.includes(credentials.password) && !logs.includes(credentials.email))
})
test('reject invalid photos and enforce registration, login and API limits', async () => {
  const a = await create('demo', { id: 2 })
  for (const photo of ['data:image/webp;base64,UklGRgAAAABXRUJQ', 'data:image/svg+xml;base64,AAAA', 42]) {
    assert.equal((await save(a, { ...profiles[1], photo })).status, 400)
  }
  for (const [route, n] of [
    ['register', 6],
    ['login', 11],
    ['session', 181],
  ]) {
    let r
    for (let i = 0; i < n; i++) {
      r = await request(route, route === 'session' ? undefined : { email: 'invalid' })
      if (r.status === 429) break
    }
    assert.equal(r.status, 429, route)
  }
})
