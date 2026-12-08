import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api'
import { useAuth } from '../auth/useAuth'
import {
  getPasswordChecks,
  getPasswordStrength,
  validateConfirm,
  validateEmail,
  validateName,
  validatePassword,
} from '../validation'
import './Auth.css'

const FIELDS = ['name', 'email', 'password', 'confirmPassword']

function Signup() {
  const { signup } = useAuth()
  const [values, setValues] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const [touched, setTouched] = useState({})
  const [serverErrors, setServerErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const errors = {
    name: validateName(values.name),
    email: validateEmail(values.email),
    password: validatePassword(values.password),
    confirmPassword: validateConfirm(values.password, values.confirmPassword),
  }
  const shownError = (field) =>
    touched[field] ? errors[field] || serverErrors[field] || '' : ''

  const checks = getPasswordChecks(values.password)
  const strength = getPasswordStrength(values.password)

  const handleChange = (event) => {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setServerErrors((current) => ({ ...current, [name]: '' }))
    setServerError('')
  }

  const handleBlur = (event) => {
    const { name } = event.target
    setTouched((current) => ({ ...current, [name]: true }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setTouched({ name: true, email: true, password: true, confirmPassword: true })
    if (FIELDS.some((field) => errors[field]) || submitting) return

    setSubmitting(true)
    setServerError('')
    try {
      await signup({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        confirmPassword: values.confirmPassword,
      })
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setServerErrors(error.fieldErrors)
      } else {
        setServerError(error instanceof Error ? error.message : 'Signup failed. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="signup-title">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">AP</span>
          <span className="auth-brand-name">ASSET<span>PULSE</span></span>
        </div>

        <p className="auth-eyebrow">GET STARTED</p>
        <h1 id="signup-title">Create account<span className="auth-period">.</span></h1>
        <p className="auth-subtitle">Register to monitor your device health.</p>

        {serverError && <p className="auth-alert" role="alert">{serverError}</p>}

        <form noValidate onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="signup-name">Full name</label>
            <input
              id="signup-name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Your name"
              maxLength={60}
              value={values.name}
              onChange={handleChange}
              onBlur={handleBlur}
              aria-invalid={Boolean(shownError('name'))}
              aria-describedby="signup-name-error"
            />
            <p className="auth-error" id="signup-name-error">{shownError('name')}</p>
          </div>

          <div className="auth-field">
            <label htmlFor="signup-email">Email</label>
            <input
              id="signup-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={values.email}
              onChange={handleChange}
              onBlur={handleBlur}
              aria-invalid={Boolean(shownError('email'))}
              aria-describedby="signup-email-error"
            />
            <p className="auth-error" id="signup-email-error">{shownError('email')}</p>
          </div>

          <div className="auth-field">
            <label htmlFor="signup-password">Password</label>
            <div className="auth-password">
              <input
                id="signup-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Create a password"
                maxLength={64}
                value={values.password}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(shownError('password'))}
                aria-describedby="signup-password-error signup-password-rules"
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
            <p className="auth-error" id="signup-password-error">{shownError('password')}</p>

            <div className="auth-strength" aria-live="polite">
              <div className={`auth-strength-bar level-${strength.level}`} aria-hidden="true">
                <span /><span /><span /><span />
              </div>
              <span className="auth-strength-label">{strength.label}</span>
            </div>
            <ul className="auth-rules" id="signup-password-rules">
              {checks.map((check) => (
                <li key={check.id} className={check.ok ? 'ok' : ''}>
                  <span aria-hidden="true">{check.ok ? '✓' : '○'}</span>
                  {check.label}
                </li>
              ))}
            </ul>
          </div>

          <div className="auth-field">
            <label htmlFor="signup-confirm">Confirm password</label>
            <input
              id="signup-confirm"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Repeat your password"
              maxLength={64}
              value={values.confirmPassword}
              onChange={handleChange}
              onBlur={handleBlur}
              aria-invalid={Boolean(shownError('confirmPassword'))}
              aria-describedby="signup-confirm-error"
            />
            <p className="auth-error" id="signup-confirm-error">{shownError('confirmPassword')}</p>
          </div>

          <button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </section>
    </main>
  )
}

export default Signup