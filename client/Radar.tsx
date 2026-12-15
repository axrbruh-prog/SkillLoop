import React, { useState } from 'react'
import { List, Radio, ArrowUpRight, Triangle, ArrowLeft, ArrowRight } from 'lucide-react'
import { circles } from './model'
import { Maximize2, Minimize2 } from 'lucide-react'
import { Avatar } from './Avatar'
import { Network } from './Network'
import type { Student } from './core'
import type { Peer, Open } from './Directory'
import { Mark } from './Identity'
export function Radar({ peers, open, me }: { peers: Peer[]; open: Open; me: Student }) {
  const [id, pick] = useState(0),
    [list, view] = useState(false)
  const [cycle, setCycle] = useState(-1)
  const loops = circles(peers)
  const nodes = peers.slice(0, 18)
  const selected = (list ? peers : nodes).find((p) => p.id === id) || peers[0]
  const [expanded, expand] = useState(false)
  React.useEffect(() => {
    if (!expanded) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) expand(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [expanded])
  if (cycle >= 0) {
    const index = cycle % Math.max(loops.length, 1),
      loop = loops[index]
    return (
      <div className="radar">
        <div>
          <div className="legend">
            <button onClick={() => setCycle(-1)}>
              <Radio />
              Show radar
            </button>
            Suggested circles
          </div>
          {loop ? (
            <svg
              className="map triangle"
              viewBox="0 0 600 490"
              aria-label="Suggested teaching circle"
              role="img"
            >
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
              <circle cx="300" cy="250" r="196" fill="none" stroke="#555e50" strokeDasharray="2 5" />
              <g key={index} fill="none" stroke="var(--accent)" strokeWidth="3" markerEnd="url(#arrow)">
                {['M344 66Q514 125 476 327', 'M442 386Q300 485 158 386', 'M124 327Q86 125 256 66'].map(
                  (d) => (
                    <path key={d} d={d} pathLength="1" className="wire" />
                  ),
                )}
              </g>
              <g textAnchor="middle" fill="var(--surface)" fontSize="23">
                <text x="300" y="62">
                  YOU
                </text>
                <text x="470" y="362">
                  {loop.first.name.split(' ')[0].slice(0, 12)}
                </text>
                <text x="130" y="362">
                  {loop.second.name.split(' ')[0].slice(0, 12)}
                </text>
                <text x="413" y="196" transform="rotate(60 413 196)">
                  {loop.first.teach[0]}
                </text>
                <text x="300" y="400">
                  {loop.bridge}
                </text>
                <text x="187" y="196" transform="rotate(-60 187 196)">
                  {loop.second.learn[0]}
                </text>
              </g>
            </svg>
          ) : (
            <div className="empty">No three-way matches here. Try clearing your filters.</div>
          )}
        </div>
        {loop && (
          <aside>
            <div className="micro">
              Suggestion {index + 1} / {loops.length}
            </div>
            <h2>Skill circle</h2>
            <p>
              You teach <em>{loop.first.teach[0]}</em> to {loop.first.name}.
            </p>
            <p>
              {loop.first.name} teaches <em>{loop.bridge}</em> to {loop.second.name}.
            </p>
            <p>
              {loop.second.name} teaches you <em>{loop.second.learn[0]}</em>.
            </p>
            <p>Suggested only. No group request has been sent.</p>
            <div className="legend">
              {loops.length > 1 && (
                <>
                  <button
                    onClick={() => setCycle((index + loops.length - 1) % loops.length)}
                    aria-label="Previous circle"
                  >
                    <ArrowLeft />
                  </button>
                  <button onClick={() => setCycle((index + 1) % loops.length)}>
                    Next circle <ArrowRight />
                  </button>
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    )
  }
  return (
    <div className={expanded ? 'radar expanded' : 'radar'}>
      <div>
        <div className="legend">
          <button
            onClick={() => {
              view(!list)
              pick(0)
            }}
          >
            {list ? <Radio /> : <List />}
            {list ? 'Show radar' : 'Show list'}
          </button>
          <button
            onClick={() => {
              expand(false)
              setCycle(0)
            }}
          >
            <Triangle />
            Skill circles
          </button>
          <button className="expand" onClick={() => expand(!expanded)}>
            {expanded ? <Minimize2 /> : <Maximize2 />}
            {expanded ? 'Exit' : 'Expand'}
          </button>
          <span>Reciprocal</span>
          <span>One way</span>
          <span>No overlap</span>
        </div>
        {list ? (
          <div className="nodeList">
            {peers.map((p) => (
              <button key={p.id} onClick={() => pick(p.id)} aria-pressed={selected === p}>
                <Avatar person={p} />
                {p.name}
                <span>
                  {p.score}% · {p.reciprocal ? 'Reciprocal' : p.score ? 'One way' : 'No overlap'}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Network nodes={nodes} selected={selected} me={me} pick={pick} />
        )}
        {!list && peers.length > 18 && <p>Showing the top 18. Use the list to see every student.</p>}
      </div>
      <aside key={selected.id} aria-live="polite">
        <div className="signal">
          <Avatar person={selected} />
          <Mark group={selected.category} />
        </div>
        <div className="micro">{selected.category}</div>
        <h2>{selected.name}</h2>
        <p>{selected.bio}</p>
        <strong key={selected.score}>{selected.score}%</strong>
        <div className="coverage" aria-hidden="true">
          <div style={{ width: selected.score + '%' }} />
        </div>
        <div className="micro">
          {selected.reciprocal
            ? 'Reciprocal match'
            : selected.score
              ? 'One-way match'
              : 'No shared skills yet'}
        </div>
        <dl className="transfer">
          <dt>You teach</dt>
          <dd>{selected.teach.join(', ') || '—'}</dd>
          <dt>You learn</dt>
          <dd>{selected.learn.join(', ') || '—'}</dd>
        </dl>
        <p className="availability">
          {selected.availability} · {selected.level} (self-rated)
        </p>
        <details>
          <summary>How matching works</summary>
          <p>
            Coverage averages the share of each student’s desired skills the other offers. Outer curves
            connect peers with overlapping skills. Pulses travel from teacher to learner.
          </p>
        </details>
        <button onClick={() => open(selected, false)}>
          View profile <ArrowUpRight />
        </button>
        {selected.active ? (
          <a className="secondary" href="#exchanges">
            View exchange
          </a>
        ) : (
          <button className="primary" onClick={() => open(selected, true)}>
            Propose swap
          </button>
        )}
      </aside>
    </div>
  )
}
