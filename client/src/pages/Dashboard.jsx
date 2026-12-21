import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorText } from '../api.js'
import ErrorBanner from '../components/ErrorBanner.jsx'

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  )
}

function WeekChart({ days }) {
  const max = Math.max(1, ...days.map((d) => d.count))
  return (
    <div className="week" aria-label="Reviews in the last 7 days">
      {days.map((d) => (
        <div key={d.date} className="week-col" title={`${d.date}: ${d.count} reviews`}>
          <div className="week-bar" style={{ height: `${(d.count / max) * 100}%` }} />
          <span>{new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}</span>
        </div>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const [decks, setDecks] = useState(null)
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', description: '' })
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    try {
      const [d, s] = await Promise.all([
        api.get('/decks'),
        api.get(`/stats?tzOffset=${new Date().getTimezoneOffset()}`),
      ])
      setDecks(d.decks)
      setStats(s)
    } catch (err) {
      setError(errorText(err))
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function createDeck(e) {
    e.preventDefault()
    setError('')
    setCreating(true)
    try {
      await api.post('/decks', form)
      setForm({ name: '', description: '' })
      await load()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <ErrorBanner message={error} onClose={() => setError('')} />

      {stats && (
        <section className="card">
          <div className="stats">
            <Stat label="Due now" value={stats.dueNow} />
            <Stat label="Day streak" value={stats.streak} />
            <Stat label="Reviewed today" value={stats.reviewedToday} />
            <Stat label="Retention (30d)" value={stats.retention30d === null ? '—' : `${stats.retention30d}%`} hint="reviews not marked Again" />
            <Stat label="Mature cards" value={stats.matureCards} hint="interval 21+ days" />
          </div>
          <WeekChart days={stats.last7Days} />
          <div className="row end">
            {stats.dueNow > 0
              ? <Link className="btn primary" to="/review">Study {stats.dueNow} due card{stats.dueNow === 1 ? '' : 's'}</Link>
              : <span className="muted">Nothing due. You're all caught up. 🎉</span>}
          </div>
        </section>
      )}

      <h2>Your decks</h2>
      <form className="card row wrap" onSubmit={createDeck}>
        <input placeholder="New deck name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={80} aria-label="Deck name" />
        <input placeholder="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={500} aria-label="Deck description" className="grow" />
        <button className="btn primary" disabled={creating}>Add deck</button>
      </form>

      {decks === null && !error && <p className="muted">Loading…</p>}
      {decks?.length === 0 && <p className="muted">No decks yet. Create your first one above.</p>}
      <div className="grid">
        {decks?.map((d) => (
          <Link key={d._id} to={`/decks/${d._id}`} className="card deck">
            <h3>{d.name}</h3>
            {d.description && <p className="muted small">{d.description}</p>}
            <div className="row between small">
              <span>{d.cardCount} card{d.cardCount === 1 ? '' : 's'}</span>
              {d.dueCount > 0 && <span className="pill">{d.dueCount} due</span>}
            </div>
          </Link>
        ))}
      </div>
    </>
  )
}
