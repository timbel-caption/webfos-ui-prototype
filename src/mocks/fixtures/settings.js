// 설정 화면 더미 데이터: 프롬프트/엔드포인트/평점/가격/에이전트버전 (프로토타입 전용)

const ROLES = ['breaking_news', 'category', 'subtitle', 'correction']
const ROLE_LABELS = { breaking_news: '속보', category: '카테고리', subtitle: '자막', correction: '교정' }

// --- 프롬프트 라이브러리 ---
export const PROMPTS = ROLES.flatMap((role, ri) =>
  Array.from({ length: 3 }).map((_, i) => ({
    id: `prompt-${role}-${i + 1}`,
    role,
    name: `${ROLE_LABELS[role]} 프롬프트 v${i + 1}`,
    system_prompt: `당신은 ${ROLE_LABELS[role]} 처리를 담당하는 어시스턴트입니다.`,
    user_prompt: `다음 입력을 ${ROLE_LABELS[role]} 기준으로 처리하세요: {{input}}`,
    params: { temperature: 0.2 },
    memo: i === 0 ? '기본 버전' : `개정 ${i}`,
    is_default: i === 0,
    updated_at: `2026-06-${String((ri * 3 + i) % 28 + 1).padStart(2, '0')}T10:00:00Z`,
  }))
)

export const PROMPT_DEFAULTS = {
  defaults: ROLES.reduce((acc, role) => {
    const p = PROMPTS.find(x => x.role === role && x.is_default)
    acc[role] = { id: p.id, name: p.name }
    return acc
  }, {}),
}

// --- 프롬프트 셋 ---
export const PROMPT_SETS = [
  { id: 'set-1', name: '방송국 기본셋', memo: '모든 역할 포함', is_default: true, member_count: 4, updated_at: '2026-06-10T15:20:00Z' },
  { id: 'set-2', name: '속보 강화셋', memo: '속보 민감도 상향', is_default: false, member_count: 4, updated_at: '2026-06-08T11:00:00Z' },
  { id: 'set-3', name: '교양 전용셋', memo: '교양 프로그램용', is_default: false, member_count: 3, updated_at: '2026-06-05T09:30:00Z' },
]

// --- LLM 엔드포인트 ---
export const LLM_ENDPOINTS = [
  { id: 'llm-1', provider: 'anthropic', name: 'Claude Opus', endpoint: 'https://api.anthropic.com/v1/messages', models: ['claude-opus-4-8', 'claude-sonnet-4-6'], tag: 'production', timeout_sec: 30, memo: '메인 엔드포인트' },
  { id: 'llm-2', provider: 'openai', name: 'GPT-4o', endpoint: 'https://api.openai.com/v1/chat/completions', models: ['gpt-4o', 'gpt-4o-mini'], tag: 'backup', timeout_sec: 25, memo: '백업' },
  { id: 'llm-3', provider: 'google', name: 'Gemini', endpoint: 'https://generativelanguage.googleapis.com/v1', models: ['gemini-1.5-pro'], tag: 'test', timeout_sec: 20, memo: '테스트용' },
]

// --- STT 엔드포인트 ---
export const STT_ENDPOINTS = [
  { id: 'stt-1', provider: 'google', name: 'Google Cloud STT', endpoint: 'https://speech.googleapis.com/v1/speech:recognize', models: ['default', 'video'], tag: 'production', timeout_sec: 20, memo: '메인 STT' },
  { id: 'stt-2', provider: 'whisper', name: 'Whisper Large', endpoint: 'https://stt.example.com/whisper', models: ['large-v3'], tag: 'backup', timeout_sec: 30, memo: '백업 STT' },
]

// --- 방송 등급 (트리) ---
export const RATINGS_TREE = [
  {
    id: 'rating-1', code: 'NEWS', label: '보도', is_active: true, per_minute_rate: 1000, sort_order: 1, description: '보도 프로그램',
    children: [
      { id: 'rating-1-1', code: 'NEWS_LIVE', label: '보도 생방송', is_active: true, per_minute_rate: 1200, sort_order: 1, description: '생방송 보도' },
      { id: 'rating-1-2', code: 'NEWS_REC', label: '보도 녹화', is_active: true, per_minute_rate: 900, sort_order: 2, description: '녹화 보도' },
    ],
  },
  {
    id: 'rating-2', code: 'EDU', label: '교양', is_active: true, per_minute_rate: 800, sort_order: 2, description: '교양 프로그램',
    children: [
      { id: 'rating-2-1', code: 'EDU_DOC', label: '교양 다큐', is_active: true, per_minute_rate: 850, sort_order: 1, description: '다큐멘터리' },
    ],
  },
  {
    id: 'rating-3', code: 'ENT', label: '오락', is_active: true, per_minute_rate: 700, sort_order: 3, description: '오락 프로그램',
    children: [],
  },
]

// --- 시간대별 할증 ---
export const TIME_SURCHARGES = [
  { id: 'sur-1', start_hour: 22, end_hour: 24, label: '야간 할증', surcharge_percent: 50, is_active: true },
  { id: 'sur-2', start_hour: 0, end_hour: 6, label: '심야 할증', surcharge_percent: 100, is_active: true },
  { id: 'sur-3', start_hour: 6, end_hour: 9, label: '새벽 할증', surcharge_percent: 30, is_active: true },
]

// --- 에이전트 버전 ---
export const AGENT_VERSIONS = Array.from({ length: 12 }).map((_, i) => ({
  id: `ver-${i + 1}`,
  agent_name: i % 2 === 0 ? 'windows-capture-agent' : 'windows-stt-agent',
  version: `1.${4 - Math.floor(i / 4)}.${i % 4}`,
  is_released: i < 4,
  size_bytes: 4 * 1024 * 1024 + i * 102400,
  sha256: `${'a1b2c3d4'.repeat(8)}`.slice(0, 64),
  released_at: i < 4 ? `2026-06-${String(10 - i).padStart(2, '0')}T14:00:00Z` : null,
  created_at: `2026-06-${String(10 - i % 10).padStart(2, '0')}T13:00:00Z`,
}))
