import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorText } from '../api.js'
import ErrorBanner from '../components/ErrorBanner.jsx'

function Stat({ icon, label, value, hint }) {
  return (
    <div className="stat">
      <div className="stat-icon" aria-hidden="true">{icon}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  )
}

// The server returns the last 7 days oldest first, so the last entry is today.
function WeekChart({ days }) {
  const max = Math.max(1, ...days.map((d) => d.count))
  return (
    <div className="week" aria-label="Reviews in the last 7 days">
      {days.map((d, i) => (
        <div key={d.date} className={`week-col${i === days.length - 1 ? ' today' : ''}`} title={`${d.date}: ${d.count} reviews`} tabIndex={0}>
          <span className="week-count">{d.count} review{d.count === 1 ? '' : 's'}</span>
          <div className="week-track">
            <div className="week-bar" style={{ height: `${(d.count / max) * 100}%` }} />
          </div>
          <span>{new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}</span>
        </div>
      ))}
    </div>
  )
}

// A stable colour per deck, picked from its name, for the accent stripe.
function deckColor(name) {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${hash} 65% 52%)`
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
        <>
          <div className="section-head">
            <h2>Your progress</h2>
            {stats.dueNow > 0
              ? <Link className="btn primary" to="/review">Study {stats.dueNow} due card{stats.dueNow === 1 ? '' : 's'}</Link>
              : <span className="muted caught-up">Nothing due. You're all caught up. 🎉</span>}
          </div>
          <div className="stats">
            <Stat icon="⏰" label="Due now" value={stats.dueNow} />
            <Stat icon="🔥" label="Day streak" value={stats.streak} />
            <Stat icon="✅" label="Reviewed today" value={stats.reviewedToday} />
            <Stat icon="🎯" label="Retention (30d)" value={stats.retention30d === null ? '—' : `${stats.retention30d}%`} hint="reviews not marked Again" />
            <Stat icon="🌳" label="Mature cards" value={stats.matureCards} hint="interval 21+ days" />
          </div>
          <section className="card">
            <h3>Last 7 days</h3>
            <p className="muted small">Hover a bar to see the number of reviews.</p>
            <WeekChart days={stats.last7Days} />
          </section>
        </>
      )}

      <div className="section-head"><h2>Your decks</h2></div>
      <form className="card row wrap" onSubmit={createDeck}>
        <input placeholder="New deck name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={80} aria-label="Deck name" />
        <input placeholder="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={500} aria-label="Deck description" className="grow" />
        <button className={`btn primary${creating ? ' loading' : ''}`} disabled={creating} aria-busy={creating}>Add deck</button>
      </form>

      {decks === null && !error && <p className="muted">Loading…</p>}
      {decks?.length === 0 && (
        <div className="card empty">
          <div className="empty-icon" aria-hidden="true">🗂️</div>
          <h3>Start your first deck</h3>
          <p className="muted">No decks yet. Create your first one above.</p>
        </div>
      )}
      <div className="grid">
        {decks?.map((d) => (
          <Link key={d._id} to={`/decks/${d._id}`} className="card deck" style={{ '--deck-color': deckColor(d.name) }}>
            <h3><span className="deck-dot" aria-hidden="true" />{d.name}</h3>
            {d.description && <p className="muted small">{d.description}</p>}
            <div className="row between small deck-meta">
              <span>{d.cardCount} card{d.cardCount === 1 ? '' : 's'}</span>
              {d.dueCount > 0 && <span className="pill">{d.dueCount} due</span>}
            </div>
          </Link>
        ))}
      </div>
    </>
  )
}
