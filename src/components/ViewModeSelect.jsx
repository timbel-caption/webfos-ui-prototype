// 뷰 모드 선택 select — 카드 그리드 ↔ 목록.
// CardSizeSelect 와 동일한 컨벤션. value: 'card' | 'list'.
export default function ViewModeSelect({ value, onChange, className = '' }) {
  return (
    <select
      className={`wrm-dash-select${className ? ` ${className}` : ''}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="뷰 모드"
      title="뷰 모드"
    >
      <option value="card">카드</option>
      <option value="list">목록</option>
    </select>
  )
}
