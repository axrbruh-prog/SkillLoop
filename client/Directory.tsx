import React, { useState } from 'react'
import { motion } from 'motion/react'
import {
  ArrowUpRight,
  ArrowRightLeft,
  X,
  RotateCcw,
  LayoutGrid,
  ArrowDownLeft,
  ScanSearch,
} from 'lucide-react'
import { Mark } from './Identity'
import { Avatar } from './Avatar'
import { Studio } from './Studio'
import { Radar } from './Radar'
import { groups, levels, match, catalog } from './model'
import { results } from './search'
import { SearchBox, Highlight } from './SearchBox'
import { rankedPeers, type State, type Student, type Send } from './core'
export type Peer = Student &
  ReturnType<typeof match> & { active: boolean; hits?: { side: string; value: string }[] }
export type Open = (s: Peer, compose: boolean) => void
export function Artwork({ p }: { p: Student }) {
  const n = groups.indexOf(p.category)
  const seq = Array.from({ length: 29 }, (_, k) => k)
  const variant = (p.id + Math.floor(p.id / 5) + Math.floor(p.id / 14)) % 3
  return (
    <svg
      aria-hidden="true"
      className={'art art' + n + ' series' + variant}
      viewBox="0 0 420 150"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <g transform={'translate(210 75) rotate(' + (((p.id * 31) % 70) - 35) + ')'}>
        {seq.map((i) => {
          const x = i * 10 - 140,
            t = i / 28
          switch (n) {
            case 0:
              return (
                <rect
                  key={i}
                  x={-85 + x * 0.62}
                  y="-85"
                  width="170"
                  height="170"
                  transform={'rotate(' + i * 4 + ')'}
                />
              )
            case 1:
              if (variant === 0)
                return (
                  <rect
                    key={i}
                    x={-100 + i * 3.4}
                    y={-100 + i * 3.4}
                    width={200 - i * 6.8}
                    height={200 - i * 6.8}
                    transform={'translate(' + (-80 + i * 5) + ' 0) rotate(' + i * 4 + ')'}
                  />
                )
              if (variant === 1)
                return (
                  <path
                    key={i}
                    d={'M-240 ' + x + 'q145 -124 240 0t240 0'}
                    transform={'rotate(' + i * 2 + ')'}
                    strokeWidth="3"
                  />
                )
              return (
                <path
                  key={i}
                  strokeWidth="5"
                  d={'M' + x + ' -160v110l-45 45 90 90v100'}
                  transform={'translate(0 ' + 32 * Math.sin(t * 7) + ')'}
                />
              )
            case 2:
              return <ellipse key={i} rx="112" ry="47" transform={'rotate(' + i * 12 + ') translate(55)'} />
            case 3:
              return (
                <rect
                  key={i}
                  x={x * 1.4}
                  y={Math.sin(t * 9) * 60 - 65}
                  width="8"
                  height="124"
                  fill="currentColor"
                />
              )
            case 4:
              return <path key={i} d={'M-260 ' + x + 'Q-90 -180 0 ' + x + 'T260 ' + -x} />
            default:
              return <ellipse key={i} rx="184" ry="53" transform={'rotate(' + i * 5 + ')'} />
          }
        })}
      </g>
    </svg>
  )
}
export function PeerCard({ p, open, featured }: { p: Peer; open: Open; featured: boolean }) {
  return (
    <motion.article
      layout="position"
      transition={{ duration: 0.26, ease: 'easeOut' }}
      className={'peer' + (p.reciprocal ? ' recommended' : '') + (featured ? ' featured' : '')}
    >
      <div className="cover">
        <Artwork p={p} />
        <span className="micro">
          <Mark group={p.category} />
          <Highlight p={p} field="category" values={[p.category]} />
        </span>
        <b key={p.score} className={p.reciprocal ? 'mutual' : ''}>
          {p.reciprocal ? 'Reciprocal · ' : ''}
          {p.score}% match
        </b>
      </div>
      <div className="body">
        {featured && (
          <div className="micro topMatch">
            <ArrowRightLeft />
            Top reciprocal match
          </div>
        )}
        <div className="who">
          <Avatar person={p} />
          <div>
            <h3>
              <Highlight p={p} field="name" values={[p.name]} />
            </h3>
            <span>
              <Highlight p={p} field="dept" values={[p.dept]} />
              {p.demo ? ' · Demo' : ''}
            </span>
          </div>
        </div>
        <p>{p.bio}</p>
        {featured && (
          <div className="matchNote">
            You can teach <b>{p.teach.join(', ')}</b> and learn <b>{p.learn.join(', ')}</b>.
          </div>
        )}
        <div className="facts">
          <b className="micro">
            <ArrowUpRight />
            Teaches
          </b>
          <div>
            <Highlight p={p} field="offer" values={p.offer} />
            <small>{p.level} · self-rated</small>
          </div>
          <b className="micro">
            <ArrowDownLeft />
            Wants
          </b>
          <div>
            <Highlight p={p} field="want" values={p.want} />
          </div>
        </div>
      </div>
      <div className="cardActions">
        <button onClick={() => open(p, false)}>
          Profile <ArrowUpRight />
        </button>
        {p.active ? (
          <a href="#exchanges">View exchange ↗</a>
        ) : (
          <button onClick={() => open(p, true)}>
            Swap <ArrowRightLeft />
          </button>
        )}
      </div>
    </motion.article>
  )
}
export function Directory({
  students,
  me,
  swaps,
  send,
  busy,
  error,
  radar,
}: State & { me: Student; send: Send; busy: boolean; error: string; radar: boolean }) {
  const [q, search] = useState(''),
    [scope, setScope] = useState<'all' | 'teach' | 'learn'>('all'),
    [category, choose] = useState(''),
    [level, setLevel] = useState(''),
    [only, toggle] = useState(false)
  const [direction, setDirection] = useState('')
  const [minimum, setMinimum] = useState(0)
  const [modal, show] = useState<{ id: number; compose: boolean } | null>(null)
  const open: Open = (student, compose) => show({ id: student.id, compose })
  function reset() {
    search('')
    setScope('all')
    choose('')
    setLevel('')
    toggle(false)
    setMinimum(0)
    setDirection('')
  }
  const all = rankedPeers(me, students, swaps)
  const student = all.find((p) => p.id === modal?.id)
  const eligible = all.filter(
    (s) =>
      (!category || s.offer.some((k) => catalog[category as keyof typeof catalog].includes(k))) &&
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
  const peers = results(eligible, q, scope).map(({ peer, hits }) => ({ ...peer, hits }))
  const filters: [string, () => void][] = [
    [
      (
        { both: 'Reciprocal links', out: 'You teach', in: 'You learn', none: 'No overlap' } as Record<
          string,
          string
        >
      )[direction] || '',
      () => setDirection(''),
    ],
    [q.trim(), () => search('')],
    [scope === 'teach' ? 'Teaches' : scope === 'learn' ? 'Wants to learn' : '', () => setScope('all')],
    [minimum ? 'At least ' + minimum + '%' : '', () => setMinimum(0)],
    [category, () => choose('')],
    [level, () => setLevel('')],
    [only ? 'Reciprocal' : '', () => toggle(false)],
  ]
  const alternatives = [...new Set(eligible.flatMap((p) => (scope === 'learn' ? p.want : p.offer)))].slice(
    0,
    3,
  )
  return (
    <section className={radar ? 'directory dark' : 'directory'}>
      <div className="headline">
        <h1>{radar ? 'Skill radar' : 'SkillLoop'}</h1>
        <SearchBox value={q} change={search} scope={scope} peers={eligible} />
      </div>
      {!radar && (
        <div className="categories">
          {['', ...groups].map((g) => (
            <button key={g} aria-pressed={category === g} onClick={() => choose(g)}>
              <small aria-hidden="true">
                {String(
                  all.filter((s) => !g || s.offer.some((k) => catalog[g as keyof typeof catalog].includes(k)))
                    .length,
                ).padStart(2, '0')}
              </small>
              {g ? <Mark group={g} /> : <LayoutGrid />}
              {g || 'All disciplines'}
            </button>
          ))}
        </div>
      )}
      <div className="filters">
        <div className="micro" role="status">
          {peers.length} {peers.length === 1 ? 'student' : 'students'}
          {!radar && (
            <span className="recipCount"> / {peers.filter((p) => p.reciprocal).length} reciprocal</span>
          )}
        </div>
        {radar && (
          <select aria-label="Discipline" value={category} onChange={(e) => choose(e.target.value)}>
            <option value="">All disciplines</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        )}
        <select
          aria-label="Search in"
          value={scope}
          onChange={(e) => setScope(e.target.value as 'all' | 'teach' | 'learn')}
        >
          <option value="all">Search all</option>
          <option value="teach">Teaches</option>
          <option value="learn">Wants to learn</option>
        </select>
        {radar && (
          <select
            aria-label="Minimum compatibility"
            value={minimum}
            onChange={(e) => setMinimum(Number(e.target.value))}
          >
            {[0, 10, 25, 50, 75, 90, 100].map((n) => (
              <option key={n} value={n}>
                {n ? n + '% or more' : 'Any score'}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Proficiency" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All levels</option>
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <label>
          <input type="checkbox" checked={only} onChange={() => toggle(!only)} /> Reciprocal only
        </label>
        <button onClick={reset}>
          <RotateCcw />
          Reset
        </button>
      </div>
      {filters.some(([name]) => name) && (
        <div className="activeFilters">
          {filters.map(
            ([name, clear], i) =>
              name && (
                <button key={i} aria-label={'Remove ' + name} onClick={clear}>
                  {name}
                  <X />
                </button>
              ),
          )}
        </div>
      )}
      {!peers.length ? (
        <div className="empty">
          <ScanSearch />
          <h2>No students found</h2>
          <p>
            {!all.length
              ? 'No other students are visible yet. Check back when another student has published a profile.'
              : q.trim()
                ? 'Try another spelling, a shorter query or Search all. Clear filters to see every student.'
                : 'No students match these filters. Clear filters to see every student.'}
          </p>
          {!!alternatives.length && (
            <div className="alternatives">
              Try{' '}
              {alternatives.map((s) => (
                <button key={s} onClick={() => search(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <button className="secondary" onClick={reset}>
            Clear filters
          </button>
        </div>
      ) : radar ? (
        <Radar direction={direction} setDirection={setDirection} peers={peers} open={open} me={me} />
      ) : (
        <div className={peers.length === 1 ? 'grid singleResult' : 'grid'}>
          {peers.map((p, i) => (
            <PeerCard key={p.id} p={p} open={open} featured={!q.trim() && i === 0 && p.reciprocal} />
          ))}
        </div>
      )}
      {modal && student && (
        <Studio
          student={student}
          compose={modal.compose}
          me={me}
          close={() => show(null)}
          send={send}
          busy={busy}
          error={error}
          active={student.active}
        />
      )}
    </section>
  )
}
