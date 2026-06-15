import './styles.css'

const STATUS_COLORS = {
  healthy: 'var(--status-healthy, #22c55e)',
  degraded: 'var(--status-degraded, #eab308)',
  down: 'var(--status-down, #ef4444)',
  idle: 'var(--status-idle, #6b7280)',
}

function ServiceStatusBar({ services, incidents, onSelectService, onShowIncidents }) {
  const incidentCount = incidents?.length || 0

  return (
    <div className="service-status-bar">
      <div className="status-bar__services">
        {services.map((svc) => (
          <button
            key={svc.name}
            className="status-bar__item"
            onClick={() => onSelectService(svc.name)}
            title={`${svc.display_name}: ${svc.status} (${svc.response_time_ms}ms)`}
          >
            <span
              className={`status-dot ${svc.status !== 'healthy' && svc.status !== 'idle' ? 'status-dot--pulse' : ''}`}
              style={{ background: STATUS_COLORS[svc.status] || STATUS_COLORS.idle }}
            />
            <span className="status-bar__label">{svc.display_name}</span>
          </button>
        ))}
      </div>
      <button className="status-bar__incidents-btn" onClick={onShowIncidents}>
        장애이력 {incidentCount > 0 && <span className="incident-badge">{incidentCount}</span>}
      </button>
    </div>
  )
}

export default ServiceStatusBar
