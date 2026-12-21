import { Link, Navigate, Route, Routes, Outlet } from 'react-router-dom'
import { useAuth } from './auth.jsx'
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
      <header className="topbar">
        <Link to="/" className="brand">Recall</Link>
        <div className="topbar-right">
          <span className="muted">{user.name}</span>
          <button className="btn ghost" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="container"><Outlet /></main>
    </>
  )
}

export default function App() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <AuthPage mode="login" />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <AuthPage mode="register" />} />
      <Route element={<Protected />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/decks/:id" element={<DeckPage />} />
        <Route path="/review" element={<ReviewPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
