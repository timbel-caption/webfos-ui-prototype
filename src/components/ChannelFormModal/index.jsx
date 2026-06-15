import { useState, useEffect } from 'react'
import { CHANNEL_LOGO_OPTIONS, getChannelLogo } from '../../assets/channelLogos'
import { fetchCodesByGroup } from '../../services/adminApi'
import SourcePreviewModal from '../SourcePreviewModal'
import './styles.css'

function ChannelFormModal({ isOpen, onClose, onSubmit, channel }) {
  const isEdit = !!channel
  const [form, setForm] = useState({
    name: '',
    code: '',
    channel_type: '',
    source_type: 'hls',
    signaling_ws_url_main: '',
    signaling_ws_url_backup: '',
    signaling_http_url_main: '',
    signaling_http_url_backup: '',
    access_code_main: '',
    access_code_backup: '',
    caption_url_main: '',
    caption_url_backup: '',
    logo_url: '',
    description: '',
  })
  const [channelTypeOptions, setChannelTypeOptions] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [previewUrl, setPreviewUrl] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('main')

  useEffect(() => {
    if (!isOpen) return
    fetchCodesByGroup('CHANNEL_TYPE')
      .then((data) => setChannelTypeOptions(data.codes || []))
      .catch(() => setChannelTypeOptions([]))
  }, [isOpen])

  useEffect(() => {
    if (isOpen) {
      if (channel) {
        setForm({
          name: channel.name || '',
          code: channel.code || '',
          channel_type: channel.channel_type || '',
          source_type: channel.source_type || 'hls',
          signaling_ws_url_main: channel.signaling_ws_url_main || '',
          signaling_ws_url_backup: channel.signaling_ws_url_backup || '',
          signaling_http_url_main: channel.signaling_http_url_main || '',
          signaling_http_url_backup: channel.signaling_http_url_backup || '',
          access_code_main: channel.access_code_main || '',
          access_code_backup: channel.access_code_backup || '',
          caption_url_main: channel.caption_url_main || '',
          caption_url_backup: channel.caption_url_backup || '',
          logo_url: channel.logo_url || '',
          description: channel.description || '',
        })
      } else {
        setForm({ name: '', code: '', channel_type: '', source_type: 'hls', signaling_ws_url_main: '', signaling_ws_url_backup: '', signaling_http_url_main: '', signaling_http_url_backup: '', access_code_main: '', access_code_backup: '', caption_url_main: '', caption_url_backup: '', logo_url: '', description: '' })
      }
      setError('')
    }
  }, [isOpen, channel])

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
        delete data.code
      }
      if (!data.signaling_ws_url_main) delete data.signaling_ws_url_main
      if (!data.signaling_ws_url_backup) delete data.signaling_ws_url_backup
      if (!data.signaling_http_url_main) delete data.signaling_http_url_main
      if (!data.signaling_http_url_backup) delete data.signaling_http_url_backup
      if (!data.access_code_main) delete data.access_code_main
      if (!data.access_code_backup) delete data.access_code_backup
      if (!data.caption_url_main) delete data.caption_url_main
      if (!data.caption_url_backup) delete data.caption_url_backup
      if (!data.logo_url) delete data.logo_url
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

  const isHls = form.source_type === 'hls'

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal-card channel-form-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h3 className="modal-title">{isEdit ? '채널 수정' : '채널 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>채널 코드</label>
          <input name="code" value={form.code} onChange={handleChange} required disabled={isEdit} autoFocus={!isEdit} />
        </div>

        <div className="form-field">
          <label>채널명</label>
          <input name="name" value={form.name} onChange={handleChange} required autoFocus={isEdit} />
        </div>

        <div className="form-field">
          <label>송출 유형</label>
          <select name="channel_type" value={form.channel_type} onChange={handleChange} required>
            <option value="">선택하세요</option>
            {channelTypeOptions.map((c) => (
              <option key={c.code_value} value={c.code_value}>{c.code_label}</option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label>소스 유형</label>
          <select name="source_type" value={form.source_type} onChange={handleChange}>
            <option value="hls">HLS</option>
            <option value="whip">WHIP</option>
          </select>
        </div>

        <div className="cfm-tabs">
          <button type="button" className={`cfm-tab${activeTab === 'main' ? ' active' : ''}`} onClick={() => setActiveTab('main')}>메인</button>
          <button type="button" className={`cfm-tab${activeTab === 'backup' ? ' active' : ''}`} onClick={() => setActiveTab('backup')}>백업</button>
        </div>

        {(() => {
          const suffix = activeTab === 'main' ? '_main' : '_backup'
          return (
            <>
              <div className="form-field">
                <label>Signaling WS URL{activeTab === 'main' && isHls ? '' : ' (선택)'}</label>
                <div className="url-field-row">
                  <input name={`signaling_ws_url${suffix}`} value={form[`signaling_ws_url${suffix}`]} onChange={handleChange} required={activeTab === 'main' && isHls} placeholder="Signaling WS URL 입력" />
                  <button type="button" className="btn btn-preview" disabled={!form[`signaling_ws_url${suffix}`]} onClick={() => { const wsUrl = form[`signaling_ws_url${suffix}`]; const code = form[`access_code${suffix}`]; setPreviewUrl(code ? `${wsUrl}${wsUrl.includes('?') ? '&' : '?'}code=${encodeURIComponent(code)}` : wsUrl); setPreviewOpen(true) }}>미리보기</button>
                </div>
              </div>

              <div className="form-field">
                <label>Signaling HTTP URL</label>
                <input name={`signaling_http_url${suffix}`} value={form[`signaling_http_url${suffix}`]} onChange={handleChange} placeholder="Signaling HTTP URL 입력" />
              </div>

              <div className="form-field">
                <label>Access Code</label>
                <input name={`access_code${suffix}`} value={form[`access_code${suffix}`]} onChange={handleChange} placeholder="Access Code 입력" />
              </div>

              <div className="form-field">
                <label>자막 URL</label>
                <input name={`caption_url${suffix}`} value={form[`caption_url${suffix}`]} onChange={handleChange} placeholder="자막 URL 입력" />
              </div>
            </>
          )
        })()}

        <div className="form-field">
          <label>로고</label>
          <select name="logo_url" value={form.logo_url} onChange={handleChange}>
            <option value="">로고 없음</option>
            {CHANNEL_LOGO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          {form.logo_url && (() => {
            const logoSrc = getChannelLogo(form.logo_url)
            return logoSrc ? (
              <div className="logo-preview">
                <img src={logoSrc} alt="" style={{ height: 38, objectFit: 'contain' }} />
              </div>
            ) : null
          })()}
        </div>

        <div className="form-field">
          <label>설명</label>
          <textarea name="description" value={form.description} onChange={handleChange} rows="3" />
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>취소</button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? '저장 중...' : (isEdit ? '수정' : '추가')}
          </button>
        </div>
      </form>

      <SourcePreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        sourceType={form.source_type}
        url={previewUrl}
      />
    </div>
  )
}

export default ChannelFormModal
