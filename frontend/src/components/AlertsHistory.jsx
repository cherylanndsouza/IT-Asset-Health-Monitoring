import { useEffect, useState } from 'react'
import { apiFetch } from '../api'
import { formatSpeed } from '../format'

const REFRESH_SECONDS = 15

const show = (value, suffix = '') => (value == null ? '—' : `${Math.round(value)}${suffix}`)
const formatTime = (iso) => iso.replace('T', ' ')

function ScoreChart({ points }) {
  const data = points.filter((point) => point.score != null)
  if (data.length < 2) {
    return (
      <p className="loading-message">
        Not enough data yet. The chart needs at least 2 saved readings (one is saved every minute).
      </p>
    )
  }

  const W = 600
  const H = 170
  const L = 34
  const R = 12
  const T = 12
  const B = 24
  const x = (index) => L + (index * (W - L - R)) / (data.length - 1)
  const y = (score) => T + (1 - score / 100) * (H - T - B)

  const scores = data.map((point) => point.score)
  const latest = scores[scores.length - 1]
  const line = data.map((point, index) => `${x(index)},${y(point.score)}`).join(' ')

  return (
    <>
      <p className="chart-summary">
        Latest <strong>{latest}</strong> · Lowest {Math.min(...scores)} · Highest{' '}
        {Math.max(...scores)} · last {data.length} readings
      </p>
      <svg
        className="score-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Health score over time. Latest score ${latest} out of 100.`}
      >
        {[100, 80, 60, 0].map((level) => (
          <g key={level}>
            <line
              className={level === 80 || level === 60 ? 'chart-threshold' : 'chart-grid'}
              x1={L}
              x2={W - R}
              y1={y(level)}
              y2={y(level)}
            />
            <text className="chart-label" x={L - 6} y={y(level) + 3} textAnchor="end">
              {level}
            </text>
          </g>
        ))}
        <polyline className="chart-line" points={line} />
        <circle className="chart-dot" cx={x(data.length - 1)} cy={y(latest)} r="3.5" />
        <text className="chart-label" x={L} y={H - 6}>{data[0].timestamp.slice(11, 16)}</text>
        <text className="chart-label" x={W - R} y={H - 6} textAnchor="end">
          {data[data.length - 1].timestamp.slice(11, 16)}
        </text>
      </svg>
    </>
  )
}

function AlertsHistory() {
  const [tab, setTab] = useState('alerts')
  const [alerts, setAlerts] = useState([])
  const [history, setHistory] = useState([])
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const load = async () => {
      try {
        const [alertData, historyData] = await Promise.all([
          apiFetch('/api/alerts?limit=15'),
          apiFetch('/api/history?limit=60'),
        ])
        setAlerts(alertData.alerts)
        setHistory(historyData.history)
        setError('')
      } catch {
        setError('Could not load alerts and history.')
      } finally {
        setLoaded(true)
      }
    }

    load()
    const timer = setInterval(load, REFRESH_SECONDS * 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <section className="panel activity-panel">
      <header className="panel-header">
        <div>
          <p className="panel-kicker">ACTIVITY</p>
          <h2>Alerts and history</h2>
        </div>
        <div className="tab-row" role="tablist">
          {[
            ['alerts', 'Alerts'],
            ['history', 'History'],
            ['trend', 'Trend'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              className="tab-button"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {error && <p className="error-message">{error}</p>}
      {!loaded && !error && <p className="loading-message">Loading…</p>}

      {loaded && tab === 'alerts' && (
        alerts.length === 0 ? (
          <p className="loading-message">No alerts yet. Alerts appear when a reading crosses a limit.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>TIME</th><th>SEVERITY</th><th>TYPE</th><th>MESSAGE</th></tr>
              </thead>
              <tbody>
                {alerts.map((alert) => (
                  <tr key={alert.alert_id}>
                    <td>{formatTime(alert.created_at)}</td>
                    <td className={`severity-${alert.severity}`}>{alert.severity.toUpperCase()}</td>
                    <td>{alert.alert_type}</td>
                    <td className="wrap">{alert.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {loaded && tab === 'history' && (
        history.length === 0 ? (
          <p className="loading-message">No saved readings yet. One is saved every minute.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>TIME</th><th>CPU</th><th>RAM</th><th>STORAGE</th>
                  <th>BATTERY</th><th>PAGE FILE</th><th>NET ↓</th><th>SCORE</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 10).map((row) => (
                  <tr key={row.timestamp}>
                    <td>{formatTime(row.timestamp)}</td>
                    <td>{show(row.cpu_usage, '%')}</td>
                    <td>{show(row.ram_usage, '%')}</td>
                    <td>{show(row.storage_usage, '%')}</td>
                    <td>{show(row.battery_percent, '%')}</td>
                    <td>{show(row.swap_usage, '%')}</td>
                    <td>{formatSpeed(row.net_down_kbps)}</td>
                    <td>{row.score != null ? `${row.score} · ${row.status}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {loaded && tab === 'trend' && <ScoreChart points={[...history].reverse()} />}
    </section>
  )
}

export default AlertsHistory