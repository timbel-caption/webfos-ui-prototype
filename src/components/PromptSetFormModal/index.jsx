import { useState, useEffect } from 'react'
import './styles.css'

// Prompt Set 의 name/memo 만 편집. 멤버 관리는 별도 PromptSetDetailModal.
function PromptSetFormModal({ isOpen, onClose, onSubmit, initial }) {
  const isEdit = !!(initial && initial.id)
  const [form, setForm] = useState({ name: '', memo: '', is_default: false })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    if (initial) {
      setForm({
        name: initial.name || '',
        memo: initial.memo || '',
        is_default: !!initial.is_default,
      })
    } else {
      setForm({ name: '', memo: '', is_default: false })
    }
    setError('')
  }, [isOpen, initial])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.name.trim()) { setError('이름을 입력하세요'); return }
    setLoading(true)
    try {
      await onSubmit({
        name: form.name.trim(),
        memo: form.memo.trim() || null,
        is_default: !!form.is_default,
      })
      onClose()
    } catch (err) {
      setError(err.message || '저장에 실패했습니다')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form
        className="modal-card prompt-set-form-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h3 className="modal-title">{isEdit ? 'Prompt Set 수정' : 'Prompt Set 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>이름 *</label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="예: 뉴스 채널 v1"
            required
          />
        </div>

        <div className="form-field">
          <label>메모</label>
          <textarea
            name="memo"
            value={form.memo}
            onChange={handleChange}
            rows={3}
            placeholder="이 set 의 용도/특이사항"
          />
        </div>

        <div className="form-field prompt-set-default-field">
          <label className="prompt-set-default-label">
            <input
              type="checkbox"
              name="is_default"
              checked={form.is_default}
              onChange={handleChange}
            />
            <span><strong>기본(default) 셋</strong>으로 설정</span>
          </label>
          <p className="prompt-set-default-hint">
            전체에서 단 하나의 set 만 기본이 될 수 있습니다. 다른 기본 set 이 있다면 자동으로 해제됩니다.
          </p>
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

export default PromptSetFormModal
