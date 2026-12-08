const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/

export function validateName(value) {
  const name = value.trim().replace(/\s+/g, ' ')
  if (!name) return 'Name is required.'
  if (name.length < 2) return 'Name must be at least 2 characters.'
  if (name.length > 50) return 'Name must be 50 characters or fewer.'
  if (!/^\p{L}[\p{L}\p{M} .'-]*$/u.test(name)) {
    return 'Name can only contain letters, spaces, apostrophes, dots and hyphens.'
  }
  return ''
}

export function validateEmail(value) {
  const email = value.trim()
  if (!email) return 'Email is required.'
  if (email.length > 254 || email.includes('..') || !EMAIL_RE.test(email)) {
    return 'Enter a valid email address.'
  }
  return ''
}

export function getPasswordChecks(password) {
  return [
    { id: 'length', label: '8 to 64 characters', ok: password.length >= 8 && password.length <= 64 },
    { id: 'upper', label: 'One uppercase letter', ok: /[A-Z]/.test(password) },
    { id: 'lower', label: 'One lowercase letter', ok: /[a-z]/.test(password) },
    { id: 'number', label: 'One number', ok: /[0-9]/.test(password) },
    { id: 'special', label: 'One special character', ok: /[^A-Za-z0-9\s]/.test(password) },
  ]
}

export function getPasswordStrength(password) {
  if (!password) return { level: 0, label: '' }
  const passed = getPasswordChecks(password).filter((check) => check.ok).length
  if (passed <= 2) return { level: 1, label: 'Weak' }
  if (passed === 3) return { level: 2, label: 'Fair' }
  if (passed === 4) return { level: 3, label: 'Good' }
  return { level: 4, label: 'Strong' }
}

export function validatePassword(password) {
  if (!password) return 'Password is required.'
  if (password.length < 8) return 'Password must be at least 8 characters.'
  if (password.length > 64) return 'Password must be 64 characters or fewer.'
  if (/\s/.test(password)) return 'Password cannot contain spaces.'
  if (!/[A-Z]/.test(password)) return 'Password needs at least one uppercase letter.'
  if (!/[a-z]/.test(password)) return 'Password needs at least one lowercase letter.'
  if (!/[0-9]/.test(password)) return 'Password needs at least one number.'
  if (!/[^A-Za-z0-9\s]/.test(password)) return 'Password needs at least one special character.'
  return ''
}

// Login only checks that something was typed. It never reveals password rules.
export function validateLoginPassword(password) {
  return password ? '' : 'Password is required.'
}

export function validateConfirm(password, confirm) {
  if (!confirm) return 'Please confirm your password.'
  if (password !== confirm) return 'Passwords do not match.'
  return ''
}