import { useMemo } from 'react'
import { useFavorites } from '../../contexts/FavoritesContext'

// 화면 우측 가장자리 중앙에 떠 있는 작은 chip — 평소 흐릿, hover 시 또렷.
// closed 일 때만 노출 — open 시에는 사이드바 자체가 자리를 차지하므로 chip 숨김.
//
// 표시 요소: ★ 아이콘 + 즐겨찾기 카운트 + (이슈 발생 시) 빨간 dot.
// "즐겨찾기" 라벨은 chip 이 작아 무의미 — title 툴팁으로만 노출.
// 클릭 → setOpen(true) → 사이드바 펼침.
export default function FavoritesEdgeRail() {
  const { open, setOpen, favorites, issuedChannelIds } = useFavorites()

  const issueCount = useMemo(() => {
    if (!Array.isArray(issuedChannelIds)) return 0
    return issuedChannelIds.filter(id => favorites.has(id)).length
  }, [issuedChannelIds, favorites])

  if (open) return null

  return (
    <button
      type="button"
      className={`app-fav-edge-rail${issueCount > 0 ? ' has-issue' : ''}`}
      onClick={() => setOpen(true)}
      title={`즐겨찾기 열기 — ${favorites.size}개 채널${issueCount > 0 ? ` (이슈 ${issueCount})` : ''}`}
      aria-label="즐겨찾기 사이드바 열기"
    >
      <span className="app-fav-edge-icon">★</span>
      <span className="app-fav-edge-count">{favorites.size}</span>
      {issueCount > 0 && <span className="app-fav-edge-issue-dot" aria-hidden="true" />}
    </button>
  )
}
