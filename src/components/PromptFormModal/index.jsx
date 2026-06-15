import { useState, useEffect } from 'react'
import { PROMPT_ROLES } from '../../constants/promptRoles'
import './styles.css'

// 어드민 [설정] → [Prompts] 의 추가/수정 모달.
// 필드: role(select), name, system_prompt, user_prompt, memo + 고급 파라미터.
// 고급 파라미터는 LlmEndpointFormModal 처럼 펼치면 모달 우측 side-panel 로 빠진다.
//
// initial prop 으로 prompt 객체(수정 시) 또는 revision 객체(이력 복원 시) 가 들어옴.
// 두 경우 모두 동일한 필드 모양이라 동일하게 prefill.
function PromptFormModal({ isOpen, onClose, onSubmit, initial }) {
  const isEdit = !!(initial && initial.id) // revision restore 도 id 가 있지만 promptId 로 식별. 부모가 mode 결정.
  const [form, setForm] = useState({
    role: PROMPT_ROLES[0].value,
    name: '',
    system_prompt: '',
    user_prompt: '',
    memo: '',
    is_default: false,
    // 고급 파라미터 (params 직렬화 전 폼 상태)
    temperature: '',
    max_tokens: '',
    top_p: '',
    response_format_type: 'none',
    json_schema: '',
    extra: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    if (initial) {
      const p = (initial.params && typeof initial.params === 'object') ? initial.params : {}
      const known = new Set(['temperature', 'max_tokens', 'top_p', 'response_format'])
      const rest = {}
      for (const k of Object.keys(p)) if (!known.has(k)) rest[k] = p[k]
      let rfType = 'none'
      let jsonSchema = ''
      if (p.response_format && typeof p.response_format === 'object') {
        if (p.response_format.type === 'json_object') rfType = 'json_object'
        else if (p.response_format.type === 'json_schema') {
          rfType = 'json_schema'
          jsonSchema = JSON.stringify(p.response_format.json_schema ?? {}, null, 2)
        }
      }
      setForm({
        role: initial.role || PROMPT_ROLES[0].value,
        name: initial.name || '',
        system_prompt: initial.system_prompt || '',
        user_prompt: initial.user_prompt || '',
        memo: initial.memo || '',
        is_default: !!initial.is_default,
        temperature: p.temperature != null ? String(p.temperature) : '',
        max_tokens: p.max_tokens != null ? String(p.max_tokens) : '',
        top_p: p.top_p != null ? String(p.top_p) : '',
        response_format_type: rfType,
        json_schema: jsonSchema,
        extra: Object.keys(rest).length > 0 ? JSON.stringify(rest, null, 2) : '',
      })
    } else {
      setForm({
        role: PROMPT_ROLES[0].value,
        name: '',
        system_prompt: '',
        user_prompt: '',
        memo: '',
        is_default: false,
        temperature: '',
        max_tokens: '',
        top_p: '',
        response_format_type: 'none',
        json_schema: '',
        extra: '',
      })
    }
    setError('')
  }, [isOpen, initial])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
  }

  // params 직렬화 — 빈 값은 키 자체를 빼서 "override 없음" 의미.
  const buildParams = () => {
    const params = {}
    if (form.temperature !== '') {
      const v = Number(form.temperature)
      if (!Number.isFinite(v) || v < 0 || v > 2) throw new Error('temperature 는 0 ~ 2')
      params.temperature = v
    }
    if (form.max_tokens !== '') {
      const v = parseInt(form.max_tokens, 10)
      if (!Number.isFinite(v) || v < 0) throw new Error('max_tokens 는 0 이상의 정수')
      params.max_tokens = v
    }
    if (form.top_p !== '') {
      const v = Number(form.top_p)
      if (!Number.isFinite(v) || v < 0 || v > 1) throw new Error('top_p 는 0 ~ 1')
      params.top_p = v
    }
    if (form.response_format_type === 'json_object') {
      params.response_format = { type: 'json_object' }
    } else if (form.response_format_type === 'json_schema') {
      let schema
      try { schema = JSON.parse(form.json_schema.trim() || '{}') }
      catch { throw new Error('JSON Schema 의 JSON 형식이 올바르지 않습니다') }
      params.response_format = { type: 'json_schema', json_schema: schema }
    }
    if (form.extra.trim()) {
      let obj
      try { obj = JSON.parse(form.extra) }
      catch { throw new Error('extra 의 JSON 형식이 올바르지 않습니다') }
      if (typeof obj !== 'object' || Array.isArray(obj) || obj === null) {
        throw new Error('extra 는 JSON 객체여야 합니다')
      }
      Object.assign(params, obj)
    }
    return params
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.name.trim()) { setError('이름을 입력하세요'); return }

    let params
    try { params = buildParams() }
    catch (err) { setError(err.message); return }

    const payload = {
      role: form.role,
      name: form.name.trim(),
      system_prompt: form.system_prompt,
      user_prompt: form.user_prompt,
      params,
      memo: form.memo.trim() || null,
      is_default: !!form.is_default,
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

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form
        className="modal-card prompt-form-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h3 className="modal-title">{isEdit ? 'Prompt 수정' : 'Prompt 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>역할 *</label>
          <select name="role" value={form.role} onChange={handleChange} required>
            {PROMPT_ROLES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>

        <div className="form-field prompt-form-default-field">
          <label className="prompt-form-default-label">
            <input
              type="checkbox"
              name="is_default"
              checked={form.is_default}
              onChange={handleChange}
            />
            <span>이 역할의 <strong>기본 프롬프트</strong>로 설정</span>
          </label>
          <p className="prompt-form-default-hint">
            새 prompt set 을 만들 때 이 역할은 자동으로 이 prompt 로 채워집니다.
            같은 역할에 이미 기본이 있다면 그쪽이 해제됩니다.
          </p>
        </div>

        <div className="form-field">
          <label>이름 *</label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="예: 뉴스 카테고리 분류기 v1"
            required
          />
        </div>

        <div className="form-field">
          <label>system prompt</label>
          <textarea
            name="system_prompt"
            value={form.system_prompt}
            onChange={handleChange}
            rows={6}
            spellCheck={false}
          />
        </div>

        <div className="form-field">
          <label>user prompt</label>
          <textarea
            name="user_prompt"
            value={form.user_prompt}
            onChange={handleChange}
            rows={4}
            spellCheck={false}
          />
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

        <details className="prompt-form-advanced">
          <summary>고급 파라미터 (LLM body 머지)</summary>
          {/* 펼치면 모달 우측 side-panel 로 빠지고 모달 본체는 그대로 (LlmEndpointFormModal 와 동일) */}
          <div className="prompt-form-advanced-content">
            <p className="prompt-form-advanced-hint">
              빈 값 = override 없음. 여기서 지정한 값은 이 prompt 의 LLM body 에 머지됩니다.
              <br />보호 키(model / messages / stream) 는 무시됩니다.
            </p>

            <div className="form-row">
              <div className="form-field">
                <label>temperature</label>
                <input type="number" name="temperature" value={form.temperature} onChange={handleChange}
                       min="0" max="2" step="0.1" placeholder="0 ~ 2" />
              </div>
              <div className="form-field">
                <label>max_tokens</label>
                <input type="number" name="max_tokens" value={form.max_tokens} onChange={handleChange}
                       min="0" step="1" placeholder="예: 500" />
              </div>
              <div className="form-field">
                <label>top_p</label>
                <input type="number" name="top_p" value={form.top_p} onChange={handleChange}
                       min="0" max="1" step="0.05" placeholder="0 ~ 1" />
              </div>
            </div>

            <div className="form-field">
              <label>response_format</label>
              <select name="response_format_type" value={form.response_format_type} onChange={handleChange}>
                <option value="none">없음 (기본)</option>
                <option value="json_object">json_object</option>
                <option value="json_schema">json_schema</option>
              </select>
            </div>

            {form.response_format_type === 'json_schema' && (
              <div className="form-field">
                <label>JSON Schema</label>
                <textarea
                  name="json_schema"
                  value={form.json_schema}
                  onChange={handleChange}
                  rows={5}
                  placeholder={'{\n  "name": "result",\n  "schema": { "type": "object" }\n}'}
                  spellCheck={false}
                />
              </div>
            )}

            <div className="form-field">
              <label>extra (JSON 객체)</label>
              <textarea
                name="extra"
                value={form.extra}
                onChange={handleChange}
                rows={3}
                placeholder={'{\n  "seed": 42,\n  "frequency_penalty": 0.3\n}'}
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

export default PromptFormModal
