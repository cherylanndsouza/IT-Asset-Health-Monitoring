import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { validateEmail, validateLoginPassword } from '../validation'
import './Auth.css'

function Login() {
  const { login } = useAuth()
  const [values, setValues] = useState({ email: '', password: '' })
  const [touched, setTouched] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState('')

  const errors = {
    email: validateEmail(values.email),
    password: validateLoginPassword(values.password),
  }
  const shownError = (field) => (touched[field] ? errors[field] : '')

  const handleChange = (event) => {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setServerError('')
  }

  const handleBlur = (event) => {
    const { name } = event.target
    setTouched((current) => ({ ...current, [name]: true }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setTouched({ email: true, password: true })
    if (errors.email || errors.password || submitting) return

    setSubmitting(true)
    setServerError('')
    try {
      await login(values.email.trim(), values.password)
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Login failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">AP</span>
          <span className="auth-brand-name">ASSET<span>PULSE</span></span>
        </div>

        <p className="auth-eyebrow">WELCOME BACK</p>
        <h1 id="login-title">Log in<span className="auth-period">.</span></h1>
        <p className="auth-subtitle">Sign in to view your device health dashboard.</p>

        {serverError && <p className="auth-alert" role="alert">{serverError}</p>}

        <form noValidate onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={values.email}
              onChange={handleChange}
              onBlur={handleBlur}
              aria-invalid={Boolean(shownError('email'))}
              aria-describedby="login-email-error"
            />
            <p className="auth-error" id="login-email-error">{shownError('email')}</p>
          </div>

          <div className="auth-field">
            <label htmlFor="login-password">Password</label>
            <div className="auth-password">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Your password"
                value={values.password}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(shownError('password'))}
                aria-describedby="login-password-error"
              />
              <button
                type="button"
                className="auth-toggle"
                onClick={() => setShowPassword((show) => !show)}
                aria-pressed={showPassword}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <p className="auth-error" id="login-password-error">{shownError('password')}</p>
          </div>

          <button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="auth-switch">
          New here? <Link to="/signup">Create an account</Link>
        </p>
      </section>
    </main>
  )
}

export default Login