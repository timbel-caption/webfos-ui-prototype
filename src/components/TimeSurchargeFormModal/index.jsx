import { useState, useEffect } from 'react'
import './styles.css'

// 방송국 기준: 03:00 ~ 28:00 (익일 04:00)
const HOURS_START = Array.from({ length: 25 }, (_, i) => i + 3)  // 3~27
const HOURS_END = Array.from({ length: 25 }, (_, i) => i + 4)    // 4~28

function TimeSurchargeFormModal({ isOpen, onClose, onSubmit, surcharge, existingSurcharges = [] }) {
  const isEdit = !!surcharge
  const [form, setForm] = useState({
    start_hour: '3',
    end_hour: '4',
    surcharge_percent: '100',
    label: '',
    is_active: true,
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isOpen) {
      if (surcharge) {
        setForm({
          start_hour: String(surcharge.start_hour),
          end_hour: String(surcharge.end_hour),
          surcharge_percent: String(surcharge.surcharge_percent),
          label: surcharge.label || '',
          is_active: surcharge.is_active ?? true,
        })
      } else {
        setForm({ start_hour: '3', end_hour: '4', surcharge_percent: '100', label: '', is_active: true })
      }
      setError('')
    }
  }, [isOpen, surcharge])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const startH = parseInt(form.start_hour, 10)
    const endH = parseInt(form.end_hour, 10)
    if (endH <= startH) {
      setError('종료 시각은 시작 시각 이후여야 합니다')
      return
    }

    const others = existingSurcharges.filter((s) => !surcharge || s.id !== surcharge.id)
    const overlap = others.find((s) => s.start_hour < endH && s.end_hour > startH)
    if (overlap) {
      const fmtH = (h) => String(h).padStart(2, '0') + ':00'
      setError(`${fmtH(overlap.start_hour)} ~ ${fmtH(overlap.end_hour)} 시간대와 겹칩니다`)
      return
    }

    setLoading(true)
    try {
      const data = {
        start_hour: startH,
        end_hour: endH,
        surcharge_percent: parseInt(form.surcharge_percent, 10),
        is_active: form.is_active,
      }
      if (form.label) data.label = form.label
      await onSubmit(data)
      onClose()
    } catch (err) {
      setError(err.message || '저장에 실패했습니다')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  const formatHour = (h) => String(h).padStart(2, '0') + ':00' + (h >= 24 ? ' (익일)' : '')

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal-card surcharge-form-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h3 className="modal-title">{isEdit ? '시간대 할증 수정' : '시간대 할증 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-row">
          <div className="form-field">
            <label>시작 시각</label>
            <select name="start_hour" value={form.start_hour} onChange={handleChange} required>
              {HOURS_START.map((h) => (
                <option key={h} value={h}>{formatHour(h)}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label>종료 시각</label>
            <select name="end_hour" value={form.end_hour} onChange={handleChange} required>
              {HOURS_END.map((h) => (
                <option key={h} value={h}>{formatHour(h)}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-field">
          <label>할증 비율 (%)</label>
          <input type="number" name="surcharge_percent" value={form.surcharge_percent} onChange={handleChange} required min="0" />
        </div>

        <div className="form-field">
          <label>라벨</label>
          <input type="text" name="label" value={form.label} onChange={handleChange} placeholder="예: 아침 시간대" />
        </div>

        <div className="form-field checkbox-field">
          <label>
            <input type="checkbox" name="is_active" checked={form.is_active} onChange={handleChange} />
            활성
          </label>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>취소</button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? '저장 중...' : (isEdit ? '수정' : '추가')}
          </button>
        </div>
      </form>
    </div>
  )
}

export default TimeSurchargeFormModal
