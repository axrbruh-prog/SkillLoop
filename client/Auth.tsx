import React, { useState, useEffect } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  Pause,
  Play,
  ChevronDown,
  Users,
} from 'lucide-react'
import { motion } from 'motion/react'
import { Logo, Mark } from './Identity'
import { api } from './core'

export function Auth({ ready }: { ready: () => Promise<void> }) {
  const [paused, pause] = useState(false)
  const [join, setJoin] = useState(false),
    [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [google, enableGoogle] = useState(false)
  useEffect(() => {
    const issue = new URLSearchParams(location.search).get('auth')
    if (issue) {
      const messages: Record<string, string> = {
        expired: 'Sign-in expired. Start again from this page.',
        cancelled: 'Google sign-in was cancelled.',
        exists: 'An account already uses that email. Sign in with your original method.',
        invalid: 'Google could not verify this sign-in. Retry or use email.',
      }
      setError(messages[issue] || messages.invalid)
      history.replaceState(null, '', '/')
    }
    api('google')
      .then((data) => enableGoogle(data.enabled))
      .catch(() => enableGoogle(false))
  }, [])
  const [demos, setDemos] = useState<{ id: number; name: string; skill: string; category: string }[]>([])
  const [all, expand] = useState(false)
  useEffect(() => {
    api('demos')
      .then(setDemos)
      .catch(() => setError('Demo accounts unavailable. Refresh to retry.'))
  }, [])
  async function submit(data: object, demo = false) {
    setBusy(true)
    setError('')
    try {
      await api(demo ? 'demo' : join ? 'register' : 'login', data)
      window.scrollTo(0, 0)
      await ready()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <main className="entry">
      <section className={paused ? 'print still' : 'print'}>
        <div className="mast">
          <Logo />
          <span className="micro">University skill exchange</span>
        </div>
        <div className="sculpt" aria-hidden="true">
          <svg viewBox="0 0 800 560" className="blueprint">
            <circle cx="400" cy="280" r="248" strokeDasharray="4 8" />
            <circle cx="400" cy="280" r="216" />
            <path d="M0 280H800M400 0V560" strokeDasharray="2 5" />
            {Array.from({ length: 120 }, (_, i) => (
              <path key={i} d={'M400 32v' + (i % 10 ? 5 : 14)} transform={'rotate(' + i * 3 + ' 400 280)'} />
            ))}
          </svg>
          <img src="/links.png" alt="" />
          <svg viewBox="0 0 800 560" className="notes">
            <path d="M238 204 151 117H48M562 356l87 87h103" />
            <circle cx="238" cy="204" r="5" />
            <circle cx="562" cy="356" r="5" />
            <text x="48" y="104">
              01 / TEACH
            </text>
            <text x="752" y="468" textAnchor="end">
              02 / LEARN
            </text>
          </svg>
        </div>
        <div className="slogan">
          <div>
            TEACH WHAT YOU KNOW.
            <br />
            <em>LEARN WHAT YOU DON’T.</em>
          </div>
          <i aria-hidden="true" />
        </div>
      </section>
      <section className="access">
        <div className="sheet">
          <motion.h1
            key={String(join)}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            {join ? 'Join SkillLoop' : 'Sign in'}
          </motion.h1>
          <p>
            {join ? 'Already a member?' : 'New to SkillLoop?'}{' '}
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                setJoin(!join)
                setShow(false)
                setError('')
              }}
            >
              {join ? 'Sign in' : 'Create account'} <ArrowUpRight size={16} />
            </button>
          </p>
          <button
            className="googleButton"
            disabled={busy || !google}
            onClick={async () => {
              setBusy(true)
              try {
                location.assign((await api('google/start', {})).url)
              } catch (e) {
                setError((e as Error).message)
                setBusy(false)
              }
            }}
          >
            Continue with Google
          </button>
          {!google && (
            <small className="providerNote">Google sign-in is unavailable here. Use email to continue.</small>
          )}
          <form
            onInput={() => setError('')}
            onSubmit={(e) => {
              e.preventDefault()
              const password = e.currentTarget.elements.namedItem('password') as HTMLInputElement
              if (join && password.value.trim().length < 8) {
                setError('Use at least 8 characters, excluding spaces at either end.')
                password.focus()
                return
              }
              submit(Object.fromEntries(new FormData(e.currentTarget)))
            }}
          >
            <label htmlFor="email">Email address</label>
            <div className="field">
              <Mail />
              <input
                id="email"
                name="email"
                autoComplete="email"
                type="email"
                spellCheck={false}
                required
                maxLength={254}
                placeholder="you@university.edu"
              />
            </div>
            <label htmlFor="password">Password {join && <small>8–128 characters</small>}</label>
            <div className="field">
              <LockKeyhole />
              <input
                key={String(join)}
                id="password"
                name="password"
                type={show ? 'text' : 'password'}
                placeholder={join ? 'At least 8 characters' : 'Enter your password'}
                aria-describedby={error ? 'login-error' : undefined}
                maxLength={128}
                required
                autoComplete={join ? 'new-password' : 'current-password'}
              />
              <button
                aria-label={show ? 'Hide password' : 'Show password'}
                type="button"
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {error && (
              <p role="alert" id="login-error">
                {error}
              </p>
            )}
            <button className="primary wide" disabled={busy}>
              {busy ? 'Please wait…' : join ? 'Create account' : 'Sign in'}
              <ArrowRight />
            </button>
          </form>
          {join ? (
            <p>Next, build your profile and choose the skills you want to exchange.</p>
          ) : (
            <details className="demo">
              <summary>
                <Users /> Explore demo <ChevronDown />
              </summary>
              <p>Private one-hour demo. Changes stay in this browser and disappear on sign-out.</p>
              <div className="micro line">
                Fictional students
                <button type="button" className="more" onClick={() => expand(!all)} aria-expanded={all}>
                  {all ? 'Show featured' : 'View all'}
                </button>
              </div>
              <div className="demoRows" key={String(all)}>
                {demos.slice(0, all ? demos.length : 2).map(({ name, id, category, skill }) => (
                  <button key={id} disabled={busy} onClick={() => submit({ id }, true)}>
                    <span>
                      <Mark group={category} />
                    </span>
                    <strong>{name}</strong>
                    <span>{skill}</span>
                    <ArrowUpRight />
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>
      </section>
      <button
        className="pauseArt"
        onClick={() => pause(!paused)}
        aria-label={paused ? 'Resume artwork' : 'Pause artwork'}
      >
        {paused ? <Play /> : <Pause />}
      </button>
    </main>
  )
}
