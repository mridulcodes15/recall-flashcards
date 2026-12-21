const TOKEN_KEY = 'recall_token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details || []
  }
}

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn }

// Small fetch wrapper: adds the JWT, parses JSON, and turns the server's
// { error: { message, details } } shape into a thrown ApiError.
async function request(method, path, body) {
  const headers = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let res
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the API running?')
  }

  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = data.error || {}
    // A 401 from login/register/demo means wrong credentials, not an expired session,
    // so it must not log out whoever is signed in (e.g. a guest trying to log in).
    const isAuthAttempt = /^\/auth\/(login|register|demo)$/.test(path)
    if (res.status === 401 && token && !isAuthAttempt) onUnauthorized()
    throw new ApiError(res.status, err.message || 'Request failed', err.details)
  }
  return data
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b ?? {}),
  patch: (p, b) => request('PATCH', p, b),
  del: (p) => request('DELETE', p),
}

// Joins field-level validation messages into one readable string.
export function errorText(err) {
  if (err instanceof ApiError && err.details.length) {
    return err.details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).join(' · ')
  }
  return err.message || 'Something went wrong'
}
