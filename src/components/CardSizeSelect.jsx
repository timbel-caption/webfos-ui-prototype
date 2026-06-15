// 카드 크기 선택 select — 송출/이슈 탭 nav 와 시스템 탭의 [채널별 시스템 상태] 헤더에서 공용.
//
// value: 's' | 'm' | 'l' (호출자 영구화 키와 무관 — 상태는 부모가 보유)
// 라벨은 "작게 / 중간 / 크게" (S/M/L 괄호 표기는 사용자 요청에 따라 제거).
export default function CardSizeSelect({ value, onChange, className = '' }) {
  return (
    <select
      className={`wrm-dash-select${className ? ` ${className}` : ''}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="카드 크기"
      title="카드 크기"
    >
      <option value="s">작게</option>
      <option value="m">중간</option>
      <option value="l">크게</option>
    </select>
  )
}
