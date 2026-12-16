import { createHash, randomBytes } from 'node:crypto'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { cookie, prefix, readCookie, origin } from './security.mjs'

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
const client = process.env.GOOGLE_CLIENT_ID
const secret = process.env.GOOGLE_CLIENT_SECRET
if (
  (client || secret) &&
  (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(client) || !secret || /\s/.test(secret))
) {
  throw Error('Configure both Google client credentials or leave both empty.')
}
export const callback = origin + '/api/google/callback'
const random = () => randomBytes(32).toString('hex')
const pending = new Map()
const ttl = 600000
export function begin(clientId, now = Date.now()) {
  for (const [key, row] of pending) if (row.expires <= now) pending.delete(key)
  if (pending.size >= 1000) throw Error('Sign-in capacity reached')
  const browser = random(),
    state = random(),
    nonce = random(),
    verifier = random()
  pending.set(browser, { state, nonce, verifier, expires: now + ttl })
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback,
    response_type: 'code',
    scope: 'openid email',
    state,
    nonce,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  })
  return { browser, url: 'https://accounts.google.com/o/oauth2/v2/auth?' + params }
}
export function consume(browser, state, now = Date.now()) {
  const entry = pending.get(browser)
  pending.delete(browser)
  if (entry && entry.expires > now && entry.state === state) return entry
}
export async function identity(token, nonce, audience, key = keys) {
  const { payload: p } = await jwtVerify(token, key, {
    algorithms: ['RS256'],
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience,
    requiredClaims: ['exp', 'iat', 'sub', 'nonce', 'email', 'email_verified'],
    maxTokenAge: '10m',
  })
  if (
    p.aud !== audience ||
    (p.azp !== undefined && p.azp !== audience) ||
    p.nonce !== nonce ||
    typeof p.sub !== 'string' ||
    !p.sub.trim() ||
    p.sub.length > 255 ||
    p.email_verified !== true ||
    typeof p.email !== 'string' ||
    p.email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)
  )
    throw Error('Invalid Google identity')
  return { subject: p.sub, email: p.email.toLowerCase() }
}
export function account({ db, query }, { subject, email }) {
  const known = query('SELECT uid FROM google_accounts WHERE subject=?').get(subject)
  if (known) return known.uid
  // Never link based on email, even when Google verifies the address.
  db.exec('BEGIN IMMEDIATE')
  try {
    const user = query('INSERT OR IGNORE INTO users(email) VALUES(?)').run(email)
    if (user.changes)
      query('INSERT INTO google_accounts(subject,uid) VALUES(?,?)').run(subject, user.lastInsertRowid)
    db.exec('COMMIT')
    return user.changes ? user.lastInsertRowid : null
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
export function google(app, store, session) {
  app.get('/api/google', (req, res) => res.json({ enabled: !!client }))
  app.post('/api/google/start', (req, res) => {
    if (!client)
      return res.status(503).json({ error: 'Google sign-in is unavailable. Use your email instead.' })
    const { browser, url } = begin(client)
    res.cookie(prefix + 'oauth', browser, { ...cookie, maxAge: ttl }).json({ url })
  })
  app.get('/api/google/callback', async (req, res) => {
    const fail = (code) => res.redirect(303, '/?auth=' + code)
    const flow = consume(readCookie(req, 'oauth'), req.query.state)
    res.clearCookie(prefix + 'oauth', cookie)
    if (!client || !flow) return fail('expired')
    if (req.query.error) return fail('cancelled')
    const code = req.query.code
    if (typeof code !== 'string' || !code || code.length > 4096) return fail('invalid')
    try {
      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        body: new URLSearchParams({
          client_id: client,
          client_secret: secret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: callback,
          code_verifier: flow.verifier,
        }),
      })
      if (!response.ok) return fail('invalid')
      const { id_token } = await response.json()
      const uid = account(store, await identity(id_token, flow.nonce, client))
      if (!uid) return fail('exists')
      session(req, res, uid)
      return res.redirect(303, '/#discover')
    } catch {
      console.warn('Google sign-in failed')
      return fail('invalid')
    }
  })
}
