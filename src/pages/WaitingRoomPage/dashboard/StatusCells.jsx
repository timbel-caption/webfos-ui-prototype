// 시스템/송출 모드에서 사용하는 상태 표시 컴포넌트 모음.
// 영상있는 카드, 컴팩트 카드, 테이블 행이 모두 공유.

function badgeClass(state) {
  if (state === true) return 'ok'
  if (state === false) return 'bad'
  return 'warn'
}

function resourceLevel(v) {
  if (typeof v !== 'number') return 'normal'
  if (v >= 90) return 'critical'
  if (v >= 70) return 'warning'
  return 'normal'
}

function formatPct(v) {
  return typeof v === 'number' ? `${Math.round(v)}%` : '-'
}

// 송출 모드 4개 항목 공용 셀 (자막미송출은 카드 외곽/배너로 이동).
// state: 'on' | 'off' | 'critical' | 'disabled'
// onClick 있으면 클릭 가능(토글), 없으면 read-only (자막 상태용).
function BroadcastItem({ label, value, state, loading, onClick, title }) {
  const interactive = !!onClick && state !== 'disabled'
  const handleClick = (e) => {
    e.stopPropagation()
    if (!interactive || loading) return
    onClick()
  }
  const cls = [
    'wrm-bc-item',
    `state-${state}`,
    loading ? 'loading' : '',
    interactive ? 'clickable' : 'readonly',
  ].filter(Boolean).join(' ')
  return (
    <button
      type="button"
      className={cls}
      onClick={handleClick}
      disabled={!interactive || loading}
      title={title}
    >
      <span className="wrm-bc-item-label">{label}</span>
      <span className="wrm-bc-item-value">{loading ? '…' : value}</span>
    </button>
  )
}

function toggleCellState(on, offline) {
  if (offline) return { value: '—', state: 'disabled' }
  return { value: on ? 'ON' : 'OFF', state: on ? 'on' : 'off' }
}

// 시스템 모드 셀.
// layout='grid' 카드 안에 줄바꿈 가능, layout='row' 테이블 행에서 한 줄에 압축.
export function SystemCells({ available, health, layout = 'grid' }) {
  const unconfigured = !available
  const h = health || null
  const online = !unconfigured && !!h?.online

  // API (online), Agent (running), V (video), A (audio), STT
  const apiState = unconfigured ? null : online
  const agentState = unconfigured ? null : (online ? !!h.running : false)
  const vState = unconfigured ? null : (online ? !!h.videoHealthy : (h ? false : null))
  const aState = unconfigured ? null : (online ? !!h.audioHealthy : (h ? false : null))
  const sttState = unconfigured ? null : (online ? !!h.sttEnabled : false)

  const cpu = online ? h.cpuPercent : null
  const mem = online ? h.memoryPercent : null
  const disk = online ? h.diskPercent : null

  return (
    <div className={`wrm-dash-system layout-${layout}`}>
      <div className="wrm-dash-badges">
        <span className={`wrm-dash-badge ${badgeClass(apiState)}`} title="Agent API 연결">API</span>
        <span className={`wrm-dash-badge ${badgeClass(agentState)}`} title="송출 Agent 실행">Agent</span>
        <span className={`wrm-dash-badge ${badgeClass(sttState)}`} title="STT 활성">STT</span>
        <span className={`wrm-dash-badge ${badgeClass(vState)}`} title="비디오 정상">V</span>
        <span className={`wrm-dash-badge ${badgeClass(aState)}`} title="오디오 정상">A</span>
      </div>
      <div className="wrm-dash-resources">
        <span className={`wrm-dash-resource ${resourceLevel(cpu)}`}>CPU {formatPct(cpu)}</span>
        <span className={`wrm-dash-resource ${resourceLevel(mem)}`}>RAM {formatPct(mem)}</span>
        <span className={`wrm-dash-resource ${resourceLevel(disk)}`}>DISK {formatPct(disk)}</span>
      </div>
    </div>
  )
}

// 송출 모드 셀. 5개 항목(자막상태 + 4개 토글)을 동일 외형 grid 로 배치.
// onToggleAction(action, next) 호출하면 emergency/breakingNews/captionBroadcast/recording 디스패치.
// actionLoadingSet: Set of currently-loading action strings (이 채널 한정).
export function BroadcastCells({
  available, health,
  onToggleAction, actionLoadingSet, layout = 'grid',
}) {
  const h = health || null
  const offline = !available || !h?.online

  const emergencyOn = !!h?.emergencyBroadcast
  const breakingOn = h?.breakingNewsEnabled !== false  // agent default true
  const captionOn = h?.captionBroadcastEnabled !== false
  const recordingOn = !!h?.recording

  const mkToggle = (action, currentOn) => onToggleAction
    ? () => onToggleAction(action, !currentOn)
    : null

  return (
    <div className={`wrm-bc-grid layout-${layout}`}>
      <BroadcastItem
        label="자동송출"
        {...toggleCellState(emergencyOn, offline)}
        loading={actionLoadingSet?.has('emergency')}
        onClick={mkToggle('emergency', emergencyOn)}
        title="자동송출 (긴급 송출) ON/OFF"
      />
      <BroadcastItem
        label="속보"
        {...toggleCellState(breakingOn, offline)}
        loading={actionLoadingSet?.has('breakingNews')}
        onClick={mkToggle('breakingNews', breakingOn)}
        title="속보/특보 감지 ON/OFF"
      />
      <BroadcastItem
        label="폐쇄자막"
        {...toggleCellState(captionOn, offline)}
        loading={actionLoadingSet?.has('captionBroadcast')}
        onClick={mkToggle('captionBroadcast', captionOn)}
        title="폐쇄자막 송출 감지 ON/OFF"
      />
      <BroadcastItem
        label="녹화"
        {...toggleCellState(recordingOn, offline)}
        loading={actionLoadingSet?.has('recording')}
        onClick={mkToggle('recording', recordingOn)}
        title="녹화 ON/OFF"
      />
    </div>
  )
}

// 모드에 따라 SystemCells / BroadcastCells 선택. 카드/테이블 공용 진입점.
export function StatusCells({ mode, ...props }) {
  return mode === 'broadcast' ? <BroadcastCells {...props} /> : <SystemCells {...props} />
}
