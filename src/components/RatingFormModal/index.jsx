import { useState, useEffect } from 'react'
import './styles.css'

function RatingFormModal({ isOpen, onClose, onSubmit, rating, parentRating }) {
  const isEdit = !!rating
  const [form, setForm] = useState({
    code: '',
    label: '',
    sort_order: 0,
    is_active: true,
    description: '',
    per_minute_rate: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isOpen) {
      if (rating) {
        setForm({
          code: rating.code || '',
          label: rating.label || '',
          sort_order: rating.sort_order ?? 0,
          is_active: rating.is_active ?? true,
          description: rating.description || '',
          per_minute_rate: rating.per_minute_rate ?? '',
        })
      } else {
        setForm({ code: '', label: '', sort_order: 0, is_active: true, description: '', per_minute_rate: '' })
      }
      setError('')
    }
  }, [isOpen, rating])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = {
        code: form.code,
        label: form.label,
        sort_order: parseInt(form.sort_order, 10) || 0,
        is_active: form.is_active,
      }
      if (form.description) data.description = form.description
      if (form.per_minute_rate !== '') data.per_minute_rate = parseInt(form.per_minute_rate, 10)
      if (parentRating && !isEdit) data.parent_id = parentRating.id
      await onSubmit(data)
      onClose()
    } catch (err) {
      setError(err.message || '저장에 실패했습니다')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  const title = isEdit
    ? (parentRating ? '세부등급 수정' : '등급 수정')
    : (parentRating ? `세부등급 추가 (${parentRating.label})` : '등급 추가')

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal-card rating-form-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h3 className="modal-title">{title}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>코드</label>
          <input name="code" value={form.code} onChange={handleChange} required autoFocus placeholder="예: ALL, 15, VIOLENCE" />
        </div>

        <div className="form-field">
          <label>라벨</label>
          <input name="label" value={form.label} onChange={handleChange} required placeholder="예: 전체, 15세, 폭력성" />
        </div>

        <div className="form-row">
          <div className="form-field">
            <label>정렬순서</label>
            <input type="number" name="sort_order" value={form.sort_order} onChange={handleChange} min="0" />
          </div>
          <div className="form-field checkbox-field">
            <label>
              <input type="checkbox" name="is_active" checked={form.is_active} onChange={handleChange} />
              활성
            </label>
          </div>
        </div>

        <div className="form-field">
          <label>분당 단가 (원)</label>
          <input type="number" name="per_minute_rate" value={form.per_minute_rate} onChange={handleChange} min="0" placeholder="미설정" />
        </div>

        <div className="form-field">
          <label>설명</label>
          <textarea name="description" value={form.description} onChange={handleChange} rows="2" />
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

export default RatingFormModal
