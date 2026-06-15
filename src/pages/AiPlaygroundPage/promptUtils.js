// {{name}} 또는 {{ name }} 허용. name: 영숫자/언더스코어/한글.
const VAR_RE = /\{\{\s*([A-Za-z0-9_가-힯]+)\s*\}\}/g

// 텍스트에서 변수 이름들을 등장 순서대로 unique 하게 추출.
export function extractVariables(text) {
  if (!text) return []
  const out = []
  const seen = new Set()
  VAR_RE.lastIndex = 0
  let m
  while ((m = VAR_RE.exec(text)) !== null) {
    const name = m[1]
    if (!seen.has(name)) {
      seen.add(name)
      out.push(name)
    }
  }
  return out
}

// values[name] 이 있고 빈 문자열이 아니면 치환, 아니면 {{name}} 그대로 둠.
export function substituteVariables(text, values) {
  if (!text) return ''
  return text.replace(VAR_RE, (full, name) => {
    if (
      values &&
      Object.prototype.hasOwnProperty.call(values, name) &&
      values[name] !== ''
    ) {
      return String(values[name])
    }
    return full
  })
}

// 등록된 prompt 객체 → AiPlaygroundPage 의 필드 형태로 분해.
// params 의 sampling 3종(temperature/max_tokens/top_p)은 전용 입력란으로,
// 나머지 키들(예: response_format, seed 등)은 extra_params JSON 으로 합쳐 전달.
const SAMPLING_KEYS = new Set(['temperature', 'max_tokens', 'top_p'])

export function applyPromptToFields(prompt) {
  const params = (prompt && prompt.params && typeof prompt.params === 'object') ? prompt.params : {}
  const rest = {}
  for (const k of Object.keys(params)) {
    if (!SAMPLING_KEYS.has(k)) rest[k] = params[k]
  }
  return {
    systemPrompt: prompt?.system_prompt || '',
    userPrompt: prompt?.user_prompt || '',
    paramTemperature: params.temperature != null ? String(params.temperature) : '',
    paramMaxTokens: params.max_tokens != null ? String(params.max_tokens) : '',
    paramTopP: params.top_p != null ? String(params.top_p) : '',
    extraParamsText: Object.keys(rest).length > 0 ? JSON.stringify(rest, null, 2) : '',
  }
}
