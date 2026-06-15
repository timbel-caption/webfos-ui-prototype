import { useCallback, useMemo, useState } from 'react'
import { List } from 'react-window'
import { useLocalStorageState } from '../../hooks/useLocalStorageState'
import DashboardSection from './dashboard/DashboardSection'
import DashboardTileVideo from './dashboard/DashboardTileVideo'
import DashboardRowVideo from './dashboard/DashboardRowVideo'
import { toggleChannelAction, patchHealthOptimistic } from './dashboard/dashboardActions'

const LIST_ROW_HEIGHT = 76  // 썸네일 16:9 (≈68) + padding. itemSize 고정 — react-window FixedSize.

// 송출 모니터링 탭 — 카드뷰(그리드) 또는 목록뷰(가상화) 로 모든 채널 표시.
// viewMode='list' 일 때 react-window 의 List 가 viewport 밖 row 를 자동 unmount
// → DashboardRowVideo 의 cleanup 이 HLS/PC/WS 자원 정리.
//
// 토글 호출: dashboardActions.toggleChannelAction (직접 fetch + optimistic patch),
// 즐겨찾기는 글로벌 사이드바와 동일 localStorage 키 'wrm.dashboard.favorites' 공유.
export default function BroadcastMonitoringTab({
  rooms, channelDetails, channelHealthMap, channelProgramMap,
  previewEnabled = true,
  cardSize = 'm',
  viewMode = 'card',
  getChannelName, onSelectChannel,
  setChannelHealthMap,
}) {
  const [search, setSearch] = useLocalStorageState('wrm.broadcast.search', '')
  const [favoritesList, setFavoritesList] = useLocalStorageState('wrm.dashboard.favorites', [])
  const favorites = useMemo(
    () => new Set(Array.isArray(favoritesList) ? favoritesList : []),
    [favoritesList]
  )

  const onToggleFavorite = useCallback((channelId, next) => {
    setFavoritesList(prev => {
      const arr = Array.isArray(prev) ? prev : []
      if (next) return arr.includes(channelId) ? arr : [...arr, channelId]
      return arr.filter(id => id !== channelId)
    })
  }, [setFavoritesList])

  // ── 액션 로딩 추적 — channelId+action 단위 ──
  const [actionLoadingByChannel, setActionLoadingByChannel] = useState({})
  const [errorToast, setErrorToast] = useState(null)

  const setLoading = (channelId, action, on) => {
    setActionLoadingByChannel(prev => {
      const setCur = new Set(prev[channelId] || [])
      if (on) setCur.add(action); else setCur.delete(action)
      return { ...prev, [channelId]: setCur }
    })
  }

  const onToggleAction = useCallback(async (channelId, variant, action, next) => {
    const detail = channelDetails[channelId]
    if (!detail) return
    setLoading(channelId, action, true)
    try {
      await toggleChannelAction(detail, variant, action, next)
      const patch = (() => {
        switch (action) {
          case 'emergency':        return { emergencyBroadcast: next }
          case 'breakingNews':     return { breakingNewsEnabled: next }
          case 'captionBroadcast': return { captionBroadcastEnabled: next }
          case 'recording':        return { recording: next }
          default: return null
        }
      })()
      if (patch && setChannelHealthMap) {
        patchHealthOptimistic(setChannelHealthMap, channelId, variant, patch)
      }
    } catch (err) {
      console.error(`[Broadcast] ${action} 토글 실패:`, err)
      const channelName = getChannelName?.(channelId) || channelId
      setErrorToast(`${channelName} ${labelOf(action)} 토글 실패: ${err.message || err}`)
      setTimeout(() => setErrorToast(null), 4000)
    } finally {
      setLoading(channelId, action, false)
    }
  }, [channelDetails, setChannelHealthMap, getChannelName])

  // ── 검색 필터 ──
  const normSearch = (search || '').trim().toLowerCase()
  const filteredRooms = useMemo(() => {
    if (!normSearch) return rooms
    return rooms.filter(r => {
      const name = (getChannelName?.(r.channelId) || r.channelName || '').toLowerCase()
      return name.includes(normSearch)
    })
  }, [rooms, normSearch, getChannelName])

  const sizeMin = { s: 240, m: 320, l: 420 }[cardSize] || 320

  return (
    <div className="wrm-dashboard-wrap">
      <div className="wrm-dashboard-sections">
        <DashboardSection
          title="모든 채널"
          count={filteredRooms.length}
          className="all-broadcast"
          right={
            <div className="wrm-dash-search">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="채널명 검색..."
                aria-label="채널명 검색"
              />
              {search && (
                <button
                  type="button"
                  className="wrm-dash-search-clear"
                  onClick={() => setSearch('')}
                  aria-label="검색 초기화"
                >×</button>
              )}
            </div>
          }
          isEmpty={filteredRooms.length === 0}
          emptyContent={
            <div className="wrm-dash-empty">
              {normSearch ? '검색 조건과 일치하는 채널이 없습니다' : '등록된 채널이 없습니다'}
            </div>
          }
        >
          {viewMode === 'list' ? (
            <div className="wrm-broadcast-list-wrap">
              <List
                rowComponent={DashboardRowVideo}
                rowCount={filteredRooms.length}
                rowHeight={LIST_ROW_HEIGHT}
                rowProps={{
                  items: filteredRooms,
                  channelDetails,
                  channelHealthMap,
                  channelProgramMap,
                  favorites,
                  onToggleFavorite,
                  previewEnabled,
                  onToggleAction,
                  actionLoadingByChannel,
                  onSelectChannel,
                  getChannelName,
                }}
                overscanCount={4}
                className="wrm-broadcast-list"
              />
            </div>
          ) : (
            <div className="wrm-dashboard-grid" style={{ '--wrm-tile-min': `${sizeMin}px` }}>
              {filteredRooms.map(r => (
                <DashboardTileVideo
                  key={r.channelId}
                  channelId={r.channelId}
                  channelName={getChannelName(r.channelId)}
                  participantCount={r.participantCount}
                  detail={channelDetails[r.channelId]}
                  health={channelHealthMap[r.channelId]}
                  program={channelProgramMap?.[r.channelId] || null}
                  previewEnabled={previewEnabled}
                  mode="broadcast"
                  favorited={favorites.has(r.channelId)}
                  onToggleFavorite={(next) => onToggleFavorite(r.channelId, next)}
                  onToggleAction={(variant, action, next) => onToggleAction(r.channelId, variant, action, next)}
                  actionLoadingSet={actionLoadingByChannel[r.channelId]}
                  onClick={() => onSelectChannel(r.channelId)}
                />
              ))}
            </div>
          )}
        </DashboardSection>
      </div>

      {errorToast && (
        <div className="wrm-dash-toast" role="alert">{errorToast}</div>
      )}
    </div>
  )
}

function labelOf(action) {
  switch (action) {
    case 'emergency': return '자동송출'
    case 'breakingNews': return '속보/특보 감지'
    case 'captionBroadcast': return '폐쇄자막 감지'
    case 'recording': return '녹화'
    default: return action
  }
}
