import React, { useState } from 'react'
import { Avatar } from './Avatar'
import { Check, ArrowRightLeft, ArrowRight, BookOpenCheck } from 'lucide-react'
import { motion } from 'motion/react'
import { rankedPeers, type Send, type Student, type State } from './core'
const statuses = ['Pending', 'Accepted', 'Rejected', 'Completed']
export function Records({
  swaps,
  students,
  me,
  passport,
  send,
  busy,
}: State & { me: Student; passport: boolean; send: Send; busy: boolean }) {
  const [status, filter] = useState('All'),
    [direction, choose] = useState('All')
  const done = swaps.filter((s) => s.status === 'Completed')
  const next = !passport && rankedPeers(me, students, swaps).find(p => p.reciprocal && !p.active)
  const directed = swaps.filter(
    (s) => direction === 'All' || (s.sender === me.id ? 'Outgoing' : 'Incoming') === direction,
  )
  const history = passport ? done : directed.filter((s) => status === 'All' || s.status === status)
  const total = done.reduce((n, s) => n + s.duration, 0)
  const learned = [...new Set(done.map((s) => (s.sender === me.id ? s.learn : s.teach)))]
  const taught = [...new Set(done.map((s) => (s.sender === me.id ? s.teach : s.learn)))]
  return (
    <section className="records">
      <div className="micro">
        {me.name} / {passport ? 'Personal learning record' : 'Control room'}
      </div>
      <h1>{passport ? 'Skill passport' : 'Exchanges'}</h1>
      {passport ? (
        <div className="passport">
          <div className="micro">Completed sessions</div>
          <h2>
            {done.length} {done.length === 1 ? 'swap' : 'swaps'} · {total} min
          </h2>
          <p>Learned / {learned.join(', ') || '—'}</p>
          <p>Taught / {taught.join(', ') || '—'}</p>
          {!!done.length && (
            <div className="stamp">
              <BookOpenCheck />
              First exchange
              <br />
              {new Date(done.at(-1)!.updated).toLocaleDateString()}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="metrics">
            {statuses.map((k) => {
              const count = directed.filter((s) => s.status === k).length
              return (
                <button
                  key={k}
                  aria-pressed={status === k}
                  onClick={() => filter(status === k ? 'All' : k)}
                >
                  <span className="micro">{k}</span>
                  <span key={count}>{String(count).padStart(2, '0')}</span>
                </button>
              )
            })}
          </div>
          <div className="switch">
            {['All', 'Incoming', 'Outgoing'].map((d) => (
              <button
                key={d}
                aria-pressed={direction === d}
                onClick={() => {
                  choose(d)
                  filter('All')
                }}
              >
                {d}
              </button>
            ))}
          </div>
        </>
      )}
      {next && (
        <p className="suggestion">
          <a href="#discover">Recommended exchange · {next.name} · {next.score}% match ↗</a>
        </p>
      )}
      {!history.length && (
        <div className="empty">
          <h2>{passport ? 'No completed swaps yet' : 'No exchanges here'}</h2>
          <p>
            {passport
              ? 'Both students must confirm a session before it appears here.'
              : swaps.length
                ? 'Try another status or direction.'
                : 'Find a student and propose your first session.'}
          </p>
          <a className="secondary" href="#discover">
            Discover students <ArrowRight />
          </a>
        </div>
      )}
      {history.map((s) => {
        const out = s.sender === me.id
        const other = students.find((p) => p.id === (out ? s.recipient : s.sender))!
        const act = (action: string) => send('swaps/' + s.id, { action })
        return (
          <motion.article
            className={'record ' + s.status}
            key={s.id + s.status}
            initial={{ opacity: 0.3, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div>
              <div className="micro">
                {out ? 'Outgoing' : 'Incoming'} / {new Date(s.updated).toLocaleDateString()}
              </div>
              <h3>
                <Avatar person={other} />
                {other.name}
              </h3>
              <p>
                {s.duration} min · {s.when}
              </p>
            </div>
            <div>
              <div className="micro">
                You teach <ArrowRightLeft size={14} /> You learn
              </div>
              <h3>
                {out ? s.teach : s.learn} ↔ {out ? s.learn : s.teach}
              </h3>
              <p>
                <b>Goal</b> / {s.objective}
              </p>
              <p>“{s.message}”</p>
            </div>
            <div className="actions">
              <div className="micro">
                Sent → {s.status === 'Completed' ? 'Accepted → ' : ''}
                <strong>{s.status}</strong>
              </div>
              {s.status === 'Pending' && !out && (
                <>
                  <button className="primary" disabled={busy} onClick={() => act('accept')}>
                    Accept <Check />
                  </button>
                  <button className="secondary" disabled={busy} onClick={() => act('reject')}>
                    Reject
                  </button>
                </>
              )}
              {s.status === 'Pending' && out && <p>Waiting for {other.name}</p>}
              {s.status === 'Accepted' &&
                (s.firstConfirmation === me.id ? (
                  <p>Waiting for {other.name} to confirm.</p>
                ) : (
                  <>
                    {s.firstConfirmation && <p>{other.name} confirmed.</p>}
                    <button disabled={busy} className="primary" onClick={() => act('confirm')}>
                      Confirm completion
                    </button>
                  </>
                ))}
              {s.status === 'Completed' && !passport && (
                <a className="link" href="#passport">
                  View passport ↗
                </a>
              )}
            </div>
          </motion.article>
        )
      })}
    </section>
  )
}
