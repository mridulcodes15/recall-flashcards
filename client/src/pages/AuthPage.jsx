import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { errorText } from '../api.js'
import ErrorBanner from '../components/ErrorBanner.jsx'

export default function AuthPage({ mode }) {
  const { authenticate } = useAuth()
  const isRegister = mode === 'register'
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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
      <form className="card auth-card" onSubmit={submit}>
        <h1>Recall</h1>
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
        <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}</button>
        <p className="muted small">
          {isRegister ? <>Already have an account? <Link to="/login">Log in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}
        </p>
      </form>
    </div>
  )
}
