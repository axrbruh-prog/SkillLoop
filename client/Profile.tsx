import React, { useState } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { levels, skills } from './model'
import type { Student, Send } from './core'
import { PhotoEditor } from './Avatar'
export function Profile({ me, send, busy }: { me?: Student; send: Send; busy: boolean }) {
  const [offer, setOffer] = useState<string[]>(me?.offer || []),
    [want, setWant] = useState<string[]>(me?.want || [])
  const [error, setError] = useState('')
  const [photo, change] = useState<string | null>()
  const [processing, wait] = useState(false)
  const [name, rename] = useState(me?.name || '')
  function picker(teaching: boolean) {
    const list = teaching ? offer : want,
      update = teaching ? setOffer : setWant
    return (
      <fieldset>
        <legend>{teaching ? 'I can teach' : 'I want to learn'}</legend>
        <p aria-live="polite" key={list.join()}>
          {list.length
            ? list.join(' / ')
            : teaching
              ? 'Select your main skill first.'
              : 'Pick at least one skill.'}
        </p>
        <div className="choices">
          {skills.map((skill) => {
            const selected = list.includes(skill)
            return (
              <button
                type="button"
                key={skill}
                aria-pressed={selected}
                disabled={(teaching ? want : offer).includes(skill) || (!selected && list.length >= 8)}
                onClick={() => {
                  setError('')
                  update(selected ? list.filter((s) => s !== skill) : [...list, skill])
                }}
              >
                {selected && <Check size={14} />}
                {skill}
              </button>
            )
          })}
        </div>
      </fieldset>
    )
  }
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (!offer.length || !want.length)
          return setError('Choose at least one skill to teach and one to learn.')
        const fields = Object.fromEntries(new FormData(e.currentTarget))
        if (!processing && !busy)
          send('profile', {
            ...fields,
            semester: Number(fields.semester),
            offer,
            want,
            photo,
            hidden: fields.hidden === 'on',
          })
      }}
    >
      <div className="micro">Student profile</div>
      <div className="profileHead">
        <h1>{me ? 'Edit profile' : 'Build your profile'}</h1>
        <PhotoEditor
          name={name}
          photo={photo === undefined ? me?.photo : photo}
          change={change}
          busy={busy || processing}
          wait={wait}
        />
      </div>
      <div className="fields">
        <label>
          Full name
          <input
            name="name"
            autoComplete="name"
            required
            maxLength={50}
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <label>
          Department
          <input name="dept" required maxLength={60} defaultValue={me?.dept} />
        </label>
        <label>
          Semester
          <input type="number" name="semester" min="1" max="12" required defaultValue={me?.semester || 1} />
        </label>
        <label>
          Proficiency · self-reported
          <select name="level" defaultValue={me?.level}>
            {levels.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          Availability
          <input
            name="availability"
            required
            maxLength={80}
            placeholder="Weekday evenings"
            defaultValue={me?.availability}
          />
        </label>
        <label>
          Short introduction
          <input
            name="bio"
            required
            maxLength={180}
            defaultValue={me?.bio}
            placeholder="What do you enjoy working on?"
          />
        </label>
      </div>
      <label className="privacy">
        <input type="checkbox" name="hidden" defaultChecked={me?.hidden} />
        Hide my profile from discovery. Existing exchange partners can still see my profile and picture.
      </label>
      <div className="pair">
        {picker(true)}
        {picker(false)}
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || processing}>
        {processing ? 'Preparing picture…' : busy ? 'Saving…' : me ? 'Save changes' : 'Publish profile'}
        <ArrowRight />
      </button>
    </form>
  )
}
