import { test } from 'node:test'
import assert from 'node:assert/strict'
import { searchPeers, suggestions } from '../client/search.js'
import { profiles } from '../seed.mjs'
const names = (q, scope = 'all', peers = profiles) => searchPeers(peers, q, scope).map((p) => p.name)
for (const [skill, aliases] of [
  ['Python Programming', ['Python', 'Pyhton', 'python programming', 'pYt pro']],
  ['Graphic Design', ['Graphic Designing', 'Graphic Design']],
  ['JavaScript', ['JS', 'JavaScript']],
  ['UI/UX', ['UIUX', 'UI/UX']],
]) {
  for (const [mode, field] of [
    ['teach', 'offer'],
    ['learn', 'want'],
  ]) {
    test(mode + ' ' + skill + ' matches exactly the seeded ' + field + ' entries', () => {
      const expected = profiles.filter((p) => p[field].includes(skill)).map((p) => p.name)
      for (const q of aliases) assert.deepEqual(names(q, mode), expected, q)
    })
  }
}
test('two directed clauses require both skills on correct sides', () => {
  assert.deepEqual(names('Someone who can teach Python'), names('python', 'teach'))
  assert.deepEqual(names('Students teaching Pyhton who want Graphic Design.'), ['Ali Raza'])
  assert.deepEqual(names('Students teaching Graphic Design who want Python'), ['Zara Malik'])
  assert.deepEqual(names('Someone who can teach Python', 'learn'), [])
  assert.deepEqual(names('Students teaching Python who want geology'), [])
})
test('department abbreviations work in both directions and names allow reordering', () => {
  for (const query of ['CS', 'BSCS', 'Computer Science']) {
    assert.deepEqual(names(query), ['Ali Raza', 'Rida Hasan'])
    assert.deepEqual(names(query, 'all', [{ ...profiles[1], dept: 'BSCS' }]), ['Ali Raza'])
  }
  assert.deepEqual(names('Raza Ali'), ['Ali Raza'])
  assert.deepEqual(names('Ali Raza'), ['Ali Raza'])
})
test('symbols, unknown terms and overlong input never become a wildcard', () => {
  for (const q of ['???', '🎫', 'unknown python', 'xyz', '<script>', 'a'.repeat(161)])
    assert.deepEqual(names(q), [])
})
test('suggestions track eligible students and scopes', () => {
  assert.deepEqual(suggestions([profiles[1]], 'pyhtOn', 'learn'), [])
  assert.equal(suggestions(profiles, 'pyhtOn', 'teach')[0].text, 'Teaches Python Programming')
  for (const { text } of suggestions(profiles, 'uiux')) assert.ok(names(text).length)
})

test('completing a second clause preserves the first and avoids unrelated aliases', () => {
  assert.deepEqual(
    suggestions(profiles, 'graphic des').map((s) => s.value),
    ['Graphic Design', 'Graphic Design'],
  )
  const choices = suggestions(profiles, 'Students teaching Python who want Gra')
  assert.equal(choices.length, 1)
  assert.deepEqual(names(choices[0].text), ['Ali Raza'])
  assert.deepEqual(names('Teach me Python'), names('Python', 'teach'))
  assert.deepEqual(names('I want to learn Python'), names('Python', 'teach'))
})
