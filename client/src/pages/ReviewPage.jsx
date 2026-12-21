import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, ApiError, errorText } from '../api.js'
import ErrorBanner from '../components/ErrorBanner.jsx'

const BUTTONS = [
  { rating: 'again', label: 'Again', key: '1' },
  { rating: 'hard', label: 'Hard', key: '2' },
  { rating: 'good', label: 'Good', key: '3' },
  { rating: 'easy', label: 'Easy', key: '4' },
]

export default function ReviewPage() {
  const [params] = useSearchParams()
  const deckId = params.get('deckId')
  const [queue, setQueue] = useState(null)
  const [totalDue, setTotalDue] = useState(0)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tally, setTally] = useState({ again: 0, hard: 0, good: 0, easy: 0 })
  const busyRef = useRef(false)

  const load = useCallback(async () => {
    try {
      const data = await api.get(`/review/queue?limit=20${deckId ? `&deckId=${deckId}` : ''}`)
      setQueue(data.cards)
      setTotalDue(data.totalDue)
      setIndex(0)
      setRevealed(false)
    } catch (err) { setError(errorText(err)) }
  }, [deckId])

  useEffect(() => { load() }, [load])

  const card = queue?.[index]

  const rate = useCallback(async (rating) => {
    if (!card || busyRef.current) return // guards double-clicks and key repeat
    busyRef.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/review/${card._id}`, { rating })
      setTally((t) => ({ ...t, [rating]: t[rating] + 1 }))
      setIndex((i) => i + 1)
      setRevealed(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // Already reviewed (e.g. in another tab) or not due yet: move on.
        setNotice('That card was already reviewed, so it was skipped.')
        setIndex((i) => i + 1)
        setRevealed(false)
      } else {
        setError(errorText(err))
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [card])

  // Keyboard: space/enter reveals, 1-4 rates.
  useEffect(() => {
    function onKey(e) {
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setRevealed(true) }
      else if (revealed) {
        const b = BUTTONS.find((x) => x.key === e.key)
        if (b) rate(b.rating)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [revealed, rate])

  const reviewed = Object.values(tally).reduce((a, b) => a + b, 0)
  const back = <Link className="back-link small" to={deckId ? `/decks/${deckId}` : '/'}>← Back</Link>

  if (!queue) return <div className="review">{back}<ErrorBanner message={error} /><p className="muted">Loading…</p></div>

  if (!card) {
    const more = totalDue > queue.length
    return (
      <div className="review">
        {back}
        <ErrorBanner message={error} />
        {notice && <p className="notice small">{notice}</p>}
        <div className="card center-card">
          <div className="done-icon" aria-hidden="true">{reviewed > 0 ? '🏆' : '☕'}</div>
          <h2>{queue.length === 0 && reviewed === 0 ? 'Nothing due right now' : 'Session complete 🎉'}</h2>
          {reviewed > 0 && (
            <>
              <p className="muted">
                Reviewed {reviewed}: {tally.again} again · {tally.hard} hard · {tally.good} good · {tally.easy} easy
              </p>
              <div className="tally" aria-hidden="true">
                {BUTTONS.map((b) => (
                  <div key={b.rating} className={b.rating}><strong>{tally[b.rating]}</strong><span>{b.label}</span></div>
                ))}
              </div>
            </>
          )}
          {more
            ? <button className="btn primary" onClick={load}>Keep going ({totalDue - queue.length} more due)</button>
            : <Link className="btn primary" to="/">Back to dashboard</Link>}
        </div>
      </div>
    )
  }

  return (
    <div className="review">
      {back}
      <ErrorBanner message={error} onClose={() => setError('')} />
      {notice && <p className="notice small">{notice}</p>}
      <div className="progress-meta">
        <p className="muted small">Card {index + 1} of {queue.length}{totalDue > queue.length ? ` (${totalDue} due in total)` : ''}</p>
      </div>
      <div className="progress" role="progressbar" aria-label="Session progress" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={index}>
        <div style={{ width: `${(index / queue.length) * 100}%` }} />
      </div>
      {/* The key re-mounts the card on each new card and on reveal, which replays the flip-in animation. */}
      <div className="card flash" key={`${card._id}-${revealed}`}>
        <div className="flash-side"><span className="label">Question</span><p>{card.front}</p></div>
        {revealed && <div className="flash-side answer"><span className="label">Answer</span><p>{card.back}</p></div>}
      </div>
      {!revealed
        ? <button className="btn primary wide" onClick={() => setRevealed(true)}>Show answer <kbd>Space</kbd></button>
        : (
          <div className="rating">
            {BUTTONS.map((b) => (
              <button key={b.rating} className={`btn rate ${b.rating}`} disabled={busy} onClick={() => rate(b.rating)}>
                {b.label} <kbd>{b.key}</kbd>
              </button>
            ))}
          </div>
        )}
    </div>
  )
}
