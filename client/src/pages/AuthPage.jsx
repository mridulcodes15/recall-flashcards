import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { errorText } from '../api.js'
import ErrorBanner from '../components/ErrorBanner.jsx'
import Logo from '../components/Logo.jsx'

export default function AuthPage({ mode }) {
  const { authenticate, startDemo } = useAuth()
  const navigate = useNavigate()
  const isRegister = mode === 'register'
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [demoBusy, setDemoBusy] = useState(false)

  async function tryDemo() {
    setError('')
    setDemoBusy(true)
    try {
      await startDemo()
      // Guests may stay on /login and /register (to switch to a real account later),
      // so the route won't redirect a new guest by itself: go to the dashboard here.
      navigate('/', { replace: true })
    } catch (err) {
      setError(errorText(err))
      setDemoBusy(false)
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const payload = isRegister ? form : { email: form.email, password: form.password }
      await authenticate(mode, payload)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-shell">
        <aside className="auth-art" aria-hidden="true">
          <div className="art-copy">
            <h2>Study less, remember more.</h2>
            <p>Each card comes back right before you would forget it.</p>
          </div>
          <svg viewBox="0 0 300 200" fill="none">
            <rect x="70" y="18" width="180" height="112" rx="16" fill="#fff" opacity=".18" transform="rotate(8 160 74)" />
            <rect x="52" y="38" width="190" height="120" rx="16" fill="#fff" opacity=".3" transform="rotate(-4 147 98)" />
            <rect x="40" y="60" width="200" height="124" rx="16" fill="#fff" />
            <rect x="64" y="86" width="110" height="10" rx="5" fill="#c4b5fd" />
            <rect x="64" y="106" width="150" height="8" rx="4" fill="#e9e5ff" />
            <rect x="64" y="122" width="128" height="8" rx="4" fill="#e9e5ff" />
            <rect x="64" y="148" width="34" height="18" rx="6" fill="#dc2626" />
            <rect x="104" y="148" width="34" height="18" rx="6" fill="#c2410c" />
            <rect x="144" y="148" width="34" height="18" rx="6" fill="#15803d" />
            <rect x="184" y="148" width="34" height="18" rx="6" fill="#2563eb" />
            <circle cx="262" cy="40" r="6" fill="#fff" opacity=".5" />
            <circle cx="30" cy="150" r="9" fill="#fff" opacity=".25" />
          </svg>
        </aside>
        <form className="card auth-card" onSubmit={submit}>
          <div className="auth-logo"><Logo /><h1>Recall</h1></div>
          <p className="muted">Remember more with spaced repetition.</p>
          <ErrorBanner message={error} onClose={() => setError('')} />
          {isRegister && (
            <label>Name<input value={form.name} onChange={set('name')} autoComplete="name" required maxLength={60} /></label>
          )}
          <label>Email<input type="email" value={form.email} onChange={set('email')} autoComplete="email" required /></label>
          <label>
            Password
            <input type="password" value={form.password} onChange={set('password')} required minLength={isRegister ? 8 : 1}
              autoComplete={isRegister ? 'new-password' : 'current-password'} />
            {isRegister && <small className="muted">At least 8 characters, with a letter and a number.</small>}
          </label>
          <button className={`btn primary${busy ? ' loading' : ''}`} disabled={busy || demoBusy} aria-busy={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}</button>
          <div className="auth-or" aria-hidden="true"><span>or</span></div>
          <button type="button" className={`btn demo-btn${demoBusy ? ' loading' : ''}`} onClick={tryDemo}
            disabled={busy || demoBusy} aria-busy={demoBusy}>
            {demoBusy ? 'Setting up the demo…' : 'Try the demo'}
          </button>
          <small className="muted center-text">No sign-up: a sample deck, deleted after 24 hours.</small>
          <p className="muted small">
            {isRegister ? <>Already have an account? <Link to="/login">Log in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}
          </p>
        </form>
      </div>
    </div>
  )
}
