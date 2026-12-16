import React, { useEffect, useState } from 'react'
import {
  List,
  Radio,
  ArrowUpRight,
  Triangle,
  ArrowLeft,
  ArrowRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  ArrowLeftRight,
  ArrowDownLeft,
} from 'lucide-react'

import { circles } from './model'
import { Avatar, initials } from './Avatar'
import { Network } from './Network'
import { Highlight } from './SearchBox'
import type { Student } from './core'
import type { Peer, Open } from './Directory'

function CircleMap({
  first,
  second,
  bridge,
  paused,
}: {
  first: Peer
  second: Peer
  bridge: string
  paused: boolean
}) {
  const transfers = [
    {
      x: 300,
      y: 76,
      person: 'You',
      skill: first.teach[0],
      path: 'M342 76 Q534 76 510 313',
      label: 'translate(469 181) rotate(53)',
    },
    {
      x: 505,
      y: 358,
      person: first.name,
      skill: bridge,
      path: 'M463 377 Q300 508 137 377',
      label: 'translate(300 423)',
    },
    {
      x: 95,
      y: 358,
      person: second.name,
      skill: second.learn[0],
      path: 'M90 313 Q66 76 258 76',
      label: 'translate(131 181) rotate(-53)',
    },
  ]
  return (
    <svg className="map triangle" viewBox="0 0 600 490" aria-label="Suggested teaching circle" role="img">
      <defs>
        <marker
          id="arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path fill="var(--accent)" d="M0 0L10 5L0 10Z" />
        </marker>
      </defs>
      {[86, 154, 218].map((r) => (
        <circle key={r} cx="300" cy="253" r={r} fill="none" stroke="#586457" strokeDasharray="2 5" />
      ))}
      {transfers.map(({ x, y, person, path, skill, label }, i) => (
        <g key={i} textAnchor="middle">
          <path d={path} stroke="#6c775f" strokeWidth="3" markerEnd="url(#arrow)" fill="none" />
          <path
            d={path}
            className="flow"
            style={{ animationDelay: i * 2 + 's' }}
            stroke="var(--accent)"
            pathLength="1"
            strokeWidth="5"
            fill="none"
          />
          {!paused && (
            <circle r="6" fill="var(--accent)" opacity="0">
              <animate
                attributeName="opacity"
                values="1;1;0;0"
                keyTimes="0;.32;.333;1"
                begin={i * 2 + 's'}
                dur="6s"
                repeatCount="indefinite"
              />
              <animateMotion
                dur="6s"
                path={path}
                keyPoints="0;1;1"
                keyTimes="0;0.333;1"
                calcMode="linear"
                begin={i * 2 + 's'}
                repeatCount="indefinite"
              />
            </circle>
          )}
          <circle cx={x} cy={y} r="36" stroke="var(--accent)" fill="#222b22" />
          <text x={x} y={y + 9} fontSize="26" fill="var(--accent)" fontWeight="bold">
            {i ? initials(person) : 'YOU'}
          </text>
          {i > 0 && (
            <text x={x} y={y + 68} fill="white" fontSize="23">
              {person.split(' ')[0].slice(0, 11)}
            </text>
          )}
          <text transform={label} fill="white" fontWeight="bold" fontSize="22">
            {skill}
          </text>
        </g>
      ))}
    </svg>
  )
}

export function Radar({
  peers: visible,
  open,
  me,
  direction,
  setDirection,
}: {
  direction: string
  setDirection: (value: string) => void
  peers: Peer[]
  open: Open
  me: Student
}) {
  const [id, pick] = useState(0)
  const [mode, setMode] = useState<'map' | 'list' | 'circles'>('map')

  const [cycle, setCycle] = useState(0)
  const [expanded, expand] = useState(false)
  const [pause, setPause] = useState(false)
  const [reduced, reduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => reduce(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const paused = !!reduced || pause
  const [compact, resize] = useState(false)
  useEffect(() => {
    const media = matchMedia('(max-width: 640px)')
    const change = () => resize(media.matches)
    change()
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    if (!expanded) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) expand(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [expanded])
  const loops = React.useMemo(() => mode === 'circles' ? circles(visible) : [], [mode, visible])
  const index = cycle % Math.max(loops.length, 1)
  const loop = loops[index]
  const nodes = React.useMemo(() => visible.slice(0, compact ? 6 : 18), [visible, compact])
  const selected = (mode === 'list' ? visible : nodes).find((p) => p.id === id) || visible[0]
  return (
    <div className={'radar instrument' + (expanded ? ' expanded' : '') + (paused ? ' paused' : '')}>
      <div className="viewport">
        <div className="legend">
          <button onClick={() => setMode(mode === 'map' ? 'list' : 'map')}>
            {mode === 'map' ? <List /> : <Radio />}
            {mode === 'map' ? 'Show list' : 'Show radar'}
          </button>
          {mode !== 'circles' && (
            <button
              onClick={() => {
                setMode('circles')
                setCycle(0)
              }}
            >
              <Triangle />
              Skill circles
            </button>
          )}
          {!reduced && mode !== 'list' && (
            <button
              className="playback"
              aria-label={pause ? 'Resume motion' : 'Pause motion'}
              onClick={() => setPause(!pause)}
            >
              {pause ? <Play /> : <Pause />}
            </button>
          )}
          <button className="expand" onClick={() => expand(!expanded)}>
            {expanded ? <Minimize2 /> : <Maximize2 />}
            {expanded ? 'Exit' : 'Expand'}
          </button>
        </div>
        <div className="directions" aria-label="Connection filters">
          {(
            [
              ['both', 'Reciprocal', ArrowLeftRight],
              ['out', 'You teach', ArrowUpRight],
              ['in', 'You learn', ArrowDownLeft],
              ['none', 'No overlap', Radio],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              aria-pressed={direction === key}
              onClick={() => setDirection(direction === key ? '' : key)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
        {!visible.length ? (
          <div className="empty">
            <h2>No connections here</h2>
            <button onClick={() => setDirection('')}>Show all connections</button>
          </div>
        ) : mode === 'circles' ? (
          loop ? (
            <div className="scope">
              <CircleMap
                key={[
                  loop.first.id,
                  loop.second.id,
                  loop.bridge,
                  loop.first.teach[0],
                  loop.second.learn[0],
                ].join('-')}
                {...loop}
                paused={paused}
              />
            </div>
          ) : (
            <div className="empty">No three-way matches here. Try clearing your filters.</div>
          )
        ) : mode === 'list' ? (
          <div className="nodeList">
            {visible.map((p) => (
              <button key={p.id} onClick={() => pick(p.id)} aria-pressed={selected === p}>
                <Avatar person={p} />
                <Highlight p={p} field="name" values={[p.name]} />
                <span>
                  {p.score}% · {p.reciprocal ? 'Reciprocal' : p.score ? 'One way' : 'No overlap'}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Network nodes={nodes} selected={selected} me={me} pick={pick} compact={compact} paused={paused} />
        )}
        {mode === 'map' && !!visible.length && (
          <p className="mapNote">
            Showing {nodes.length} of {visible.length} students by rank. Neighbours on each ring share a
            discipline where possible. {visible.length > nodes.length ? 'Use the list for all results.' : ''}
          </p>
        )}
      </div>
      {mode === 'circles'
        ? loop && (
            <aside key={index}>
              <h2>Skill circle</h2>
              <div className="micro">
                Suggestion {index + 1} / {loops.length}
              </div>
              <ol className="steps">
                <li>
                  You teach <em>{loop.first.teach[0]}</em> to {loop.first.name}.
                </li>
                <li>
                  {loop.first.name} teaches <em>{loop.bridge}</em> to {loop.second.name}.
                </li>
                <li>
                  {loop.second.name} teaches you <em>{loop.second.learn[0]}</em>.
                </li>
              </ol>
              <p>Suggested only. No group request has been sent.</p>
              {loops.length > 1 && (
                <div className="legend">
                  <button
                    onClick={() => setCycle((index + loops.length - 1) % loops.length)}
                    aria-label="Previous circle"
                  >
                    <ArrowLeft />
                  </button>
                  <button onClick={() => setCycle(index + 1)}>
                    Next circle <ArrowRight />
                  </button>
                </div>
              )}
            </aside>
          )
        : selected && (
            <aside key={selected.id} aria-live="polite">
              <div className="person">
                <Avatar person={selected} />
                <div>
                  <h2>
                    <Highlight p={selected} field="name" values={[selected.name]} />
                  </h2>
                  <Highlight p={selected} field="dept" values={[selected.dept]} /> · {selected.level}
                </div>
              </div>
              <div className="readout">
                <strong key={selected.score}>{selected.score}%</strong>
                <div>
                  {selected.reciprocal
                    ? 'Reciprocal match'
                    : selected.score
                      ? 'One-way match'
                      : 'No shared skills yet'}
                  <div className="coverage" aria-hidden="true">
                    <div style={{ width: selected.score + '%' }} />
                  </div>
                </div>
              </div>
              <dl className="transfer">
                <dt>You teach</dt>
                <dd>{selected.teach.join(', ') || '—'}</dd>
                <dt>You learn</dt>
                <dd>{selected.learn.join(', ') || '—'}</dd>
              </dl>
              <p className="reason">
                {selected.teach.length === selected.want.length &&
                selected.learn.length === me.want.length ? (
                  'You can each teach everything on the other’s wishlist.'
                ) : (
                  <>
                    You cover {selected.teach.length}/{selected.want.length} of their wishlist. They cover{' '}
                    {selected.learn.length}/{me.want.length} of yours.
                  </>
                )}
              </p>
              <div className="inventory">
                <b>Teaches</b>
                <div>
                  <Highlight p={selected} field="offer" values={selected.offer} />
                </div>
                <b>Wants</b>
                <div>
                  <Highlight p={selected} field="want" values={selected.want} />
                </div>
              </div>
              <p className="availability">
                {selected.availability} · {selected.category}
              </p>
              <div className="radarActions">
                <button onClick={() => open(selected, false)}>
                  View profile <ArrowUpRight />
                </button>
                {selected.active ? (
                  <a className="secondary" href="#exchanges">
                    View exchange
                  </a>
                ) : selected.reciprocal ? (
                  <button className="primary" onClick={() => open(selected, true)}>
                    Propose swap
                  </button>
                ) : (
                  <small>Swaps need a match both ways.</small>
                )}
              </div>
              <details>
                <summary>How matching works</summary>
                <p>
                  The score averages the share of each wishlist covered. Proficiency is self-rated. Pulses
                  move from teacher to learner. Thin curves link peers who can teach one another in at least
                  one direction.
                </p>
                <p>
                  Use Tab and Enter to select a student. Use + or − to zoom, arrows to pan and 0 to fit the
                  map.
                </p>
              </details>
            </aside>
          )}
    </div>
  )
}
