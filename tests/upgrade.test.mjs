import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync, backup } from 'node:sqlite'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { profiles } from '../seed.mjs'

test('upgrading a restored V1 backup preserves IDs, profiles, credentials, photos and history', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'skillloop-upgrade-'))
  const file = join(dir, 'skillloop.sqlite')
  const original = new DatabaseSync(':memory:')
  original.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,salt TEXT,hash BLOB,profile TEXT,demo INTEGER DEFAULT 0);
    CREATE TABLE sessions(token TEXT PRIMARY KEY,uid INTEGER REFERENCES users,expires INTEGER);
    CREATE TABLE pictures(uid INTEGER PRIMARY KEY REFERENCES users,revision TEXT NOT NULL,data BLOB NOT NULL);
    CREATE TABLE swaps(id INTEGER PRIMARY KEY,sender INTEGER REFERENCES users,recipient INTEGER REFERENCES users,
      agreement TEXT,status TEXT DEFAULT 'Pending',firstConfirmation INTEGER,created INTEGER,updated INTEGER);
    PRAGMA user_version = 1;
  `)
  for (const [i, p] of profiles.slice(0, 2).entries()) {
    original
      .prepare('INSERT INTO users VALUES(?,?,?,?,?,0)')
      .run(i + 41, i + '@example.test', 'fixture', Buffer.alloc(64, i), JSON.stringify(p))
  }
  original.prepare('INSERT INTO pictures VALUES(?,?,?)').run(41, 'v1', Buffer.from('sample photo bytes'))
  original
    .prepare('INSERT INTO swaps VALUES(1,41,42,?,?,?,?,?)')
    .run(JSON.stringify({ teach: 'Graphic Design', learn: 'Python Programming' }), 'Completed', 41, 1, 2)
  const tables = ['users', 'pictures', 'swaps']
  const snapshot = (db) => tables.map((table) => db.prepare('SELECT * FROM ' + table).all())
  const expected = snapshot(original)
  try {
    await backup(original, file)
    const upgrade = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', "import {permanent} from './storage.mjs'; permanent.db.close()"],
      {
        env: { ...process.env, DATA_DIR: dir },
        encoding: 'utf8',
      },
    )
    assert.equal(upgrade.status, 0, upgrade.stderr)
    const restored = new DatabaseSync(file, { readOnly: true })
    try {
      assert.deepEqual(snapshot(restored), expected)
      assert.equal(restored.prepare('SELECT COUNT(*) AS total FROM google_accounts').get().total, 0)
      assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
    } finally {
      restored.close()
    }
  } finally {
    original.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
