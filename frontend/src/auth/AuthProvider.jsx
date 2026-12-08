import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiFetch, clearToken, getToken, setToken } from '../api'
import { AuthContext } from './AuthContext'

function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  // Only "loading" if there's a saved token we still need to verify
  const [loading, setLoading] = useState(() => Boolean(getToken()))

  // On page load, check the saved token with the backend
  useEffect(() => {
    let active = true

    if (getToken()) {
      apiFetch('/api/me')
        .then((data) => {
          if (active) setUser(data.user)
        })
        .catch(() => {
          /* a 401 is handled by the auth:expired listener below */
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }

    return () => {
      active = false
    }
  }, [])

  // Any API call that gets a 401 while logged in logs the user out
  useEffect(() => {
    const handleExpired = () => {
      clearToken()
      setUser(null)
    }
    window.addEventListener('auth:expired', handleExpired)
    return () => window.removeEventListener('auth:expired', handleExpired)
  }, [])

  const login = useCallback(async (email, password) => {
    const data = await apiFetch('/api/login', { method: 'POST', body: { email, password } })
    setToken(data.token)
    setUser(data.user)
  }, [])

  const signup = useCallback(async (details) => {
    const data = await apiFetch('/api/signup', { method: 'POST', body: details })
    setToken(data.token)
    setUser(data.user)
  }, [])

  const logout = useCallback(() => {
    clearToken()
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, signup, logout }),
    [user, loading, login, signup, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export default AuthProvider