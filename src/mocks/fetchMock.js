// 글로벌 fetch 목 (프로토타입 전용) — main.jsx 최상단에서 가장 먼저 import 되어야 함.
// 백엔드가 없으므로 window.fetch 를 가로채 fixture JSON 을 돌려준다.
// adminApi.authFetch / api/*.js 의 fetch 가 전부 이 곳을 통과한다.
// 미매칭 시: GET 은 안전한 빈값, 변경계열(POST/PUT/PATCH/DELETE)은 요청 바디를 echo → 폼이 에러 없이 동작.

import { CHANNELS, DASHBOARD_CHANNELS, PUBLIC_CHANNELS } from './fixtures/channels'
import { USERS, ADMIN_USER } from './fixtures/users'
import { CODE_GROUPS, codesForGroup, CODE_GROUPS_MAP } from './fixtures/codes'
import { SCHEDULES, MY_OVERVIEW, MY_SUMMARY } from './fixtures/schedules'
import { SETTLEMENTS, settlementDetail } from './fixtures/settlements'
import {
  NOTICES, WORK_GUIDES, CAPTION_SCHEDULES, captionLogsFor,
  PROGRAMS_LIST, PROGRAMS_ALL,
} from './fixtures/content'
import {
  PROMPTS, PROMPT_DEFAULTS, PROMPT_SETS,
  LLM_ENDPOINTS, STT_ENDPOINTS, RATINGS_TREE, TIME_SURCHARGES, AGENT_VERSIONS,
} from './fixtures/settings'
import {
  AI_EVAL_SESSIONS, aiEvalRecords, AI_EVAL_STATS, AI_EVAL_TRANSCRIPT,
} from './fixtures/aiEval'
import {
  NOTIFICATION_LOG_META, NOTIFICATION_LOGS, notificationDispatches,
  NOTIFICATION_SETTINGS, NOTIFICATION_ADMIN_CANDIDATES,
} from './fixtures/notifications'

const realFetch = window.fetch.bind(window)

function json(data, status = 200) {
  return new Response(JSON.stringify(data ?? null), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function paged(arr, search, key, defaultSize = 20) {
  const page = parseInt(search.get('page') || '1', 10)
  const size = parseInt(search.get('page_size') || String(defaultSize), 10)
  const start = (page - 1) * size
  const slice = arr.slice(start, start + size)
  return { [key]: slice, total: arr.length, page, page_size: size }
}

// 라우트 테이블: 위에서부터 첫 매칭. 더 구체적인 경로를 위에 둔다.
// 각 항목: [METHOD, RegExp(pathname), handler({ m, search, body })]
const ROUTES = [
  // --- Auth ---
  ['POST', /^\/api\/auth\/login$/, () => ({ access_token: 'mock-token', token_type: 'bearer' })],
  ['GET', /^\/api\/auth\/me$/, () => ADMIN_USER],

  // --- Users ---
  ['GET', /^\/api\/users\/([^/]+)$/, ({ m }) => USERS.find(u => u.id === m[1]) || USERS[0]],
  ['GET', /^\/api\/users$/, ({ search }) => paged(USERS, search, 'users')],

  // --- Common codes ---
  ['GET', /^\/api\/common-codes$/, () => ({ groups: CODE_GROUPS })],
  ['GET', /^\/api\/common-codes\/([^/]+)$/, ({ m }) => ({ codes: codesForGroup(decodeURIComponent(m[1])) })],

  // --- Dashboard / rooms ---
  ['GET', /^\/api\/admin\/dashboard\/channels$/, () => ({ channels: DASHBOARD_CHANNELS })],
  ['GET', /^\/api\/admin\/host-health$/, () => ({ ok: true, status: 'healthy' })],
  ['GET', /^\/api\/admin\/rooms\/([^/]+)$/, () => ({ participants: [], room_name: 'mock-room' })],
  ['GET', /^\/api\/admin\/rooms$/, () => []],

  // --- Channels ---
  ['GET', /^\/api\/admin\/channels$/, ({ search }) => paged(CHANNELS, search, 'channels')],

  // --- LLM / STT endpoints ---
  ['GET', /^\/api\/admin\/llm-endpoints$/, () => ({ endpoints: LLM_ENDPOINTS })],
  ['GET', /^\/api\/admin\/stt-endpoints$/, () => ({ endpoints: STT_ENDPOINTS })],

  // --- Prompts ---
  ['GET', /^\/api\/admin\/prompts\/defaults$/, () => PROMPT_DEFAULTS],
  ['GET', /^\/api\/admin\/prompts\/([^/]+)\/revisions$/, () => []],
  ['GET', /^\/api\/admin\/prompts$/, ({ search }) => {
    const role = search.get('role')
    const list = role ? PROMPTS.filter(p => p.role === role) : PROMPTS
    return { prompts: list }
  }],
  ['POST', /^\/api\/admin\/prompts\/notify-change$/, () => ({ total: 0, sent: 0, failed: 0, failures: [] })],

  // --- Prompt sets ---
  ['GET', /^\/api\/admin\/prompt-sets\/default$/, () => ({ set: { id: 'set-1', name: '방송국 기본셋', members_by_role: {} } })],
  ['GET', /^\/api\/admin\/prompt-sets\/active$/, () => ({ active_schedule: null, set: null, members_by_role: {}, breaking_news_default: null })],
  ['GET', /^\/api\/admin\/prompt-sets\/([^/]+)$/, ({ m }) => PROMPT_SETS.find(s => s.id === m[1]) || PROMPT_SETS[0]],
  ['GET', /^\/api\/admin\/prompt-sets$/, () => ({ sets: PROMPT_SETS })],

  // --- Notices / work guides (admin) ---
  ['GET', /^\/api\/admin\/notices$/, ({ search }) => paged(NOTICES, search, 'notices')],
  ['GET', /^\/api\/admin\/work-guides$/, ({ search }) => paged(WORK_GUIDES, search, 'guides')],

  // --- Agent versions ---
  ['GET', /^\/api\/admin\/agent-versions$/, ({ search }) => paged(AGENT_VERSIONS, search, 'agent_versions')],

  // --- AI eval ---
  ['GET', /^\/api\/ai-eval\/sessions\/([^/]+)\/transcript$/, () => AI_EVAL_TRANSCRIPT],
  ['GET', /^\/api\/ai-eval\/sessions\/([^/]+)$/, () => aiEvalRecords()],
  ['GET', /^\/api\/ai-eval\/sessions$/, ({ search }) => paged(AI_EVAL_SESSIONS, search, 'sessions')],
  ['GET', /^\/api\/ai-eval\/stats$/, () => AI_EVAL_STATS],

  // --- Ratings ---
  ['GET', /^\/api\/ratings\/roots$/, () => RATINGS_TREE.map(({ children, ...r }) => r)],
  ['GET', /^\/api\/ratings\/([^/]+)\/children$/, ({ m }) => {
    const root = RATINGS_TREE.find(r => r.id === m[1])
    return root ? root.children : []
  }],
  ['GET', /^\/api\/ratings$/, () => ({ ratings: RATINGS_TREE })],

  // --- Pricing ---
  ['GET', /^\/api\/pricing\/surcharges$/, () => ({ surcharges: TIME_SURCHARGES })],

  // --- Programs ---
  ['GET', /^\/api\/programs\/all$/, () => PROGRAMS_ALL],
  ['GET', /^\/api\/programs$/, ({ search }) => paged(PROGRAMS_LIST, search, 'programs')],

  // --- Admin schedules ---
  ['GET', /^\/api\/schedules\/([^/]+)\/children$/, () => []],
  ['GET', /^\/api\/schedules$/, ({ search }) => paged(SCHEDULES, search, 'schedules')],

  // --- Public schedules ---
  ['GET', /^\/api\/public\/channels$/, () => PUBLIC_CHANNELS],
  ['GET', /^\/api\/public\/schedules\/my-overview$/, () => MY_OVERVIEW],
  ['GET', /^\/api\/public\/schedules\/my-summary$/, () => MY_SUMMARY],
  ['GET', /^\/api\/public\/schedules\/my$/, ({ search }) => paged(SCHEDULES, search, 'schedules')],
  ['GET', /^\/api\/public\/schedules$/, ({ search }) => paged(SCHEDULES, search, 'schedules')],
  ['GET', /^\/api\/public\/codes\/([^/]+)$/, ({ m }) => {
    const list = CODE_GROUPS_MAP[decodeURIComponent(m[1])] || []
    return { codes: list }
  }],
  ['GET', /^\/api\/public\/notices$/, ({ search }) => {
    const limit = parseInt(search.get('limit') || '5', 10)
    return { notices: NOTICES.slice(0, limit) }
  }],
  ['GET', /^\/api\/public\/work-guides$/, ({ search }) => {
    const limit = parseInt(search.get('limit') || '5', 10)
    return { guides: WORK_GUIDES.slice(0, limit) }
  }],

  // --- Settlements ---
  ['GET', /^\/api\/settlements\/detail$/, ({ search }) => settlementDetail({ worker_id: search.get('worker_id') })],
  ['GET', /^\/api\/settlements$/, () => ({ items: SETTLEMENTS })],

  // --- Caption logs ---
  ['GET', /^\/api\/caption-logs\/schedules$/, ({ search }) => paged(CAPTION_SCHEDULES, search, 'schedules', 20)],
  ['GET', /^\/api\/caption-logs\/schedule\/([^/]+)\/download$/, () => null],
  ['GET', /^\/api\/caption-logs\/schedule\/([^/]+)$/, ({ m, search }) => paged(captionLogsFor(m[1]), search, 'logs', 100)],

  // --- Notification logs / settings ---
  ['GET', /^\/api\/notification-logs\/meta$/, () => NOTIFICATION_LOG_META],
  ['GET', /^\/api\/notification-logs\/([^/]+)\/dispatches$/, ({ m }) => notificationDispatches(m[1])],
  ['GET', /^\/api\/notification-logs$/, ({ search }) => {
    const page = parseInt(search.get('page') || '1', 10)
    const size = parseInt(search.get('page_size') || '50', 10)
    const start = (page - 1) * size
    return { items: NOTIFICATION_LOGS.slice(start, start + size), total: NOTIFICATION_LOGS.length }
  }],
  ['GET', /^\/api\/notification-settings\/admin-candidates$/, () => NOTIFICATION_ADMIN_CANDIDATES],
  ['GET', /^\/api\/notification-settings$/, () => NOTIFICATION_SETTINGS],
]

function resolveUrl(input) {
  let raw = input
  if (typeof input !== 'string') raw = input?.url || ''
  try {
    return new URL(raw, window.location.origin)
  } catch {
    return new URL('/', window.location.origin)
  }
}

function parseBody(options) {
  if (!options || options.body == null) return undefined
  if (typeof options.body === 'string') {
    try { return JSON.parse(options.body) } catch { return options.body }
  }
  return options.body
}

async function mockFetch(input, options = {}) {
  const url = resolveUrl(input)
  const path = url.pathname
  const method = (options.method || (typeof input !== 'string' && input?.method) || 'GET').toUpperCase()

  // /api 로 시작하지 않는 요청은 실제 fetch 로 통과 (정적 에셋 등)
  if (!path.startsWith('/api/') && path !== '/api') {
    return realFetch(input, options)
  }

  for (const [routeMethod, pattern, handler] of ROUTES) {
    if (routeMethod !== method) continue
    const m = path.match(pattern)
    if (!m) continue
    const data = handler({ m, search: url.searchParams, body: parseBody(options), method })
    return json(data)
  }

  // 미매칭 처리
  const body = parseBody(options)
  if (method === 'GET') {
    // 알 수 없는 GET: 배열로 응답 (대부분 .map 또는 (data.x || []) 패턴과 호환)
    if (import.meta.env.DEV) console.warn(`[fetchMock] 미정의 GET ${path} → [] 반환`)
    return json([])
  }
  // 변경계열: 요청 바디 echo + 가짜 id 부여 → 폼 저장이 성공처럼 동작
  return json({ id: `mock-${path.split('/').filter(Boolean).pop()}-${Date.now()}`, ...(body && typeof body === 'object' ? body : {}) })
}

window.fetch = mockFetch

if (import.meta.env.DEV) {
  console.info('[fetchMock] 프로토타입 모드 — 모든 /api 요청은 목 데이터로 응답합니다.')
}
