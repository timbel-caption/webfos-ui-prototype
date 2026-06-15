import { useState, useEffect } from 'react'
import MDEditor from '@uiw/react-md-editor'
import { useTheme } from '../../contexts/ThemeContext'
import '../MarkdownDocFormModal/styles.css'

export const BULLETIN_TYPE_OPTIONS = [
  { value: 'urgent', label: '긴급' },
  { value: 'info', label: '안내' },
  { value: 'request', label: '요청' },
]

function BulletinFormModal({ isOpen, onClose, onSubmit, doc, addLabel, editLabel }) {
  const { theme } = useTheme()
  const isEdit = !!doc
  const [form, setForm] = useState({ type: 'info', title: '', content: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    if (doc) {
      setForm({ type: doc.type || 'info', title: doc.title || '', content: doc.content || '' })
    } else {
      setForm({ type: 'info', title: '', content: '' })
    }
    setError('')
  }, [isOpen, doc])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await onSubmit({ type: form.type, title: form.title, content: form.content })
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
      <form className="modal-card markdown-doc-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h3 className="modal-title">{isEdit ? editLabel : addLabel}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>타입</label>
          <select
            name="type"
            value={form.type}
            onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
            required
          >
            {BULLETIN_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label>제목</label>
          <input
            name="title"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            required
            maxLength={200}
          />
        </div>

        <div className="form-field markdown-doc-editor-field" data-color-mode={theme}>
          <label>내용 (Markdown)</label>
          <MDEditor
            value={form.content}
            onChange={(v) => setForm((p) => ({ ...p, content: v || '' }))}
            height={500}
            preview="live"
          />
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

export default BulletinFormModal
