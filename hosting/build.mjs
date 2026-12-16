// Package only the allowlisted public assets and Worker sources. Never walk the app's data directory.
import { mkdirSync, readFileSync, readdirSync, writeFileSync, lstatSync, copyFileSync } from 'node:fs'
const output = '.local/sites-v2'
mkdirSync(output + '/dist/server', { recursive: true })
mkdirSync(output + '/drizzle', { recursive: true })
for (const file of readdirSync('hosting/drizzle')) {
  if (/^\d{4}_\w+\.sql$/.test(file)) copyFileSync('hosting/drizzle/' + file, output + '/drizzle/' + file)
}
const assets = {}
for (const file of [
  'index.html',
  'theme.js',
  'links.png',
  ...readdirSync('dist/assets')
    .filter((f) => /^index-[\w-]+\.(css|js)$/.test(f))
    .map((f) => 'assets/' + f),
]) {
  if (!lstatSync('dist/' + file).isFile()) throw Error('Invalid asset')
  assets['/' + file] = readFileSync('dist/' + file, 'base64')
}
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const code = [
  'const assets=' + JSON.stringify(assets),
  read('client/model.js'),
  read('seed.mjs').replace(/^import.*\n/, ''),
  read('validation.mjs').replace(/^import.*\n/, ''),
  read('hosting/guards.js'),
  read('hosting/demo.js'),
  read('hosting/worker.js'),
]
  .join('\n')
  .replace(/^export (?!default)/gm, '')
writeFileSync(output + '/dist/server/index.js', code)
console.log('Built Sites Worker with', Object.keys(assets).length, 'assets and D1 migrations')
