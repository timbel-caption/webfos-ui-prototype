import { useState, useEffect } from 'react'
import { LLM_PROVIDERS } from '../../constants/llmProviders'
import './styles.css'

// LLM Endpoint 추가/수정 모달.
// provider 는 미리 정의된 목록(LLM_PROVIDERS) 에서 선택 + "기타 (직접 입력)" 옵션으로 자유 입력 허용.
// models 는 한 줄당 한 모델로 입력 받아 submit 시 string[] 로 변환.
function LlmEndpointFormModal({ isOpen, onClose, onSubmit, endpoint }) {
  const isEdit = !!endpoint
  const [form, setForm] = useState({
    providerSelect: LLM_PROVIDERS[0],
    providerCustom: '',
    name: '',
    endpoint: '',
    modelsText: '',
    auth_token: '',
    timeout_sec: '',
    tag: '',
    memo: '',
    default_temperature: '',
    default_max_tokens: '',
    default_top_p: '',
    extra_params: '',
    extra_headers: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    if (endpoint) {
      const known = LLM_PROVIDERS.includes(endpoint.provider)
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
        default_temperature: endpoint.default_temperature != null ? String(endpoint.default_temperature) : '',
        default_max_tokens: endpoint.default_max_tokens != null ? String(endpoint.default_max_tokens) : '',
        default_top_p: endpoint.default_top_p != null ? String(endpoint.default_top_p) : '',
        extra_params: endpoint.extra_params ? JSON.stringify(endpoint.extra_params, null, 2) : '',
        extra_headers: endpoint.extra_headers ? JSON.stringify(endpoint.extra_headers, null, 2) : '',
      })
    } else {
      setForm({
        providerSelect: LLM_PROVIDERS[0],
        providerCustom: '',
        name: '',
        endpoint: '',
        modelsText: '',
        auth_token: '',
        timeout_sec: '',
        tag: '',
        memo: '',
        default_temperature: '',
        default_max_tokens: '',
        default_top_p: '',
        extra_params: '',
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

    let extraParamsParsed = null
    if (form.extra_params.trim()) {
      try {
        extraParamsParsed = JSON.parse(form.extra_params)
        if (typeof extraParamsParsed !== 'object' || Array.isArray(extraParamsParsed) || extraParamsParsed === null) {
          setError('extra_params 는 JSON 객체여야 합니다')
          return
        }
      } catch {
        setError('extra_params 의 JSON 형식이 올바르지 않습니다')
        return
      }
    }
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
      default_temperature: form.default_temperature === '' ? null : Number(form.default_temperature),
      default_max_tokens: form.default_max_tokens === '' ? null : parseInt(form.default_max_tokens, 10),
      default_top_p: form.default_top_p === '' ? null : Number(form.default_top_p),
      extra_params: extraParamsParsed,
      extra_headers: extraHeadersParsed,
    }
    if (payload.timeout_sec != null && (Number.isNaN(payload.timeout_sec) || payload.timeout_sec < 0)) {
      setError('타임아웃은 0 이상의 정수여야 합니다')
      return
    }
    if (payload.default_temperature != null && (Number.isNaN(payload.default_temperature) || payload.default_temperature < 0 || payload.default_temperature > 2)) {
      setError('temperature 는 0 ~ 2 사이의 숫자여야 합니다')
      return
    }
    if (payload.default_max_tokens != null && (Number.isNaN(payload.default_max_tokens) || payload.default_max_tokens < 0)) {
      setError('max_tokens 는 0 이상의 정수여야 합니다')
      return
    }
    if (payload.default_top_p != null && (Number.isNaN(payload.default_top_p) || payload.default_top_p < 0 || payload.default_top_p > 1)) {
      setError('top_p 는 0 ~ 1 사이의 숫자여야 합니다')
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
        className="modal-card llm-endpoint-form-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h3 className="modal-title">{isEdit ? 'LLM Endpoint 수정' : 'LLM Endpoint 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>프로바이더 *</label>
          <select
            name="providerSelect"
            value={form.providerSelect}
            onChange={handleChange}
            required
          >
            {LLM_PROVIDERS.map((p) => (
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
              className="llm-endpoint-provider-custom"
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
            placeholder="예: openai-prod"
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
            placeholder="https://api.openai.com/v1/chat/completions"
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
            placeholder={'gpt-4o\ngpt-4o-mini'}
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
            placeholder="sk-..."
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

        <details className="llm-endpoint-defaults">
          <summary>기본 파라미터 (LLM body 머지)</summary>
          {/* 펼치면 모달 우측에 side-panel 로 나옴 (좁은 뷰포트에선 in-flow 폴백) */}
          <div className="llm-endpoint-defaults-content">
          <p className="llm-endpoint-defaults-hint">
            지정한 값은 이 엔드포인트로 호출되는 모든 prompt 의 LLM body 에 기본값으로 적용됩니다.
            prompt 별 params 가 있으면 그쪽이 우선합니다.
          </p>

          <div className="form-row">
            <div className="form-field">
              <label>temperature</label>
              <input
                type="number"
                name="default_temperature"
                value={form.default_temperature}
                onChange={handleChange}
                min="0"
                max="2"
                step="0.1"
                placeholder="0 ~ 2"
              />
            </div>
            <div className="form-field">
              <label>max_tokens</label>
              <input
                type="number"
                name="default_max_tokens"
                value={form.default_max_tokens}
                onChange={handleChange}
                min="0"
                step="1"
                placeholder="예: 300"
              />
            </div>
            <div className="form-field">
              <label>top_p</label>
              <input
                type="number"
                name="default_top_p"
                value={form.default_top_p}
                onChange={handleChange}
                min="0"
                max="1"
                step="0.05"
                placeholder="0 ~ 1"
              />
            </div>
          </div>

          <div className="form-field">
            <label>extra_params (JSON 객체)</label>
            <textarea
              name="extra_params"
              value={form.extra_params}
              onChange={handleChange}
              rows={3}
              placeholder={'{\n  "frequency_penalty": 0.5\n}'}
              spellCheck={false}
            />
          </div>

          <div className="form-field">
            <label>extra_headers (JSON 객체)</label>
            <textarea
              name="extra_headers"
              value={form.extra_headers}
              onChange={handleChange}
              rows={3}
              placeholder={'{\n  "OpenAI-Organization": "org-..."\n}'}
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

export default LlmEndpointFormModal
