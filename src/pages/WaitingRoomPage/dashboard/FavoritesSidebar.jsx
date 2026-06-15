import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFavorites } from '../../../contexts/FavoritesContext'
import DashboardTileVideo from './DashboardTileVideo'

// 글로벌 즐겨찾기 사이드바. context 만 보고 동작 — props 없음.
//
// 동작:
//   - 좌측 가장자리 4px 핸들 mousedown → window mousemove/up 으로 폭 추적, 280..720 clamp.
//   - 컬럼 수는 사용자 선택 그대로 강제 (좁아도 N열).
//   - Pin OFF (.floating) 일 때 fixed + shadow, Pin ON (.pinned) 일 때 main-content 와 같은
//     row 의 fixed 자리. 두 경우 모두 position:fixed; right:0; top:0; bottom:0.
const MIN_WIDTH = 280
const MAX_WIDTH = 720

export default function FavoritesSidebar() {
  const navigate = useNavigate()
  const {
    open, setOpen,
    pinned, setPinned,
    width, setWidth,
    columns, setColumns,
    favorites, toggleFavorite,
    rooms, channelDetails, channelHealthMap, channelProgramMap,
    previewEnabled,
    actionLoadingByChannel, toggleChannelAction,
    issuedChannelIds, dismissIssue,
    getChannelName,
  } = useFavorites()

  const colsNum = parseInt(columns, 10) || 1
  const [resizing, setResizing] = useState(false)
  const cleanupRef = useRef(null)

  const startResize = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    setResizing(true)
    document.body.style.cursor = 'ew-resize'
    document.body.style.userSelect = 'none'
    const onMove = (ev) => {
      const next = window.innerWidth - ev.clientX
      const clamped = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, next))
      setWidth(clamped)
    }
    const onUp = () => {
      setResizing(false)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      cleanupRef.current = null
    }
    cleanupRef.current = onUp
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  useEffect(() => () => {
    if (cleanupRef.current) cleanupRef.current()
  }, [])

  // closed 면 마운트 안 함 (Layout 에서 conditional render)
  if (!open) return null

  const favRooms = rooms.filter(r => favorites.has(r.channelId))
  const issuedSet = new Set(issuedChannelIds || [])

  const renderVideoTile = (r) => {
    const isIssued = issuedSet.has(r.channelId)
    return (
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
        onToggleFavorite={(next) => toggleFavorite(r.channelId, next)}
        onToggleAction={(variant, action, next) => toggleChannelAction(r.channelId, variant, action, next)}
        actionLoadingSet={actionLoadingByChannel[r.channelId]}
        onClick={() => navigate(`/monitoring/${encodeURIComponent(r.channelId)}`)}
        onDismiss={isIssued ? () => dismissIssue(r.channelId) : undefined}
        dismissTitle="이슈 표시 해제 (다시 발생 시 자동 등장)"
      />
    )
  }

  return (
    <aside
      className={`app-fav-sidebar${pinned ? ' pinned' : ' floating'}${resizing ? ' resizing' : ''}`}
      style={{
        '--app-fav-sidebar-width': `${width}px`,
        '--wrm-fav-cols': colsNum,
      }}
      aria-label="즐겨찾기 사이드바"
    >
      <div
        className="app-fav-sidebar-resize"
        onMouseDown={startResize}
        role="separator"
        aria-orientation="vertical"
        title="드래그하여 폭 조정"
      />
      <header className="app-fav-sidebar-head">
        <div className="app-fav-sidebar-title">
          <span>즐겨찾기</span>
          <span className="app-fav-sidebar-count">({favRooms.length})</span>
        </div>
        <div className="app-fav-sidebar-controls">
          <select
            className="wrm-dash-select"
            value={columns}
            onChange={(e) => setColumns(e.target.value)}
            aria-label="한 줄당 카드 수"
            title="한 줄당 카드 수"
          >
            <option value="1">1열</option>
            <option value="2">2열</option>
            <option value="3">3열</option>
          </select>
          <button
            type="button"
            className={`app-fav-sidebar-icon-btn${pinned ? ' active' : ''}`}
            onClick={() => setPinned(v => !v)}
            title={pinned ? '고정 해제 (overlay 모드)' : '본문 옆에 고정 (docked)'}
            aria-pressed={pinned}
          >📌</button>
          <button
            type="button"
            className="app-fav-sidebar-icon-btn"
            onClick={() => setOpen(false)}
            title="사이드바 닫기"
            aria-label="사이드바 닫기"
          >✕</button>
        </div>
      </header>
      <div className="app-fav-sidebar-body">
        {favRooms.length === 0 ? (
          <div className="wrm-dash-empty hint">
            자주 보는 채널의 ★ 아이콘을 눌러 즐겨찾기에 추가해보세요.
          </div>
        ) : (
          <div className="app-fav-sidebar-grid">
            {favRooms.map((r) => renderVideoTile(r))}
          </div>
        )}
      </div>
    </aside>
  )
}
