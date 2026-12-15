import test from 'node:test'
import assert from 'node:assert/strict'
import { circles, match } from '../client/model.js'
import { profiles } from '../seed.mjs'
const [a, b] = profiles
test('Circles use three directed matches and are unique for the signed-in student', () => {
  const peers = profiles.slice(1).map((s, id) => ({ ...s, id, ...match(a, s) }))
  const loops = circles(peers)
  assert.equal(loops.length, 3)
  assert.ok(loops.some(l => l.first.name === 'Ibrahim Noor' && l.second.name === 'Faiz Malik' && l.bridge === 'Marketing'))
  assert.equal(new Set(loops.map((l) => l.first.id + '-' + l.second.id)).size, loops.length)
  for (const { first, second, bridge } of loops) {
    assert.notEqual(first.id, second.id)
    assert.ok(first.want.some((k) => a.offer.includes(k)))
    assert.ok(first.offer.includes(bridge) && second.want.includes(bridge))
    assert.ok(second.offer.some((k) => a.want.includes(k)))
  }
})
test('Official Graphic Designing and Python example', () => {
  assert.deepEqual(match(a, b), {
    teach: ['Graphic Design'],
    learn: ['Python Programming'],
    reciprocal: true,
    score: 100,
  })
  assert.equal(match(b, a).score, 100)
})
test('Canonicalization, deduplication and uneven coverage', () => {
  const result = match(
    {
      offer: [' Graphic Designing ', 'graphic design'],
      want: [' PYTHON ', 'python programming', 'Writing'],
    },
    b,
  )
  assert.equal(result.score, 75)
  assert.ok(result.reciprocal)
})
test('One-way and non-matches, including empty collections', () => {
  const one = match(a, { offer: ['Python'], want: [] })
  assert.equal(one.score, 50)
  assert.equal(one.reciprocal, false)
  assert.equal(match(a, profiles[5]).score, 0)
  assert.equal(match({ offer: [], want: [] }, { offer: [], want: [] }).score, 0)
})
