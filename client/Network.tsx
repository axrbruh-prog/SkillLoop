import React, { useMemo, useRef, useState } from 'react'
import { Minus, Plus, LocateFixed } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { match } from './model'
import { initials } from './Avatar'
import type { Student } from './core'
import type { Peer } from './Directory'

const center = 350
const ring = 223
const lime = 'var(--accent)'
const silver = '#e5ebe1'
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))
// Start relative to the selection, even if the SVG has been open for several minutes.
function Pulse({ path, delay, color }: { path: string; delay: number; color: string }) {
  const motion = useRef<SVGAnimateMotionElement>(null)
  React.useEffect(() => {
    motion.current?.beginElementAt(delay)
  }, [path, delay])
  return (
    <g fill={color} pointerEvents="none">
      <circle r="15" opacity=".08" />
      <circle r="9" opacity=".25" />
      <circle r="5" stroke="#101110" strokeWidth="1.5" />
      <animateMotion ref={motion} dur="2.8s" begin="indefinite" repeatCount="indefinite" path={path} />
    </g>
  )
}
function Face({ person, r }: { person: Student; r: number }) {
  const [failed, hide] = useState('')
  return (
    <>
      <circle r={r} fill="#252b26" />
      <text textAnchor="middle" y={r * 0.32} fill={silver} fontSize={r * 0.94} fontWeight="bold">
        {initials(person.name)}
      </text>
      {person.photo && person.photo !== failed && (
        <image
          href={person.photo}
          x={-r}
          y={-r}
          width={r * 2}
          height={r * 2}
          style={{ clipPath: 'circle(49%)' }}
          onError={() => hide(person.photo!)}
        />
      )}
    </>
  )
}
export function Network({
  nodes,
  selected,
  me,
  pick,
}: {
  nodes: Peer[]
  selected: Peer
  me: Student
  pick: (id: number) => void
}) {
  const reduced = useReducedMotion()
  const canvas = useRef<SVGSVGElement>(null)
  const [stretch, resize] = useState(1)
  React.useLayoutEffect(() => {
    const observer = new ResizeObserver(([{contentRect: box}]) =>
      resize(Math.min(1.55, Math.max(1, box.width / box.height))))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])
  const [scale, zoom] = useState(1)
  const [offset, pan] = useState([0, 0])
  const drag = useRef<number[]>([])
  const points = useMemo(
    () =>
      nodes.map((p, i) => {
        const angle = (i / nodes.length) * 360 - 90
        const a = (angle * Math.PI) / 180
        return { p, angle, x: ring * stretch * Math.cos(a), y: ring * Math.sin(a), flip: Math.cos(a) < -0.001 }
      }),
    [nodes, stretch],
  )
  // Avoid recomputing every pair of students on every pointer move.
  const threads = useMemo(
    () =>
      points.flatMap(({ p, x, y }, i) =>
        points.slice(i + 1).flatMap(({ p: q, x: u, y: v }) => {
          const edge = match(p, q)
          if (!edge.score) return []
          return [
            {
              p,
              q,
              reciprocal: edge.reciprocal,
              d: `M${x} ${y} Q${(x + u) * 0.19} ${(y + v) * 0.19} ${u} ${v}`,
            },
          ]
        }),
      ),
    [points],
  )
  function adjust(delta: number) {
    const next = Math.min(2.5, Math.max(1, scale + delta))
    const focus = points.find((v) => v.p === selected)!
    const limit = center * (next - 1)
    pan([
      clamp(offset[0] - focus.x * (next - scale), limit * stretch),
      clamp(offset[1] - focus.y * (next - scale), limit),
    ])
    zoom(next)
  }
  return (
    <div className="scope">
      <div className="zoom">
        <output aria-label="Zoom level">{Math.round(scale * 100)}%</output>
        <button
          title="Zoom in"
          aria-label="Zoom in"
          disabled={scale === 2.5}
          onClick={() => adjust(0.5)}
        >
          <Plus />
        </button>
        <button
          title="Reset view"
          aria-label="Reset view"
          onClick={() => {
            zoom(1)
            pan([0, 0])
          }}
        >
          <LocateFixed />
        </button>
        <button
          title="Zoom out"
          aria-label="Zoom out"
          disabled={scale === 1}
          onClick={() => adjust(-0.5)}
        >
          <Minus />
        </button>
      </div>
      <svg
        className="network"
        ref={canvas}
        viewBox={`${-350 * stretch} -350 ${700 * stretch} 700`}
        aria-label="Student connections"
        style={{ touchAction: scale === 1 ? 'pan-y' : 'none', cursor: scale === 1 ? 'default' : 'grab' }}
        onPointerDown={(e) => {
          if (scale === 1 || (e.target as Element).closest('[role=button]')) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = [e.clientX, e.clientY, ...offset]
          e.currentTarget.classList.add('dragging')
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId) || !drag.current.length) return
          const [x, y, u, v] = drag.current
          const rect = e.currentTarget.getBoundingClientRect()
          const f = 700 / Math.min(rect.width, rect.height),
            limit = center * (scale - 1)
          pan([clamp(u + (e.clientX - x) * f, limit * stretch), clamp(v + (e.clientY - y) * f, limit)])
        }}
        onLostPointerCapture={(e) => {
          drag.current = []
          e.currentTarget.classList.remove('dragging')
        }}
      >
        <g
          className="pan"
          style={{
            transform: 'translate(' + offset[0] + 'px,' + offset[1] + 'px) scale(' + scale + ')',
          }}
        >
          <g transform={`scale(${stretch} 1)`} stroke="#505950" fill="none" pointerEvents="none">
            <circle r="198" fill="#0c100e" fillOpacity=".68" />
            <circle r="174" stroke="#829380" strokeWidth="12" opacity=".07" />
            <circle className="orbit" r="182" pathLength="100" stroke="#aabaac"
              strokeDasharray="12 4 1 17 6 10" opacity=".65" />
            <circle className="orbit inner" r="69" pathLength="100" stroke={lime}
              strokeWidth="2" strokeDasharray="6 2 1 41" opacity=".6" />
            {[64, 118, 174, 198, 223, 248].map((r, i) => (
              <circle
                r={r}
                key={r}
                opacity={i === 4 ? 0.9 : 0.52}
                strokeDasharray={i % 2 ? '3 6' : undefined}
              />
            ))}
            {Array.from({ length: 120 }, (_, i) => (
              <path
                key={i}
                transform={'rotate(' + i * 3 + ')'}
                d={'M0 -197v' + (i % 10 ? 4 : 12)}
                stroke={i % 10 ? '#495349' : '#919d90'}
              />
            ))}
            <path d="M-215 0H215M0 -215V215" strokeDasharray="2 5" />
          </g>
          {threads.map(({ p, q, d, reciprocal }) => {
            const highlight = p === selected || q === selected
            return (
              <path
                key={p.id + '-' + q.id}
                d={d}
                fill="none"
                stroke={reciprocal ? lime : '#a9b7ae'}
                strokeWidth={highlight ? 1.6 : 1}
                opacity={highlight ? 0.72 : 0.12}
                className="thread"
              />
            )
          })}
          <AnimatePresence initial={false}>
          {points.map(({ p, x, y }) => {
            if (!p.score) return null
            const color = p.reciprocal ? lime : silver
            const active = p === selected
            const split = active && p.reciprocal
            const curve = (k: number) => ` Q${x * .48 + y * k} ${y * .48 - x * k} `
            const bend = curve(split ? .25 : .38)
            const out = 'M0 0' + bend + x + ' ' + y,
              into = 'M' + x + ' ' + y + (split ? curve(-.25) : bend) + '0 0'
            return (
              <motion.g key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .2 }}>
                <path
                  key={String(active)}
                  d={p.teach.length ? out : into}
                  pathLength="1"
                  fill="none"
                  className={active ? 'wire' : ''}
                  opacity={active ? 1 : p.reciprocal ? 0.48 : 0.24}
                  stroke={color}
                  strokeDasharray={!active && !p.reciprocal ? '0.025 0.016' : undefined}
                  strokeWidth={active ? 3 : p.reciprocal ? 2 : 1.5}
                />
                {split && <path d={into} className="wire" pathLength="1" fill="none" stroke={lime} strokeWidth="2" />}
                {active &&
                  !reduced &&
                  [p.teach.length ? out : '', p.learn.length ? into : ''].map(
                    (path, i) =>
                      path && <Pulse key={path} path={path} color={color} delay={i ? 0.85 : 0.5} />,
                  )}
              </motion.g>
            )
          })}
          </AnimatePresence>
          <g className="origin">
            <circle r="37" fill="#101110" stroke={lime} strokeDasharray="1 4" strokeWidth="2" />
            <circle r="31" fill={lime} />
            <Face person={me} r={28} />
            <text y="55" textAnchor="middle" fontSize="15" fill={lime} fontWeight="bold">
              YOU
            </text>
          </g>
          {points.map(({ p, x, y, angle, flip }) => {
            const active = selected === p,
              color = p.reciprocal ? lime : p.score ? silver : '#738078'
            const name = p.name.length > 13 ? p.name.split(' ')[0].slice(0, 11) + '…' : p.name
            return (
              <g
                key={p.id}
                transform={'translate(' + x + ' ' + y + ')'}
                className="pin"
                role="button"
                tabIndex={0}
                aria-pressed={active}
                aria-label={'Select ' + p.name}
                onClick={() => pick(p.id)}
                onKeyDown={(e) => {
                  if (['Enter', ' '].includes(e.key)) {
                    e.preventDefault()
                    pick(p.id)
                  }
                }}
                onFocus={(e) => {
                  if (scale > 1 && e.currentTarget.matches(':focus-visible')) {
                    const limit = center * (scale - 1)
                    pan([clamp(-x * scale, limit * stretch), clamp(-y * scale, limit)])
                  }
                }}
              >
                <title>{p.name}</title>
                {active && (
                  <circle
                    r="29"
                    stroke={lime}
                    strokeDasharray="16 6"
                    strokeWidth="2"
                    fill="none"
                    className="lock"
                  />
                )}
                {active && <circle r="25" stroke={lime} strokeWidth="6" opacity=".23" fill="none" />}
                <circle
                  className="ring"
                  r="22"
                  fill="#101110"
                  stroke={color}
                  strokeWidth={p.score ? 3 : 1.6}
                />
                <Face person={p} r={19} />
                <g transform={'rotate(' + (flip ? angle + 180 : angle) + ')'}>
                  <rect x={flip ? -126 : 0} y="-22" width="126" height="44" fill="transparent" />
                  <text
                    className="radialName"
                    x={flip ? -37 : 37}
                    y="6"
                    textAnchor={flip ? 'end' : 'start'}
                    fill={active ? lime : p.score ? silver : '#bbc2ba'}
                    fontSize="18"
                    fontWeight={active ? 'bold' : 'normal'}
                    textLength={name.length > 8 ? 83 : undefined}
                    lengthAdjust="spacingAndGlyphs"
                  >
                    {name}
                  </text>
                </g>
              </g>
            )
          })}
        </g>
      </svg>
    </div>
  )
}
