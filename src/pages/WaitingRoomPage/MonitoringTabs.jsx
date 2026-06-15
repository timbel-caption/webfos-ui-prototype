import { useLocalStorageState } from '../../hooks/useLocalStorageState'
import { useFavorites } from '../../contexts/FavoritesContext'
import CardSizeSelect from '../../components/CardSizeSelect'
import ViewModeSelect from '../../components/ViewModeSelect'
import RefreshIntervalSelect from '../../components/RefreshIntervalSelect'
import MonitoringDashboardGrid from './MonitoringDashboardGrid'
import BroadcastMonitoringTab from './BroadcastMonitoringTab'
import SystemMonitoringTab from './system/SystemMonitoringTab'

// 대시보드 상단 탭 컨테이너 (3탭).
// - [시스템 모니터링] : 서버 메트릭 + 채널별 시스템 상태
// - [송출 모니터링]   : 모든 채널 영상 카드 그리드 (DashboardTileVideo)
// - [이슈 모니터링]   : 이슈감지 카드 + 장애 알림 + 모든 채널 테이블
//
// 영상 카드 사용 탭(broadcast/issue) 에서만 nav 우측 [카드 크기]+[영상 ON/OFF] 노출.
export default function MonitoringTabs(props) {
  const [tab, setTab] = useLocalStorageState('wrm.dashboard.tab', 'system')
  const [cardSize, setCardSize] = useLocalStorageState('wrm.dashboard.cardSize', 'm')
  const [viewMode, setViewMode] = useLocalStorageState('wrm.dashboard.viewMode', 'card')

  const { previewEnabled, onTogglePreview } = props
  const { pollMs, setPollMs } = useFavorites()
  const showCardActions = tab === 'broadcast' || tab === 'issue'
  // 송출 탭의 목록뷰일 때는 카드 크기 select 만 숨김 (영상 ON/OFF, viewMode 는 그대로).
  const showViewMode = tab === 'broadcast'
  const showCardSize = showCardActions && !(tab === 'broadcast' && viewMode === 'list')

  return (
    <div className="wrm-monitoring-tabs-wrap">
      <nav className="wrm-monitoring-tabs" role="tablist" aria-label="대시보드 탭">
        <button
          type="button"
          className={`wrm-monitoring-tab${tab === 'system' ? ' active' : ''}`}
          onClick={() => setTab('system')}
          role="tab"
          aria-selected={tab === 'system'}
        >
          <span>시스템 모니터링</span>
        </button>
        <button
          type="button"
          className={`wrm-monitoring-tab${tab === 'broadcast' ? ' active' : ''}`}
          onClick={() => setTab('broadcast')}
          role="tab"
          aria-selected={tab === 'broadcast'}
        >
          <span>송출 모니터링</span>
        </button>
        <button
          type="button"
          className={`wrm-monitoring-tab${tab === 'issue' ? ' active' : ''}`}
          onClick={() => setTab('issue')}
          role="tab"
          aria-selected={tab === 'issue'}
        >
          <span>이슈 모니터링</span>
        </button>

        {/* 우측 끝: 항상 노출되는 폴링 주기 + 영상 카드 탭 전용 (뷰모드 / 카드 크기 / 영상 토글) */}
        <div className="wrm-monitoring-tabs-actions">
          <RefreshIntervalSelect value={pollMs} onChange={setPollMs} />
          {showViewMode && <ViewModeSelect value={viewMode} onChange={setViewMode} />}
          {showCardSize && <CardSizeSelect value={cardSize} onChange={setCardSize} />}
          {showCardActions && (
            <button
              type="button"
              className={`wrm-dash-preview-toggle${previewEnabled ? ' on' : ''}`}
              onClick={onTogglePreview}
              title="영상있는 카드의 비디오 스트리밍을 켜고 끕니다"
            >
              <span className={`wrm-dash-preview-dot${previewEnabled ? ' on' : ''}`} />
              <span>영상 {previewEnabled ? 'ON' : 'OFF'}</span>
            </button>
          )}
        </div>
      </nav>
      <div className="wrm-monitoring-tab-body">
        {tab === 'system' ? (
          <SystemMonitoringTab
            rooms={props.rooms}
            channelDetails={props.channelDetails}
            channelHealthMap={props.channelHealthMap}
            getChannelName={props.getChannelName}
            onSelectChannel={props.onSelectChannel}
          />
        ) : tab === 'broadcast' ? (
          <BroadcastMonitoringTab {...props} cardSize={cardSize} viewMode={viewMode} />
        ) : (
          <MonitoringDashboardGrid {...props} cardSize={cardSize} />
        )}
      </div>
    </div>
  )
}
