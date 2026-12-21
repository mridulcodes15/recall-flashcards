import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, errorText } from '../api.js'
import ErrorBanner from '../components/ErrorBanner.jsx'
import { parseBulk } from '../parseBulk.js'

function CardRow({ card, onSaved, onDeleted, onError }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({ front: card.front, back: card.back, tags: card.tags.join(', ') })

  async function save() {
    try {
      const tags = draft.tags.split(',').map((t) => t.trim()).filter(Boolean)
      await api.patch(`/cards/${card._id}`, { front: draft.front, back: draft.back, tags })
      setEditing(false)
      onSaved()
    } catch (err) { onError(errorText(err)) }
  }

  async function remove() {
    if (!window.confirm('Delete this card?')) return
    try { await api.del(`/cards/${card._id}`); onDeleted() } catch (err) { onError(errorText(err)) }
  }

  if (editing) {
    return (
      <li className="card-row">
        <textarea value={draft.front} onChange={(e) => setDraft({ ...draft, front: e.target.value })} aria-label="Front" />
        <textarea value={draft.back} onChange={(e) => setDraft({ ...draft, back: e.target.value })} aria-label="Back" />
        <input value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} placeholder="tags, comma separated" aria-label="Tags" />
        <div className="row">
          <button className="btn primary sm" onClick={save}>Save</button>
          <button className="btn ghost sm" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </li>
    )
  }

  const due = new Date(card.dueAt)
  return (
    <li className="card-row">
      <div className="qa"><strong>{card.front}</strong><span>{card.back}</span></div>
      <div className="card-foot">
        <span className="card-tags">
          {card.tags.map((t) => <span key={t} className="tag">#{t}</span>)}
          <span className="due-text">{card.lastReviewedAt ? `Next review ${due <= new Date() ? 'now' : due.toLocaleDateString()}` : 'New'}</span>
        </span>
        <span className="row-actions">
          <button className="btn ghost sm" onClick={() => setEditing(true)}>Edit</button>
          <button className="btn ghost sm danger" onClick={remove}>Delete</button>
        </span>
      </div>
    </li>
  )
}

export default function DeckPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [deck, setDeck] = useState(null)
  const [cards, setCards] = useState([])
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [form, setForm] = useState({ front: '', back: '', tags: '' })
  const [bulk, setBulk] = useState('')
  const [showBulk, setShowBulk] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    try {
      const q = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''
      const [d, c] = await Promise.all([api.get(`/decks/${id}`), api.get(`/decks/${id}/cards${q}`)])
      setDeck(d.deck)
      setCards(c.cards)
    } catch (err) {
      if (err.status === 404 || err.status === 400) navigate('/', { replace: true })
      else setError(errorText(err))
    }
  }, [id, search, navigate])

  useEffect(() => {
    const t = setTimeout(load, 200) // debounce search typing
    return () => clearTimeout(t)
  }, [load])

  async function addCard(e) {
    e.preventDefault()
    setError('')
    try {
      const tags = form.tags.split(',').map((t) => t.trim()).filter(Boolean)
      await api.post(`/decks/${id}/cards`, { front: form.front, back: form.back, tags })
      setForm({ front: '', back: '', tags: '' })
      load()
    } catch (err) { setError(errorText(err)) }
  }

  async function importBulk(e) {
    e.preventDefault()
    setError(''); setNote('')
    const { cards: parsed, skipped } = parseBulk(bulk)
    if (!parsed.length) return setError('No valid lines found. Use the format: front :: back')
    if (parsed.length > 100) return setError('Please import at most 100 cards at a time.')
    try {
      const res = await api.post(`/decks/${id}/cards/bulk`, { cards: parsed })
      setNote(`Imported ${res.created} card${res.created === 1 ? '' : 's'}${skipped ? `, skipped ${skipped} invalid line${skipped === 1 ? '' : 's'}` : ''}.`)
      setBulk('')
      load()
    } catch (err) { setError(errorText(err)) }
  }

  async function deleteDeck() {
    if (!window.confirm(`Delete "${deck.name}" and all its cards? This cannot be undone.`)) return
    try { await api.del(`/decks/${id}`); navigate('/') } catch (err) { setError(errorText(err)) }
  }

  if (!deck) return <><ErrorBanner message={error} /><p className="muted">Loading…</p></>

  return (
    <>
      <Link to="/" className="back-link small">← All decks</Link>
      <div className="deck-header">
        <div>
          <h2>{deck.name}</h2>
          {deck.description && <p className="muted">{deck.description}</p>}
        </div>
        <div className="row wrap">
          <Link className="btn primary" to={`/review?deckId=${id}`}>Study this deck</Link>
          <button className="btn ghost danger" onClick={deleteDeck}>Delete deck</button>
        </div>
      </div>

      <ErrorBanner message={error} onClose={() => setError('')} />
      {note && <div className="note">{note}</div>}

      <div className="deck-layout">
        <aside className="deck-side">
          <form className="card stack" onSubmit={addCard}>
            <h3>Add a card</h3>
            <textarea placeholder="Front (question)" value={form.front} onChange={(e) => setForm({ ...form, front: e.target.value })} required maxLength={2000} aria-label="Front" />
            <textarea placeholder="Back (answer)" value={form.back} onChange={(e) => setForm({ ...form, back: e.target.value })} required maxLength={2000} aria-label="Back" />
            <input placeholder="Tags, comma separated (optional)" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} aria-label="Tags" />
            <div className="row between">
              <button className="btn primary">Add card</button>
              <button type="button" className="link" onClick={() => setShowBulk(!showBulk)}>{showBulk ? 'Hide bulk import' : 'Bulk import'}</button>
            </div>
          </form>

          {showBulk && (
            <form className="card stack" onSubmit={importBulk}>
              <h3>Bulk import</h3>
              <p className="muted small">One card per line as <code>front :: back</code>. Up to 100 at a time.</p>
              <textarea rows={6} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'What is HTTP status 404? :: Not Found\nWhat does DNS do? :: Maps domain names to IP addresses'} aria-label="Bulk cards" />
              <div><button className="btn primary">Import</button></div>
            </form>
          )}
        </aside>

        <section className="deck-list">
          <div className="list-head">
            <h3>Cards ({cards.length})</h3>
            <input type="search" placeholder="Search cards" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search cards" />
          </div>
          {cards.length === 0 && <p className="muted">{search ? 'No cards match your search.' : 'No cards yet.'}</p>}
          <ul className="card-list">
            {cards.map((c) => (
              <CardRow key={c._id} card={c} onSaved={load} onDeleted={load} onError={setError} />
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
