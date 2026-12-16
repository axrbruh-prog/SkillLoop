import { test } from 'node:test'
import assert from 'node:assert/strict'
import { profiles } from '../seed.mjs'
import { positions } from '../client/layout.js'
test('map labels stay on the canvas and avoid other labels and avatars', () => {
  for (const compact of [true, false])
    for (const stretch of [1, 1.25, 1.6, 2.1]) {
      for (let n = 1; n <= (compact ? 6 : 18); n++) {
        const nodes = positions(profiles.slice(0, n), stretch, compact)
        const labels = []
        for (const { x, y, label } of nodes) {
          assert.ok(label, 'missing label at ' + [n, stretch, compact])
          const u = x + label.x,
            v = y + label.y
          assert.ok(Math.abs(u) + label.width / 2 < 350 * stretch && Math.abs(v) + 12 < 350)
          for (const other of labels)
            assert.ok(Math.abs(other.u - u) > (other.width + label.width) / 2 || Math.abs(other.v - v) >= 24)
          for (const point of nodes)
            assert.ok(Math.abs(point.x - u) > label.width / 2 + 24 || Math.abs(point.y - v) >= 36)
          labels.push({ u, v, width: label.width })
        }
      }
    }
})
