import './styles.css'

const STATUS_LABELS = {
  healthy: '정상',
  degraded: '저하',
  down: '장애',
  idle: '유휴',
}

function ServiceDetailPanel({ service, incidents, onClose, showIncidentsOnly }) {
  const filteredIncidents = showIncidentsOnly
    ? incidents
    : incidents?.filter((inc) => inc.service === service?.name) || []

  const title = showIncidentsOnly ? '장애이력' : service?.display_name

  return (
    <div className="service-detail-panel">
      <div className="service-detail-header">
        <h2>{title}</h2>
        <button className="sdp-btn-close" onClick={onClose}>&times;</button>
      </div>

      <div className="service-detail-body">
        {!showIncidentsOnly && service && (
          <div className="sdp-section">
            <h3>상태</h3>
            <div className="sdp-status-row">
              <span className={`sdp-badge sdp-badge--${service.status}`}>
                {STATUS_LABELS[service.status] || service.status}
              </span>
              <span className="sdp-response-time">{service.response_time_ms}ms</span>
            </div>
            {service.detail && (
              <div className="sdp-detail-text">{service.detail}</div>
            )}
          </div>
        )}

        <div className="sdp-section">
          <h3>{showIncidentsOnly ? '전체 이력' : '최근 인시던트'}</h3>
          {filteredIncidents.length === 0 ? (
            <div className="sdp-empty">인시던트 이력이 없습니다.</div>
          ) : (
            <div className="sdp-incident-list">
              {filteredIncidents.map((inc, idx) => (
                <div key={idx} className="sdp-incident">
                  <div className="sdp-incident-header">
                    <span className="sdp-incident-service">{inc.display_name}</span>
                    <span className="sdp-incident-time">
                      {new Date(inc.timestamp).toLocaleString('ko-KR')}
                    </span>
                  </div>
                  <div className="sdp-incident-change">
                    <span className={`sdp-badge sdp-badge--${inc.prev_status}`}>
                      {STATUS_LABELS[inc.prev_status] || inc.prev_status}
                    </span>
                    <span className="sdp-arrow">&rarr;</span>
                    <span className={`sdp-badge sdp-badge--${inc.new_status}`}>
                      {STATUS_LABELS[inc.new_status] || inc.new_status}
                    </span>
                  </div>
                  {inc.detail && <div className="sdp-incident-detail">{inc.detail}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        {!showIncidentsOnly && (
          <div className="sdp-section">
            <h3>로그</h3>
            <div className="sdp-empty">Docker 로그 연동 예정</div>
          </div>
        )}
      </div>
    </div>
  )
}

export default ServiceDetailPanel
