import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import http from 'node:http'
const origin = 'https://skillloop-airice-26.courteousseed128.chatgpt.site'
const env = {
  ...process.env,
  NODE_ENV: 'production',
  APP_ORIGIN: origin,
  TRUSTED_PROXY: '127.0.0.1',
  HOST: '127.0.0.1',
  PORT: '5401',
  GOOGLE_CLIENT_ID: 'offline.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-only',
}
test('fail closed on HTTP, invalid origin or incomplete provider credentials', () => {
  for (const overrides of [
    { APP_ORIGIN: '' },
    { TRUSTED_PROXY: '' },
    { GOOGLE_CLIENT_SECRET: '' },
    { APP_ORIGIN: origin + '/path' },
  ]) {
    const result = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', "import './google.mjs'", '--', '--production'],
      { env: { ...env, ...overrides }, encoding: 'utf8' },
    )
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /Invalid server configuration|Configure both/)
  }
})
function request(path, data, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 5401,
        path: '/api/' + path,
        method: data ? 'POST' : 'GET',
        headers: {
          host: new URL(origin).host,
          origin,
          'content-type': 'application/json',
          'x-forwarded-proto': 'https',
          ...headers,
        },
      },
      (res) => {
        let body = ''
        res.on('data', (chunk) => (body += chunk))
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }))
      },
    )
    req.on('error', reject)
    req.end(data ? JSON.stringify(data) : undefined)
  })
}
test('proxy boundary, production cookie and callback cancellation and replay stay local', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'skillloop-https-'))
  const server = spawn(process.execPath, ['server.mjs', '--production'], {
    env: { ...env, DATA_DIR: dir },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  try {
    await once(server.stdout, 'data')
    assert.equal((await request('session', null, { 'x-forwarded-proto': 'http' })).status, 403)
    assert.equal((await request('session', null, { host: 'other.test' })).status, 403)
    const demo = await request('demo', { id: 1 })
    assert.equal(demo.status, 200)
    assert.match(demo.headers['set-cookie'].at(-1), /^__Host-sl=.*Path=\/.*HttpOnly.*Secure.*SameSite=Strict/)
    assert.ok(demo.headers['strict-transport-security'])
    const auth = await request('google/start', {})
    const target = new URL(JSON.parse(auth.body).url)
    assert.equal(target.origin, 'https://accounts.google.com')
    assert.equal(target.searchParams.get('redirect_uri'), origin + '/api/google/callback')
    assert.ok(!auth.body.includes(env.GOOGLE_CLIENT_SECRET))
    const cookie = auth.headers['set-cookie'][0].split(';')[0]
    const cancel = 'google/callback?error=access_denied&state=' + target.searchParams.get('state')
    assert.equal((await request(cancel, null, { cookie })).headers.location, '/?auth=cancelled')
    assert.equal((await request(cancel, null, { cookie })).headers.location, '/?auth=expired')
  } finally {
    server.kill()
    await once(server, 'exit')
    rmSync(dir, { recursive: true, force: true })
  }
})
