const TOKEN_KEY = 'assetpulse_token'

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export const setToken = (token) => {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    /* storage unavailable: user will need to log in again after a refresh */
  }
}

export const clearToken = () => {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

export class ApiError extends Error {
  constructor(message, status, fieldErrors) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors || {}
  }
}

// fetch wrapper: adds the login token, sends JSON, and throws ApiError on failure
export async function apiFetch(path, options = {}) {
  const token = getToken()
  const hasBody = options.body !== undefined
  const headers = { ...(options.headers || {}) }
  if (hasBody) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(path, {
      ...options,
      headers,
      body: hasBody ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError('Could not reach the server. Is the backend running?', 0)
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    // A logged-in user got a 401: the session expired or is invalid
    if (response.status === 401 && token) {
      window.dispatchEvent(new Event('auth:expired'))
    }
    throw new ApiError(
      data?.error || `Request failed (${response.status}).`,
      response.status,
      data?.errors,
    )
  }

  return data
}