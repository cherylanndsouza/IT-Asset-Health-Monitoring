import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'

// Dashboard: only for logged-in users
export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <p className="auth-loading">Checking your session…</p>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return children
}

// Login and signup pages: logged-in users go straight to the dashboard
export function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth()

  if (loading) return <p className="auth-loading">Checking your session…</p>
  if (user) return <Navigate to="/" replace />
  return children
}