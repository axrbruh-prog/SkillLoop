const enc = new TextEncoder()
const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)))
const digest = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)))
async function derive(password, salt) {
  let key = enc.encode(password)
  for (let i = 0; i < 6; i++) {
    const material = await crypto.subtle.importKey('raw', key, 'PBKDF2', false, ['deriveBits'])
    key = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt + ':' + i), iterations: 100000 },
      material,
      256,
    )
  }
  return hex(key)
}
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const json = (value, status = 200, headers = {}) =>
  Response.json(value, { status, headers: { ...common, ...headers } })
function picture(value) {
  check(
    typeof value === 'string' &&
      /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) &&
      value.length <= 131095,
    'Choose a WebP or JPEG picture.',
  )
  let s
  try {
    s = atob(value.slice(23))
  } catch {
    check(false)
  }
  check(btoa(s) === value.slice(23) && s.length <= 98304)
  if (value.startsWith('data:image/jpeg;')) return jpeg(s)
  const view = new DataView(bytes(value.slice(23)).buffer)
  const err = 'Use a valid 256 pixel profile picture.'
  check(
    s.length >= 32 &&
      s.length <= 98304 &&
      s.startsWith('RIFF') &&
      s.slice(8, 12) === 'WEBP' &&
      view.getUint32(4, true) === s.length - 8,
    err,
  )
  for (let i = 12; i + 8 <= s.length;) {
    const size = view.getUint32(i + 4, true),
      end = i + 8 + size + (size % 2)
    check(end <= s.length, err)
    if (s.slice(i, i + 4) === 'VP8 ') {
      check(
        size >= 10 &&
          view.getUint16(i + 14, true) === 256 &&
          view.getUint16(i + 16, true) === 256 &&
          s.slice(i + 11, i + 14) === '\x9d\x01\x2a',
        err,
      )
      const len = end - i + 4
      return btoa(
        'RIFF' + String.fromCharCode(len & 255, (len >> 8) & 255, len >> 16, 0) + 'WEBP' + s.slice(i, end),
      )
    }
    i = end
  }
  check(false, err)
}
async function serve(req, db) {
  const url = new URL(req.url),
    path = url.pathname
  check(url.origin === origin, 'Invalid origin.', 403)
  const post = req.method === 'POST'
  if (!path.startsWith('/api/')) {
    const key = path === '/' ? '/index.html' : path
    if (!Object.hasOwn(assets, key)) return new Response('Not found', { status: 404 })
    const type = key.endsWith('.js')
      ? 'text/javascript'
      : key.endsWith('.css')
        ? 'text/css'
        : key.endsWith('.png')
          ? 'image/png'
          : 'text/html'
    return new Response(bytes(assets[key]), { headers: { ...common, 'Content-Type': type } })
  }
  check(post || req.method === 'GET', 'Invalid method', 405)
  const sql = (query, ...args) => (args.length ? db.prepare(query).bind(...args) : db.prepare(query))
  const one = (...args) => sql(...args).first()
  const token = await digest(req.headers.get('cookie')?.match(/(?:^|; *)sl=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
  const cookie = (value, age) => ({
    'Set-Cookie': 'sl=' + value + '; Path=/; Max-Age=' + age + '; Secure; HttpOnly; SameSite=Strict',
  })
  const now = Date.now()
  const ip = req.headers.get('cf-connecting-ip') || 'unknown'
  await throttle(one, now, 'api:' + ip, 180)
  if (post) {
    const group = path.split('/')[2]
    const limits = new Map([
      ['register', [5, 15]],
      ['login', [15, 15]],
      ['demo', [16, 15]],
      ['profile', [20, 1]],
      ['swaps', [30, 1]],
    ])
    if (limits.has(group)) await throttle(one, now, group + ':' + ip, ...limits.get(group))
  }
  const b = post ? await readBody(req, path === '/api/profile' ? 153600 : 12288) : {}
  if (Math.random() < 0.02)
    await db.batch([
      sql('DELETE FROM v2_limits WHERE expires<=?', now),
      sql('DELETE FROM v2_demo WHERE expires<=?', now),
    ])
  if (path === '/api/google' && !post) return json({ enabled: false })
  async function login(uid) {
    const raw = random()
    await db.batch([
      sql('DELETE FROM v2_demo WHERE token=?', token),
      sql('DELETE FROM sessions WHERE token=? OR expires<=?', token, now),
      sql('INSERT INTO sessions VALUES(?,?,?)', await digest(raw), uid, now + lifetime),
    ])
    return json({ uid }, 200, cookie(raw, lifetime / 1000))
  }
  if (path === '/api/logout' && post) {
    await db.batch([
      sql('DELETE FROM sessions WHERE token=?', token),
      sql('DELETE FROM v2_demo WHERE token=?', token),
    ])
    return json({}, 200, cookie('', 0))
  }
  if (path === '/api/demos' && !post)
    return json(
      profiles.map(({ name, category, offer }, i) => ({ id: i + 1, name, category, skill: offer[0] })),
    )
  if (path === '/api/demo' && post) {
    check(Number.isSafeInteger(b.id) && profiles[b.id - 1], 'Unknown demo account.', 403)
    const raw = random(),
      next = await digest(raw)
    const existing = await one('SELECT expires FROM v2_demo WHERE token=? AND expires>?', token, now)
    if (existing) {
      const changed = await sql(
        'UPDATE v2_demo SET token=?, uid=?, version=version+1 WHERE token=?',
        next,
        b.id,
        token,
      ).run()
      check(changed.meta.changes, 'Demo changed.', 409)
    } else {
      const state = JSON.stringify({
        students: profiles.map((p, i) => ({ ...p, id: i + 1, demo: 1 })),
        swaps: [],
      })
      await db.batch([
        sql('DELETE FROM sessions WHERE token=?', token),
        sql('INSERT INTO v2_demo(token,uid,state,expires) VALUES(?,?,?,?)', next, b.id, state, now + 3600000),
      ])
    }
    return json({ uid: b.id }, 200, cookie(raw, existing ? Math.ceil((existing.expires - now) / 1000) : 3600))
  }
  if (post && ['/api/login', '/api/register'].includes(path)) {
    const email = clean(b.email, 254).toLowerCase(),
      pw = b.password
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.')
    check(
      typeof pw === 'string' && pw.trim().length >= 8 && pw.length <= 128,
      'Use 8–128 characters for your password.',
    )
    if (path === '/api/register') {
      const salt = random()
      const row = await one(
        'INSERT OR IGNORE INTO users(email,salt,hash) VALUES(?,?,?) RETURNING id',
        email,
        salt,
        await derive(pw, salt),
      )
      check(row, 'This email is already registered.', 409)
      return login(row.id)
    }
    const key = await throttle(one, now, 'email:' + email, 10, 15)
    const row = await one('SELECT id,salt,hash FROM users WHERE email=?', email)
    const candidate = await derive(pw, row?.salt ?? random())
    let diff = 0
    for (let i = 0; i < 64; i++) diff |= candidate.charCodeAt(i) ^ (row?.hash || '').charCodeAt(i)
    check(row?.hash && !diff, 'Email or password is incorrect.', 401)
    await sql('DELETE FROM v2_limits WHERE key=?', key).run()
    return login(row.id)
  }
  const box = await one('SELECT uid,state,version FROM v2_demo WHERE token=? AND expires>?', token, now)
  if (box) return demoRequest({ sql, box, path, post, b, token, now })
  const uid = (
    await one(
      'SELECT uid FROM sessions JOIN users ON users.id=uid WHERE token=? AND expires>? AND demo=0',
      token,
      now,
    )
  )?.uid
  if (!uid && path === '/api/session' && !post) return json(null)
  check(uid, 'Sign in to continue.', 401)
  if (post) check(b.actor === uid, 'Account changed. Refresh before continuing.', 403)
  const visible = `(users.id=? OR (demo=0 AND coalesce(json_extract(profile,'$.hidden'),0)=0
   AND EXISTS(SELECT 1 FROM users AS viewer WHERE viewer.id=? AND viewer.profile IS NOT NULL))
   OR users.id IN (SELECT recipient FROM swaps WHERE sender=? UNION SELECT sender FROM swaps WHERE recipient=?))`
  const access = [uid, uid, uid, uid]
  if (!post && /^\/api\/pictures\/\d+$/.test(path)) {
    const pic = await one(
      'SELECT data FROM pictures JOIN users ON users.id=pictures.uid WHERE uid=? AND revision=? AND ' +
        visible,
      Number(path.split('/').pop()),
      url.searchParams.get('v'),
      ...access,
    )
    check(pic, 'Picture unavailable.', 404)
    return new Response(bytes(pic.data), { headers: { ...common, 'Content-Type': pictureType(pic.data) } })
  }
  if (post && path === '/api/profile') {
    const profile = validateProfile(b, uid)
    const updates = [sql('UPDATE users SET profile=? WHERE id=?', JSON.stringify(profile), uid)]
    if (b.photo === null) updates.push(sql('DELETE FROM pictures WHERE uid=?', uid))
    else if (b.photo !== undefined)
      updates.push(
        sql(
          'INSERT OR REPLACE INTO pictures(uid,data,revision) VALUES(?,?,?)',
          uid,
          picture(b.photo),
          random(),
        ),
      )
    await db.batch(updates)
  } else if (post && path === '/api/swaps') {
    const { recipient, teach, learn } = b
    check(
      Number.isSafeInteger(recipient) &&
        recipient !== uid &&
        typeof teach === 'string' &&
        typeof learn === 'string' &&
        teach !== learn,
      'Choose valid skills and another student.',
    )
    const agreement = JSON.stringify(terms(b))
    const pair = [uid, recipient].sort((a, b) => a - b).join(':')
    const available =
      "SELECT 1 FROM users WHERE demo=0 AND id=? AND ? IN (SELECT value FROM json_each(profile,'$.offer')) AND ? IN (SELECT value FROM json_each(profile,'$.want'))"
    const r = await sql(
      'INSERT OR IGNORE INTO swaps(pair,sender,recipient,agreement,created,updated) SELECT ?,?,?,?,?,? WHERE EXISTS(' +
        available +
        ') AND EXISTS(' +
        available +
        " AND coalesce(json_extract(profile,'$.hidden'),0)=0)",
      pair,
      uid,
      recipient,
      agreement,
      now,
      now,
      uid,
      teach,
      learn,
      recipient,
      learn,
      teach,
    ).run()
    if (!r.meta.changes) {
      check(
        !(await one("SELECT id FROM swaps WHERE pair=? AND status IN ('Pending','Accepted')", pair)),
        'You already have an active exchange.',
        409,
      )
      check(false, 'Skills changed. Review the current profile.')
    }
  } else if (post && /^\/api\/swaps\/\d+$/.test(path)) {
    const id = Number(path.split('/').pop())
    const row = await one('SELECT * FROM swaps WHERE id=? AND (sender=? OR recipient=?)', id, uid, uid)
    check(row, 'Exchange unavailable.', 403)
    if (b.action === 'confirm') {
      const r = await sql(
        "UPDATE swaps SET updated=?,status=CASE WHEN firstConfirmation IS NULL THEN 'Accepted' ELSE 'Completed' END,firstConfirmation=coalesce(firstConfirmation,?) WHERE id=? AND status='Accepted' AND (firstConfirmation IS NULL OR firstConfirmation<>?)",
        now,
        uid,
        id,
        uid,
      ).run()
      check(r.meta.changes, 'This exchange cannot be confirmed again.', 409)
    } else {
      check(row.recipient === uid, 'Only the recipient can respond.', 403)
      check(['accept', 'reject'].includes(b.action))
      const r = await sql(
        "UPDATE swaps SET updated=?,status=? WHERE id=? AND status='Pending'",
        now,
        b.action === 'accept' ? 'Accepted' : 'Rejected',
        id,
      ).run()
      check(r.meta.changes, 'Request already resolved.', 409)
    }
  } else check(!post && ['/api/state', '/api/session'].includes(path), 'Unknown request.', 404)
  const [students, swaps] = await db.batch([
    sql(
      'SELECT id,profile,demo,revision FROM users LEFT JOIN pictures ON users.id=pictures.uid WHERE profile IS NOT NULL AND ' +
        visible +
        ' ORDER BY id',
      ...access,
    ),
    sql('SELECT * FROM swaps WHERE sender=? OR recipient=? ORDER BY updated DESC,id DESC', uid, uid),
  ])
  return json({
    uid,
    students: students.results.map(({ id, demo, revision, profile }) => ({
      ...JSON.parse(profile),
      id,
      demo,
      ...(demo ? { hidden: true } : {}),
      photo: revision ? '/api/pictures/' + id + '?v=' + revision : null,
    })),
    swaps: swaps.results.map(({ agreement, pair, ...s }) => ({ ...s, ...JSON.parse(agreement) })),
  })
}
export default {
  async fetch(req, env) {
    try {
      return await serve(req, env.DB)
    } catch (e) {
      if (!e.status) console.error('Worker request failed', e.name)
      return json({ error: e.public ? e.message : 'Could not process this request.' }, e.status || 500)
    }
  },
}
