import express from 'express'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { profiles, originalCount } from './seed.mjs'
import { skills, unique, catalog, groups, levels } from './client/model.js'

const app = express()
const production = process.argv.includes('--production')
const testing = process.argv.includes('--test-db')
mkdirSync('.local', { recursive: true })
const db = new DatabaseSync(testing ? ':memory:' : '.local/skillloop.sqlite')
const query = (sql) => db.prepare(sql)
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,salt TEXT,hash BLOB,profile TEXT,demo INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER REFERENCES users,expires INTEGER);
CREATE TABLE IF NOT EXISTS pictures(uid INTEGER PRIMARY KEY REFERENCES users, revision TEXT NOT NULL, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS swaps(id INTEGER PRIMARY KEY,sender INTEGER REFERENCES users,recipient INTEGER REFERENCES users,
 agreement TEXT,status TEXT DEFAULT 'Pending',firstConfirmation INTEGER,created INTEGER,updated INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS active_pair ON swaps(min(sender,recipient),max(sender,recipient)) WHERE status IN ('Pending','Accepted');`)
const random = () => randomBytes(32).toString('hex')
const digest = (t) => createHash('sha256').update(t).digest('hex')
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })
if (query('PRAGMA user_version').get().user_version === 0) {
  db.exec('BEGIN IMMEDIATE')
  const names = new Set(query("SELECT lower(json_extract(profile,'$.name')) AS name FROM users").all().map(row => row.name))
  for (const profile of profiles.slice(names.size ? originalCount : 0))
    if (!names.has(profile.name.toLowerCase()))
      query('INSERT INTO users(profile,demo) VALUES(?,1)').run(JSON.stringify(profile))
  db.exec('PRAGMA user_version = 1')
  db.exec('COMMIT')
}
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
app.disable('x-powered-by')
app.use(
  '/api',
  (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'GET') {
      check(
        req.is('application/json') &&
          (!req.headers.origin || req.headers.origin === 'http://' + req.headers.host),
        'Invalid origin or content type.',
        403,
      )
    }
    req.token = digest(req.headers.cookie?.match(/(?:^|; *)sl=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
    next()
  },
  (req, res, next) =>
    express.json({ limit: req.path === '/profile' ? '150kb' : '12kb' })(req, res, next),
)

app.get('/api/demos', (req, res) => {
  res.json(
    query('SELECT id,profile FROM users WHERE demo=1 ORDER BY id')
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
    Number.isSafeInteger(id) && query('SELECT id FROM users WHERE id=? AND demo=1').get(id),
    'Unknown demo account.',
    403,
  )
  session(req, res, id)
})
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
    const result = query('INSERT OR IGNORE INTO users(email,salt,hash) VALUES(?,?,?)').run(
      email,
      salt,
      hash,
    )
    check(result.changes, 'This email is already registered. Sign in instead.', 409)
    uid = result.lastInsertRowid
  } else {
    const user = query('SELECT id,salt,hash FROM users WHERE email=?').get(email)
    const candidate = await derive(pw, user?.salt ?? random())
    check(user?.hash && timingSafeEqual(candidate, user.hash), 'Email or password is incorrect.', 401)
    uid = user.id
  }
  session(req, res, uid)
})
function session(req, res, uid) {
  const token = random()
  query('DELETE FROM sessions WHERE token=? OR expires<=?').run(req.token, Date.now())
  query('INSERT INTO sessions VALUES(?,?,?)').run(digest(token), uid, Date.now() + lifetime)
  res.cookie('sl', token, { httpOnly: true, sameSite: 'strict', maxAge: lifetime }).json({ uid })
}
app.post('/api/logout', (req, res) => {
  query('DELETE FROM sessions WHERE token=?').run(req.token)
  res.clearCookie('sl').json({})
})
app.use('/api', (req, res, next) => {
  req.uid = query('SELECT uid FROM sessions WHERE token=? AND expires>?').get(req.token, Date.now())?.uid
  if (req.method === 'GET' && req.path === '/session') return req.uid ? state(req, res) : res.json(null)
  check(req.uid, 'Sign in to continue.', 401)
  if (req.method !== 'GET')
    check(req.body?.actor === req.uid, 'Account changed. Refresh before continuing.', 403)
  next()
})
function state(req, res) {
  const students = query(
    'SELECT id,profile,demo,revision FROM users LEFT JOIN pictures ON users.id=pictures.uid WHERE profile IS NOT NULL',
  )
    .all()
    .map(({ id, profile, demo, revision }) => ({
      id,
      demo,
      ...JSON.parse(profile),
      photo: revision ? '/api/pictures/' + id + '?v=' + revision : null,
    }))
  const swaps = query(
    'SELECT * FROM swaps WHERE sender=? OR recipient=? ORDER BY updated DESC,id DESC',
  ).all(req.uid, req.uid)
  res.json({
    uid: req.uid,
    students,
    swaps: swaps.map(({ agreement, ...row }) => ({ ...row, ...JSON.parse(agreement) })),
  })
}
app.get('/api/state', state)
app.get('/api/pictures/:id', (req, res) => {
  const picture = query('SELECT data FROM pictures WHERE uid=? AND revision=?').get(
    req.params.id,
    String(req.query.v),
  )
  check(picture, 'Picture unavailable.', 404)
  res.set('X-Content-Type-Options', 'nosniff').type('image/webp').send(Buffer.from(picture.data))
})

// The browser crops and re-encodes every source file. Only a fixed-size lossy WebP is stored.
function decodePicture(value) {
  if (value === undefined || value === null) return value
  const error = 'Use a valid picture up to 5 MB.'
  check(typeof value === 'string' && value.startsWith('data:image/webp;base64,'), error)
  const data = Buffer.from(value.slice(23), 'base64')
  check(
    data.length >= 32 &&
      data.length <= 98304 &&
      data.toString('latin1', 0, 4) === 'RIFF' &&
      data.readUInt32LE(4) === data.length - 8 &&
      data.toString('latin1', 8, 12) === 'WEBP',
    error,
  )
  // Chromium can wrap VP8 in an extended WebP with a color profile. Store only the image.
  for (let at = 12; at + 8 <= data.length; ) {
    const size = data.readUInt32LE(at + 4)
    const end = at + 8 + size + (size % 2)
    check(end <= data.length, error)
    if (data.toString('latin1', at, at + 4) === 'VP8 ') {
      check(
        size >= 10 &&
          data.readUIntLE(at + 11, 3) === 0x2a019d &&
          data.readUInt16LE(at + 14) === 256 &&
          data.readUInt16LE(at + 16) === 256,
        error,
      )
      const image = Buffer.concat([data.subarray(0, 12), data.subarray(at, end)])
      image.writeUInt32LE(image.length - 8, 4)
      return image
    }
    at = end
  }
  check(false, error)
}
app.post('/api/profile', (req, res) => {
  const b = req.body
  check(!('id' in b) || b.id === req.uid, 'You can only edit your own profile.', 403)
  const list = (value) => {
    check(
      Array.isArray(value) &&
        value.length &&
        value.length <= 8 &&
        value.every((s) => typeof s === 'string'),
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
  const profile = {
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
  const photo = decodePicture(b.photo)
  db.exec('BEGIN')
  try {
    query('UPDATE users SET profile=? WHERE id=?').run(JSON.stringify(profile), req.uid)
    if (photo === null) query('DELETE FROM pictures WHERE uid=?').run(req.uid)
    else if (photo)
      query('INSERT OR REPLACE INTO pictures(uid,revision,data) VALUES(?,?,?)').run(
        req.uid,
        random().slice(0, 16),
        photo,
      )
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  state(req, res)
})
app.post('/api/swaps', (req, res) => {
  const { recipient, teach, learn, duration, when, objective, message } = req.body
  check(Number.isSafeInteger(recipient) && recipient !== req.uid, 'Choose another student.')
  const profile = (id) =>
    JSON.parse(query('SELECT profile FROM users WHERE id=?').get(id)?.profile ?? 'null')
  const sender = profile(req.uid), receiver = profile(recipient)
  check(
    sender?.offer.includes(teach) && receiver?.want.includes(teach) &&
      receiver.offer.includes(learn) && sender.want.includes(learn) &&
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
  const result = query(
    'INSERT OR IGNORE INTO swaps(sender,recipient,agreement,created,updated) VALUES(?,?,?,?,?)',
  ).run(req.uid, recipient, JSON.stringify(data), now, now)
  check(result.changes, 'You already have an active exchange with this student.', 409)
  state(req, res)
})
app.post('/api/swaps/:id', (req, res) => {
  const s = query('SELECT * FROM swaps WHERE id=? AND (sender=? OR recipient=?)').get(
    req.params.id,
    req.uid,
    req.uid,
  )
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
  query('UPDATE swaps SET status=?,firstConfirmation=?,updated=? WHERE id=?').run(
    status,
    first,
    Date.now(),
    s.id,
  )
  state(req, res)
})
app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown request.' }))
app.use((err, req, res, next) => {
  if (!err.status) console.error(err)
  res
    .status(err.status || 500)
    .json({ error: err.public ? err.message : 'Could not process this request.' })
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
const port = Number(process.env.PORT || 5173)
app.listen(port, '127.0.0.1', () => console.log('SkillLoop http://127.0.0.1:' + port))
