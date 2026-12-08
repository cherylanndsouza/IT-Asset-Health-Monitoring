import { useCallback, useState } from 'react'
import './App.css'
import { useAuth } from './auth/useAuth'
import BackendStatus from './components/BackendStatus'
import DeviceInfo from './components/DeviceInfo'
import LocalAssistant from './components/LocalAssistant'
import Metrics from './components/Metrics'
import AlertsHistory from './components/AlertsHistory'

function App() {
  const { user, logout } = useAuth()
  const [deviceInfo, setDeviceInfo] = useState(null)
  const [metricsStatus, setMetricsStatus] = useState('loading')
  const [assistantOpen, setAssistantOpen] = useState(false)

  const handleMetricsLoaded = useCallback(() => {
    setMetricsStatus('ready')
  }, [])

  const handleMetricsError = useCallback(() => {
    setMetricsStatus('error')
  }, [])

  return (
    <main className="app">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Asset Pulse dashboard">
          <span className="brand-mark" aria-hidden="true">AP</span>
          <span className="brand-name">ASSET<span>PULSE</span></span>
        </a>
        <div className="topbar-meta">
          <span className="live-indicator"><span />LIVE MONITORING</span>
          <span className="topbar-divider" />
          <span className="topbar-user" title={user?.email}>{user?.name}</span>
          <button className="logout-button" type="button" onClick={logout}>
            LOG OUT
          </button>
        </div>
      </header>

      <section className="page-heading" aria-labelledby="page-title">
        <div>
          <p className="eyebrow">IT ASSET HEALTH MONITOR</p>
          <h1 id="page-title">System overview<span className="heading-period">.</span></h1>
          <p className="page-description">
            A real-time snapshot of your device health and performance.
          </p>
        </div>
        <BackendStatus />
      </section>

      <div className="dashboard-grid">
        <DeviceInfo onInfoLoaded={setDeviceInfo} />
        <Metrics onMetricsLoaded={handleMetricsLoaded} onMetricsError={handleMetricsError} />
      </div>
       <AlertsHistory />

      <div className="assistant-launcher">
        <LocalAssistant
          metricsStatus={metricsStatus}
          deviceInfo={deviceInfo}
          isOpen={assistantOpen}
          onClose={() => setAssistantOpen(false)}
        />
        <button
          className="assistant-toggle"
          type="button"
          aria-expanded={assistantOpen}
          aria-controls="pc-assistant"
          onClick={() => setAssistantOpen((open) => !open)}
        >
          <span aria-hidden="true">{assistantOpen ? '×' : '✦'}</span>
          {assistantOpen ? 'Close assistant' : 'Ask about this PC'}
        </button>
      </div>

      <footer className="app-footer">
        <span>ASSET PULSE <span className="footer-separator">/</span> LOCAL DEVICE</span>
        <span>HEALTH MONITORING SYSTEM</span>
      </footer>
    </main>
  )
}

export default App