import { Link, Navigate, Route, Routes, Outlet } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import Logo from './components/Logo.jsx'
import AuthPage from './pages/AuthPage.jsx'
import Dashboard from './pages/Dashboard.jsx'
import DeckPage from './pages/DeckPage.jsx'
import ReviewPage from './pages/ReviewPage.jsx'

function Protected() {
  const { user, loading, logout } = useAuth()
  if (loading) return <p className="center muted">Loading…</p>
  if (!user) return <Navigate to="/login" replace />
  return (
    <>
      {user.isGuest && (
        <div className="demo-banner" role="status">
          You're using a demo account. Its data is deleted after 24 hours.{' '}
          {/* A plain link: /register stays open to guests, and registering replaces the guest session. */}
          <Link to="/register">Create a real account</Link>
        </div>
      )}
      <header className="topbar">
        <Link to="/" className="brand"><Logo /><span className="brand-text">Recall</span></Link>
        <div className="topbar-right">
          <span className="avatar" aria-hidden="true">{user.name.charAt(0).toUpperCase()}</span>
          <span className="muted topbar-name">{user.name}</span>
          <button className="btn ghost" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="container"><Outlet /></main>
    </>
  )
}

export default function App() {
  const { user } = useAuth()
  // Guests may still open /login and /register to switch to a real account; only real users are sent home.
  const realUser = user && !user.isGuest
  return (
    <Routes>
      <Route path="/login" element={realUser ? <Navigate to="/" replace /> : <AuthPage mode="login" />} />
      <Route path="/register" element={realUser ? <Navigate to="/" replace /> : <AuthPage mode="register" />} />
      <Route element={<Protected />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/decks/:id" element={<DeckPage />} />
        <Route path="/review" element={<ReviewPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
