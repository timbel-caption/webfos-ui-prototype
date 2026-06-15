import { useMemo } from 'react'
import { useLocalStorageState } from '../../../hooks/useLocalStorageState'
import { useFavorites } from '../../../contexts/FavoritesContext'
import CardSizeSelect from '../../../components/CardSizeSelect'
import ChannelSystemTile from './ChannelSystemTile'

// 채널별 시스템 모니터링 카드 그리드.
// 검색 + 카드 크기는 시스템 탭 내부 state (송출 탭과는 별도 영구화 키).
// 즐겨찾기는 글로벌 FavoritesContext 단일 소스 — 글로벌 사이드바와 즉시 sync.
export default function ChannelSystemGrid({
  rooms, channelDetails, channelHealthMap, channelMetricsHistory,
  getChannelName, onSelectChannel,
}) {
  const { favorites, toggleFavorite: onToggleFavorite } = useFavorites()
  const [search, setSearch] = useLocalStorageState('wrm.system.search', '')
  const [cardSize, setCardSize] = useLocalStorageState('wrm.system.cardSize', 's')

  const normSearch = (search || '').trim().toLowerCase()
  const filteredRooms = useMemo(() => {
    if (!normSearch) return rooms
    return rooms.filter(r => {
      const name = (getChannelName?.(r.channelId) || r.channelName || '').toLowerCase()
      return name.includes(normSearch)
    })
  }, [rooms, normSearch, getChannelName])

  const sizeMin = { s: 170, m: 220, l: 280 }[cardSize] || 220

  return (
    <section className="wrm-system-channels">
      <header className="wrm-system-channels-head">
        <div className="wrm-system-channels-title">
          <span>채널별 시스템 상태</span>
          <span className="wrm-system-channels-count">({filteredRooms.length})</span>
        </div>
        <div className="wrm-system-channels-controls">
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
          <CardSizeSelect value={cardSize} onChange={setCardSize} />
        </div>
      </header>

      {filteredRooms.length === 0 ? (
        <div className="wrm-dash-empty">
          {normSearch ? '검색 조건과 일치하는 채널이 없습니다' : '등록된 채널이 없습니다'}
        </div>
      ) : (
        <div className="wrm-dashboard-grid compact" style={{ '--wrm-tile-min': `${sizeMin}px` }}>
          {filteredRooms.map(r => (
            <ChannelSystemTile
              key={r.channelId}
              channelId={r.channelId}
              channelName={getChannelName(r.channelId)}
              participantCount={r.participantCount}
              detail={channelDetails[r.channelId]}
              health={channelHealthMap[r.channelId]}
              metricsHistory={channelMetricsHistory[r.channelId]}
              favorited={favorites.has(r.channelId)}
              onToggleFavorite={(next) => onToggleFavorite(r.channelId, next)}
              onClick={() => onSelectChannel(r.channelId)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
