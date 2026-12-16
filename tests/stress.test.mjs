import test from 'node:test'
import assert from 'node:assert/strict'
import { profiles } from '../seed.mjs'
import { skills, groups, catalog, levels, match } from '../client/model.js'
import { filterPeers, searchPeers, suggestions } from '../client/search.js'

const names = (rows) => rows.map((p) => p.name).sort()
test('conversational, multilingual punctuation, unknown tools and conflicting intent', () => {
  for (const q of [
    'Who can teach me Python?',
    'Looking for someone to teach PYHTON',
    'Python teachers',
    'I need help with Ｐｙｔｈｏｎ',
    'python tutor',
  ]) {
    assert.deepEqual(
      names(searchPeers(profiles, q)),
      names(profiles.filter((p) => p.offer.includes('Python Programming'))),
      q,
    )
  }
  for (const q of [
    'C++',
    'C#',
    'C＋＋ tutor',
    'Teach C# and Python',
    'Python but not design',
    '👋',
    'Python '.repeat(10000),
  ]) {
    assert.deepEqual(searchPeers(profiles, q), [])
    assert.deepEqual(suggestions(profiles, q), [])
  }
  const cases = [
    ['I can teach Python and I want to learn Graphic Design', ['Zara Malik']],
    ['B.S.C.S.', ['Ali Raza', 'Rida Hasan']],
    ['Ali Raza in Computer Science', ['Ali Raza']],
    ['JS and Python', ['Sami Khan']],
    ['graphic design and python', ['Ali Raza', 'Zara Malik']],
  ]
  for (const [q, expected] of cases) assert.deepEqual(names(searchPeers(profiles, q)), expected, q)
  assert.deepEqual(searchPeers(profiles, 'I can teach Python', 'teach'), [])
})
test('every catalog pair must be present on the requested sides', () => {
  for (const offer of skills)
    for (const want of skills) {
      const q = 'Students teaching ' + offer + ' who want ' + want
      const expected = profiles.filter((p) => p.offer.includes(offer) && p.want.includes(want))
      assert.deepEqual(names(searchPeers(profiles, q)), names(expected), q)
    }
})
test('combined filters, misspellings and completions on the seeded directory', () => {
  const [me, ...others] = profiles
  const peers = others.map((p) => ({ ...p, ...match(me, p) }))
  let populated = 0
  for (const category of ['', ...groups])
    for (const level of ['', ...levels])
      for (const direction of ['', 'both', 'out', 'in', 'none'])
        for (const minimum of [0, 50, 100])
          for (const only of [true, false]) {
            const params = { category, level, direction, minimum, only }
            const eligible = filterPeers(peers, params)
            const expected = peers.filter((p) => {
              const out = me.offer.some((s) => p.want.includes(s)),
                into = me.want.some((s) => p.offer.includes(s))
              return (
                (!category || catalog[category].some((s) => p.offer.includes(s))) &&
                (!level || level === p.level) &&
                (!only || (out && into)) &&
                p.score >= minimum &&
                (!direction || { both: out && into, out, in: into, none: !out && !into }[direction])
              )
            })
            assert.deepEqual(names(eligible), names(expected), JSON.stringify(params))
            if (expected.length) populated++
            for (const [scope, side] of [
              ['teach', 'offer'],
              ['learn', 'want'],
            ]) {
              for (const skill of skills) {
                const q = skill.replace(/([a-z])([a-z])([a-z])([a-z])/i, '$1$3$2$4')
                const target = expected.filter((p) => p[side].includes(skill))
                assert.deepEqual(
                  names(searchPeers(eligible, q, scope)),
                  names(target),
                  JSON.stringify({ params, scope, q }),
                )
                for (const { text } of suggestions(eligible, q, scope))
                  assert.ok(searchPeers(eligible, text, scope).length)
              }
            }
          }
  assert.ok(populated > 50)
})
