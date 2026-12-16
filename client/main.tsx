import React, { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import { LogOut, Compass, Radio, ArrowLeftRight, BookOpen, UserRound, X } from 'lucide-react'
import { Auth } from './Auth'
import { Logo } from './Identity'
import { Profile } from './Profile'
import { api, type State, type Send } from './core'
import { Directory } from './Directory'
import { Records } from './Records'
import './style.css'
import './app.css'
import './refine.css'
import './theme.css'
import './search.css'
import './v2.css'
import { Avatar } from './Avatar'
import { Moon, Sun } from 'lucide-react'

function ThemeSwitch() {
  const [dark, change] = useState(document.documentElement.dataset.theme === 'dark')
  const label = dark ? 'Use light theme' : 'Use dark theme'
  return (
    <button
      className="themeSwitch"
      title={label}
      aria-label={label}
      onClick={() => {
        const theme = dark ? 'light' : 'dark'
        document.documentElement.dataset.theme = theme
        change(!dark)
        try {
          localStorage.setItem('skillloop.theme', theme)
        } catch {
          /* Storage may be disabled. */
        }
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  )
}

const pages = ['Discover', 'Radar', 'Exchanges', 'Passport', 'Profile']
const icons = [Compass, Radio, ArrowLeftRight, BookOpen, UserRound]
function route() {
  return pages.find((p) => p.toLowerCase() === location.hash.slice(1)) || 'Discover'
}
function go(page: string) {
  location.hash = page.toLowerCase()
  window.scrollTo(0, 0)
}
function App() {
  const [state, set] = useState<State | null>(),
    [page, setPage] = useState(route),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const [notice, notify] = useState('')
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(''), 3500)
    return () => clearTimeout(timer)
  }, [notice])
  // Ignore stale refreshes after signing out or submitting a change.
  const generation = useRef(0)
  async function load() {
    const request = ++generation.current
    try {
      const value: State | null = await api('session')
      if (request !== generation.current) return
      set((prev) => {
        if (prev && prev.uid !== value?.uid) return null
        // Polling should not restart animations or re-layout an unchanged graph.
        return prev && JSON.stringify(prev) === JSON.stringify(value) ? prev : value
      })
      if (!state) fail('')
    } catch (e) {
      if (request !== generation.current) return
      if (state === null) throw e
      if ((e as { status: number }).status === 401) {
        set(null)
        fail('')
      } else fail('Could not load your data. Refresh to retry.')
    }
  }
  useEffect(() => {
    load()
    const navigate = () => {
      setPage(route())
      fail('')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => {
    if (!state) return
    const refresh = () => {
      if (!document.hidden && !busy) load()
    }
    const timer = setInterval(refresh, 4000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [state?.uid, busy])
  async function logout() {
    ++generation.current
    wait(true)
    try {
      await api('logout', {})
      set(null)
      notify('')
      fail('')
      go('Discover')
    } catch {
      fail('Sign out failed. Please retry.')
    } finally {
      wait(false)
    }
  }
  const send: Send = async (path, values) => {
    ++generation.current
    wait(true)
    fail('')
    try {
      const updated: State = await api(path, { ...values, actor: state?.uid })
      set(updated)
      const action = (values as { action?: string }).action
      notify(
        path === 'profile'
          ? 'Profile saved'
          : path === 'swaps'
            ? 'Proposal sent'
            : action === 'confirm'
              ? updated.swaps.find((s) => path === 'swaps/' + s.id)?.status === 'Completed'
                ? 'Session complete · Added to your passport'
                : 'Completion confirmed'
              : action === 'accept'
                ? 'Proposal accepted'
                : 'Proposal declined',
      )
      if (path === 'profile') go('Discover')
      if (path === 'swaps') go('Exchanges')
      return true
    } catch (e) {
      if ((e as { status: number }).status === 401) set(null)
      fail((e as Error).message)
      return false
    } finally {
      wait(false)
    }
  }
  if (state === undefined)
    return (
      <main className="loading">
        {error || 'Opening SkillLoop…'}
        {error && <button onClick={load}>Retry</button>}
      </main>
    )
  if (!state)
    return (
      <>
        <Auth ready={load} />
        <ThemeSwitch />
      </>
    )
  const me = state.students.find((s) => s.id === state.uid)
  const incoming = state.swaps.filter((s) => s.recipient === state.uid && s.status === 'Pending').length
  const props = { ...state, send, busy, error }
  return (
    <>
      <a
        href="#content"
        className="skip"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('content')?.focus()
        }}
      >
        Skip to content
      </a>
      <header>
        <a href="#discover" aria-label="SkillLoop home">
          <Logo />
        </a>
        {me && (
          <nav>
            {pages.map((p, i) => {
              const Icon = icons[i]
              return (
                <a key={p} href={'#' + p.toLowerCase()} aria-current={page === p ? 'page' : undefined}>
                  <Icon />
                  {p}
                  {i === 2 && incoming > 0 && <b>{incoming}</b>}
                </a>
              )
            })}
          </nav>
        )}
        <div className="account">
          <ThemeSwitch />
          {me && (
            <a href="#profile" aria-label={'Edit profile for ' + me.name}>
              <Avatar person={me} />
              <span>{me.name}</span>
            </a>
          )}
          <button disabled={busy} aria-label="Sign out" title="Sign out" onClick={logout}>
            <LogOut />
            <span>Sign out</span>
          </button>
        </div>
      </header>
      <main className="workspace" id="content" tabIndex={-1} key={page + state.uid}>
        {error && (
          <div className="warning" role="alert">
            {error}
            <button onClick={() => fail('')} aria-label="Dismiss">
              <X />
            </button>
          </div>
        )}
        {!me || page === 'Profile' ? (
          <Profile me={me} send={send} busy={busy} />
        ) : page === 'Exchanges' || page === 'Passport' ? (
          <Records {...props} me={me} passport={page === 'Passport'} />
        ) : (
          <Directory {...props} me={me} radar={page === 'Radar'} />
        )}
      </main>
      {notice && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}
      <footer>
        SkillLoop / University skill exchange{' '}
        <span>Demo students are fictional. Artwork is illustrative.</span>
      </footer>
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
)
