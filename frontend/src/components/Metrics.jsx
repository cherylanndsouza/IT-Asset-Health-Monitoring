import { useEffect, useState } from 'react'
import { apiFetch } from '../api'
import { formatSpeed, formatUptime } from '../format'

const REFRESH_SECONDS = 5

function Metric({ label, icon, valueText, unitText, percent, detail, secondary }) {
  const hasBar = percent != null
  const width = hasBar ? Math.min(100, Math.max(0, percent)) : 0
  return (
    <article className="metric">
      <div className="metric-heading">
        <h3>{label}</h3>
        <span className="metric-icon" aria-hidden="true">{icon}</span>
      </div>
      <div className="metric-value-row">
        <span className="metric-value">{valueText}</span>
        {unitText && <span className="metric-unit">{unitText}</span>}
      </div>
      {hasBar && (
        <div
          className="bar"
          role="progressbar"
          aria-label={label}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={width}
        >
          <div className="bar-fill" style={{ width: `${width}%` }} />
        </div>
      )}
      <p className="metric-detail">
        <span>{detail}</span>
        {secondary && <span>{secondary}</span>}
      </p>
    </article>
  )
}

function HealthCard({ health }) {
  const tone = health.status.toLowerCase()
  return (
    <article className="metric metric-health">
      <div className="metric-heading">
        <h3>Overall health score</h3>
        <span className={`health-chip health-${tone}`}>{health.status.toUpperCase()}</span>
      </div>
      <div className="metric-value-row">
        <span className="metric-value">{health.score}</span>
        <span className="metric-unit">/ 100</span>
      </div>
      <div
        className="bar"
        role="progressbar"
        aria-label="Health score"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow={health.score}
      >
        <div className={`bar-fill health-fill-${tone}`} style={{ width: `${health.score}%` }} />
      </div>
      {health.issues.length === 0 ? (
        <p className="metric-detail"><span>No issues detected right now.</span></p>
      ) : (
        <ul className="health-issues">
          {health.issues.map((issue) => <li key={issue}>{issue}</li>)}
        </ul>
      )}
    </article>
  )
}

function CoresCard({ cores }) {
  if (!cores || cores.length === 0) return null
  return (
    <article className="metric metric-wide">
      <div className="metric-heading">
        <h3>CPU cores</h3>
        <span className="metric-icon" aria-hidden="true">{cores.length}</span>
      </div>
      <div className="core-grid">
        {cores.map((value, index) => (
          <div className="core" key={index}>
            <span>C{index}</span>
            <div
              className="bar"
              role="progressbar"
              aria-label={`Core ${index} usage`}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={value}
            >
              <div className="bar-fill" style={{ width: `${Math.min(100, value)}%` }} />
            </div>
            <span className="core-value">{Math.round(value)}%</span>
          </div>
        ))}
      </div>
    </article>
  )
}

function ProcessesCard({ processes }) {
  const [sortBy, setSortBy] = useState('memory')
  if (!processes) return null
  const rows = sortBy === 'memory' ? processes.by_memory : processes.by_cpu

  return (
    <article className="metric metric-wide">
      <div className="metric-heading">
        <h3>Top apps (grouped by name)</h3>
        <div className="tab-row" role="tablist">
          <button
            type="button"
            role="tab"
            className="tab-button"
            aria-selected={sortBy === 'memory'}
            onClick={() => setSortBy('memory')}
          >
            Memory
          </button>
          <button
            type="button"
            role="tab"
            className="tab-button"
            aria-selected={sortBy === 'cpu'}
            onClick={() => setSortBy('cpu')}
          >
            CPU
          </button>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="loading-message">Process data is not available yet.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>APP</th><th>CPU</th><th>MEMORY (APPROX.)</th></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name}>
                  <td className="wrap">
                    {row.name}{row.count > 1 ? ` ×${row.count}` : ''}
                  </td>
                  <td>{row.cpu_percent}%</td>
                  <td>{row.memory_mb.toLocaleString()} MB</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  )
}

function Metrics({ onMetricsLoaded, onMetricsError }) {
  const [metrics, setMetrics] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const loadMetrics = async () => {
      try {
        const data = await apiFetch('/api/metrics')
        setMetrics(data)
        onMetricsLoaded(data)
        setError('')
      } catch {
        setError('Could not load metrics. Is the backend running?')
        onMetricsError()
      }
    }

    loadMetrics()
    const timer = setInterval(loadMetrics, REFRESH_SECONDS * 1000)

    return () => clearInterval(timer)
  }, [onMetricsLoaded, onMetricsError])

  const battery = metrics?.battery
  const swap = metrics?.swap
  const uptime = metrics?.uptime
  const network = metrics?.network
  const diskIo = metrics?.disk_io

  return (
    <section className="panel metrics-panel">
      <header className="panel-header">
        <div>
          <p className="panel-kicker">PERFORMANCE</p>
          <h2>Resource utilization</h2>
        </div>
        <span className="panel-tag">REFRESH · {REFRESH_SECONDS}S</span>
      </header>

      {error && <p className="error-message">{error}</p>}
      {!metrics && !error && <p className="loading-message">Collecting live metrics...</p>}

      {metrics && (
        <div className="metrics">
          <div className="metrics-grid">
            <HealthCard health={metrics.health} />
            <Metric
              label="Processor"
              icon="CPU"
              valueText={`${metrics.cpu.usage_percent}%`}
              unitText="in use"
              percent={metrics.cpu.usage_percent}
              detail="CPU load"
              secondary={
                metrics.cpu.frequency_mhz
                  ? `${metrics.cpu.frequency_mhz} MHz`
                  : 'Frequency unavailable'
              }
            />
            <Metric
              label="Memory"
              icon="RAM"
              valueText={`${metrics.ram.usage_percent}%`}
              unitText="in use"
              percent={metrics.ram.usage_percent}
              detail={`${metrics.ram.used_gb} GB used`}
              secondary={`${metrics.ram.total_gb} GB total`}
            />
            {metrics.storage.map((drive) => (
              <Metric
                key={drive.drive}
                label={`Storage · ${drive.drive}`}
                icon="SSD"
                valueText={`${drive.usage_percent}%`}
                unitText="in use"
                percent={drive.usage_percent}
                detail={`${drive.used_gb} GB used`}
                secondary={`${drive.free_gb} GB free`}
              />
            ))}
            <Metric
              label="Battery"
              icon="BAT"
              valueText={battery ? `${battery.percent}%` : 'N/A'}
              unitText={battery ? 'charge' : ''}
              percent={battery ? battery.percent : 0}
              detail={
                battery ? (battery.plugged_in ? 'Plugged in' : 'On battery') : 'No battery detected'
              }
              secondary={battery?.minutes_left ? `${battery.minutes_left} min left` : ''}
            />
            <Metric
              label="Page file"
              icon="PGF"
              valueText={swap ? `${swap.usage_percent}%` : 'N/A'}
              unitText={swap ? 'in use' : ''}
              percent={swap ? swap.usage_percent : 0}
              detail={swap ? `${swap.used_gb} GB used` : 'Not available'}
              secondary={swap ? `${swap.total_gb} GB total` : ''}
            />
            <Metric
              label="Network"
              icon="NET"
              valueText={formatSpeed(network?.down_kbps)}
              unitText="download"
              detail={`Upload ${formatSpeed(network?.up_kbps)}`}
              secondary={
                network?.total_down_gb != null
                  ? `${network.total_down_gb} GB received since boot`
                  : ''
              }
            />
            <Metric
              label="Disk activity"
              icon="I/O"
              valueText={formatSpeed(diskIo?.read_kbps)}
              unitText="read"
              detail={`Write ${formatSpeed(diskIo?.write_kbps)}`}
            />
            <Metric
              label="Uptime"
              icon="UPT"
              valueText={uptime ? formatUptime(uptime.seconds) : 'N/A'}
              detail={uptime ? `Since ${uptime.boot_time.replace('T', ' ')}` : 'Not available'}
              secondary={uptime && uptime.days >= 7 ? 'Restart recommended' : ''}
            />
            <CoresCard cores={metrics.per_core} />
            <ProcessesCard processes={metrics.processes} />
          </div>
          <div className="metrics-footer">
            <span>Last updated <strong>{metrics.timestamp}</strong></span>
            <span>Polling every {REFRESH_SECONDS} seconds</span>
          </div>
        </div>
      )}
    </section>
  )
}

export default Metrics