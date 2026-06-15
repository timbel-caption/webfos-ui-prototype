import { useState, useEffect, useCallback } from 'react'
import { getChannelLogo } from '../../assets/channelLogos'
import { fetchHostHealth } from '../../services/adminApi'
import ParticipantList from '../ParticipantList'
import './styles.css'

const IconClose = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
  </svg>
)

const IconStar = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none">
    <circle cx="12" cy="12" r="5" />
  </svg>
)

const IconWarning = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
)

const IconRefresh = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
)

function getVariantStatus(variant, liveStatuses) {
  const s = liveStatuses?.find(ls => ls.variant === variant)
  if (!s || !s.is_room_active) return { status: 'offline', roomName: null, participants: 0 }
  return {
    status: s.num_participants > 0 ? 'live' : 'standby',
    roomName: s.room_name,
    participants: s.num_participants || 0,
  }
}

const STATUS_LABEL = { live: '방송중', standby: '대기', offline: '오프라인' }
const STATUS_ICON = { live: '●', standby: '○', offline: '○' }

function getUsageColor(percent) {
  if (percent >= 80) return 'var(--error, #ef4444)'
  if (percent >= 60) return 'var(--warning, #eab308)'
  return '#22c55e'
}

function formatMbToGb(mb) {
  return (mb / 1024).toFixed(1)
}

function ProgressBar({ percent, label }) {
  return (
    <div className="dcp-metric-row">
      <div className="dcp-metric-info">
        <span className="dcp-metric-label">{label}</span>
        <span className="dcp-metric-value">{percent.toFixed(1)}%</span>
      </div>
      <div className="dcp-progress-bar">
        <div
          className="dcp-progress-fill"
          style={{ width: `${Math.min(percent, 100)}%`, backgroundColor: getUsageColor(percent) }}
        />
      </div>
    </div>
  )
}

function HealthSection({ hostUrl, activeTab, channelId }) {
  const [healthData, setHealthData] = useState(null)
  const [healthLoading, setHealthLoading] = useState(false)
  const [healthError, setHealthError] = useState(null)

  const fetchHealth = useCallback(async () => {
    if (!hostUrl) return
    setHealthLoading(true)
    setHealthError(null)
    try {
      const data = await fetchHostHealth(hostUrl)
      setHealthData(data)
    } catch (err) {
      setHealthError(err.message || '호스트에 연결할 수 없습니다')
      setHealthData(null)
    } finally {
      setHealthLoading(false)
    }
  }, [hostUrl])

  useEffect(() => {
    setHealthData(null)
    setHealthError(null)
    fetchHealth()
  }, [fetchHealth, activeTab, channelId])

  if (!hostUrl) {
    return (
      <div className="dcp-section dcp-health-section">
        <div className="dcp-health-header">
          <h3>호스트 상태</h3>
        </div>
        <div className="dcp-empty">호스트 URL이 설정되지 않았습니다</div>
      </div>
    )
  }

  return (
    <div className="dcp-section dcp-health-section">
      <div className="dcp-health-header">
        <h3>호스트 상태</h3>
        <div className="dcp-health-actions">
          {healthData?.timestamp && (
            <span className="dcp-health-timestamp">
              {new Date(healthData.timestamp).toLocaleTimeString('ko-KR')}
            </span>
          )}
          <button className="dcp-btn-refresh" onClick={fetchHealth} disabled={healthLoading} title="새로고침">
            <IconRefresh />
          </button>
        </div>
      </div>

      {healthLoading && !healthData && (
        <div className="dcp-health-loading">조회 중...</div>
      )}

      {healthError && (
        <div className="dcp-health-error">
          <span>호스트에 연결할 수 없습니다</span>
          <button className="dcp-btn-refresh" onClick={fetchHealth} title="재시도">
            <IconRefresh />
          </button>
        </div>
      )}

      {healthData && (
        <div className="dcp-health-content">
          {/* System info */}
          {healthData.system && (
            <div className="dcp-health-group">
              <div className="dcp-health-group-title">시스템 정보</div>
              {healthData.system.cpu && (
                <div className="dcp-health-info-row">
                  <span className="dcp-health-info-label">CPU</span>
                  <span className="dcp-health-info-value">
                    {healthData.system.cpu.name}
                    {healthData.system.cpu.cores && ` (${healthData.system.cpu.cores}C/${healthData.system.cpu.threads || healthData.system.cpu.cores}T)`}
                  </span>
                </div>
              )}
              {healthData.system.gpu?.length > 0 && healthData.system.gpu.map((gpu, i) => (
                <div key={i} className="dcp-health-info-row">
                  <span className="dcp-health-info-label">GPU{healthData.system.gpu.length > 1 ? ` ${i + 1}` : ''}</span>
                  <span className="dcp-health-info-value">
                    {gpu.name}
                    {gpu.vram_mb && ` (${formatMbToGb(gpu.vram_mb)}GB)`}
                  </span>
                </div>
              ))}
              {healthData.system.ram && (
                <div className="dcp-health-info-row">
                  <span className="dcp-health-info-label">RAM</span>
                  <span className="dcp-health-info-value">{formatMbToGb(healthData.system.ram.total_mb)}GB</span>
                </div>
              )}
            </div>
          )}

          {/* Performance */}
          {healthData.performance && (
            <div className="dcp-health-group">
              <div className="dcp-health-group-title">성능</div>
              {healthData.performance.cpu && (
                <ProgressBar
                  percent={healthData.performance.cpu.usage_percent}
                  label="CPU 사용률"
                />
              )}
              {healthData.performance.ram && (
                <div className="dcp-metric-row">
                  <div className="dcp-metric-info">
                    <span className="dcp-metric-label">RAM</span>
                    <span className="dcp-metric-value">
                      {formatMbToGb(healthData.performance.ram.used_mb)}GB / {formatMbToGb(healthData.performance.ram.total_mb)}GB ({((healthData.performance.ram.used_mb / healthData.performance.ram.total_mb) * 100).toFixed(0)}%)
                    </span>
                  </div>
                  <div className="dcp-progress-bar">
                    <div
                      className="dcp-progress-fill"
                      style={{
                        width: `${Math.min((healthData.performance.ram.used_mb / healthData.performance.ram.total_mb) * 100, 100)}%`,
                        backgroundColor: getUsageColor((healthData.performance.ram.used_mb / healthData.performance.ram.total_mb) * 100),
                      }}
                    />
                  </div>
                </div>
              )}
              {healthData.performance.disk?.map((disk, i) => (
                <ProgressBar
                  key={i}
                  percent={disk.usage_percent}
                  label={`디스크 ${disk.drive || disk.mountpoint || i}`}
                />
              ))}
            </div>
          )}

          {/* Network */}
          {healthData.network?.adapters?.filter(a => a.status === 'up').length > 0 && (
            <div className="dcp-health-group">
              <div className="dcp-health-group-title">네트워크</div>
              {healthData.network.adapters.filter(a => a.status === 'up').map((adapter, i) => (
                <div key={i} className="dcp-network-item">
                  <div className="dcp-network-name">{adapter.name}</div>
                  <div className="dcp-network-details">
                    {adapter.ip && <span>{adapter.ip}</span>}
                    {adapter.speed_mbps && <span>{adapter.speed_mbps}Mbps</span>}
                    <span className="dcp-network-status-badge">UP</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const WR_STATUS_BADGES = {
  '대기': { label: '대기', className: 'dcp-wr-badge-waiting' },
  '자리비움': { label: '자리비움', className: 'dcp-wr-badge-away' },
  '준비완료': { label: '준비완료', className: 'dcp-wr-badge-ready' },
}

function DashboardChannelPanel({ channel, roomDetail, waitingRoomDetail, onSelectVariant, onClose }) {
  const [activeTab, setActiveTab] = useState('main')

  const logoSrc = getChannelLogo(channel.logo_url)
  const mainInfo = getVariantStatus('main', channel.live_status)
  const backupInfo = getVariantStatus('backup', channel.live_status)
  const currentInfo = activeTab === 'main' ? mainInfo : backupInfo
  const currentHostUrl = activeTab === 'main' ? channel.signaling_http_url_main : channel.signaling_http_url_backup
  const currentAccessCode = activeTab === 'main' ? channel.access_code_main : channel.access_code_backup
  const currentCaptionUrl = activeTab === 'main' ? channel.caption_url_main : channel.caption_url_backup

  // On tab change, notify parent to fetch the corresponding room detail
  useEffect(() => {
    const info = activeTab === 'main' ? mainInfo : backupInfo
    if (info.roomName) {
      onSelectVariant(info.roomName)
    }
  }, [activeTab]) // eslint-disable-line react-hooks/exhaustive-deps

  const participants = roomDetail?.participants || []
  const agentState = roomDetail?.agent_state
  const broadcastHistory = roomDetail?.broadcast_history || []
  const wrParticipants = waitingRoomDetail?.participants || []

  return (
    <div className="dcp">
      <div className="dcp-header">
        <div className="dcp-header-title">
          {logoSrc && <img src={logoSrc} alt={channel.name} className="dcp-logo" />}
        </div>
        <button className="dcp-btn-close" onClick={onClose}><IconClose /></button>
      </div>

      <div className="dcp-tabs">
        <button
          className={`dcp-tab ${activeTab === 'main' ? 'active' : ''}`}
          onClick={() => setActiveTab('main')}
        >
          메인
        </button>
        <button
          className={`dcp-tab ${activeTab === 'backup' ? 'active' : ''}`}
          onClick={() => setActiveTab('backup')}
        >
          예비
        </button>
      </div>

      <div className="dcp-body">
        {/* Variant status */}
        <div className="dcp-variant-status">
          <span className={`dcp-status-badge ${currentInfo.status}`}>
            {STATUS_ICON[currentInfo.status]} {STATUS_LABEL[currentInfo.status]}
          </span>
          {currentInfo.roomName && (
            <span className="dcp-room-name">{currentInfo.roomName}</span>
          )}
          <span className="dcp-participant-count">참가자 {currentInfo.participants}명</span>
        </div>

        {/* Host health — always shown regardless of online/offline */}
        <HealthSection hostUrl={currentHostUrl} activeTab={activeTab} channelId={channel.id} />

        {/* Waiting room participants — always shown if present */}
        {wrParticipants.length > 0 && (
          <div className="dcp-section">
            <h3>대기실 참가자 ({wrParticipants.length}명)</h3>
            <div className="dcp-wr-participant-list">
              {wrParticipants.map((p) => {
                const badge = WR_STATUS_BADGES[p.status] || { label: p.status, className: '' }
                return (
                  <div key={p.userId} className="dcp-wr-participant">
                    <span className="dcp-wr-name">{p.name}</span>
                    <span className="dcp-wr-role">{p.roleCode || ''}</span>
                    <span className={`dcp-wr-status ${badge.className}`}>{badge.label}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {currentInfo.status === 'offline' && wrParticipants.length === 0 ? (
          <div className="dcp-offline-notice">
            이 variant는 현재 오프라인 상태입니다.
          </div>
        ) : currentInfo.status !== 'offline' ? (
          <>
            {/* Participants */}
            <div className="dcp-section">
              <h3>참가자 목록</h3>
              {participants.length === 0 ? (
                <div className="dcp-empty">참가자가 없습니다.</div>
              ) : (
                <ParticipantList participants={participants} />
              )}
            </div>

            {/* Agent state */}
            <div className="dcp-section">
              <h3>RoomAgent 상태</h3>
              {agentState ? (
                <div className="dcp-agent-state">
                  <div className="dcp-state-item">
                    <span className="dcp-state-label">턴 보유자</span>
                    <span className="dcp-state-value dcp-turn-holder">
                      {agentState.turn_holder || '없음'}
                    </span>
                  </div>

                  <div className="dcp-state-item">
                    <span className="dcp-state-label">현재 송출 텍스트</span>
                    <span className="dcp-state-value dcp-broadcast-text">
                      {agentState.broadcast_text || '(없음)'}
                    </span>
                  </div>

                  {agentState.stenographers?.length > 0 && (
                    <div className="dcp-state-item">
                      <span className="dcp-state-label">속기사 텍스트</span>
                      <div className="dcp-steno-texts">
                        {agentState.stenographers.map((s) => (
                          <div key={s.identity} className="dcp-steno-item">
                            <span className="dcp-steno-identity">
                              {s.identity.slice(0, 10)}
                              {s.identity === agentState.turn_holder && <> <IconStar /></>}
                            </span>
                            <span className="dcp-steno-text">{s.text || '(입력 없음)'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {agentState.updated_at && (
                    <div className="dcp-state-meta">
                      마지막 업데이트: {new Date(agentState.updated_at).toLocaleTimeString('ko-KR')}
                    </div>
                  )}
                </div>
              ) : (
                <div className="dcp-agent-notice">
                  <IconWarning /> RoomAgent 상태를 조회할 수 없습니다.
                </div>
              )}
            </div>

            {/* Broadcast history */}
            {broadcastHistory.length > 0 && (
              <div className="dcp-section">
                <h3>송출 이력 (최근 20건)</h3>
                <div className="dcp-history">
                  {broadcastHistory.map((item, idx) => (
                    <div key={idx} className="dcp-history-item">
                      <div className="dcp-history-header">
                        <span className="dcp-history-sender">{item.sender?.slice(0, 10)}</span>
                        <span className="dcp-history-time">
                          {new Date(item.timestamp).toLocaleTimeString('ko-KR')}
                        </span>
                      </div>
                      <div className="dcp-history-text">{item.text}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}

        {/* Common info */}
        <div className="dcp-section dcp-common-info">
          <h3>기본 정보</h3>
          <div className="dcp-info-row">
            <span className="dcp-label">코드</span>
            <span className="dcp-value dcp-mono">{channel.code}</span>
          </div>
          <div className="dcp-info-row">
            <span className="dcp-label">소스 유형</span>
            <span className="dcp-value">{(channel.source_type || 'hls').toUpperCase()}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardChannelPanel
