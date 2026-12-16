import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPair, SignJWT } from 'jose'
import { createHash } from 'node:crypto'
import { begin, consume, identity, account, callback } from '../google.mjs'
import { DatabaseSync } from 'node:sqlite'

const { publicKey, privateKey } = await generateKeyPair('RS256')
const claims = {
  iss: 'https://accounts.google.com',
  sub: '001',
  aud: 'test-client',
  nonce: 'challenge',
  email: 'User@example.test',
  email_verified: true,
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 60,
}
const sign = async (data, key = privateKey) =>
  new SignJWT({ ...claims, ...data }).setProtectedHeader({ alg: 'RS256' }).sign(key)
const verify = async (token) => identity(await token, 'challenge', 'test-client', publicKey)
test('authorization binds state, cookie, nonce and PKCE to one use', () => {
  const { browser, url } = begin('test-client')
  const params = new URL(url).searchParams
  assert.equal(params.get('redirect_uri'), callback)
  assert.equal(params.get('code_challenge_method'), 'S256')
  assert.equal(consume('other', params.get('state')), undefined)
  const flow = consume(browser, params.get('state'))
  assert.equal(flow.nonce, params.get('nonce'))
  assert.equal(createHash('sha256').update(flow.verifier).digest('base64url'), params.get('code_challenge'))
  assert.equal(consume(browser, params.get('state')), undefined)
  assert.equal(consume(begin('test-client').browser, 'other'), undefined)
  const old = begin('test-client', 0)
  assert.equal(consume(old.browser, new URL(old.url).searchParams.get('state')), undefined)
})
test('accept verified identity and reject another signature', async () => {
  assert.deepEqual(await verify(sign({})), { subject: '001', email: 'user@example.test' })
  await assert.rejects(verify(sign({}, (await generateKeyPair('RS256')).privateKey)))
})
for (const [key, bad] of Object.entries({
  iss: 'other',
  aud: 'other',
  azp: 'other',
  nonce: 'other',
  exp: 0,
  sub: '',
  email_verified: false,
})) {
  test('reject incorrect ' + key, async () => assert.rejects(verify(sign({ [key]: bad }))))
}
test('provider subject stays stable and email collision never links', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(
    'CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT UNIQUE);CREATE TABLE google_accounts(subject TEXT PRIMARY KEY,uid INTEGER UNIQUE)',
  )
  const store = { db, query: (sql) => db.prepare(sql) }
  const id = account(store, { email: 'google@test.org', subject: 'a' })
  assert.equal(account(store, { email: 'changed@test.org', subject: 'a' }), id)
  db.prepare('INSERT INTO users(email) VALUES(?)').run('password@test.org')
  for (const email of ['google@test.org', 'password@test.org'])
    assert.equal(account(store, { email, subject: 'other' }), null)
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n, 2)
  db.close()
})
