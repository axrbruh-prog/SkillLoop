import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, existsSync, realpathSync, lstatSync } from 'node:fs'
import { resolve, relative, sep, isAbsolute } from 'node:path'
import { profiles, originalCount } from './seed.mjs'

export function openStore(location) {
  const db = new DatabaseSync(location)
  const query = (sql) => db.prepare(sql)
  db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,salt TEXT,hash BLOB,profile TEXT,demo INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS google_accounts(subject TEXT PRIMARY KEY,uid INTEGER UNIQUE NOT NULL REFERENCES users);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER REFERENCES users,expires INTEGER);
CREATE TABLE IF NOT EXISTS pictures(uid INTEGER PRIMARY KEY REFERENCES users, revision TEXT NOT NULL, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS swaps(id INTEGER PRIMARY KEY,sender INTEGER REFERENCES users,recipient INTEGER REFERENCES users,
 agreement TEXT,status TEXT DEFAULT 'Pending',firstConfirmation INTEGER,created INTEGER,updated INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS active_pair ON swaps(min(sender,recipient),max(sender,recipient)) WHERE status IN ('Pending','Accepted');`)
  if (query('PRAGMA user_version').get().user_version === 0) {
    db.exec('BEGIN IMMEDIATE')
    const names = new Set(
      query("SELECT lower(json_extract(profile,'$.name')) AS name FROM users")
        .all()
        .map((row) => row.name),
    )
    for (const profile of profiles.slice(names.size ? originalCount : 0))
      if (!names.has(profile.name.toLowerCase()))
        query('INSERT INTO users(profile,demo) VALUES(?,1)').run(JSON.stringify(profile))
    db.exec('PRAGMA user_version = 1')
    db.exec('COMMIT')
  }

  return { db, query }
}

const folder = resolve(process.env.DATA_DIR || '.local')
function checkFolder(path) {
  for (const dir of ['dist', 'client', 'node_modules']) {
    const root = existsSync(dir) ? realpathSync(dir) : resolve(dir)
    const diff = relative(root, path)
    if (!isAbsolute(diff) && diff !== '..' && !diff.startsWith('..' + sep))
      throw Error('Data must be stored outside served directories.')
  }
}
checkFolder(folder)
mkdirSync(folder, { recursive: true, mode: 0o700 })
checkFolder(realpathSync(folder))
const database = resolve(folder, 'skillloop.sqlite')
if (lstatSync(database, { throwIfNoEntry: false })?.isSymbolicLink())
  throw Error('Refusing a symbolic link for the database.')
export const permanent = openStore(process.argv.includes('--test-db') ? ':memory:' : database)
