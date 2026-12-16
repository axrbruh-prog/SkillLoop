import { match } from './model'

export type Student = {
  photo: string | null
  id: number
  demo: number
  hidden?: boolean
  name: string
  dept: string
  semester: number
  level: string
  availability: string
  bio: string
  offer: string[]
  want: string[]
  category: string
}
export type Swap = {
  id: number
  sender: number
  recipient: number
  teach: string
  learn: string
  duration: number
  when: string
  objective: string
  message: string
  status: string
  firstConfirmation: number | null
  created: number
  updated: number
}
export type State = { uid: number; students: Student[]; swaps: Swap[] }
export function rankedPeers(me: Student, students: Student[], swaps: Swap[]) {
  const active = new Set(
    swaps
      .filter((s) => ['Pending', 'Accepted'].includes(s.status))
      .map((s) => (s.sender === me.id ? s.recipient : s.sender)),
  )
  return students
    .filter((s) => s.id !== me.id && !s.hidden)
    .map((s) => ({ ...s, ...match(me, s), active: active.has(s.id) }))
    .sort((a, b) => Number(b.reciprocal) - Number(a.reciprocal) || b.score - a.score)
}
export type Send = (path: string, values: object) => Promise<boolean>
export async function api(path: string, body?: object) {
  const res = await fetch(
    '/api/' + path,
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {},
  )
  const value = await res.json()
  if (!res.ok) throw Object.assign(Error(value.error), { status: res.status })
  return value
}
