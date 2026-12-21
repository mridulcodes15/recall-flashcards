import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(tokenStore.get()))

  const logout = useCallback(() => {
    tokenStore.clear()
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    if (!tokenStore.get()) return
    api.get('/auth/me').then((d) => setUser(d.user)).catch(logout).finally(() => setLoading(false))
  }, [logout])

  const authenticate = useCallback(async (mode, payload) => {
    const data = await api.post(`/auth/${mode}`, payload)
    tokenStore.set(data.token)
    setUser(data.user)
  }, [])

  // "Try the demo": the server creates a 24-hour guest account with a sample deck.
  const startDemo = useCallback(async () => {
    const data = await api.post('/auth/demo')
    tokenStore.set(data.token)
    setUser(data.user)
  }, [])

  const value = useMemo(
    () => ({ user, loading, authenticate, startDemo, logout }),
    [user, loading, authenticate, startDemo, logout]
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
