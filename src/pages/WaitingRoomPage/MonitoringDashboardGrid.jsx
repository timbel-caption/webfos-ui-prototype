import { useMemo, useCallback, useState } from 'react'
import { useLocalStorageState } from '../../hooks/useLocalStorageState'
import { useChannelIssues } from '../../hooks/useChannelIssues'
import { useFavorites } from '../../contexts/FavoritesContext'
import DashboardSection from './dashboard/DashboardSection'
import DashboardTileVideo from './dashboard/DashboardTileVideo'
import DashboardTable from './dashboard/DashboardTable'
import FaultsPanel from './dashboard/FaultsPanel'
import { toggleChannelAction, patchHealthOptimistic } from './dashboard/dashboardActions'

// 송출 모니터링 탭.
// - 본문: 이슈 감지(sticky) + 모든 채널(장애알림 + 테이블)
// - ★ 즐겨찾기는 글로벌(Layout 의 EdgeRail / Sidebar)로 이전됨.
//
// 즐겨찾기 set/toggle 은 FavoritesContext 가 단일 소스. 본 컴포넌트와 글로벌 사이드바가
// 같은 context state 를 본다 → 즉시 sync (같은 탭에서 storage event 미발생 우려 해소).
//
// 카드 크기 / 영상 ON/OFF 는 상위 MonitoringTabs nav 에서 결정해 props 로 내려온다.
// 토글 호출은 직접 fetch (dashboardActions.toggleChannelAction).
// 성공 시 즉시 channelHealthMap 에 optimistic patch — 다음 10s 폴링이 정합성 검증.
export default function MonitoringDashboardGrid({
  rooms, channels, channelDetails, channelHealthMap, channelProgramMap,
  previewEnabled = true,
  cardSize = 'm',
  getChannelName, onSelectChannel,
  setChannelHealthMap,             // optimistic patch 용
  onUpdateChannelDescription,      // 테이블 설명 인라인 편집
}) {
  // ── 영구화 state — 검색만 (카드크기/영상/즐겨찾기는 상위로 이동) ──
  const [search, setSearch] = useLocalStorageState('wrm.dashboard.search', '')

  // 즐겨찾기는 글로벌 context 단일 소스
  const { favorites, toggleFavorite: onToggleFavorite } = useFavorites()

  // ── 액션 로딩 추적 ──
  // { [channelId]: Set('emergency'|'breakingNews'|...) }
  const [actionLoadingByChannel, setActionLoadingByChannel] = useState({})
  const [errorToast, setErrorToast] = useState(null)

  const setLoading = (channelId, action, on) => {
    setActionLoadingByChannel(prev => {
      const setCur = new Set(prev[channelId] || [])
      if (on) setCur.add(action); else setCur.delete(action)
      return { ...prev, [channelId]: setCur }
    })
  }

  // (channelId, variant, action, next) → API 호출 + optimistic patch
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
      console.error(`[Dashboard] ${action} 토글 실패:`, err)
      const channelName = getChannelName?.(channelId) || channelId
      setErrorToast(`${channelName} ${labelOf(action)} 토글 실패: ${err.message || err}`)
      setTimeout(() => setErrorToast(null), 4000)
    } finally {
      setLoading(channelId, action, false)
    }
  }, [channelDetails, setChannelHealthMap, getChannelName])

  // ── 필터링 ──
  const normSearch = (search || '').trim().toLowerCase()
  const filteredRooms = useMemo(() => {
    if (!normSearch) return rooms
    return rooms.filter(r => {
      const name = (getChannelName?.(r.channelId) || r.channelName || '').toLowerCase()
      return name.includes(normSearch)
    })
  }, [rooms, normSearch, getChannelName])

  // ── 이슈 감지 ──
  // useChannelIssues 가 channelHealthMap 변화에서 false→true edge 만 감지해 sticky list 관리.
  // 해제는 사용자가 카드 ✕ 클릭 시 dismissIssue(channelId) 호출.
  const { issuedChannelIds, dismissIssue } = useChannelIssues(channelHealthMap)
  const issuedSet = useMemo(() => new Set(issuedChannelIds), [issuedChannelIds])

  // ── 섹션별 채널 분류 ──
  const favRooms = filteredRooms.filter(r => favorites.has(r.channelId))
  const issueRooms = filteredRooms.filter(r => issuedSet.has(r.channelId))
  const allRooms = filteredRooms

  // ── 카드 크기 → CSS 변수 (즐겨찾기의 영상 카드만 사용) ──
  const sizeMin = { s: 240, m: 320, l: 420 }[cardSize] || 320

  // 영상 있는 카드 렌더 (즐겨찾기 + 이슈 감지 영역에서 공용 사용).
  // extra prop 으로 onDismiss / dismissTitle 등 섹션별 차이를 주입.
  const renderVideoTile = (r, extra = {}) => (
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
      {...extra}
    />
  )

  return (
    <div className="wrm-dashboard-wrap">
      <div className="wrm-dashboard-sections">
        {/* 이슈 감지 — 자막미송출/속보 탐지 false→true edge 가 발생한 채널 (sticky, 수동 해제). */}
        <DashboardSection
          title="이슈 감지"
          count={issueRooms.length}
          className="faults"
          isEmpty={issueRooms.length === 0}
          emptyContent={
            <div className="wrm-dash-empty">감지된 이슈가 없습니다</div>
          }
        >
          <div className="wrm-dashboard-grid" style={{ '--wrm-tile-min': `${sizeMin}px` }}>
            {issueRooms.map(r => renderVideoTile(r, {
              onDismiss: () => dismissIssue(r.channelId),
              dismissTitle: '이슈 카드 해제 (다시 발생 시 자동 등장)',
            }))}
          </div>
        </DashboardSection>

        {/* 좌: 장애 알림 (FaultsPanel 자체가 헤더 보유) | 우: 모든 채널 (DashboardSection) */}
        <div className="wrm-broadcast-bottom-row">
          <div className="wrm-broadcast-bottom-faults">
            <FaultsPanel minHeight={480} />
          </div>
          <div className="wrm-broadcast-bottom-channels">
            <DashboardSection
              title="모든 채널"
              count={allRooms.length}
              className="all"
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
              isEmpty={allRooms.length === 0}
              emptyContent={
                <div className="wrm-dash-empty">
                  {normSearch ? '검색 조건과 일치하는 채널이 없습니다' : '등록된 채널이 없습니다'}
                </div>
              }
            >
              <DashboardTable
                rooms={allRooms}
                channels={channels}
                channelDetails={channelDetails}
                channelHealthMap={channelHealthMap}
                favorites={favorites}
                onToggleFavorite={onToggleFavorite}
                onToggleAction={onToggleAction}
                actionLoadingByChannel={actionLoadingByChannel}
                onSelectChannel={onSelectChannel}
                onUpdateChannelDescription={onUpdateChannelDescription}
              />
            </DashboardSection>
          </div>
        </div>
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
