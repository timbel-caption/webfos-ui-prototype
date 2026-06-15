// 폴링 주기 select. value/onChange + options (ms 배열) prop.
// 라벨은 < 60초면 "N초마다", 그 이상은 "N분마다".
// 옵션에 없는 value 가 들어와도 자연스럽게 첫 옵션으로 fallback.
// 스타일은 .wrm-dash-select 재활용 (CardSizeSelect 와 동일).
export default function RefreshIntervalSelect({
  value,
  onChange,
  options = [2000, 5000, 10000, 30000, 60000],
  ariaLabel = '새로고침 주기',
  title = '새로고침 주기',
}) {
  // 안전: value 가 옵션에 없거나 undefined 면 첫 옵션을 선택값으로 표시.
  const safeValue = options.includes(value) ? value : options[0]
  return (
    <select
      className="wrm-dash-select"
      value={safeValue}
      onChange={(e) => onChange?.(parseInt(e.target.value, 10))}
      aria-label={ariaLabel}
      title={title}
    >
      {options.map(ms => (
        <option key={ms} value={ms}>↻ {formatInterval(ms)}</option>
      ))}
    </select>
  )
}

function formatInterval(ms) {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}초마다`
  return `${s / 60}분마다`
}
