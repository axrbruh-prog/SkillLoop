const origin = 'https://skillloop-airice-26.courteousseed128.chatgpt.site'
const common = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
}
async function readBody(req, limit) {
  check(
    req.headers.get('Origin') === origin &&
      req.headers.get('Content-Type')?.split(';')[0] === 'application/json',
    'Invalid origin or content type.',
    403,
  )
  check(Number(req.headers.get('content-length')) <= limit, 'Request too large.', 413)
  const reader = req.body?.getReader()
  check(reader)
  const buffer = new Uint8Array(limit)
  let length = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    if (length + value.byteLength > limit) {
      await reader.cancel()
      check(false, 'Request too large.', 413)
    }
    buffer.set(value, length)
    length += value.byteLength
  }
  let data
  try {
    data = JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(buffer.subarray(0, length)))
  } catch {
    check(false)
  }
  check(data && typeof data === 'object' && !Array.isArray(data))
  return data
}
// Atomic fixed-window counters shared across isolates. No raw IPs, emails or request bodies.
async function throttle(one, now, key, max, minutes = 1) {
  const id = await digest(key)
  const row = await one(
    'INSERT INTO v2_limits(key,hits,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING hits',
    id,
    now + minutes * 60000,
    now,
    now,
  )
  check(row.hits <= max, 'Too many requests. Please wait and try again.', 429)
  return id
}
function terms(b) {
  const { teach, learn, duration } = b
  check(typeof teach === 'string' && typeof learn === 'string' && teach !== learn, 'Choose valid skills.')
  check([30, 45, 60, 90, 120].includes(duration), 'Choose a valid duration.')
  return {
    teach,
    learn,
    duration,
    objective: clean(b.objective, 200),
    when: clean(b.when, 80),
    message: clean(b.message, 300),
  }
}
// Canvas on some devices emits baseline JPEG. Keep only the image marker segments.
function jpeg(s) {
  const err = 'Choose a valid 256 pixel JPEG.'
  check(s.startsWith('\xff\xd8') && s.endsWith('\xff\xd9'), err)
  let out = s.slice(0, 2),
    frame = false
  const u16 = (i) => s.charCodeAt(i) * 256 + s.charCodeAt(i + 1)
  for (let i = 2; i < s.length - 2;) {
    const tag = s.charCodeAt(i + 1),
      end = i + 2 + u16(i + 2)
    check(s.charCodeAt(i) === 255 && end > i + 3 && end <= s.length - 2, err)
    if (tag === 0xc0) {
      check(!frame && end - i >= 11 && u16(i + 5) === 256 && u16(i + 7) === 256, err)
      frame = true
    }
    if (tag === 0xda) {
      check(frame && end < s.length - 2 && !/\xff[^\x00\xd0-\xd7]/.test(s.slice(end, -2)), err)
      return btoa(out + s.slice(i))
    }
    if ([0xc0, 0xc4, 0xdb, 0xdd].includes(tag)) out += s.slice(i, end)
    else check((tag >= 0xe0 && tag <= 0xef) || tag === 0xfe, err)
    i = end
  }
  check(false, err)
}
function pictureType(data) {
  return data.startsWith('/9j/') ? 'image/jpeg' : 'image/webp'
}
