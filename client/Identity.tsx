import React from 'react'
import { groups } from './model'
export function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 66 40" fill="none" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="7.5" transform="translate(5 2) skewX(-22)">
          <rect x="10" y="5" width="33" height="26" rx="13" />
          <rect x="27" y="5" width="33" height="26" rx="13" />
        </g>
      </svg>
      <span>SKILLLOOP</span>
    </div>
  )
}
export function Mark({ group }: { group: string }) {
  const idx = groups.indexOf(group)
  return (
    <svg
      className="mark"
      data-group={idx}
      viewBox="0 0 48 48"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
    >
      {
        [
          [0, 30, 60].map((a) => (
            <rect key={a} x="10" y="10" width="28" height="28" transform={'rotate(' + a + ' 24 24)'} />
          )),
          <path strokeWidth="4" d="M15 12 4 24l11 12M33 12l11 12-11 12M28 5l-8 38" />,
          <g>
            <circle r="19" cx="24" cy="24" />
            {[0, 60, 120, 180, 240, 300].map((a) => (
              <path key={a} d="M24 5 35 24" transform={'rotate(' + a + ' 24 24)'} />
            ))}
          </g>,
          <path strokeWidth="5" d="M7 40V29m10 11V22m10 18V15m10 25V7M26 7h11v11" />,
          [6, 13, 8, 20, 13, 7, 4].map((h, i) => (
            <path key={i} strokeWidth="4" d={'M' + (6 + i * 6) + ' ' + (24 - h) + 'v' + 2 * h} />
          )),
          [0, 60, 120].map((a) => (
            <ellipse key={a} cx="24" cy="24" rx="9" ry="21" transform={'rotate(' + a + ' 24 24)'} />
          )),
        ][idx]
      }
    </svg>
  )
}
