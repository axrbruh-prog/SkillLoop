import React, { useRef, useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'

type Person = { name: string; photo?: string | null }
export function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join('')
      .toUpperCase() || 'SL'
  )
}
export function Avatar({ person }: { person: Person }) {
  const [failed, hide] = useState('')
  const angle = Array.from(person.name).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 180
  return (
    <span
      className="portrait"
      data-initials={initials(person.name)}
      aria-hidden="true"
      style={{ '--cut': angle + 'deg' } as React.CSSProperties}
    >
      {person.photo && failed !== person.photo && (
        <img key={person.photo} alt="" src={person.photo} onError={() => hide(person.photo!)} />
      )}
    </span>
  )
}
async function crop(file: File) {
  if (!['image/png', 'image/webp', 'image/jpeg'].includes(file.type))
    throw Error('Choose a JPG, PNG or WebP picture.')
  if (file.size > 5 * 1024 * 1024) throw Error('Choose a picture no larger than 5 MB.')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error('This file could not be read. Try another picture.')
  })
  try {
    const { width, height } = bitmap,
      side = Math.min(width, height)
    if (!side || width * height > 40000000) throw Error('Choose a photo under 40 megapixels.')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#e6e7e2'
    ctx.fillRect(0, 0, 256, 256)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, (width - side) / 2, (height - side) / 2, side, side, 0, 0, 256, 256)
    let url = canvas.toDataURL('image/webp', 0.85)
    if (!url.startsWith('data:image/webp;')) url = canvas.toDataURL('image/jpeg', 0.85)
    return url
  } finally {
    bitmap.close()
  }
}
export function PhotoEditor({
  name,
  photo,
  change,
  busy,
  wait,
}: {
  name: string
  photo?: string | null
  change: (p: string | null) => void
  busy: boolean
  wait: (value: boolean) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [error, fail] = useState('')
  return (
    <div className="photoEditor">
      <Avatar person={{ name, photo }} />
      <div>
        <input
          type="file"
          aria-label="Profile picture"
          hidden
          accept="image/jpeg,image/png,image/webp"
          ref={input}
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            wait(true)
            fail('')
            try {
              change(await crop(file))
            } catch (err) {
              fail((err as Error).message)
            } finally {
              wait(false)
            }
          }}
        />
        <div className="photoButtons">
          <button type="button" disabled={busy} onClick={() => input.current?.click()}>
            <Camera />
            {photo ? 'Replace picture' : 'Upload picture'}
          </button>
          {photo && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                change(null)
                fail('')
              }}
            >
              <Trash2 />
              Remove
            </button>
          )}
        </div>
        <small>JPG, PNG or WebP · 5 MB max · Square crop</small>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  )
}
