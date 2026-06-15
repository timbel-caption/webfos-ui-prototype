import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchLlmEndpoints, fetchPrompts } from '../../services/adminApi'
import { PROMPT_ROLE_LABEL } from '../../constants/promptRoles'
import { callLLM, isSupportedProvider } from './providers'
import { applyPromptToFields, extractVariables, substituteVariables } from './promptUtils'
import './styles.css'

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error || new Error('파일을 읽지 못했습니다.'))
    reader.readAsDataURL(file)
  })
}

function AiPlaygroundPage() {
  const [endpoints, setEndpoints] = useState([])
  const [loadingEndpoints, setLoadingEndpoints] = useState(true)
  const [endpointsError, setEndpointsError] = useState('')
  const [selectedEndpointId, setSelectedEndpointId] = useState('')
  const [selectedModel, setSelectedModel] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')

  // 등록된 Prompt 라이브러리 ( /settings/prompts )
  const [prompts, setPrompts] = useState([])
  const [loadingPrompts, setLoadingPrompts] = useState(false)
  const [promptsError, setPromptsError] = useState('')
  const [selectedPromptId, setSelectedPromptId] = useState('')

  // {{var}} 치환용 값 저장소. 사용자가 텍스트 편집 중 잠시 사라지는 변수의
  // 값을 보존하기 위해 키를 삭제하지 않고 누적만 함.
  const [varValues, setVarValues] = useState({})

  // 세션 단위 파라미터 override. 빈 문자열 = 엔드포인트 default 사용.
  const [paramTemperature, setParamTemperature] = useState('')
  const [paramMaxTokens, setParamMaxTokens] = useState('')
  const [paramTopP, setParamTopP] = useState('')
  const [extraParamsText, setExtraParamsText] = useState('')
  const [extraHeadersText, setExtraHeadersText] = useState('')

  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [pendingImages, setPendingImages] = useState([])
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState('')

  const fileInputRef = useRef(null)
  const messagesEndRef = useRef(null)

  const loadEndpoints = useCallback(async () => {
    setLoadingEndpoints(true)
    setEndpointsError('')
    try {
      const res = await fetchLlmEndpoints()
      const list = Array.isArray(res?.endpoints) ? res.endpoints : []
      setEndpoints(list)
      if (list.length > 0) {
        const stillExists = list.find((e) => e.id === selectedEndpointId)
        if (!stillExists) {
          const first = list[0]
          setSelectedEndpointId(first.id)
          setSelectedModel(first.models?.[0] || '')
        }
      } else {
        setSelectedEndpointId('')
        setSelectedModel('')
      }
    } catch (e) {
      setEndpointsError(e?.message || '엔드포인트 목록을 불러오지 못했습니다.')
    } finally {
      setLoadingEndpoints(false)
    }
  // 최초 1회 + 명시적 새로고침만 사용하므로 의도적으로 의존성 비움
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadPrompts = useCallback(async () => {
    setLoadingPrompts(true)
    setPromptsError('')
    try {
      const res = await fetchPrompts()
      const list = Array.isArray(res?.prompts) ? res.prompts : []
      setPrompts(list)
    } catch (e) {
      setPromptsError(e?.message || 'Prompt 목록을 불러오지 못했습니다.')
    } finally {
      setLoadingPrompts(false)
    }
  }, [])

  useEffect(() => {
    loadEndpoints()
    loadPrompts()
  }, [loadEndpoints, loadPrompts])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, isSending])

  const selectedEndpoint = useMemo(
    () => endpoints.find((e) => e.id === selectedEndpointId) || null,
    [endpoints, selectedEndpointId],
  )
  const providerSupported = selectedEndpoint
    ? isSupportedProvider(selectedEndpoint.provider)
    : false
  const hasModels = (selectedEndpoint?.models?.length || 0) > 0

  const handleEndpointChange = (e) => {
    const id = e.target.value
    setSelectedEndpointId(id)
    const ep = endpoints.find((x) => x.id === id)
    setSelectedModel(ep?.models?.[0] || '')
    setSendError('')
  }

  const handlePromptChange = (e) => {
    const id = e.target.value
    setSelectedPromptId(id)
    if (!id) return  // (없음) 선택 시 기존 필드 유지
    const p = prompts.find((x) => x.id === id)
    if (!p) return
    const f = applyPromptToFields(p)
    setSystemPrompt(f.systemPrompt)
    setInput(f.userPrompt)
    setParamTemperature(f.paramTemperature)
    setParamMaxTokens(f.paramMaxTokens)
    setParamTopP(f.paramTopP)
    setExtraParamsText(f.extraParamsText)
    setSendError('')
  }

  // systemPrompt + 현재 입력에서 {{var}} 동적으로 탐지.
  const detectedVars = useMemo(
    () => extractVariables(`${systemPrompt}\n${input}`),
    [systemPrompt, input],
  )

  // 새로 등장한 변수는 varValues 에 빈 문자열로 자동 추가 (기존 키는 보존).
  useEffect(() => {
    if (detectedVars.length === 0) return
    setVarValues((prev) => {
      let changed = false
      const next = { ...prev }
      for (const name of detectedVars) {
        if (!(name in next)) { next[name] = ''; changed = true }
      }
      return changed ? next : prev
    })
  }, [detectedVars])

  const handleVarChange = (name, value) => {
    setVarValues((prev) => ({ ...prev, [name]: value }))
  }

  const handleAttachClick = () => {
    fileInputRef.current?.click()
  }

  const handleFilesSelected = async (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    try {
      const added = []
      for (const file of files) {
        const dataUrl = await readFileAsDataUrl(file)
        added.push({ name: file.name, mimeType: file.type || 'image/png', dataUrl })
      }
      setPendingImages((prev) => [...prev, ...added])
    } catch (err) {
      setSendError(err?.message || '이미지를 읽지 못했습니다.')
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handlePaste = async (e) => {
    const items = e.clipboardData?.items
    if (!items || items.length === 0) return

    const imageFiles = []
    for (const item of items) {
      if (item.kind === 'file' && item.type && item.type.startsWith('image/')) {
        const f = item.getAsFile()
        if (f) imageFiles.push(f)
      }
    }
    if (imageFiles.length === 0) return  // 이미지 없으면 native paste 그대로

    e.preventDefault()
    try {
      const added = []
      for (const file of imageFiles) {
        const dataUrl = await readFileAsDataUrl(file)
        const mime = file.type || 'image/png'
        const ext = (mime.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '') || 'png'
        const name = file.name && file.name !== 'image.png'
          ? file.name
          : `clipboard-${Date.now()}.${ext}`
        added.push({ name, mimeType: mime, dataUrl })
      }
      setPendingImages((prev) => [...prev, ...added])
    } catch (err) {
      setSendError(err?.message || '클립보드 이미지를 읽지 못했습니다.')
    }
  }

  const removePendingImage = (index) => {
    setPendingImages((prev) => prev.filter((_, i) => i !== index))
  }

  const canSend =
    !isSending &&
    selectedEndpoint &&
    providerSupported &&
    selectedModel &&
    (input.trim().length > 0 || pendingImages.length > 0)

  // 빈 문자열은 undefined 로 (= endpoint default 사용). 잘못된 값이면 메시지를 throw.
  const buildSessionParams = () => {
    const params = {}

    const parseNumber = (raw, label, { min, max, integer } = {}) => {
      if (!raw.trim()) return undefined
      const v = integer ? parseInt(raw, 10) : Number(raw)
      if (Number.isNaN(v)) throw new Error(`${label} 값이 숫자가 아닙니다.`)
      if (min != null && v < min) throw new Error(`${label} 은(는) ${min} 이상이어야 합니다.`)
      if (max != null && v > max) throw new Error(`${label} 은(는) ${max} 이하여야 합니다.`)
      return v
    }
    const t = parseNumber(paramTemperature, 'temperature', { min: 0, max: 2 })
    const mx = parseNumber(paramMaxTokens, 'max_tokens', { min: 0, integer: true })
    const tp = parseNumber(paramTopP, 'top_p', { min: 0, max: 1 })
    if (t !== undefined) params.temperature = t
    if (mx !== undefined) params.maxTokens = mx
    if (tp !== undefined) params.topP = tp

    const parseJsonObject = (raw, label) => {
      if (!raw.trim()) return undefined
      let obj
      try { obj = JSON.parse(raw) } catch { throw new Error(`${label} 의 JSON 형식이 올바르지 않습니다.`) }
      if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
        throw new Error(`${label} 는 JSON 객체여야 합니다.`)
      }
      return obj
    }
    const ep = parseJsonObject(extraParamsText, 'extra_params')
    const eh = parseJsonObject(extraHeadersText, 'extra_headers')
    if (ep !== undefined) params.extraParams = ep
    if (eh !== undefined) params.extraHeaders = eh

    return params
  }

  const handleSend = async () => {
    if (!canSend) return
    let params
    try {
      params = buildSessionParams()
    } catch (err) {
      setSendError(err.message)
      return
    }
    // {{var}} 치환을 적용한 effective 값으로 LLM 에 전달.
    const effectiveInput = substituteVariables(input.trim(), varValues)
    const effectiveSystem = substituteVariables(systemPrompt, varValues)

    const userMessage = {
      role: 'user',
      text: effectiveInput,
      images: pendingImages,
    }
    const nextHistory = [...messages, userMessage]
    setMessages(nextHistory)
    setInput('')
    setPendingImages([])
    setSendError('')
    setIsSending(true)
    try {
      const assistantText = await callLLM({
        endpointRecord: selectedEndpoint,
        model: selectedModel,
        systemPrompt: effectiveSystem,
        history: nextHistory,
        params,
      })
      setMessages((prev) => [...prev, { role: 'assistant', text: assistantText, images: [] }])
    } catch (err) {
      setSendError(err?.message || '요청 중 오류가 발생했습니다.')
    } finally {
      setIsSending(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      handleSend()
    }
  }

  const clearConversation = () => {
    setMessages([])
    setPendingImages([])
    setInput('')
    setSendError('')
  }

  const renderStatusBanner = () => {
    if (loadingEndpoints) return null
    if (endpointsError) {
      return <div className="aip-banner aip-banner-error">{endpointsError}</div>
    }
    if (endpoints.length === 0) {
      return (
        <div className="aip-banner aip-banner-warn">
          등록된 LLM Endpoint 가 없습니다.{' '}
          <Link to="/settings/llm-endpoints">LLM Endpoints 관리</Link>{' '}
          페이지에서 먼저 등록해 주세요.
        </div>
      )
    }
    if (selectedEndpoint && !providerSupported) {
      return (
        <div className="aip-banner aip-banner-warn">
          선택한 엔드포인트의 provider({selectedEndpoint.provider})는 현재 지원되지 않습니다.
          OpenAI / Google / Anthropic 중 하나로 등록된 엔드포인트를 선택해 주세요.
        </div>
      )
    }
    if (selectedEndpoint && !hasModels) {
      return (
        <div className="aip-banner aip-banner-warn">
          선택한 엔드포인트에 모델이 등록되어 있지 않습니다.
        </div>
      )
    }
    return null
  }

  return (
    <div className="aip-page">
      <div className="aip-header">
        <h1>AI Playground</h1>
        <button className="btn btn-secondary" onClick={clearConversation} disabled={messages.length === 0 && !sendError}>
          대화 초기화
        </button>
      </div>

      <div className="aip-body">
      <div className="aip-pane-left">
      <div className="aip-settings">
        <div className="aip-settings-row">
          <label className="aip-field">
            <span>Prompt (라이브러리)</span>
            <select
              value={selectedPromptId}
              onChange={handlePromptChange}
              disabled={loadingPrompts}
            >
              <option value="">(없음)</option>
              {prompts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({PROMPT_ROLE_LABEL[p.role] || p.role})
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn btn-secondary aip-refresh-btn"
            onClick={loadPrompts}
            disabled={loadingPrompts}
            title="Prompt 목록 새로고침"
          >
            {loadingPrompts ? '불러오는 중…' : '새로고침'}
          </button>
        </div>
        {promptsError && (
          <div className="aip-banner aip-banner-error">{promptsError}</div>
        )}

        <div className="aip-settings-row">
          <label className="aip-field">
            <span>Endpoint</span>
            <select
              value={selectedEndpointId}
              onChange={handleEndpointChange}
              disabled={loadingEndpoints || endpoints.length === 0}
            >
              {endpoints.length === 0 && <option value="">(없음)</option>}
              {endpoints.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  {ep.name} ({ep.provider}{ep.tag ? ` · ${ep.tag}` : ''})
                </option>
              ))}
            </select>
          </label>

          <label className="aip-field">
            <span>Model</span>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={!hasModels}
            >
              {!hasModels && <option value="">(없음)</option>}
              {(selectedEndpoint?.models || []).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>

          <button
            className="btn btn-secondary aip-refresh-btn"
            onClick={loadEndpoints}
            disabled={loadingEndpoints}
            title="엔드포인트 목록 새로고침"
          >
            {loadingEndpoints ? '불러오는 중…' : '새로고침'}
          </button>
        </div>

        <label className="aip-field aip-field-wide">
          <span>System prompt (선택)</span>
          <textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={2}
            placeholder="모델에게 줄 지시 사항을 입력하세요."
          />
        </label>

        <div className="aip-settings-row">
          <label className="aip-field aip-field-narrow">
            <span>temperature</span>
            <input
              type="number"
              min="0"
              max="2"
              step="0.1"
              value={paramTemperature}
              onChange={(e) => setParamTemperature(e.target.value)}
              placeholder={
                selectedEndpoint?.default_temperature != null
                  ? `기본값: ${selectedEndpoint.default_temperature}`
                  : '(미지정)'
              }
            />
          </label>
          <label className="aip-field aip-field-narrow">
            <span>max_tokens</span>
            <input
              type="number"
              min="0"
              step="1"
              value={paramMaxTokens}
              onChange={(e) => setParamMaxTokens(e.target.value)}
              placeholder={
                selectedEndpoint?.default_max_tokens != null
                  ? `기본값: ${selectedEndpoint.default_max_tokens}`
                  : '(미지정)'
              }
            />
          </label>
          <label className="aip-field aip-field-narrow">
            <span>top_p</span>
            <input
              type="number"
              min="0"
              max="1"
              step="0.05"
              value={paramTopP}
              onChange={(e) => setParamTopP(e.target.value)}
              placeholder={
                selectedEndpoint?.default_top_p != null
                  ? `기본값: ${selectedEndpoint.default_top_p}`
                  : '(미지정)'
              }
            />
          </label>
        </div>

        {detectedVars.length > 0 && (
          <div className="aip-variables">
            <div className="aip-variables-header">
              <span className="aip-variables-title">변수</span>
              <span className="aip-variables-hint">
                비워두면 <code>{'{{name}}'}</code> 원문 그대로 전송됩니다.
              </span>
            </div>
            <div className="aip-variables-grid">
              {detectedVars.map((name) => (
                <label key={name} className="aip-variable">
                  <span className="aip-variable-name">{`{{${name}}}`}</span>
                  <input
                    type="text"
                    value={varValues[name] ?? ''}
                    onChange={(e) => handleVarChange(name, e.target.value)}
                    placeholder="값"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        <details className="aip-advanced">
          <summary>고급 옵션 (extra_params / extra_headers)</summary>
          <p className="aip-hint">
            JSON 객체로 입력. 값이 있으면 이 세션 동안 엔드포인트의 동일 항목을 <strong>대체</strong>합니다.
            비워두면 엔드포인트에 등록된 값을 그대로 사용합니다.
          </p>
          <label className="aip-field aip-field-wide">
            <span>extra_params</span>
            <textarea
              value={extraParamsText}
              onChange={(e) => setExtraParamsText(e.target.value)}
              rows={3}
              placeholder={
                selectedEndpoint?.extra_params
                  ? `기본값: ${JSON.stringify(selectedEndpoint.extra_params)}`
                  : '{\n  "frequency_penalty": 0.5\n}'
              }
              spellCheck={false}
            />
          </label>
          <label className="aip-field aip-field-wide">
            <span>extra_headers</span>
            <textarea
              value={extraHeadersText}
              onChange={(e) => setExtraHeadersText(e.target.value)}
              rows={3}
              placeholder={
                selectedEndpoint?.extra_headers
                  ? `기본값: ${JSON.stringify(selectedEndpoint.extra_headers)}`
                  : '{\n  "OpenAI-Organization": "org-..."\n}'
              }
              spellCheck={false}
            />
          </label>
        </details>
      </div>
      </div>

      <div className="aip-pane-right">
      {renderStatusBanner()}

      <div className="aip-messages">
        {messages.length === 0 && !isSending && (
          <div className="aip-empty">대화를 시작해보세요. 이미지를 첨부할 수도 있습니다.</div>
        )}
        {messages.map((m, idx) => (
          <div key={idx} className={`aip-msg aip-msg-${m.role}`}>
            <div className="aip-msg-role">{m.role === 'user' ? '나' : 'AI'}</div>
            <div className="aip-msg-bubble">
              {m.images && m.images.length > 0 && (
                <div className="aip-msg-images">
                  {m.images.map((img, i) => (
                    <img
                      key={i}
                      src={img.dataUrl}
                      alt={img.name}
                      className="aip-msg-image"
                    />
                  ))}
                </div>
              )}
              {m.text && <div className="aip-msg-text">{m.text}</div>}
            </div>
          </div>
        ))}
        {isSending && (
          <div className="aip-msg aip-msg-assistant">
            <div className="aip-msg-role">AI</div>
            <div className="aip-msg-bubble">
              <div className="aip-typing">응답 생성 중…</div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {sendError && <div className="aip-banner aip-banner-error">{sendError}</div>}

      <div className="aip-input-area">
        {pendingImages.length > 0 && (
          <div className="aip-pending-images">
            {pendingImages.map((img, idx) => (
              <div key={idx} className="aip-pending-image">
                <img src={img.dataUrl} alt={img.name} />
                <button
                  type="button"
                  className="aip-pending-remove"
                  onClick={() => removePendingImage(idx)}
                  title="제거"
                >
                  &times;
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="aip-input-row">
          <button
            type="button"
            className="aip-attach-btn"
            onClick={handleAttachClick}
            title="이미지 첨부"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFilesSelected}
            style={{ display: 'none' }}
          />
          <textarea
            className="aip-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              !selectedEndpoint
                ? '엔드포인트를 먼저 선택하세요.'
                : !providerSupported
                  ? '지원되지 않는 provider입니다.'
                  : '메시지를 입력하세요. (Enter 전송, Shift+Enter 줄바꿈)'
            }
            rows={2}
            disabled={!selectedEndpoint || !providerSupported}
          />
          <button
            type="button"
            className="btn btn-primary aip-send-btn"
            onClick={handleSend}
            disabled={!canSend}
          >
            {isSending ? '전송 중…' : '전송'}
          </button>
        </div>
      </div>
      </div>
      </div>
    </div>
  )
}

export default AiPlaygroundPage
