import { useEffect, useState } from 'react'
import { apiFetch } from '../api'

function DeviceInfo({ onInfoLoaded }) {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')

  // Device info doesn't change, so we load it only once
  useEffect(() => {
    const loadInfo = async () => {
      try {
        const data = await apiFetch('/api/device-info')
        setInfo(data)
        onInfoLoaded(data)
      } catch {
        setError('Could not load device information.')
      }
    }

    loadInfo()
  }, [onInfoLoaded])

  return (
    <section className="panel device-panel">
      <header className="panel-header">
        <div>
          <p className="panel-kicker">DEVICE PROFILE</p>
          <h2>Device information</h2>
        </div>
        <span className="panel-tag">LOCAL HOST</span>
      </header>

      {error && <p className="error-message">{error}</p>}
      {!info && !error && <p className="loading-message">Loading device profile...</p>}

      {info && (
        <table className="info-table">
          <tbody>
            <tr>
              <th>Device ID</th>
              <td>#{info.device_id}</td>
            </tr>
            <tr>
              <th>Hostname</th>
              <td>{info.hostname}</td>
            </tr>
            <tr>
              <th>Operating system</th>
              <td>{info.os} {info.os_release}</td>
            </tr>
            <tr>
              <th>OS version</th>
              <td>{info.os_version}</td>
            </tr>
            <tr>
              <th>Architecture</th>
              <td>{info.architecture}</td>
            </tr>
            <tr>
              <th>Processor</th>
              <td>{info.processor}</td>
            </tr>
            <tr>
              <th>CPU cores</th>
              <td>
                {info.physical_cores} physical / {info.logical_cores} logical
              </td>
            </tr>
          </tbody>
        </table>
      )}
    </section>
  )
}

export default DeviceInfo