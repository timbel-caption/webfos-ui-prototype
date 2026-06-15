import { useState, useEffect } from 'react'
import './styles.css'

function AgentVersionUploadModal({ isOpen, onClose, onSubmit }) {
  const [form, setForm] = useState({ agent_name: 'windows-agent', version: '', min_updater_version: '' })
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setForm({ agent_name: 'windows-agent', version: '', min_updater_version: '' })
      setFile(null)
      setError('')
    }
  }, [isOpen])

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.agent_name.trim() || !form.version.trim()) {
      setError('에이전트명과 버전은 필수입니다')
      return
    }
    if (!file) {
      setError('zip 파일을 선택하세요')
      return
    }
    setLoading(true)
    try {
      await onSubmit({
        agentName: form.agent_name.trim(),
        version: form.version.trim(),
        minUpdaterVersion: form.min_updater_version.trim() || undefined,
        file,
      })
      onClose()
    } catch (err) {
      setError(err.message || '업로드에 실패했습니다')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal-card agent-version-upload-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h3 className="modal-title">에이전트 버전 업로드</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>에이전트명</label>
          <input name="agent_name" value={form.agent_name} onChange={handleChange} required />
        </div>

        <div className="form-field">
          <label>버전</label>
          <input name="version" value={form.version} onChange={handleChange} placeholder="예: 1.4.2" required autoFocus />
        </div>

        <div className="form-field">
          <label>최소 updater 버전 (선택)</label>
          <input name="min_updater_version" value={form.min_updater_version} onChange={handleChange} placeholder="예: 0.2.0" />
        </div>

        <div className="form-field">
          <label>아티팩트 (.zip)</label>
          <input type="file" accept=".zip" onChange={(e) => setFile(e.target.files[0] || null)} required />
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>취소</button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? '업로드 중...' : '업로드'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default AgentVersionUploadModal
