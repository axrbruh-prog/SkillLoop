import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pbkdf2Sync, randomUUID } from 'node:crypto'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import sharp from 'sharp'
import { profiles } from '../seed.mjs'

const root = '.local/sites-v2/'
const origin = 'https://skillloop-airice-26.courteousseed128.chatgpt.site'
const options = convertV4MiniflareOptions({
  cf: false,
  host: '127.0.0.1',
  workers: [
    {
      name: 'skillloop',
      scriptPath: root + 'dist/server/index.js',
      modules: true,
      compatibilityDate: '2026-05-01',
      d1Databases: ['DB'],
    },
  ],
})
options.resourcePersistencePath = mkdtempSync(join(tmpdir(), 'skillloop-test-'))
test('Worker upgrade, real password derivation, privacy, mutual confirmation, demo isolation, restart and limits', async (t) => {
  let mf = new Miniflare(options)
  t.after(async () => mf.dispose())
  const db = await mf.getD1Database('DB')
  async function migrate(name) {
    const sql = readFileSync(root + 'drizzle/' + name + '.sql', 'utf8')
    await db.batch(sql.split('--> statement-breakpoint').map((s) => db.prepare(s.trim())))
  }
  await migrate('0000_normal_fenris')
  const email = 'existing@example.test',
    password = randomUUID(),
    salt = randomUUID()
  let hash = Buffer.from(password)
  for (let i = 0; i < 6; i++) hash = pbkdf2Sync(hash, salt + ':' + i, 100000, 32, 'sha256')
  const pixels = sharp({ create: { width: 256, height: 256, channels: 3, background: 'lime' } })
  const image = await pixels.clone().webp().toBuffer()
  await db.batch([
    db
      .prepare('INSERT INTO users(id,email,salt,hash,profile) VALUES(41,?,?,?,?)')
      .bind(email, salt, hash.toString('hex'), JSON.stringify(profiles[0])),
    db.prepare('INSERT INTO users(id,demo,profile) VALUES(1,1,?)').bind(JSON.stringify(profiles[1])),
    db.prepare("INSERT INTO pictures VALUES(41,?,'old')").bind(image.toString('base64')),
    db
      .prepare(
        "INSERT INTO swaps(id,pair,sender,recipient,agreement,status,firstConfirmation,created,updated) VALUES(9,'1:41',1,41,?,'Completed',1,100,200)",
      )
      .bind(JSON.stringify({ objective: 'Original' })),
  ])
  await migrate('0001_v2')
  // dispatchFetch executes inside workerd and never contacts the production site.
  function browser() {
    let cookie = ''
    return async (path, data, expected = 200, headers = {}) => {
      const res = await mf.dispatchFetch(origin + path, {
        method: data ? 'POST' : 'GET',
        headers: { origin, cookie, 'Content-Type': 'application/json', ...headers },
        body: data ? JSON.stringify(data) : undefined,
      })
      assert.equal(res.status, expected, path + ' ' + res.status)
      if (res.headers.has('Set-Cookie')) {
        const raw = res.headers.get('Set-Cookie')
        assert.match(raw, /Secure; HttpOnly; SameSite=Strict/i)
        cookie = raw.split(';')[0]
      }
      assert.ok(res.headers.has('Strict-Transport-Security'))
      if (res.headers.get('Content-Type').includes('json')) return res.json()
      return Buffer.from(await res.arrayBuffer())
    }
  }
  const a = browser(),
    b = browser(),
    d = browser(),
    e = browser()
  assert.match((await a('/')).toString(), /SkillLoop/)
  assert.equal((await a('/api/google')).enabled, false)
  await a('/api/login', { email, password }, 403, { origin: 'https://example.test' })
  await a('/api/login', { email, password: 'wrong pass' }, 401)
  assert.equal((await a('/api/login', { email, password })).uid, 41)
  assert.deepEqual(await a('/api/pictures/41?v=old'), image)
  assert.equal((await a('/api/session')).swaps[0].objective, 'Original')
  const { uid } = await b('/api/register', { email: 'other@example.test', password })
  assert.deepEqual((await b('/api/state')).students, [])
  await b('/api/pictures/41?v=old', null, 404)
  const profile = { ...profiles[1], actor: uid }
  const jpeg = await pixels.clone().jpeg().toBuffer()
  await b('/api/profile', { ...profile, photo: 'data:image/jpeg;base64,' + jpeg.toString('base64') })
  const photo = (await a('/api/state')).students.find((p) => p.id === uid).photo
  assert.equal((await sharp(await a(photo)).metadata()).width, 256)
  await b('/api/profile', { ...profile, hidden: true })
  await a(photo, null, 404)
  await b('/api/profile', profile)
  const proposal = {
    actor: 41,
    recipient: uid,
    teach: 'Graphic Design',
    learn: 'Python Programming',
    duration: 30,
    objective: 'Lesson',
    when: 'Saturday',
    message: 'Can we meet?',
  }
  const id = (await a('/api/swaps', proposal)).swaps[0].id
  await a('/api/swaps', proposal, 409)
  const swap = '/api/swaps/' + id
  await a(swap, { actor: 41, action: 'accept' }, 403)
  await b(swap, { actor: uid, action: 'accept' })
  await a(swap, { actor: 41, action: 'confirm' })
  await a(swap, { actor: 41, action: 'confirm' }, 409)
  assert.equal((await b(swap, { actor: uid, action: 'confirm' })).swaps[0].status, 'Completed')
  await d('/api/demo', { id: 1 })
  await e('/api/demo', { id: 1 })
  await d('/api/swaps', { ...proposal, actor: 1, recipient: 2 })
  await d('/api/demo', { id: 2 })
  assert.equal((await d('/api/state')).swaps.length, 1)
  assert.equal((await e('/api/state')).swaps.length, 0)
  await d('/api/pictures/41?v=old', null, 404)
  await mf.dispose()
  mf = new Miniflare(options)
  assert.deepEqual(
    (await a('/api/state')).swaps.map((s) => s.status),
    ['Completed', 'Completed'],
  )
  await a('/api/logout', {})
  assert.equal(await a('/api/session'), null)
  await a('/api/login', { email, password })
  for (let i = 0; i < 4; i++) await e('/api/register', {}, 400)
  await e('/api/register', {}, 429)
})
