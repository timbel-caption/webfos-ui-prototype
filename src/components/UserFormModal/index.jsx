import { useState, useEffect } from 'react'
import { fetchCodesByGroup } from '../../services/adminApi'
import './styles.css'

const ROLES = [
  { value: 'admin', label: '관리자' },
  { value: 'worker', label: '속기사' },
  { value: 'reviewer', label: '감수자' },
  { value: 'student', label: '학생' },
]

function UserFormModal({ isOpen, onClose, onSubmit, user }) {
  const isEdit = !!user
  const [form, setForm] = useState({
    login_id: '',
    password: '',
    name: '',
    email: '',
    phone: '',
    role_code: 'worker',
    application_grade: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [applicationGrades, setApplicationGrades] = useState([])

  useEffect(() => {
    if (isOpen) {
      fetchCodesByGroup('APPLICATION_GRADE')
        .then((data) => setApplicationGrades(data.codes || []))
        .catch(() => setApplicationGrades([]))
      if (user) {
        setForm({
          login_id: user.login_id,
          password: '',
          name: user.name || '',
          email: user.email || '',
          phone: user.phone || '',
          role_code: user.role_code || 'worker',
          application_grade: user.application_grade || '',
        })
      } else {
        setForm({ login_id: '', password: '', name: '', email: '', phone: '', role_code: 'worker', application_grade: '' })
      }
      setError('')
    }
  }, [isOpen, user])

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = { ...form }
      if (isEdit) {
        delete data.login_id
        if (!data.password) delete data.password
      }
      // remove empty optional fields
      if (!data.email) delete data.email
      if (!data.phone) delete data.phone
      if (!data.application_grade) delete data.application_grade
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
      <form className="modal-card user-form-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h3 className="modal-title">{isEdit ? '사용자 수정' : '사용자 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        {!isEdit && (
          <div className="form-field">
            <label>아이디</label>
            <input name="login_id" value={form.login_id} onChange={handleChange} required autoFocus />
          </div>
        )}

        <div className="form-field">
          <label>{isEdit ? '비밀번호 (변경 시 입력)' : '비밀번호'}</label>
          <input name="password" type="password" value={form.password} onChange={handleChange} required={!isEdit} />
        </div>

        <div className="form-field">
          <label>이름</label>
          <input name="name" value={form.name} onChange={handleChange} required />
        </div>

        <div className="form-field">
          <label>이메일</label>
          <input name="email" type="email" value={form.email} onChange={handleChange} />
        </div>

        <div className="form-field">
          <label>전화번호</label>
          <input name="phone" value={form.phone} onChange={handleChange} />
        </div>

        <div className="form-field">
          <label>역할</label>
          <select name="role_code" value={form.role_code} onChange={handleChange}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label>신청등급</label>
          <select name="application_grade" value={form.application_grade} onChange={handleChange}>
            <option value="">선택 안함</option>
            {applicationGrades.map((g) => (
              <option key={g.code_value} value={g.code_value}>{g.code_label}</option>
            ))}
          </select>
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

export default UserFormModal
