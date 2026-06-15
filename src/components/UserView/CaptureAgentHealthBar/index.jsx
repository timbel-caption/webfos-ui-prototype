import { useCaptureAgent } from '../../../hooks/userView/useCaptureAgent'
import { useApiSocket } from '../../../hooks/userView/useApiSocket'
import './styles.css'

const metricLevel = (v) => {
  const n = typeof v === 'number' ? v : 0
  return n >= 90 ? 'critical' : n >= 70 ? 'warning' : 'normal'
}

export function CaptureAgentHealthBar({
  agentHttpBase,
  accessCode,
  selectedSource,
  onSourceChange,
  hasBackup,
  workConnected,
  showWorkConnected = false,
}) {
  const { status, health, sttStatus, connected: caConnected } = useCaptureAgent(agentHttpBase, accessCode)
  const { connected: apiConnected } = useApiSocket()

  const sttDotClass = sttStatus
    ? (sttStatus.enabled ? (sttStatus.connected ? 'ok' : 'warn') : 'off')
    : 'off'

  return (
    <div className="ca-health-bar">
      {onSourceChange && (
        <div className="ca-source-selector">
          <button
            className={`ca-source-btn ${selectedSource === 'main' ? 'active' : ''}`}
            onClick={() => onSourceChange('main')}
          >메인</button>
          <button
            className={`ca-source-btn ${selectedSource === 'backup' ? 'active' : ''}`}
            onClick={() => onSourceChange('backup')}
            disabled={!hasBackup}
          >백업</button>
        </div>
      )}
      {showWorkConnected && (
        <span className="ca-health-sum-item">
          <span className={`ca-health-sum-dot ${workConnected ? 'ok' : 'bad'}`} />
          작업실 {workConnected ? '연결됨' : '연결 중...'}
        </span>
      )}
      <span className="ca-health-sum-item">
        <span className={`ca-health-sum-dot ${apiConnected ? 'ok' : 'bad'}`} />
        API {apiConnected ? 'ON' : 'OFF'}
      </span>
      <span className="ca-health-sum-item">
        <span className={`ca-health-sum-dot ${caConnected ? 'ok' : 'bad'}`} />
        CA {caConnected ? 'ON' : 'OFF'}
      </span>
      <span className="ca-health-sum-item">
        <span className={`ca-health-sum-dot ${status ? (status.running ? 'ok' : 'off') : 'off'}`} />
        송출 Agent {status ? (status.running ? '실행중' : '중지') : '-'}
      </span>
      <span className="ca-health-sum-item">
        <span className={`ca-health-sum-dot ${status ? (status.videoHealthy ? 'ok' : 'bad') : 'off'}`} />
        비디오
      </span>
      <span className="ca-health-sum-item">
        <span className={`ca-health-sum-dot ${status ? (status.audioHealthy ? 'ok' : 'bad') : 'off'}`} />
        오디오
      </span>
      <span className="ca-health-sum-item">
        <span className={`ca-health-sum-dot ${sttDotClass}`} />
        STT {sttStatus ? (sttStatus.enabled ? 'ON' : 'OFF') : '-'}
      </span>
      <span className={`ca-health-sum-item${status?.emergencyBroadcast ? ' emergency' : ''}`}>
        <span className={`ca-health-sum-dot ${status ? (status.emergencyBroadcast ? 'bad' : 'off') : 'off'}`} />
        비상송출 {status ? (status.emergencyBroadcast ? 'ON' : 'OFF') : '-'}
      </span>
      <span className="ca-health-sum-metrics">
        <span className={`ca-health-sum-metric ${health ? metricLevel(health.cpuPercent) : 'normal'}`}>
          CPU {health ? `${Math.round(health.cpuPercent)}%` : '-'}
        </span>
        <span className={`ca-health-sum-metric ${health ? metricLevel(health.memoryPercent) : 'normal'}`}>
          RAM {health ? `${Math.round(health.memoryPercent)}%` : '-'}
        </span>
        <span className={`ca-health-sum-metric ${health ? metricLevel(health.diskPercent) : 'normal'}`}>
          DISK {health ? `${Math.round(health.diskPercent)}%` : '-'}
        </span>
      </span>
    </div>
  )
}

export default CaptureAgentHealthBar
