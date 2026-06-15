// 채널 카드의 즐겨찾기 별 아이콘 토글.
// favorited=true → 채움별(노랑), false → 빈별(회색).
export default function FavoriteToggle({ favorited, onToggle, className = '' }) {
  const handle = (e) => {
    e.stopPropagation()
    onToggle?.(!favorited)
  }
  return (
    <button
      type="button"
      className={`wrm-dash-fav ${favorited ? 'on' : 'off'} ${className}`}
      onClick={handle}
      title={favorited ? '즐겨찾기에서 제거' : '즐겨찾기에 추가'}
      aria-pressed={favorited}
      aria-label={favorited ? '즐겨찾기 제거' : '즐겨찾기 추가'}
    >
      {favorited ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2l2.94 6.91L22 9.97l-5.5 4.97L18.18 22 12 18.27 5.82 22l1.68-7.06L2 9.97l7.06-1.06L12 2z" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2l2.94 6.91L22 9.97l-5.5 4.97L18.18 22 12 18.27 5.82 22l1.68-7.06L2 9.97l7.06-1.06L12 2z" />
        </svg>
      )}
    </button>
  )
}
