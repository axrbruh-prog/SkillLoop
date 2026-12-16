import { skills, unique, catalog, groups, levels } from './client/model.js'
export function check(ok, message = 'Check the information and try again.', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status, public: true })
}
export const clean = (s, max = 150) => {
  check(
    typeof s === 'string' && s.trim().length > 0 && s.trim().length <= max,
    'Complete all fields within the character limits.',
  )
  return s.trim()
}
export const lifetime = 7 * 86400000
export function validateProfile(b, uid) {
  check(!('id' in b) || b.id === uid, 'You can only edit your own profile.', 403)
  const list = (value) => {
    check(
      Array.isArray(value) && value.length && value.length <= 8 && value.every((s) => typeof s === 'string'),
      'Select 1–8 skills on each side.',
    )
    const result = unique(value)
    check(
      result.every((s) => skills.includes(s)),
      'Choose a skill from the directory.',
    )
    return result
  }
  const offer = list(b.offer),
    want = list(b.want)
  check(!want.some((s) => offer.includes(s)), 'Choose different skills to teach and learn.')
  check(levels.includes(b.level) && Number.isInteger(b.semester) && b.semester >= 1 && b.semester <= 12)
  check(b.hidden === undefined || typeof b.hidden === 'boolean')
  const profile = {
    hidden: b.hidden === true,
    name: clean(b.name, 50),
    dept: clean(b.dept, 60),
    semester: b.semester,
    bio: clean(b.bio, 180),
    availability: clean(b.availability, 80),
    level: b.level,
    offer,
    want,
    category: groups.find((g) => catalog[g].includes(offer[0])),
  }
  return profile
}
