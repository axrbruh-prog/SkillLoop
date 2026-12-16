import React, { useState } from 'react'
import { Search } from 'lucide-react'
import { suggestions } from './search'
import type { Peer } from './Directory'

export type Scope = 'all' | 'teach' | 'learn'
export function SearchBox({
  value,
  change,
  peers,
  scope,
}: {
  value: string
  change: (s: string) => void
  peers: Peer[]
  scope: Scope
}) {
  const [open, toggle] = useState(false)
  const [index, select] = useState(-1)
  const options = open && value.trim() ? suggestions(peers, value, scope) : []
  const visible = options.length > 0
  React.useEffect(() => {
    if (visible && index >= 0)
      document.getElementById('completion-' + index)?.scrollIntoView({ block: 'nearest' })
  }, [visible, index])
  function choose(text: string) {
    change(text)
    toggle(false)
    select(-1)
  }
  return (
    <div className="search">
      <Search />
      <input
        type="search"
        aria-label="Search students and skills"
        value={value}
        autoComplete="off"
        aria-autocomplete="list"
        aria-controls={visible ? 'suggestions' : undefined}
        aria-activedescendant={options[index] ? 'completion-' + index : undefined}
        onChange={(e) => {
          change(e.target.value)
          select(-1)
          toggle(true)
        }}
        onFocus={() => toggle(true)}
        onBlur={() => {
          toggle(false)
          select(-1)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape' && visible) {
            e.preventDefault()
            toggle(false)
            select(-1)
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            toggle(true)
            select(
              !visible
                ? 0
                : e.key === 'ArrowDown'
                  ? (index + 1) % options.length
                  : index <= 0
                    ? options.length - 1
                    : index - 1,
            )
          }
          if (e.key === 'Enter' && visible) {
            e.preventDefault()
            choose(options[index]?.text ?? value)
          }
        }}
        placeholder={
          scope === 'teach'
            ? 'Skills students teach…'
            : scope === 'learn'
              ? 'Skills students want to learn…'
              : 'Search students, skills or departments…'
        }
        maxLength={160}
      />
      {visible && (
        <div role="listbox" id="suggestions" aria-label="Search suggestions">
          {options.map(({ text, value, label }, i) => (
            <div
              role="option"
              id={'completion-' + i}
              key={text}
              aria-selected={i === index}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(text)}
            >
              {value}
              <small>{label}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function Highlight({ p, field, values }: { p: Peer; field: string; values: string[] }) {
  return (
    <>
      {values.map((value, i) => (
        <React.Fragment key={value}>
          {i ? ', ' : ''}
          {p.hits?.some((h) => h.side === field && h.value === value) ? <mark>{value}</mark> : value}
        </React.Fragment>
      ))}
    </>
  )
}
