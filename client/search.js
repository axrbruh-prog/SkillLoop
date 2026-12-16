import { catalog } from './model.js'

// Search-only aliases; compatibility and actual skill IDs are unchanged.
const skillAliases = {
  'Graphic Design': ['graphic designing', 'graphics design', 'graphic designer', 'graphics'],
  'UI/UX': ['uiux', 'ux ui', 'user interface', 'user experience', 'ui design', 'ux design'],
  Illustration: ['illustrator', 'digital illustration'],
  Branding: ['brand design', 'brand identity'],
  'Python Programming': ['python', 'python coding'],
  'Web Development': [
    'web dev',
    'web design',
    'website development',
    'web developer',
    'frontend',
    'front end',
  ],
  'Mobile Development': ['mobile dev', 'app development', 'mobile app', 'android development'],
  JavaScript: ['js', 'java script'],
  'Video Editing': ['video editor', 'video edit'],
  Photography: ['photographer', 'photo'],
  Filmmaking: ['film making', 'film production'],
  Marketing: ['digital marketing'],
  Entrepreneurship: ['startup', 'business startup'],
  'Content Strategy': ['content planning'],
  Writing: ['creative writing', 'content writing'],
  'Public Speaking': ['public speaker', 'presentation skills', 'speech'],
  Urdu: [],
  English: [],
  Calculus: ['differential calculus', 'integral calculus'],
  Electronics: ['electronic circuits'],
  Physics: [],
  Statistics: ['stats', 'statistical analysis'],
}
const departmentAliases = {
  'computer science': ['cs', 'bscs', 'bs cs'],
  'software engineering': ['se', 'bsse', 'bs se'],
  'electrical engineering': ['ee', 'bsee'],
  'data science': ['ds', 'bsds'],
  mathematics: ['math', 'maths'],
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false
  if (a.length === b.length) {
    const diff = []
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i)
    return (
      diff.length <= 1 ||
      (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]])
    )
  }
  const [short, long] = a.length < b.length ? [a, b] : [b, a]
  let i = 0
  while (i < short.length && short[i] === long[i]) i++
  return short.slice(i) === long.slice(i + 1)
}

const departments = new Map(
  Object.entries(departmentAliases).flatMap(([name, aliases]) =>
    [name, ...aliases].map((key) => [key, [name, ...aliases]]),
  ),
)
const skills = new Map(
  Object.entries(skillAliases).flatMap(([name, aliases]) =>
    [normalize(name), ...aliases].map((key) => [key, name]),
  ),
)
const abbreviations = new Set(['js', 'ui', 'ux', ...Object.values(departmentAliases).flat()])

function quality(term, word) {
  if (term === word) return 4
  if (abbreviations.has(term)) return 0
  if (word.startsWith(term)) return 3
  if (term.length >= 4 && word.length >= 4 && near(term, word)) return 1
  return 0
}

// Only parse explicit directions. Unrecognised words remain mandatory.
function clauses(query, scope) {
  if (query.length > 160 || !['all', 'teach', 'learn'].includes(scope)) return null
  const raw = query.normalize('NFKC')
  if (/[<>]|\+\+|\b[\w]+#/.test(raw)) return null
  const phrase = normalize(raw.replace(/\b(?:[a-z]\.)+[a-z]\.?\b/gi, (s) => s.replaceAll('.', '')))
    .replace(/^(?:i m |i am )?looking for /, '')
    .replace(/^i need help (?:with|in) /, 'teach ')
    .replace(/\bi (?:can |could |will |want to )?(?:teach|offer) /g, 'wants ')
    .replace(/\bi (?:want to |would like to )?learn /g, 'teach ')
    .replace(/\bteach me /g, 'teach ')
    .replace(/^(.+) (?:teachers?|tutors?|mentors?)$/, 'teach $1')
    .replace(/ (?:in|from) (.+)$/, (all, dept) => (departments.has(dept) ? ' ' + dept : all))
    .replace(/ and (?!who |want|teach|offer|learn)/g, ' ')
  if (!phrase) return query.trim() ? null : []
  const parts = phrase.split(
    /(?:^| )(?:(?:find |show me )?(?:someone|students?|people|peers?) )?(?:(?:and |who |that |can |to )*)(teach(?:es|ing)?|offers?|offering|wants?(?: to learn)?|learn(?:s|ing)?)(?: |$)/,
  )
  const result = []
  if (parts[0]) result.push([scope, parts[0]])
  for (let i = 1; i < parts.length; i += 2) {
    const direction = /^(teach|offer)/.test(parts[i]) ? 'teach' : 'learn'
    if (!parts[i + 1] || (scope !== 'all' && direction !== scope)) return null
    result.push([direction, parts[i + 1]])
  }
  return result
}

function fields(peer, scope) {
  const result = []
  function add(value, side, weight, aliases = []) {
    const phrases = [normalize(value), ...aliases]
    result.push({ value, side, weight, phrases, words: phrases.join(' ').split(' ') })
  }
  if (scope === 'all') {
    add(peer.name, 'name', 9)
    add(peer.dept, 'dept', 5, departments.get(normalize(peer.dept)))
    add(peer.category, 'category', 4)
  }
  if (scope !== 'learn') for (const skill of peer.offer) add(skill, 'offer', 8, skillAliases[skill])
  if (scope !== 'teach') for (const skill of peer.want) add(skill, 'want', 2, skillAliases[skill])
  return result
}

function evaluate(peer, parts) {
  if (!parts) return null
  const hits = []
  let score = 0
  for (const [scope, phrase] of parts) {
    const exactSkill = skills.get(phrase)
    const exactDept = departments.get(phrase)
    const options = fields(peer, scope).filter((f) => {
      if (exactDept) return f.side === 'dept' && f.phrases.includes(phrase)
      if (exactSkill) return f.value === exactSkill || (f.side === 'name' && f.phrases.includes(phrase))
      return true
    })
    const terms = [...new Set(phrase.split(' '))]
    // Prefer a coherent field for a phrase, e.g. 'graphic des' on a web developer's wishlist.
    const whole = options.filter((f) => terms.every((t) => f.words.some((w) => quality(t, w) >= 3)))
    for (const term of terms) {
      let best = 0,
        hit
      for (const field of whole.length ? whole : options) {
        const q = Math.max(...field.words.map((word) => quality(term, word)))
        if (!q) continue
        const rank = q * 100 + field.weight + (field.phrases.includes(phrase) ? 20 : 0)
        if (rank > best) {
          best = rank
          hit = field
        }
      }
      if (!hit) return null
      score += best
      if (!hits.includes(hit)) hits.push(hit)
    }
  }
  return { score, hits }
}

export function searchScore(peer, query, scope = 'all') {
  return evaluate(peer, clauses(query, scope))?.score ?? -1
}

/** Stable sort preserves compatibility order on relevance ties.
 * @template T
 * @param {T[]} peers
 * @param {string} query
 * @param {'all'|'teach'|'learn'} [scope]
 */
export function results(peers, query, scope = 'all') {
  const parts = clauses(query, scope)
  return peers
    .flatMap((peer) => {
      const result = evaluate(peer, parts)
      return result ? [{ peer, ...result }] : []
    })
    .sort((a, b) => b.score - a.score)
}

export function searchPeers(peers, query, scope = 'all') {
  return results(peers, query, scope).map((r) => r.peer)
}

// A completion must match at least one currently eligible profile.
export function suggestions(peers, query, scope = 'all') {
  const seen = new Map()
  const parts = clauses(query, scope)
  if (!parts?.length) return []
  const prefix = parts
    .slice(0, -1)
    .map(([mode, term]) => (mode === 'teach' ? 'Teaches ' : mode === 'learn' ? 'Wants ' : '') + term + ' ')
    .join('')
  for (const { hits, peer } of results(peers, query, scope)) {
    if (hits.length !== parts.length) continue
    for (const { value, side } of hits.slice(-1)) {
      const label = {
        offer: 'Teaches',
        want: 'Wants',
        dept: 'Department',
        category: 'Discipline',
        name: 'Student',
      }[side]
      const completion = side === 'offer' ? 'Teaches ' + value : side === 'want' ? 'Wants ' + value : value
      const text = prefix + completion
      if (text.length > 160 || !evaluate(peer, clauses(text, scope))) continue
      if (!seen.has(text)) seen.set(text, { value, label, text })
    }
  }
  return [...seen.values()].slice(0, 6)
}

/** @template T
 * @param {T[]} all
 * @returns {T[]}
 */
export function filterPeers(all, { category, level, direction, minimum = 0, only }) {
  return all.filter(
    (s) =>
      (!category || s.offer.some((k) => catalog[category].includes(k))) &&
      (!level || level === s.level) &&
      (!direction ||
        (direction === 'both'
          ? s.reciprocal
          : direction === 'out'
            ? s.teach.length
            : direction === 'in'
              ? s.learn.length
              : !s.score)) &&
      s.score >= minimum &&
      (!only || s.reciprocal),
  )
}
