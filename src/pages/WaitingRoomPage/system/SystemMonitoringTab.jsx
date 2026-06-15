import { useServerMetrics } from '../../../hooks/useServerMetrics'
import { useChannelMetricsHistory } from '../../../hooks/useChannelMetricsHistory'
import ServerMetricsPanel from './ServerMetricsPanel'
import ChannelSystemGrid from './ChannelSystemGrid'
import FaultsPanel from '../dashboard/FaultsPanel'

// 시스템 모니터링 탭 최상위 컨테이너.
// 레이아웃:
//   ┌────────────────────────────────────────┐
//   │  [서버시스템]  (full width)             │
//   ├──────────┬─────────────────────────────┤
//   │ [장애알림]│ [채널별 시스템 상태 타일]    │
//   └──────────┴─────────────────────────────┘
export default function SystemMonitoringTab({
  rooms, channelDetails, channelHealthMap,
  getChannelName, onSelectChannel,
}) {
  const { current, history, connected, error } = useServerMetrics()
  const channelMetricsHistory = useChannelMetricsHistory(channelHealthMap)

  return (
    <div className="wrm-system-tab">
      <div className="wrm-system-row-server">
        <ServerMetricsPanel
          current={current}
          history={history}
          connected={connected}
          error={error}
        />
      </div>

      <div className="wrm-system-row-main">
        <FaultsPanel />

        <div className="wrm-system-channels-area">
          <ChannelSystemGrid
            rooms={rooms}
            channelDetails={channelDetails}
            channelHealthMap={channelHealthMap}
            channelMetricsHistory={channelMetricsHistory}
            getChannelName={getChannelName}
            onSelectChannel={onSelectChannel}
          />
        </div>
      </div>
    </div>
  )
}
