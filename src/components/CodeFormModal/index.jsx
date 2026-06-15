import { useState, useEffect } from 'react'
import './styles.css'

function CodeFormModal({ isOpen, onClose, onSubmit, code, groups }) {
  const isEdit = !!code
  const [form, setForm] = useState({
    code_group: '',
    code_value: '',
    code_label: '',
    sort_order: 0,
    is_active: true,
    description: '',
  })
  const [useNewGroup, setUseNewGroup] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isOpen) {
      if (code) {
        setForm({
          code_group: code.code_group,
          code_value: code.code_value,
          code_label: code.code_label,
          sort_order: code.sort_order ?? 0,
          is_active: code.is_active ?? true,
          description: code.description || '',
        })
        setUseNewGroup(false)
      } else {
        setForm({
          code_group: groups?.[0] || '',
          code_value: '',
          code_label: '',
          sort_order: 0,
          is_active: true,
          description: '',
        })
        setUseNewGroup(false)
      }
      setError('')
    }
  }, [isOpen, code, groups])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    const finalValue = type === 'checkbox' ? checked : (name === 'sort_order' ? parseInt(value, 10) || 0 : value)
    setForm((prev) => ({
      ...prev,
      [name]: finalValue,
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = { ...form }
      if (isEdit) {
        delete data.code_group
        delete data.code_value
      }
      if (!data.description) delete data.description
      await onSubmit(data)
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
      <form className="modal-card code-form-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h3 className="modal-title">{isEdit ? '코드 수정' : '코드 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        {!isEdit && (
          <>
            <div className="form-field">
              <label>코드 그룹</label>
              {!useNewGroup ? (
                <div className="group-select-row">
                  <select name="code_group" value={form.code_group} onChange={handleChange}>
                    {(groups || []).map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setUseNewGroup(true); setForm(prev => ({ ...prev, code_group: '' })) }}>
                    새 그룹
                  </button>
                </div>
              ) : (
                <div className="group-select-row">
                  <input name="code_group" value={form.code_group} onChange={handleChange} placeholder="새 그룹명 입력" required autoFocus />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setUseNewGroup(false); setForm(prev => ({ ...prev, code_group: groups?.[0] || '' })) }}>
                    기존 선택
                  </button>
                </div>
              )}
            </div>

            <div className="form-field">
              <label>코드 값</label>
              <input name="code_value" value={form.code_value} onChange={handleChange} required />
            </div>
          </>
        )}

        {isEdit && (
          <>
            <div className="form-field">
              <label>코드 그룹</label>
              <input value={form.code_group} disabled />
            </div>
            <div className="form-field">
              <label>코드 값</label>
              <input value={form.code_value} disabled />
            </div>
          </>
        )}

        <div className="form-field">
          <label>표시 라벨</label>
          <input name="code_label" value={form.code_label} onChange={handleChange} required />
        </div>

        <div className="form-field">
          <label>정렬 순서</label>
          <input name="sort_order" type="number" value={form.sort_order} onChange={handleChange} />
        </div>

        <div className="form-field form-field-checkbox">
          <label>
            <input name="is_active" type="checkbox" checked={form.is_active} onChange={handleChange} />
            활성
          </label>
        </div>

        <div className="form-field">
          <label>설명</label>
          <input name="description" value={form.description} onChange={handleChange} />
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

export default CodeFormModal
