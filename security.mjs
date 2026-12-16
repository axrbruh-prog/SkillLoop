import { rateLimit } from 'express-rate-limit'
import { isIP } from 'node:net'
import sharp from 'sharp'

export const port = Number(process.env.PORT || 5173)
export const host = process.env.HOST || '127.0.0.1'
export const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:' + port
const site = new URL(origin)
export const secure = site.protocol === 'https:'
const proxy = process.env.TRUSTED_PROXY
const built = process.argv.includes('--production')

if (
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535 ||
  !isIP(host) ||
  origin !== site.origin ||
  (proxy && !isIP(proxy)) ||
  (secure
    ? !built || !proxy || process.argv.includes('--test-db')
    : process.env.NODE_ENV === 'production' ||
      host !== '127.0.0.1' ||
      origin !== 'http://127.0.0.1:' + port ||
      proxy)
)
  throw Error(
    'Invalid server configuration. Public mode requires a built app, HTTPS origin and trusted proxy IP.',
  )

export const cookie = { path: '/', httpOnly: true, secure, sameSite: 'lax' }
export const prefix = secure ? '__Host-' : ''
export function readCookie(req, name) {
  const value = req.headers.cookie
    ?.split(/;\s*/)
    .find((x) => x.startsWith(prefix + name + '='))
    ?.split('=')[1]
  return /^[a-f0-9]{64}$/.test(value) ? value : ''
}

function limit(max, minutes = 1, extra = {}) {
  return rateLimit({
    limit: max,
    windowMs: minutes * 60000,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait and try again.' },
    ...extra,
  })
}
export function protect(app) {
  app.disable('x-powered-by')
  app.enable('case sensitive routing')
  app.enable('strict routing')
  if (proxy) app.set('trust proxy', proxy)
  app.use((req, res, next) => {
    res.set({
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cross-Origin-Opener-Policy': 'same-origin',
    })
    if (built)
      res.set(
        'Content-Security-Policy',
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      )
    if (secure) res.set('Strict-Transport-Security', 'max-age=31536000')
    if (req.headers.host !== site.host || (secure && !req.secure)) return res.status(403).end()
    next()
  })
  app.use(
    '/api',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      if (
        req.method !== 'GET' &&
        (req.method !== 'POST' || req.headers.origin !== origin || !req.is('application/json'))
      ) {
        return res.status(403).json({ error: 'Invalid origin or content type.' })
      }
      next()
    },
    limit(180),
  )
  app.use('/api/register', limit(5, 15))
  app.use('/api/login', limit(15, 15))
  app.use('/api/demo', limit(16, 15))
  app.use('/api/google', limit(30, 15))
  app.use('/api/profile', limit(20))
  app.use('/api/swaps', limit(30))
}

export const attemptsByEmail = limit(10, 15, {
  keyGenerator: (req) =>
    typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : 'invalid',
  skipSuccessfulRequests: true,
})

// Decode the pixels and discard metadata, extra frames and trailing payloads.
export async function decodePicture(value) {
  if (value == null) return value
  const match =
    typeof value === 'string' && /^data:image\/(webp|jpeg);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value)
  const invalid = () => {
    throw Object.assign(Error('Choose a valid square profile photo and try again.'), {
      status: 400,
      public: true,
    })
  }
  if (!match || match[2].length > 131072) invalid()
  const data = Buffer.from(match[2], 'base64')
  if (data.toString('base64') !== match[2]) invalid()
  if (
    match[1] === 'webp'
      ? data.toString('latin1', 0, 4) !== 'RIFF' || data.toString('latin1', 8, 12) !== 'WEBP'
      : data[0] !== 255 || data[1] !== 216
  )
    invalid()
  try {
    const image = sharp(data, { limitInputPixels: 65536, failOn: 'warning' })
    const { format, width, height, pages } = await image.metadata()
    if (format !== match[1] || width !== 256 || height !== 256 || (pages || 1) !== 1) invalid()
    return await image.webp({ quality: 85 }).toBuffer()
  } catch {
    invalid()
  }
}
