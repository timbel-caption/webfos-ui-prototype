import { useState, useEffect } from 'react'
import { fetchPromptSets } from '../../services/adminApi'
import { useRatings } from '../../hooks/useRatings'
import './styles.css'

function ProgramFormModal({ isOpen, onClose, onSubmit, program }) {
  const isEdit = !!program
  const { rootRatings, loadRootRatings, loadSubRatings } = useRatings()
  const [subRatings, setSubRatings] = useState([])
  const [promptSets, setPromptSets] = useState([])
  const [form, setForm] = useState({
    name: '',
    rating_id: '',
    sub_rating_id: '',
    is_rerun: false,
    is_active: true,
    description: '',
    sort_order: 0,
    prompt_set_id: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isOpen) {
      loadRootRatings()
      fetchPromptSets()
        .then((res) => setPromptSets(Array.isArray(res?.sets) ? res.sets : []))
        .catch(() => setPromptSets([]))

      if (program) {
        setForm({
          name: program.name || '',
          rating_id: program.rating_id || '',
          sub_rating_id: program.sub_rating_id || '',
          is_rerun: program.is_rerun ?? false,
          is_active: program.is_active ?? true,
          description: program.description || '',
          sort_order: program.sort_order ?? 0,
          prompt_set_id: program.prompt_set_id || '',
        })
        if (program.rating_id) {
          loadSubRatings(program.rating_id).then((subs) => setSubRatings(subs || []))
        }
      } else {
        setForm({ name: '', rating_id: '', sub_rating_id: '', is_rerun: false, is_active: true, description: '', sort_order: 0, prompt_set_id: '' })
        setSubRatings([])
      }
      setError('')
    }
  }, [isOpen, program, loadRootRatings, loadSubRatings])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
  }

  const handleRatingChange = async (e) => {
    const ratingId = e.target.value
    setForm((prev) => ({ ...prev, rating_id: ratingId, sub_rating_id: '' }))
    if (ratingId) {
      const subs = await loadSubRatings(ratingId)
      setSubRatings(subs || [])
    } else {
      setSubRatings([])
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = {
        name: form.name,
        is_rerun: form.is_rerun,
        is_active: form.is_active,
        sort_order: parseInt(form.sort_order, 10) || 0,
      }
      if (form.rating_id) data.rating_id = form.rating_id
      if (form.sub_rating_id) data.sub_rating_id = form.sub_rating_id
      if (form.description) data.description = form.description
      // 항상 보내서 "(미지정)" 선택 시 서버에서 null 로 풀리도록.
      data.prompt_set_id = form.prompt_set_id || null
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
      <form className="modal-card program-form-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h3 className="modal-title">{isEdit ? '프로그램 수정' : '프로그램 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>프로그램명</label>
          <input name="name" value={form.name} onChange={handleChange} required autoFocus placeholder="프로그램명 입력" />
        </div>

        <div className="form-field">
          <label>등급 (1depth)</label>
          <select name="rating_id" value={form.rating_id} onChange={handleRatingChange}>
            <option value="">선택 안 함</option>
            {rootRatings.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </div>

        {subRatings.length > 0 && (
          <div className="form-field">
            <label>세부등급 (2depth)</label>
            <select name="sub_rating_id" value={form.sub_rating_id} onChange={handleChange}>
              <option value="">선택 안 함</option>
              {subRatings.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>
        )}

        <div className="form-row">
          <div className="form-field">
            <label>정렬순서</label>
            <input type="number" name="sort_order" value={form.sort_order} onChange={handleChange} min="0" />
          </div>
          <div className="form-field checkbox-field">
            <label>
              <input type="checkbox" name="is_rerun" checked={form.is_rerun} onChange={handleChange} />
              재방송
            </label>
          </div>
          <div className="form-field checkbox-field">
            <label>
              <input type="checkbox" name="is_active" checked={form.is_active} onChange={handleChange} />
              활성
            </label>
          </div>
        </div>

        <div className="form-field">
          <label>프롬프트 셋</label>
          <select name="prompt_set_id" value={form.prompt_set_id} onChange={handleChange}>
            <option value="">(미지정)</option>
            {promptSets.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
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

export default ProgramFormModal
