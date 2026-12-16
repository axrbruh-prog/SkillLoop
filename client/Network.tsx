import React, { useMemo, useRef, useState } from 'react'
import { Minus, Plus, LocateFixed } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { positions } from './layout'
import { match } from './model'
import { initials } from './Avatar'
import type { Student } from './core'
import type { Peer } from './Directory'

const center = 350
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
      <text
        aria-hidden="true"
        textAnchor="middle"
        y={r * 0.32}
        fill={silver}
        fontSize={r * 0.94}
        fontWeight="bold"
      >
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
// The tick marks and spokes never change when a student is selected or the view pans.
const Grid = React.memo(function Grid({ stretch }: { stretch: number }) {
  return (
    <g transform={`scale(${stretch} 1)`} stroke="#505950" fill="none" pointerEvents="none">
      {[78, 136, 188, 222, 258, 312].map((r, i) => (
        <circle
          r={r}
          key={r}
          stroke={i === 4 ? '#728174' : '#465447'}
          strokeDasharray={i % 2 ? '2 6' : undefined}
        />
      ))}
      {Array.from({ length: 120 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + i * 3 + ')'}
          d={'M0 -307v' + (i % 10 ? 4 : 14)}
          stroke={i % 10 ? '#495349' : '#bbc5ba'}
        />
      ))}
      <path d="M-340 0H340M0 -340V340" strokeDasharray="2 5" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} transform={'rotate(' + i * 30 + ')'} d="M0 -94V-297" stroke="#516052" opacity=".38" />
      ))}
    </g>
  )
})

export function Network({
  nodes,
  selected,
  me,
  pick,
  compact,
  paused,
}: {
  nodes: Peer[]
  selected: Peer
  me: Student
  pick: (id: number) => void
  compact: boolean
  paused: boolean
}) {
  const reduced = paused
  const canvas = useRef<SVGSVGElement>(null)
  const [stretch, resize] = useState(1)
  React.useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: box }]) =>
      resize(Math.min(2.1, Math.max(1, box.width / box.height))),
    )
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])
  const [scale, zoom] = useState(1)
  const [offset, pan] = useState([0, 0])
  const drag = useRef<number[]>([])
  const points = useMemo(() => positions(nodes, stretch, compact), [nodes, stretch, compact])
  const r = compact ? 39 : 24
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
  const transform = { transform: 'translate(' + offset[0] + 'px,' + offset[1] + 'px) scale(' + scale + ')' }
  const viewBox = `${-350 * stretch} -350 ${700 * stretch} 700`
  return (
    <div className="scope">
      <div className="coordinates" aria-hidden="true">
        {Math.round(offset[0])} X &nbsp; {Math.round(offset[1])} Y
      </div>
      <div className="zoom">
        <output aria-label="Zoom level">{Math.round(scale * 100)}%</output>
        <button title="Zoom in" aria-label="Zoom in" disabled={scale === 2.5} onClick={() => adjust(0.5)}>
          <Plus />
        </button>
        <button
          title="Zoom to fit and reset view"
          aria-label="Reset view"
          onClick={() => {
            zoom(1)
            pan([0, 0])
          }}
        >
          <LocateFixed />
        </button>
        <button title="Zoom out" aria-label="Zoom out" disabled={scale === 1} onClick={() => adjust(-0.5)}>
          <Minus />
        </button>
      </div>
      <div className="networkLayers">
        <svg className="orbits" aria-hidden="true" viewBox={viewBox}>
          <g style={transform}>
            <g transform={`scale(${stretch} 1)`} stroke="#505950" fill="none">
              <circle r="258" fill="#121914" fillOpacity=".5" />
              <circle
                className="orbit"
                r="290"
                pathLength="100"
                stroke="#899389"
                strokeWidth="2"
                strokeDasharray="10 2 1 12"
              />
              <circle
                className="orbit inner"
                r="87"
                pathLength="100"
                stroke={lime}
                strokeWidth="3"
                strokeDasharray="6 2 1 41"
                opacity=".72"
              />
            </g>
          </g>
        </svg>
        <svg
          className="network"
          ref={canvas}
          viewBox={viewBox}
          aria-label="Student connections"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === '+' || e.key === '=') adjust(0.5)
            if (e.key === '-') adjust(-0.5)
            if (e.key === '0') adjust(1 - scale)
            const delta: Record<string, number[]> = {
              ArrowUp: [0, 50],
              ArrowDown: [0, -50],
              ArrowLeft: [50, 0],
              ArrowRight: [-50, 0],
            }
            if (delta[e.key] && scale > 1) {
              e.preventDefault()
              const limit = center * (scale - 1)
              const [dx, dy] = delta[e.key]
              pan([clamp(offset[0] + dx, limit * stretch), clamp(offset[1] + dy, limit)])
            }
          }}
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
          <g className="pan" style={transform}>
            <Grid stretch={stretch} />
            {threads.map(({ p, q, d, reciprocal }) => {
              const highlight = p === selected || q === selected
              return (
                <path
                  key={p.id + '-' + q.id}
                  d={d}
                  fill="none"
                  stroke={reciprocal ? lime : '#a9b7ae'}
                  strokeWidth={highlight ? 1.6 : 1}
                  opacity={highlight ? 0.62 : 0.13}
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
                const curve = (k: number) => ` Q${x * 0.48 + y * k} ${y * 0.48 - x * k} `
                const bend = curve(split ? 0.25 : 0.38)
                const out = 'M0 0' + bend + x + ' ' + y,
                  into = 'M' + x + ' ' + y + (split ? curve(-0.25) : bend) + '0 0'
                return (
                  <motion.g
                    key={p.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduced ? 0 : 0.2 }}
                  >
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
                    {split && (
                      <path
                        d={into}
                        className="wire"
                        pathLength="1"
                        fill="none"
                        stroke={lime}
                        strokeWidth="2"
                      />
                    )}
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
              <circle
                r={compact ? 50 : 41}
                fill="#101110"
                stroke={lime}
                strokeDasharray="1 4"
                strokeWidth="2"
              />
              <circle r={compact ? 44 : 35} fill={lime} />
              <Face person={me} r={compact ? 40 : 32} />
              <text
                y={compact ? 76 : 61}
                textAnchor="middle"
                fontSize={compact ? 26 : 17}
                fill={lime}
                fontWeight="bold"
              >
                YOU
              </text>
            </g>
            {points.map(({ p, x, y, label }) => {
              const active = selected === p,
                color = p.reciprocal ? lime : p.score ? silver : '#738078'
              return (
                <g key={p.id} className="pinPosition" transform={'translate(' + x + ' ' + y + ')'}>
                  <g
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
                    {active && (
                      <circle
                        r={r + 8}
                        stroke={lime}
                        strokeDasharray="16 6"
                        strokeWidth="2"
                        fill="none"
                        className="lock"
                      />
                    )}
                    {active && <circle r={r + 4} stroke={lime} strokeWidth="6" opacity=".23" fill="none" />}
                    <circle
                      className="ring"
                      r={r}
                      fill="#101110"
                      stroke={color}
                      strokeWidth={p.score ? 3 : 1.6}
                    />

                    {label && (
                      <g transform={'translate(' + label.x + ' ' + label.y + ')'}>
                        <rect
                          x={-label.width / 2 - 2}
                          y={compact ? -17 : -12}
                          width={label.width + 4}
                          height={compact ? 34 : 24}
                          fill={active ? lime : '#101511'}
                        />
                        <text
                          className="radialName"
                          textAnchor="middle"
                          y={compact ? 9 : 6}
                          fill={active ? '#101110' : p.score ? silver : '#b2beb5'}
                          fontWeight="bold"
                          fontSize={compact ? 28 : 18}
                          textLength={label.width - 6}
                          lengthAdjust="spacingAndGlyphs"
                        >
                          {label.name}
                        </text>
                      </g>
                    )}
                  </g>
                  <g pointerEvents="none" aria-hidden="true">
                    <Face person={p} r={r - 3} />
                  </g>
                </g>
              )
            })}
          </g>
        </svg>
      </div>
    </div>
  )
}
