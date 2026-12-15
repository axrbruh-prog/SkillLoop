export const catalog = {
  Creatives: ['Graphic Design', 'UI/UX', 'Illustration', 'Branding'],
  Developers: ['Python Programming', 'Web Development', 'Mobile Development', 'JavaScript'],
  'Media Makers': ['Video Editing', 'Photography', 'Filmmaking'],
  Strategists: ['Marketing', 'Entrepreneurship', 'Content Strategy'],
  Communicators: ['Writing', 'Public Speaking', 'Urdu', 'English'],
  Specialists: ['Calculus', 'Electronics', 'Physics', 'Statistics'],
}
export const groups = Object.keys(catalog)
export const levels = ['Beginner', 'Intermediate', 'Advanced']
export const skills = Object.values(catalog).flat()
export const canonical = (s) =>
  s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^python$/, 'python programming')
    .replace(/^graphic designing$/, 'graphic design')
export const unique = (list) =>
  [...new Set(list.map(canonical))].map((key) => skills.find((s) => canonical(s) === key) || key)
export function match(a, b) {
  const want = unique(a.want),
    other = unique(b.want)
  const teach = other.filter((s) => unique(a.offer).includes(s))
  const learn = want.filter((s) => unique(b.offer).includes(s))
  const score = Math.round(50 * (teach.length / (other.length || 1) + learn.length / (want.length || 1)))
  return { teach, learn, score, reciprocal: !!(teach.length && learn.length) }
}

// Every directed cycle starts at the current student, so rotations occur only once.
export function circles(peers) {
  const receivers = peers.filter((p) => p.teach.length)
  const teachers = peers.filter((p) => p.learn.length)
  return receivers.flatMap((first) =>
    teachers.flatMap((second) => {
      if (first.id === second.id) return []
      const bridge = match(first, second).teach[0]
      return bridge ? [{ first, second, bridge }] : []
    }),
  )
}
