import React, { useRef, useEffect, useState } from 'react'
import { ArrowRight, ArrowLeftRight, X } from 'lucide-react'
import type { Send, Student } from './core'
import { match } from './model'
import { Mark } from './Identity'
import { Avatar } from './Avatar'
export function Studio({
  me,
  student,
  compose,
  close,
  send,
  busy,
  error,
  active,
}: {
  me: Student
  student: Student
  compose: boolean
  close: () => void
  send: Send
  busy: boolean
  error: string
  active: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [edit, start] = useState(compose),
    [review, setReview] = useState<Record<string, string> | null>(null)
  const [invalid, warn] = useState('')
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const { score, teach, learn } = match(me, student)
  const stale = review && (!teach.includes(review.teach) || !learn.includes(review.learn))
  return (
    <dialog ref={dialog} onCancel={close} aria-labelledby="dialogTitle">
      <div className="dialogTop">
        <Avatar person={student} />
        <span className="micro">
          {edit
            ? 'Swap Studio / ' + student.name
            : student.category + ' / ' + (student.demo ? 'Demo student' : 'Student')}
        </span>
        <button onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      <h2 id="dialogTitle">{edit ? (review ? 'Review agreement' : 'Propose a swap') : student.name}</h2>
      {!edit ? (
        <div className="detail">
          <Mark group={student.category} />
          <p>
            {student.dept} · Semester {student.semester}
          </p>
          <p>{student.bio}</p>
          <p>
            <b>Offers</b> / {student.offer.join(', ')} · {student.level} (self-reported)
          </p>
          <p>
            <b>Wants</b> / {student.want.join(', ')}
          </p>
          <p>
            <b>Available</b> / {student.availability}
          </p>
          <div className="matchInfo">
            <strong key={score}>{score}% coverage</strong>
            <p>
              You teach {teach.join(', ') || '—'} ({teach.length}/{student.want.length})
            </p>
            <p>
              You learn {learn.join(', ') || '—'} ({learn.length}/{me.want.length})
            </p>
            <p>Average share of each student’s wishlist covered.</p>
          </div>
          {active ? (
            <a href="#exchanges" className="secondary">
              View active exchange ↗
            </a>
          ) : (
            <button className="primary" onClick={() => start(true)}>
              Open Swap Studio <ArrowRight />
            </button>
          )}
        </div>
      ) : active ? (
        <a href="#exchanges" className="secondary">
          View active exchange ↗
        </a>
      ) : !teach.length || !learn.length ? (
        <p role="status">
          A swap needs a skill each student wants from the other. Update your profile or use the Reciprocal
          only filter.
        </p>
      ) : (
        <>
          <form
            hidden={!!review && !stale}
            onSubmit={(e) => {
              e.preventDefault()
              const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
              if (Object.values(data).some((s) => !s.trim()))
                return warn('Complete every field before review.')
              if (data.teach === data.learn) return warn('Choose two different skills.')
              warn('')
              setReview(data)
            }}
          >
            {stale && <p role="status">Skills changed. Check the new options before reviewing.</p>}
            <div className="duet">
              <label>
                What I teach
                <select name="teach" defaultValue={teach[0]}>
                  {teach.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <div className="exchangeArrows" aria-hidden="true">
                <ArrowLeftRight />
              </div>
              <label>
                What I learn
                <select name="learn" defaultValue={learn[0]}>
                  {learn.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Learning objective
              <input
                name="objective"
                required
                maxLength={200}
                placeholder="What should you both be able to do?"
              />
            </label>
            <div className="timing">
              <label>
                Duration
                <select name="duration" defaultValue="60">
                  {[30, 45, 60, 90, 120].map((n) => (
                    <option value={n} key={n}>
                      {n} min
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Proposed time
                <input name="when" required maxLength={80} placeholder={student.availability} />
              </label>
            </div>
            <label>
              Message
              <textarea
                name="message"
                rows={2}
                required
                maxLength={300}
                placeholder={'Introduce yourself to ' + student.name.split(' ')[0] + '…'}
              />
            </label>
            {invalid && <p role="alert">{invalid}</p>}
            <button className="primary wide">
              Review proposal <ArrowRight />
            </button>
          </form>
          {review && !stale && (
            <div className="detail agreement">
              <h3>
                {review.teach} ↔ {review.learn}
              </h3>
              <p>
                You teach {review.teach} and learn {review.learn}.
              </p>
              <p>
                {review.duration} min · {review.when}
              </p>
              <p>
                <b>Goal</b> / {review.objective}
              </p>
              <p>“{review.message}”</p>
              {error && <p role="alert">{error}</p>}
              <button className="secondary" disabled={busy} onClick={() => setReview(null)}>
                Edit
              </button>{' '}
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  send('swaps', { ...review, recipient: student.id, duration: Number(review.duration) })
                }
              >
                {busy ? 'Sending…' : 'Send request'} <ArrowRight />
              </button>
            </div>
          )}
        </>
      )}
    </dialog>
  )
}
