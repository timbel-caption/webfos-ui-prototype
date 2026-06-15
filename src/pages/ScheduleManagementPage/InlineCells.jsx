// 편성 목록 인라인 편집용 셀 컴포넌트(프레젠테이셔널).
// 변경된 셀은 .cell-input.changed 로 노란색 강조된다(styles.css).
import { formatTimeInput } from '../../utils/broadcastTime'

const stopClick = (e) => e.stopPropagation()

export function CellText({ value, changed, onChange, ...rest }) {
  return (
    <input
      type="text"
      className={`cell-input${changed ? ' changed' : ''}`}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      onClick={stopClick}
      {...rest}
    />
  )
}

export function CellNumber({ value, changed, onChange, ...rest }) {
  return (
    <input
      type="number"
      className={`cell-input cell-num${changed ? ' changed' : ''}`}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      onClick={stopClick}
      {...rest}
    />
  )
}

export function CellDate({ value, changed, onChange, ...rest }) {
  return (
    <input
      type="date"
      className={`cell-input cell-date${changed ? ' changed' : ''}`}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
      onClick={stopClick}
      {...rest}
    />
  )
}

export function CellTime({ value, changed, onChange, disabled }) {
  return (
    <input
      type="text"
      className={`cell-input cell-time${changed ? ' changed' : ''}`}
      value={value ?? ''}
      placeholder="HH:MM"
      maxLength={5}
      disabled={disabled}
      onChange={(e) => onChange(formatTimeInput(e.target.value))}
      onClick={stopClick}
    />
  )
}

/** options: [{ value, label }] */
export function CellSelect({ value, changed, onChange, options, placeholder = '-', disabled, allowEmpty = true }) {
  return (
    <select
      className={`cell-input${changed ? ' changed' : ''}`}
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value || null)}
      onClick={stopClick}
    >
      {allowEmpty && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

export function CellCheckbox({ checked, changed, onChange }) {
  return (
    <input
      type="checkbox"
      checked={!!checked}
      onChange={(e) => onChange(e.target.checked)}
      onClick={stopClick}
      style={{ cursor: 'pointer', accentColor: changed ? '#ffc107' : undefined }}
    />
  )
}
