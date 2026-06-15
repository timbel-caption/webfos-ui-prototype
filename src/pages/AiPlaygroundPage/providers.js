// data URL → { mimeType, base64Body }
function splitDataUrl(dataUrl) {
  const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '')
  if (!m) return { mimeType: 'image/png', base64Body: '' }
  return { mimeType: m[1], base64Body: m[2] }
}

function trimSlash(s) {
  return (s || '').replace(/\/+$/, '')
}

// endpoint URL 이 이미 expected path 로 끝나면 그대로, 아니면 append.
// LLM Endpoints 폼은 사용자에게 full URL 입력을 안내하지만(placeholder가 그러함)
// base URL 만 입력하는 경우도 받아주기 위함.
function withPath(endpoint, expectedPath) {
  const trimmed = trimSlash(endpoint)
  if (trimmed.endsWith(expectedPath)) return trimmed
  // /v1/chat/completions 의 일부분만 들어있는 경우(예: /v1) 도 그냥 append
  return `${trimmed}${expectedPath}`
}

function pickNonNull(obj) {
  const out = {}
  for (const k of Object.keys(obj)) {
    if (obj[k] !== null && obj[k] !== undefined) out[k] = obj[k]
  }
  return out
}

// 내부 표준 message 형태 → OpenAI Chat Completions
function toOpenAIMessages(history, systemPrompt) {
  const out = []
  if (systemPrompt && systemPrompt.trim()) {
    out.push({ role: 'system', content: systemPrompt })
  }
  for (const m of history) {
    const hasImages = Array.isArray(m.images) && m.images.length > 0
    if (m.role === 'assistant') {
      out.push({ role: 'assistant', content: m.text || '' })
    } else if (!hasImages) {
      out.push({ role: 'user', content: m.text || '' })
    } else {
      const parts = []
      if (m.text) parts.push({ type: 'text', text: m.text })
      for (const img of m.images) {
        parts.push({ type: 'image_url', image_url: { url: img.dataUrl } })
      }
      out.push({ role: 'user', content: parts })
    }
  }
  return out
}

function toAnthropicMessages(history) {
  return history.map((m) => {
    const hasImages = Array.isArray(m.images) && m.images.length > 0
    if (m.role === 'assistant') {
      return { role: 'assistant', content: m.text || '' }
    }
    if (!hasImages) {
      return { role: 'user', content: m.text || '' }
    }
    const parts = []
    if (m.text) parts.push({ type: 'text', text: m.text })
    for (const img of m.images) {
      const { mimeType, base64Body } = splitDataUrl(img.dataUrl)
      parts.push({
        type: 'image',
        source: { type: 'base64', media_type: mimeType, data: base64Body },
      })
    }
    return { role: 'user', content: parts }
  })
}

function toGoogleContents(history) {
  return history.map((m) => {
    const role = m.role === 'assistant' ? 'model' : 'user'
    const parts = []
    if (m.text) parts.push({ text: m.text })
    if (Array.isArray(m.images)) {
      for (const img of m.images) {
        const { mimeType, base64Body } = splitDataUrl(img.dataUrl)
        parts.push({ inline_data: { mime_type: mimeType, data: base64Body } })
      }
    }
    if (parts.length === 0) parts.push({ text: '' })
    return { role, parts }
  })
}

export const PROVIDER_ADAPTERS = {
  OpenAI: {
    buildRequest({ endpoint, authToken, model, systemPrompt, history, defaults, extraParams, extraHeaders }) {
      const samplingRaw = {
        temperature: defaults.temperature,
        max_tokens: defaults.maxTokens,
        top_p: defaults.topP,
      }
      const body = {
        model,
        messages: toOpenAIMessages(history, systemPrompt),
        ...pickNonNull(samplingRaw),
        ...(extraParams || {}),
      }
      const headers = {
        ...(extraHeaders || {}),
        'Content-Type': 'application/json',
      }
      if (authToken) headers.Authorization = `Bearer ${authToken}`
      return {
        url: withPath(endpoint, '/chat/completions'),
        headers,
        body,
      }
    },
    parseResponse(json) {
      return json?.choices?.[0]?.message?.content ?? ''
    },
  },

  Anthropic: {
    buildRequest({ endpoint, authToken, model, systemPrompt, history, defaults, extraParams, extraHeaders }) {
      let temperature = defaults.temperature
      if (typeof temperature === 'number' && temperature > 1) temperature = 1
      const body = {
        model,
        max_tokens: defaults.maxTokens ?? 4096,
        messages: toAnthropicMessages(history),
        ...pickNonNull({ temperature, top_p: defaults.topP }),
        ...(extraParams || {}),
      }
      if (systemPrompt && systemPrompt.trim()) {
        body.system = systemPrompt
      }
      const headers = {
        ...(extraHeaders || {}),
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      }
      if (authToken) headers['x-api-key'] = authToken
      return {
        url: withPath(endpoint, '/v1/messages'),
        headers,
        body,
      }
    },
    parseResponse(json) {
      const blocks = Array.isArray(json?.content) ? json.content : []
      return blocks
        .filter((b) => b?.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text)
        .join('')
    },
  },

  Google: {
    buildRequest({ endpoint, authToken, model, systemPrompt, history, defaults, extraParams, extraHeaders }) {
      const generationConfig = pickNonNull({
        temperature: defaults.temperature,
        maxOutputTokens: defaults.maxTokens,
        topP: defaults.topP,
      })
      const body = {
        contents: toGoogleContents(history),
        ...(Object.keys(generationConfig).length ? { generationConfig } : {}),
        ...(extraParams || {}),
      }
      if (systemPrompt && systemPrompt.trim()) {
        body.systemInstruction = { parts: [{ text: systemPrompt }] }
      }
      const headers = {
        ...(extraHeaders || {}),
        'Content-Type': 'application/json',
      }
      // Google 은 path 안에 model 이 들어있어서 일반화하기 까다로움.
      // 1) endpoint 가 이미 ':generateContent' 까지 포함하면 그대로 사용 (사용자가 full URL 입력).
      // 2) 아니면 base + /v1beta/models/{model}:generateContent.
      const trimmed = trimSlash(endpoint)
      const base = trimmed.includes(':generateContent')
        ? trimmed
        : `${trimmed}/v1beta/models/${encodeURIComponent(model)}:generateContent`
      let url = base
      if (authToken) {
        const sep = base.includes('?') ? '&' : '?'
        url = `${base}${sep}key=${encodeURIComponent(authToken)}`
      }
      return { url, headers, body }
    },
    parseResponse(json) {
      const parts = json?.candidates?.[0]?.content?.parts
      if (!Array.isArray(parts)) return ''
      return parts
        .filter((p) => typeof p?.text === 'string')
        .map((p) => p.text)
        .join('')
    },
  },
}

export function isSupportedProvider(provider) {
  return Object.prototype.hasOwnProperty.call(PROVIDER_ADAPTERS, provider)
}

// params: 세션 단위 override. 각 필드가 null/undefined 면 endpointRecord 의 default 를 사용.
//   { temperature?, maxTokens?, topP?, extraParams?, extraHeaders? }
export async function callLLM({ endpointRecord, model, systemPrompt, history, params = {} }) {
  const adapter = PROVIDER_ADAPTERS[endpointRecord.provider]
  if (!adapter) {
    throw new Error(`지원하지 않는 provider: ${endpointRecord.provider}`)
  }
  if (!model) throw new Error('모델이 선택되지 않았습니다.')

  const defaults = {
    temperature: params.temperature ?? endpointRecord.default_temperature,
    maxTokens: params.maxTokens ?? endpointRecord.default_max_tokens,
    topP: params.topP ?? endpointRecord.default_top_p,
  }
  const extraParams = params.extraParams ?? endpointRecord.extra_params ?? {}
  const extraHeaders = params.extraHeaders ?? endpointRecord.extra_headers ?? {}

  const { url, headers, body } = adapter.buildRequest({
    endpoint: endpointRecord.endpoint,
    authToken: endpointRecord.auth_token,
    model,
    systemPrompt,
    history,
    defaults,
    extraParams,
    extraHeaders,
  })

  // 디버깅 편의를 위해 호출 URL 의 path 부분만 에러에 포함 (query string 은 API key 가 들어갈 수 있어 제외).
  const safeUrl = url.split('?')[0]

  let res
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
  } catch (e) {
    // 보통 CORS 차단, mixed content (HTTPS→HTTP), DNS 실패 시 'TypeError: Failed to fetch' 만 옴.
    throw new Error(
      `요청 자체가 실패했습니다 (${e?.message || 'unknown'}). ` +
      `호출 URL: ${safeUrl}. ` +
      `원인 가능성: ① 엔드포인트 호스트의 CORS 설정 누락, ② 페이지(HTTPS)에서 HTTP 엔드포인트 호출(mixed content), ③ 잘못된 URL/DNS 실패. ` +
      `브라우저 DevTools의 Network/Console 탭에서 상세 오류를 확인하세요.`
    )
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`HTTP ${res.status} ${res.statusText} @ ${safeUrl}${text ? ` — ${text}` : ''}`)
  }
  const json = await res.json()
  return adapter.parseResponse(json)
}
