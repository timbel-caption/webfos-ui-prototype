import { useState, useEffect } from 'react'
import { STT_PROVIDERS } from '../../constants/sttProviders'
import './styles.css'

// STT Endpoint 추가/수정 모달.
// provider 는 미리 정의된 목록(STT_PROVIDERS) 에서 선택 + "기타 (직접 입력)" 옵션으로 자유 입력 허용.
// models 는 한 줄당 한 모델로 입력 받아 submit 시 string[] 로 변환.
// extra_headers 는 프로바이더별 인증/커스텀 HTTP 헤더(JSON 객체)용.
function SttEndpointFormModal({ isOpen, onClose, onSubmit, endpoint }) {
  const isEdit = !!endpoint
  const [form, setForm] = useState({
    providerSelect: STT_PROVIDERS[0],
    providerCustom: '',
    name: '',
    endpoint: '',
    modelsText: '',
    auth_token: '',
    timeout_sec: '',
    tag: '',
    memo: '',
    extra_headers: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    if (endpoint) {
      const known = STT_PROVIDERS.includes(endpoint.provider)
      setForm({
        providerSelect: known ? endpoint.provider : '__custom__',
        providerCustom: known ? '' : (endpoint.provider || ''),
        name: endpoint.name || '',
        endpoint: endpoint.endpoint || '',
        modelsText: Array.isArray(endpoint.models) ? endpoint.models.join('\n') : '',
        auth_token: endpoint.auth_token || '',
        timeout_sec: endpoint.timeout_sec != null ? String(endpoint.timeout_sec) : '',
        tag: endpoint.tag || '',
        memo: endpoint.memo || '',
        extra_headers: endpoint.extra_headers ? JSON.stringify(endpoint.extra_headers, null, 2) : '',
      })
    } else {
      setForm({
        providerSelect: STT_PROVIDERS[0],
        providerCustom: '',
        name: '',
        endpoint: '',
        modelsText: '',
        auth_token: '',
        timeout_sec: '',
        tag: '',
        memo: '',
        extra_headers: '',
      })
    }
    setError('')
  }, [isOpen, endpoint])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const provider = form.providerSelect === '__custom__'
      ? form.providerCustom.trim()
      : form.providerSelect
    if (!provider) {
      setError('프로바이더를 입력하세요')
      return
    }
    if (!form.name.trim()) {
      setError('이름을 입력하세요')
      return
    }
    if (!form.endpoint.trim()) {
      setError('엔드포인트 URL 을 입력하세요')
      return
    }

    const models = form.modelsText
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)

    let extraHeadersParsed = null
    if (form.extra_headers.trim()) {
      try {
        extraHeadersParsed = JSON.parse(form.extra_headers)
        if (typeof extraHeadersParsed !== 'object' || Array.isArray(extraHeadersParsed) || extraHeadersParsed === null) {
          setError('extra_headers 는 JSON 객체여야 합니다')
          return
        }
      } catch {
        setError('extra_headers 의 JSON 형식이 올바르지 않습니다')
        return
      }
    }

    const payload = {
      provider,
      name: form.name.trim(),
      endpoint: form.endpoint.trim(),
      models,
      auth_token: form.auth_token.trim() || null,
      timeout_sec: form.timeout_sec === '' ? null : parseInt(form.timeout_sec, 10),
      tag: form.tag.trim() || null,
      memo: form.memo.trim() || null,
      extra_headers: extraHeadersParsed,
    }
    if (payload.timeout_sec != null && (Number.isNaN(payload.timeout_sec) || payload.timeout_sec < 0)) {
      setError('타임아웃은 0 이상의 정수여야 합니다')
      return
    }

    setLoading(true)
    try {
      await onSubmit(payload)
      onClose()
    } catch (err) {
      setError(err.message || '저장에 실패했습니다')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  const showCustomProvider = form.providerSelect === '__custom__'

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form
        className="modal-card stt-endpoint-form-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h3 className="modal-title">{isEdit ? 'STT Endpoint 수정' : 'STT Endpoint 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>프로바이더 *</label>
          <select
            name="providerSelect"
            value={form.providerSelect}
            onChange={handleChange}
            required
          >
            {STT_PROVIDERS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
            <option value="__custom__">기타 (직접 입력)</option>
          </select>
          {showCustomProvider && (
            <input
              type="text"
              name="providerCustom"
              value={form.providerCustom}
              onChange={handleChange}
              placeholder="프로바이더 이름"
              className="stt-endpoint-provider-custom"
              required
            />
          )}
        </div>

        <div className="form-field">
          <label>이름 *</label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="예: clova-stt-prod"
            required
          />
        </div>

        <div className="form-field">
          <label>엔드포인트 URL *</label>
          <input
            type="text"
            name="endpoint"
            value={form.endpoint}
            onChange={handleChange}
            placeholder="https://clovaspeech-gw.ncloud.com/external/v1/..."
            required
          />
        </div>

        <div className="form-field">
          <label>모델 (한 줄에 한 개)</label>
          <textarea
            name="modelsText"
            value={form.modelsText}
            onChange={handleChange}
            rows={4}
            placeholder={'general\nko-KR'}
            spellCheck={false}
          />
        </div>

        <div className="form-field">
          <label>인증 토큰</label>
          <input
            type="text"
            name="auth_token"
            value={form.auth_token}
            onChange={handleChange}
            placeholder="API key / token"
            spellCheck={false}
          />
        </div>

        <div className="form-row">
          <div className="form-field">
            <label>타임아웃 (초)</label>
            <input
              type="number"
              name="timeout_sec"
              value={form.timeout_sec}
              onChange={handleChange}
              min="0"
              placeholder="예: 30"
            />
          </div>
          <div className="form-field">
            <label>태그</label>
            <input
              type="text"
              name="tag"
              value={form.tag}
              onChange={handleChange}
              placeholder="예: production"
            />
          </div>
        </div>

        <div className="form-field">
          <label>메모</label>
          <textarea
            name="memo"
            value={form.memo}
            onChange={handleChange}
            rows={2}
            placeholder="자유 메모"
          />
        </div>

        <details className="stt-endpoint-advanced">
          <summary>고급 (HTTP 헤더)</summary>
          <div className="stt-endpoint-advanced-content">
            <p className="stt-endpoint-advanced-hint">
              프로바이더별 인증/커스텀 헤더를 JSON 객체로 지정합니다.
              (예: Clova X 의 X-NCP-APIGW-API-KEY 등)
            </p>
            <div className="form-field">
              <label>extra_headers (JSON 객체)</label>
              <textarea
                name="extra_headers"
                value={form.extra_headers}
                onChange={handleChange}
                rows={3}
                placeholder={'{\n  "X-CLOVASPEECH-API-KEY": "..."\n}'}
                spellCheck={false}
              />
            </div>
          </div>
        </details>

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

export default SttEndpointFormModal
