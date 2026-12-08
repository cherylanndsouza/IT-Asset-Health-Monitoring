import { useEffect, useState } from 'react'

const requestHealth = async () => {
  const response = await fetch('/api/health')

  if (!response.ok) {
    throw new Error(`Server responded with ${response.status}`)
  }

  return response.json()
}

function BackendStatus() {
  // status can be: "checking", "connected", or "disconnected"
  const [status, setStatus] = useState('checking')
  const [message, setMessage] = useState('')

  const handleHealthResult = (data) => {
    setStatus('connected')
    setMessage(data.message)
  }

  const handleHealthError = () => {
    setStatus('disconnected')
    setMessage('Could not reach the Flask backend. Is it running?')
  }

  const checkBackend = () => {
    setStatus('checking')
    setMessage('')
    requestHealth().then(handleHealthResult).catch(handleHealthError)
  }

  // Run the check once when the page first loads
  useEffect(() => {
    let isMounted = true

    requestHealth()
      .then((data) => {
        if (isMounted) {
          setStatus('connected')
          setMessage(data.message)
        }
      })
      .catch(() => {
        if (isMounted) {
          setStatus('disconnected')
          setMessage('Could not reach the Flask backend. Is it running?')
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  return (
    <section className="connection-panel" aria-label="Backend connection status">
      <span className={`connection-dot status-${status}`} aria-hidden="true" />
      <div className="connection-copy">
        <span className="connection-label">BACKEND CONNECTION</span>
        <strong className="connection-value">
          {status === 'checking' && 'Checking...'}
          {status === 'connected' && 'Connected'}
          {status === 'disconnected' && 'Disconnected'}
        </strong>
        {message && <p className="connection-message">{message}</p>}
      </div>
      <button
        className="connection-refresh"
        type="button"
        onClick={checkBackend}
        disabled={status === 'checking'}
      >
        {status === 'checking' ? 'Checking' : 'Refresh'}
      </button>
    </section>
  )
}

export default BackendStatus