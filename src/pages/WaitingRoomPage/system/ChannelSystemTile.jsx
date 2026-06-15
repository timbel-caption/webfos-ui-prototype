import { useMemo, useState, memo } from 'react'
import { SystemCells } from '../dashboard/StatusCells'
import FavoriteToggle from '../dashboard/FavoriteToggle'
import Sparkline from './charts/Sparkline'

function hasVariantUrl(detail, variant) {
  if (!detail) return false
  return variant === 'backup' ? !!detail.signalingWsUrlBackup : !!detail.signalingWsUrlMain
}

// 시스템 탭 전용 컴팩트 채널 카드.
// DashboardTileCompact 와 구조 유사하지만 mode='system' 고정 + 하단에 sparkline (CPU/RAM).
function ChannelSystemTile({
  channelName, participantCount, detail, health,
  favorited = false, onToggleFavorite,
  metricsHistory,  // [{ts, cpu, ram, peers}, ...] 최근 60개
  onClick,
}) {
  const mainOnline = !!health?.main?.online
  const backupOnline = !!health?.backup?.online
  const mainAvailable = hasVariantUrl(detail, 'main')
  const backupAvailable = hasVariantUrl(detail, 'backup')

  const defaultVariant = useMemo(() => {
    if (mainOnline) return 'main'
    if (backupOnline) return 'backup'
    if (mainAvailable) return 'main'
    if (backupAvailable) return 'backup'
    return 'main'
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [variant, setVariant] = useState(defaultVariant)
  const stopAndRun = (fn) => (e) => { e.stopPropagation(); fn() }

  const activeVariantAvailable = variant === 'backup' ? backupAvailable : mainAvailable
  const activeVariantHealth = variant === 'backup' ? health?.backup : health?.main

  const sparkData = Array.isArray(metricsHistory) ? metricsHistory : []
  const hasSpark = sparkData.length > 1

  return (
    <div className="wrm-dashboard-tile compact system" onClick={onClick}>
      <div className="wrm-dashboard-tile-head">
        <div className="wrm-tile-head-main">
          <FavoriteToggle favorited={favorited} onToggle={onToggleFavorite} className="wrm-tile-fav" />
          <span className="wrm-dashboard-tile-name">{channelName}</span>
          <div className="wrm-tile-variant-toggle" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={`wrm-tile-variant-btn${variant === 'main' ? ' active' : ''}`}
              disabled={!mainAvailable}
              onClick={stopAndRun(() => setVariant('main'))}
              title={`Main${mainOnline ? ' (online)' : ''}`}
            >M</button>
            <button
              type="button"
              className={`wrm-tile-variant-btn${variant === 'backup' ? ' active' : ''}`}
              disabled={!backupAvailable}
              onClick={stopAndRun(() => setVariant('backup'))}
              title={`Backup${backupOnline ? ' (online)' : ''}`}
            >B</button>
          </div>
        </div>
      </div>
      <div className="wrm-dashboard-tile-foot compact system">
        <SystemCells
          available={activeVariantAvailable}
          health={activeVariantHealth}
          layout="grid"
        />
        <div className="wrm-tile-sparklines">
          <div className="wrm-tile-sparkline-row">
            <span className="wrm-tile-sparkline-label">CPU</span>
            {hasSpark ? (
              <Sparkline data={sparkData} dataKey="cpu" color="#3b82f6" height={18} />
            ) : (
              <span className="wrm-tile-sparkline-empty">수집 중...</span>
            )}
          </div>
          <div className="wrm-tile-sparkline-row">
            <span className="wrm-tile-sparkline-label">RAM</span>
            {hasSpark ? (
              <Sparkline data={sparkData} dataKey="ram" color="#8b5cf6" height={18} />
            ) : (
              <span className="wrm-tile-sparkline-empty">수집 중...</span>
            )}
          </div>
        </div>
        <div className="wrm-tile-system-foot">
          <span>👥 {participantCount || 0}</span>
          <span className="wrm-tile-system-foot-spacer" />
          <span className="wrm-tile-system-foot-samples">{sparkData.length}/60</span>
        </div>
      </div>
    </div>
  )
}

// 콜백(onToggleFavorite/onClick) 은 부모 인라인 람다 → 매번 새로워도 무시.
// 데이터 props 만 동일 참조 비교 → channelHealthMap entry 가 동일 참조면 skip.
function areSystemTileEqual(prev, next) {
  return (
    prev.channelName === next.channelName &&
    prev.participantCount === next.participantCount &&
    prev.detail === next.detail &&
    prev.health === next.health &&
    prev.favorited === next.favorited &&
    prev.metricsHistory === next.metricsHistory
  )
}
export default memo(ChannelSystemTile, areSystemTileEqual)
