import express from 'express'
import { google } from './google.mjs'
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import { openStore, permanent } from './storage.mjs'
import {
  protect,
  attemptsByEmail,
  host,
  port,
  origin,
  cookie,
  prefix,
  readCookie,
  decodePicture,
} from './security.mjs'
import { skills, unique, catalog, groups, levels } from './client/model.js'

const app = express()
const production = process.argv.includes('--production')
const random = () => randomBytes(32).toString('hex')
const digest = (t) => createHash('sha256').update(t).digest('hex')
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })
function check(ok, message = 'Check the information and try again.', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status, public: true })
}
const clean = (s, max = 150) => {
  check(
    typeof s === 'string' && s.trim().length > 0 && s.trim().length <= max,
    'Complete all fields within the character limits.',
  )
  return s.trim()
}
const lifetime = 7 * 86400000
protect(app)
const sandboxes = new Map()
const demoLifetime = 3600000
setInterval(() => {
  for (const [key, box] of sandboxes) {
    if (box.until <= Date.now()) {
      sandboxes.delete(key)
      box.db.close()
    }
  }
}, 60000).unref()
const sessionOptions = { ...cookie, sameSite: 'strict' }
app.use(
  '/api',
  (req, res, next) => {
    req.token = digest(readCookie(req, 'sl'))
    const box = sandboxes.get(digest(readCookie(req, 'demo')))
    req.store = box?.until > Date.now() ? box : permanent
    next()
  },
  (req, res, next) =>
    express.json({ inflate: false, limit: req.path === '/profile' ? '150kb' : '12kb' })(req, res, next),
  (req, res, next) => {
    if (req.method === 'POST') check(req.body && typeof req.body === 'object' && !Array.isArray(req.body))
    next()
  },
)
google(app, permanent, session)
const examples = openStore(':memory:')
app.get('/api/demos', (req, res) => {
  res.json(
    examples
      .query('SELECT id,profile FROM users WHERE demo=1 ORDER BY id')
      .all()
      .map(({ id, profile }) => {
        const { name, category, offer } = JSON.parse(profile)
        return { id, name, category, skill: offer[0] }
      }),
  )
})
app.post('/api/demo', (req, res) => {
  const id = req.body?.id
  check(
    Number.isSafeInteger(id) && examples.query('SELECT id FROM users WHERE id=? AND demo=1').get(id),
    'Unknown demo account.',
    403,
  )
  let box = req.store
  if (box === permanent) {
    check(sandboxes.size < 100, 'All demo spaces are busy. Try again later.', 503)
    const key = random()
    box = { ...openStore(':memory:'), until: Date.now() + demoLifetime }
    sandboxes.set(digest(key), box)
    res.cookie(prefix + 'demo', key, { ...sessionOptions, maxAge: demoLifetime })
  }
  session(req, res, id, box)
  res.json({ uid: id })
})
app.post('/api/login', attemptsByEmail)
app.post(['/api/login', '/api/register'], async (req, res) => {
  const email = clean(req.body?.email, 254).toLowerCase(),
    pw = req.body.password
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.')
  check(
    typeof pw === 'string' && pw.length >= 8 && pw.length <= 128 && pw.trim().length >= 8,
    'Use 8–128 characters for your password.',
  )
  let uid
  if (req.path === '/api/register') {
    const salt = random(),
      hash = await derive(pw, salt)
    const result = permanent
      .query('INSERT OR IGNORE INTO users(email,salt,hash) VALUES(?,?,?)')
      .run(email, salt, hash)
    check(result.changes, 'This email is already registered. Sign in instead.', 409)
    uid = result.lastInsertRowid
  } else {
    const user = permanent.query('SELECT id,salt,hash FROM users WHERE email=?').get(email)
    const candidate = await derive(pw, user?.salt ?? random())
    check(user?.hash && timingSafeEqual(candidate, user.hash), 'Email or password is incorrect.', 401)
    uid = user.id
  }
  session(req, res, uid)
  res.json({ uid })
})
function session(req, res, uid, store = permanent) {
  const token = random()
  const maxAge = store === permanent ? lifetime : store.until - Date.now()
  req.store.query('DELETE FROM sessions WHERE token=? OR expires<=?').run(req.token, Date.now())
  store.query('INSERT INTO sessions VALUES(?,?,?)').run(digest(token), uid, Date.now() + maxAge)
  if (store === permanent) res.clearCookie(prefix + 'demo', sessionOptions)
  res.cookie(prefix + 'sl', token, { ...sessionOptions, maxAge })
}
app.post('/api/logout', (req, res) => {
  req.store.query('DELETE FROM sessions WHERE token=?').run(req.token)
  res
    .clearCookie(prefix + 'demo', sessionOptions)
    .clearCookie(prefix + 'sl', sessionOptions)
    .json({})
})
app.use('/api', (req, res, next) => {
  req.uid = req.store
    .query(
      'SELECT uid FROM sessions JOIN users ON users.id=sessions.uid WHERE token=? AND expires>? AND demo=?',
    )
    .get(req.token, Date.now(), Number(req.store !== permanent))?.uid
  if (req.method === 'GET' && req.path === '/session') return req.uid ? state(req, res) : res.json(null)
  check(req.uid, 'Sign in to continue.', 401)
  if (req.method !== 'GET')
    check(req.body?.actor === req.uid, 'Account changed. Refresh before continuing.', 403)
  next()
})
// Partners keep access to agreement identities when someone opts out.
const visible = `(users.id=? OR (demo=? AND coalesce(json_extract(profile,'$.hidden'),0)=0)
  OR users.id IN (SELECT recipient FROM swaps WHERE sender=? UNION SELECT sender FROM swaps WHERE recipient=?))`
const access = (req) => [req.uid, Number(req.store !== permanent), req.uid, req.uid]
function state(req, res) {
  const students = req.store
    .query(
      'SELECT id,profile,demo,revision FROM users LEFT JOIN pictures ON users.id=pictures.uid WHERE profile IS NOT NULL AND ' +
        visible,
    )
    .all(...access(req))
    .map(({ id, profile, demo, revision }) => ({
      id,
      demo,
      ...JSON.parse(profile),
      ...(demo && req.store === permanent ? { hidden: true } : {}),
      photo: revision ? '/api/pictures/' + id + '?v=' + revision : null,
    }))
  const swaps = req.store
    .query('SELECT * FROM swaps WHERE sender=? OR recipient=? ORDER BY updated DESC,id DESC')
    .all(req.uid, req.uid)
  res.json({
    uid: req.uid,
    students,
    swaps: swaps.map(({ agreement, ...row }) => ({ ...row, ...JSON.parse(agreement) })),
  })
}
app.get('/api/state', state)
app.get('/api/pictures/:id', (req, res) => {
  const picture = req.store
    .query(
      'SELECT data FROM pictures JOIN users ON users.id=pictures.uid WHERE uid=? AND revision=? AND ' +
        visible,
    )
    .get(req.params.id, String(req.query.v), ...access(req))
  check(picture, 'Picture unavailable.', 404)
  res.set('X-Content-Type-Options', 'nosniff').type('image/webp').send(Buffer.from(picture.data))
})

app.post('/api/profile', async (req, res) => {
  const b = req.body
  check(!('id' in b) || b.id === req.uid, 'You can only edit your own profile.', 403)
  const list = (value) => {
    check(
      Array.isArray(value) && value.length && value.length <= 8 && value.every((s) => typeof s === 'string'),
      'Select 1–8 skills on each side.',
    )
    const result = unique(value)
    check(
      result.every((s) => skills.includes(s)),
      'Choose a skill from the directory.',
    )
    return result
  }
  const offer = list(b.offer),
    want = list(b.want)
  check(!want.some((s) => offer.includes(s)), 'Choose different skills to teach and learn.')
  check(levels.includes(b.level) && Number.isInteger(b.semester) && b.semester >= 1 && b.semester <= 12)
  check(b.hidden === undefined || typeof b.hidden === 'boolean')
  const profile = {
    hidden: b.hidden === true,
    name: clean(b.name, 50),
    dept: clean(b.dept, 60),
    semester: b.semester,
    bio: clean(b.bio, 180),
    availability: clean(b.availability, 80),
    level: b.level,
    offer,
    want,
    category: groups.find((g) => catalog[g].includes(offer[0])),
  }
  const photo = await decodePicture(b.photo)
  check(
    req.store
      .query('SELECT 1 FROM sessions WHERE uid=? AND token=? AND expires>?')
      .get(req.uid, req.token, Date.now()),
    'Sign in again.',
    401,
  )
  req.store.db.exec('BEGIN')
  try {
    req.store.query('UPDATE users SET profile=? WHERE id=?').run(JSON.stringify(profile), req.uid)
    if (photo === null) req.store.query('DELETE FROM pictures WHERE uid=?').run(req.uid)
    else if (photo)
      req.store
        .query('INSERT OR REPLACE INTO pictures(uid,revision,data) VALUES(?,?,?)')
        .run(req.uid, random().slice(0, 16), photo)
    req.store.db.exec('COMMIT')
  } catch (error) {
    req.store.db.exec('ROLLBACK')
    throw error
  }
  state(req, res)
})
app.post('/api/swaps', (req, res) => {
  const { recipient, teach, learn, duration, when, objective, message } = req.body
  check(Number.isSafeInteger(recipient) && recipient !== req.uid, 'Choose another student.')
  const profile = (id) =>
    JSON.parse(
      req.store
        .query('SELECT profile FROM users WHERE id=? AND demo=?')
        .get(id, Number(req.store !== permanent))?.profile ?? 'null',
    )
  const sender = profile(req.uid),
    receiver = profile(recipient)
  check(!receiver?.hidden, 'Student unavailable.', 403)
  check(
    sender?.offer.includes(teach) &&
      receiver?.want.includes(teach) &&
      receiver.offer.includes(learn) &&
      sender.want.includes(learn) &&
      teach !== learn,
    'Skills changed. Choose skills each student currently offers and the other wants.',
  )
  check([30, 45, 60, 90, 120].includes(duration), 'Choose a valid duration.')
  const data = {
    teach,
    learn,
    duration,
    when: clean(when, 80),
    objective: clean(objective, 200),
    message: clean(message, 300),
  }
  const now = Date.now()
  const result = req.store
    .query('INSERT OR IGNORE INTO swaps(sender,recipient,agreement,created,updated) VALUES(?,?,?,?,?)')
    .run(req.uid, recipient, JSON.stringify(data), now, now)
  check(result.changes, 'You already have an active exchange with this student.', 409)
  state(req, res)
})
app.post('/api/swaps/:id', (req, res) => {
  const s = req.store
    .query('SELECT * FROM swaps WHERE id=? AND (sender=? OR recipient=?)')
    .get(req.params.id, req.uid, req.uid)
  check(s, 'Exchange unavailable.', 403)
  const { action } = req.body
  let status,
    first = s.firstConfirmation
  if (action === 'confirm') {
    check(s.status === 'Accepted' && first !== req.uid, 'This exchange cannot be confirmed again.', 409)
    status = first ? 'Completed' : 'Accepted'
    first ??= req.uid
  } else {
    check(s.recipient === req.uid, 'Only the recipient can respond.', 403)
    check(
      s.status === 'Pending' && ['accept', 'reject'].includes(action),
      'Request already resolved or action invalid.',
      409,
    )
    status = action === 'accept' ? 'Accepted' : 'Rejected'
  }
  req.store
    .query('UPDATE swaps SET status=?,firstConfirmation=?,updated=? WHERE id=?')
    .run(status, first, Date.now(), s.id)
  state(req, res)
})
app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown request.' }))
app.use((err, req, res, next) => {
  console.warn('Request rejected', req.method, err.status || 500)
  res.status(err.status || 500).json({ error: err.public ? err.message : 'Could not process this request.' })
})
if (production) {
  app.use(express.static('dist'))
  app.get('/{*path}', (req, res) => res.sendFile(resolve('dist/index.html')))
} else {
  const { createServer } = await import('vite')
  const vite = await createServer({
    root: 'client',
    server: {
      middlewareMode: true,
      fs: { allow: [resolve('client'), resolve('node_modules')] },
      hmr: false,
    },
  })
  app.use(vite.middlewares)
}
const server = app.listen(port, host, () => console.log('SkillLoop ' + origin))
server.requestTimeout = 15000
server.headersTimeout = 10000
