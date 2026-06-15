const API_BASE = '/api'
const ACCOUNTS_KEY = 'client-accounts'
const ACTIVE_USER_KEY = 'client-active-user'
const LEGACY_TOKEN_KEY = 'client-token'

// --- 마이그레이션: 기존 단일 토큰 → 멀티 계정 ---
const oldToken = localStorage.getItem(LEGACY_TOKEN_KEY)
if (oldToken && !localStorage.getItem(ACCOUNTS_KEY)) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([{ token: oldToken }]))
  sessionStorage.setItem(ACTIVE_USER_KEY, '__migrating__')
  localStorage.removeItem(LEGACY_TOKEN_KEY)
}

// --- 계정 목록 관리 (localStorage, 탭 간 공유) ---

export function getAccounts() {
  return JSON.parse(localStorage.getItem(ACCOUNTS_KEY)) || []
}

export function saveAccounts(accounts) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
}

export function addAccount({ userId, name, loginId, token }) {
  const accounts = getAccounts()
  const idx = accounts.findIndex(a => a.userId === userId)
  const account = { userId, name, loginId, token }
  if (idx >= 0) {
    accounts[idx] = account
  } else {
    accounts.push(account)
  }
  saveAccounts(accounts)
}

export function removeAccountFromStorage(userId) {
  const accounts = getAccounts().filter(a => a.userId !== userId)
  saveAccounts(accounts)
}

// --- 활성 세션 관리 (sessionStorage, 탭별 독립) ---

export function getActiveUserId() {
  return sessionStorage.getItem(ACTIVE_USER_KEY)
}

export function setActiveUserId(userId) {
  sessionStorage.setItem(ACTIVE_USER_KEY, userId)
}

export function clearActiveUser() {
  sessionStorage.removeItem(ACTIVE_USER_KEY)
}

// --- 토큰 결정 ---

export function getAuthToken() {
  const activeUserId = getActiveUserId()
  if (!activeUserId || activeUserId === '__migrating__') {
    const accounts = getAccounts()
    return accounts.length > 0 ? accounts[0].token : null
  }
  const accounts = getAccounts()
  const account = accounts.find(a => a.userId === activeUserId)
  return account ? account.token : null
}

/** @deprecated addAccount + setActiveUserId 를 사용하세요 */
export function setAuthToken(token) {
  if (!token) {
    const activeUserId = getActiveUserId()
    if (activeUserId && activeUserId !== '__migrating__') {
      removeAccountFromStorage(activeUserId)
    }
    clearActiveUser()
  }
}

// --- API ---

export async function authFetch(url, options = {}) {
  const token = getAuthToken()
  const headers = { ...options.headers }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  const response = await fetch(url, { ...options, headers })
  if (response.status === 401) {
    throw new Error('UNAUTHORIZED')
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(detail || `요청 실패: ${response.status}`)
  }
  return response
}

// --- AI 품질 평가 ---

export async function createAiEvalSession(data) {
  const res = await authFetch(`${API_BASE}/ai-eval/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function stopAiEvalSession(id) {
  const res = await authFetch(`${API_BASE}/ai-eval/sessions/${id}/stop`, { method: 'POST' })
  return res.json()
}

export async function fetchAiEvalSessions(page = 1, pageSize = 20) {
  const res = await authFetch(`${API_BASE}/ai-eval/sessions?page=${page}&page_size=${pageSize}`)
  return res.json()
}

export async function fetchAiEvalSession(id, { kind, service, tag, q, match, page = 1, pageSize = 300 } = {}) {
  const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) })
  if (kind) params.set('kind', kind)
  if (service) params.set('service', service)
  if (tag) params.set('tag', tag)
  if (q) params.set('q', q)
  if (match) params.set('match', match)
  const res = await authFetch(`${API_BASE}/ai-eval/sessions/${id}?${params.toString()}`)
  return res.json()
}

export async function fetchAiEvalStats({ granularity = 'day', from, to, channelId } = {}) {
  const params = new URLSearchParams({ granularity })
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  if (channelId) params.set('channel_id', channelId)
  const res = await authFetch(`${API_BASE}/ai-eval/stats?${params.toString()}`)
  return res.json()
}

export async function deleteAiEvalSession(id) {
  const res = await authFetch(`${API_BASE}/ai-eval/sessions/${id}`, { method: 'DELETE' })
  return res.json()
}

export async function fetchAiEvalTranscript(id) {
  const res = await authFetch(`${API_BASE}/ai-eval/sessions/${id}/transcript`)
  return res.json()
}

export async function updateAiEvalSession(id, data) {
  const res = await authFetch(`${API_BASE}/ai-eval/sessions/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function updateAiEvalRecord(id, data) {
  const res = await authFetch(`${API_BASE}/ai-eval/records/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return res.json()
}

// --- Auth ---

export async function login(login_id, password) {
  const response = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login_id, password }),
  })
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}))
    throw new Error(detail.detail || '로그인 실패')
  }
  return response.json()
}

export async function fetchMe() {
  const response = await authFetch(`${API_BASE}/auth/me`)
  return response.json()
}

export async function fetchMeWithToken(token) {
  const response = await fetch(`${API_BASE}/auth/me`, {
    headers: { 'Authorization': `Bearer ${token}` },
  })
  if (response.status === 401) throw new Error('UNAUTHORIZED')
  if (!response.ok) throw new Error('fetchMe 실패')
  return response.json()
}

// --- Admin rooms (기존) ---

export async function fetchRooms() {
  const response = await fetch(`${API_BASE}/admin/rooms`)
  if (!response.ok) {
    throw new Error(`룸 목록 조회 실패: ${response.status}`)
  }
  return response.json()
}

// --- Dashboard ---

export async function fetchDashboardChannels() {
  const response = await authFetch(`${API_BASE}/admin/dashboard/channels`)
  return response.json()
}

export async function fetchHostHealth(hostUrl) {
  const response = await authFetch(`${API_BASE}/admin/host-health?url=${encodeURIComponent(hostUrl)}`)
  return response.json()
}

export async function fetchRoomDetail(roomName) {
  const response = await fetch(`${API_BASE}/admin/rooms/${encodeURIComponent(roomName)}`)
  if (!response.ok) {
    throw new Error(`룸 상세 조회 실패: ${response.status}`)
  }
  return response.json()
}

// --- User CRUD ---

export async function fetchUsers(page = 1, pageSize = 20) {
  const response = await authFetch(`${API_BASE}/users?page=${page}&page_size=${pageSize}`)
  return response.json()
}

export async function createUser(data) {
  const response = await authFetch(`${API_BASE}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateUser(id, data) {
  const response = await authFetch(`${API_BASE}/users/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteUser(id) {
  await authFetch(`${API_BASE}/users/${id}`, { method: 'DELETE' })
}

// --- Common Code CRUD ---

export async function fetchCodeGroups() {
  const response = await authFetch(`${API_BASE}/common-codes`)
  return response.json()
}

export async function fetchCodesByGroup(group) {
  const response = await authFetch(`${API_BASE}/common-codes/${encodeURIComponent(group)}`)
  return response.json()
}

export async function createCode(data) {
  const response = await authFetch(`${API_BASE}/common-codes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateCode(id, data) {
  const response = await authFetch(`${API_BASE}/common-codes/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteCode(id) {
  await authFetch(`${API_BASE}/common-codes/${id}`, { method: 'DELETE' })
}

// --- LLM Endpoints CRUD ---

export async function fetchLlmEndpoints() {
  const response = await authFetch(`${API_BASE}/admin/llm-endpoints`)
  return response.json()
}

export async function createLlmEndpoint(data) {
  const response = await authFetch(`${API_BASE}/admin/llm-endpoints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateLlmEndpoint(id, data) {
  const response = await authFetch(`${API_BASE}/admin/llm-endpoints/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteLlmEndpoint(id) {
  await authFetch(`${API_BASE}/admin/llm-endpoints/${id}`, { method: 'DELETE' })
}

// --- STT Endpoints CRUD ---

export async function fetchSttEndpoints() {
  const response = await authFetch(`${API_BASE}/admin/stt-endpoints`)
  return response.json()
}

export async function createSttEndpoint(data) {
  const response = await authFetch(`${API_BASE}/admin/stt-endpoints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateSttEndpoint(id, data) {
  const response = await authFetch(`${API_BASE}/admin/stt-endpoints/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteSttEndpoint(id) {
  await authFetch(`${API_BASE}/admin/stt-endpoints/${id}`, { method: 'DELETE' })
}

// --- Prompts (어드민 라이브러리 — windows-agent PromptStore 와 별도) ---

export async function fetchPrompts({ role } = {}) {
  const qs = role ? `?role=${encodeURIComponent(role)}` : ''
  const response = await authFetch(`${API_BASE}/admin/prompts${qs}`)
  return response.json()
}

export async function createPrompt(data) {
  const response = await authFetch(`${API_BASE}/admin/prompts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updatePrompt(id, data) {
  const response = await authFetch(`${API_BASE}/admin/prompts/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deletePrompt(id) {
  await authFetch(`${API_BASE}/admin/prompts/${id}`, { method: 'DELETE' })
}

export async function fetchPromptRevisions(id) {
  const response = await authFetch(`${API_BASE}/admin/prompts/${id}/revisions`)
  return response.json()
}

// 역할별 기본 prompt 조회. 응답: { defaults: { <role>: prompt, ... } }.
// 일부 role 의 기본이 비어있다면 그 키는 응답에 없음.
export async function fetchPromptDefaults() {
  const response = await authFetch(`${API_BASE}/admin/prompts/defaults`)
  return response.json()
}

// 채널 + 현재 시각 기준 active prompt set 조회. [에이전트 모니터링] 의 prompt 편집이 사용.
// 응답: { active_schedule, set, members_by_role: { role: prompt }, breaking_news_default }.
export async function fetchActivePromptSet(channelId) {
  const response = await authFetch(`${API_BASE}/admin/prompt-sets/active?channel_id=${encodeURIComponent(channelId)}`)
  return response.json()
}

// 모든 활성 채널 windows-agent 에 "prompt 변경됨" broadcast.
// 응답: { total, sent, failed, failures: [...] }.
export async function notifyPromptsChange() {
  const response = await authFetch(`${API_BASE}/admin/prompts/notify-change`, {
    method: 'POST',
  })
  return response.json()
}

// --- Prompt Sets (role 별 프로파일 번들 — M2M) ---

export async function fetchPromptSets() {
  const response = await authFetch(`${API_BASE}/admin/prompt-sets`)
  return response.json()
}

// 전역 기본(default) set 조회. 응답: { set: {...members...} | null }.
export async function fetchDefaultPromptSet() {
  const response = await authFetch(`${API_BASE}/admin/prompt-sets/default`)
  return response.json()
}

export async function fetchPromptSet(id) {
  const response = await authFetch(`${API_BASE}/admin/prompt-sets/${id}`)
  return response.json()
}

export async function createPromptSet(data) {
  const response = await authFetch(`${API_BASE}/admin/prompt-sets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updatePromptSet(id, data) {
  const response = await authFetch(`${API_BASE}/admin/prompt-sets/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deletePromptSet(id) {
  await authFetch(`${API_BASE}/admin/prompt-sets/${id}`, { method: 'DELETE' })
}

export async function addPromptSetMember(setId, promptId) {
  const response = await authFetch(`${API_BASE}/admin/prompt-sets/${setId}/members`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt_id: promptId }),
  })
  return response.json()
}

export async function removePromptSetMember(setId, promptId) {
  await authFetch(`${API_BASE}/admin/prompt-sets/${setId}/members/${promptId}`, { method: 'DELETE' })
}

// --- Channel CRUD ---

export async function fetchChannels(page = 1, pageSize = 20) {
  const response = await authFetch(`${API_BASE}/admin/channels?page=${page}&page_size=${pageSize}`)
  return response.json()
}

export async function createChannel(data) {
  const response = await authFetch(`${API_BASE}/admin/channels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateChannel(id, data) {
  const response = await authFetch(`${API_BASE}/admin/channels/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteChannel(id) {
  await authFetch(`${API_BASE}/admin/channels/${id}`, { method: 'DELETE' })
}

// --- Notice CRUD ---

export async function fetchNotices(page = 1, pageSize = 20) {
  const response = await authFetch(`${API_BASE}/admin/notices?page=${page}&page_size=${pageSize}`)
  return response.json()
}

export async function createNotice(data) {
  const response = await authFetch(`${API_BASE}/admin/notices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateNotice(id, data) {
  const response = await authFetch(`${API_BASE}/admin/notices/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteNotice(id) {
  await authFetch(`${API_BASE}/admin/notices/${id}`, { method: 'DELETE' })
}

// --- Work Guide CRUD ---

export async function fetchWorkGuides(page = 1, pageSize = 20) {
  const response = await authFetch(`${API_BASE}/admin/work-guides?page=${page}&page_size=${pageSize}`)
  return response.json()
}

export async function createWorkGuide(data) {
  const response = await authFetch(`${API_BASE}/admin/work-guides`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateWorkGuide(id, data) {
  const response = await authFetch(`${API_BASE}/admin/work-guides/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteWorkGuide(id) {
  await authFetch(`${API_BASE}/admin/work-guides/${id}`, { method: 'DELETE' })
}

// --- Bulletin CRUD (전달 사항) ---

export async function fetchBulletins(page = 1, pageSize = 20) {
  const response = await authFetch(`${API_BASE}/admin/bulletins?page=${page}&page_size=${pageSize}`)
  return response.json()
}

export async function createBulletin(data) {
  const response = await authFetch(`${API_BASE}/admin/bulletins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateBulletin(id, data) {
  const response = await authFetch(`${API_BASE}/admin/bulletins/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteBulletin(id) {
  await authFetch(`${API_BASE}/admin/bulletins/${id}`, { method: 'DELETE' })
}

// --- Schedule CRUD ---

export async function fetchSchedules(params = {}) {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', params.page)
  if (params.page_size != null) qs.set('page_size', params.page_size)
  if (params.channel_id) qs.set('channel_id', params.channel_id)
  if (params.start_date) qs.set('start_date', params.start_date)
  if (params.end_date) qs.set('end_date', params.end_date)
  if (params.rating_id) qs.set('rating_id', params.rating_id)
  if (params.broadcast_type) qs.set('broadcast_type', params.broadcast_type)
  if (params.broadcast_date_from) qs.set('broadcast_date_from', params.broadcast_date_from)
  if (params.broadcast_date_to) qs.set('broadcast_date_to', params.broadcast_date_to)
  if (params.top_level_only != null) qs.set('top_level_only', params.top_level_only)
  if (params.is_published != null) qs.set('is_published', params.is_published)
  const response = await authFetch(`${API_BASE}/schedules?${qs.toString()}`)
  return response.json()
}

export async function createSchedule(data) {
  const response = await authFetch(`${API_BASE}/schedules`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateSchedule(id, data) {
  const response = await authFetch(`${API_BASE}/schedules/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteSchedule(id) {
  await authFetch(`${API_BASE}/schedules/${id}`, { method: 'DELETE' })
}

export async function fetchGroupChildren(groupId) {
  const response = await authFetch(`${API_BASE}/schedules/${groupId}/children`)
  return response.json()
}

export async function ungroupSchedule(groupId) {
  await authFetch(`${API_BASE}/schedules/${groupId}/ungroup`, { method: 'POST' })
}

export async function batchPublishSchedules(scheduleIds, isPublished) {
  const response = await authFetch(`${API_BASE}/schedules/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ schedule_ids: scheduleIds, is_published: isPublished }),
  })
  return response.json()
}

export async function notifyScheduleChange() {
  const response = await authFetch(`${API_BASE}/schedules/notify-change`, { method: 'POST' })
  return response.json()
}

// [설정 변경 알림] 통합 — 모든 채널 agent 에 schedule + prompt 동시 갱신 알림.
// agent 가 /api/settings/refresh 받으면 schedule fetch 후 prompt refresh 를 순차 수행.
export async function notifySettingsChange() {
  const response = await authFetch(`${API_BASE}/schedules/notify-settings-change`, { method: 'POST' })
  return response.json()
}

// --- Schedule Assignments ---

export async function searchWorkers(query) {
  const qs = query ? `?query=${encodeURIComponent(query)}` : ''
  const response = await authFetch(`${API_BASE}/schedules/workers/search${qs}`)
  return response.json()
}

export async function fetchAssignments(scheduleId) {
  const response = await authFetch(`${API_BASE}/schedules/${scheduleId}/assignments`)
  return response.json()
}

export async function assignWorker(scheduleId, userId) {
  const response = await authFetch(`${API_BASE}/schedules/${scheduleId}/assignments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId }),
  })
  return response.json()
}

export async function unassignWorker(scheduleId, userId) {
  await authFetch(`${API_BASE}/schedules/${scheduleId}/assignments/${userId}`, { method: 'DELETE' })
}

// --- Pricing ---

export async function fetchTimeSurcharges() {
  const response = await authFetch(`${API_BASE}/pricing/surcharges`)
  return response.json()
}

export async function createTimeSurcharge(data) {
  const response = await authFetch(`${API_BASE}/pricing/surcharges`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateTimeSurcharge(id, data) {
  const response = await authFetch(`${API_BASE}/pricing/surcharges/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteTimeSurcharge(id) {
  await authFetch(`${API_BASE}/pricing/surcharges/${id}`, { method: 'DELETE' })
}

// --- Broadcast Ratings ---

export async function fetchRatingsTree() {
  const response = await authFetch(`${API_BASE}/ratings`)
  return response.json()
}

export async function fetchRootRatings() {
  const response = await authFetch(`${API_BASE}/ratings/roots`)
  return response.json()
}

export async function fetchSubRatings(parentId) {
  const response = await authFetch(`${API_BASE}/ratings/${parentId}/children`)
  return response.json()
}

export async function createRating(data) {
  const response = await authFetch(`${API_BASE}/ratings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateRating(id, data) {
  const response = await authFetch(`${API_BASE}/ratings/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteRating(id) {
  await authFetch(`${API_BASE}/ratings/${id}`, { method: 'DELETE' })
}

// --- Programs ---

export async function fetchPrograms(params = {}) {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', params.page)
  if (params.page_size != null) qs.set('page_size', params.page_size)
  const response = await authFetch(`${API_BASE}/programs?${qs.toString()}`)
  return response.json()
}

// 활성 프로그램 전체(id, name) — 편성 자동매핑/수동선택용.
export async function fetchAllPrograms() {
  const response = await authFetch(`${API_BASE}/programs/all`)
  return response.json()
}

export async function createProgram(data) {
  const response = await authFetch(`${API_BASE}/programs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function updateProgram(id, data) {
  const response = await authFetch(`${API_BASE}/programs/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return response.json()
}

export async function deleteProgram(id) {
  await authFetch(`${API_BASE}/programs/${id}`, { method: 'DELETE' })
}

// --- Waiting Room ---

export async function fetchWaitingRoomStatuses() {
  const response = await authFetch(`${API_BASE}/rooms/status`)
  return response.json()
}

export async function fetchWaitingRoomState(channelId) {
  const response = await authFetch(`${API_BASE}/rooms/${encodeURIComponent(channelId)}/status`)
  return response.json()
}

export async function fetchWaitingRoomChannelDetail(channelId) {
  const response = await authFetch(`${API_BASE}/rooms/${encodeURIComponent(channelId)}/channel`)
  return response.json()
}

// --- Monitoring ---

export async function fetchServiceStatus() {
  const response = await authFetch(`${API_BASE}/admin/monitoring/status`)
  return response.json()
}

export async function fetchIncidents(limit = 50) {
  const response = await authFetch(`${API_BASE}/admin/monitoring/incidents?limit=${limit}`)
  return response.json()
}

// --- CaptureAgent (서버 프록시 경유 HTTP 호출) ---
// baseUrl 은 서버가 발급한 프록시 URL (예: https://server/api/agent-proxy/remote/<code>/<variant>).
// path 는 에이전트 API 경로 (예: /api/health). `new URL(path, baseUrl)` 은 path 가 '/' 로
// 시작하면 베이스 경로를 통째로 버리므로, 명시적 문자열 결합으로 항상 baseUrl 뒤에 path 를 붙인다.

async function captureAgentFetch(baseUrl, path, accessCode, options = {}) {
  const cleanBase = String(baseUrl).replace(/\/+$/, '')
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  const url = `${cleanBase}${cleanPath}`
  const headers = { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1', ...options.headers }
  if (accessCode) headers['X-Access-Code'] = accessCode
  const res = await fetch(url, { ...options, headers })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(detail || `CaptureAgent 요청 실패: ${res.status}`)
  }
  return res.json()
}

// 관리자 폼: 신규/편집 중인 임의 ws:// URL 미리보기용 단기 티켓 발급.
// HTTPS 페이지에서 ws:// 로 직접 붙으면 Mixed Content 로 차단되므로, 서버가 발급한
// wss://server/api/agent-proxy/test-ws?ticket=... 를 통해 프록시로 연결한다.
export async function createAgentTestWsTicket(upstreamWsUrl) {
  const response = await authFetch(`${API_BASE}/agent-proxy/test-ws-ticket`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ upstream: upstreamWsUrl }),
  })
  return response.json() // { url, ticket, expires_in }
}

// 관리자 폼: 신규/편집 중인 임의 http(s):// HLS URL 미리보기용 단기 티켓 발급.
// HTTPS 페이지에서 http:// HLS 는 Mixed Content, 사설망 주소는 브라우저 미접근.
// 서버 프록시(https://server/api/agent-proxy/test-http/<ticket>/) 로 m3u8 + 세그먼트
// 요청 모두 라우팅. 반환 url 은 trailing slash 로 끝나 hls.js 의 상대경로 resolve
// 와 호환된다.
export async function createAgentTestHttpTicket(upstreamHttpUrl) {
  const response = await authFetch(`${API_BASE}/agent-proxy/test-http-ticket`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ upstream: upstreamHttpUrl }),
  })
  return response.json() // { url, ticket, expires_in }
}

export async function fetchCaptureAgentHealth(baseUrl, accessCode) {
  return captureAgentFetch(baseUrl, '/api/health', accessCode)
}

export async function fetchCaptureAgentStatus(baseUrl, accessCode) {
  return captureAgentFetch(baseUrl, '/api/status', accessCode)
}

export async function fetchCaptureAgentConfig(baseUrl, accessCode) {
  return captureAgentFetch(baseUrl, '/api/config', accessCode)
}

export async function updateCaptureAgentConfig(baseUrl, accessCode, config) {
  return captureAgentFetch(baseUrl, '/api/config', accessCode, {
    method: 'PUT',
    body: JSON.stringify(config),
  })
}

export async function toggleCaptureAgentSTT(baseUrl, accessCode, enabled) {
  return captureAgentFetch(baseUrl, '/api/stt/toggle', accessCode, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

export async function fetchCaptureAgentSTTStatus(baseUrl, accessCode) {
  return captureAgentFetch(baseUrl, '/api/stt/status', accessCode)
}

export async function toggleCaptureAgentEmergency(baseUrl, accessCode, enabled) {
  return captureAgentFetch(baseUrl, '/api/emergency-broadcast/toggle', accessCode, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

export async function toggleCaptureAgentLlmMonitor(baseUrl, accessCode, enabled) {
  return captureAgentFetch(baseUrl, '/api/llm/monitor/toggle', accessCode, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

// 긴급 속보/특보 모니터링 단독 토글 — LLM 모니터 전체와는 독립.
// monitor.enabled=true 라도 이 값이 false 면 breaking_news 호출만 skip.
export async function toggleCaptureAgentBreakingNews(baseUrl, accessCode, enabled) {
  return captureAgentFetch(baseUrl, '/api/llm/monitor/breaking-news/toggle', accessCode, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

// 폐쇄자막 송출 감지 단독 토글 — caption_broadcast LLM 호출의 ON/OFF.
// ON 시 category/subtitle 도 chain dependency 로 함께 동작. STT 도 자동 ON.
export async function toggleCaptureAgentCaptionBroadcast(baseUrl, accessCode, enabled) {
  return captureAgentFetch(baseUrl, '/api/llm/monitor/caption-broadcast/toggle', accessCode, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

export async function toggleCaptureAgentRecording(baseUrl, accessCode, enabled) {
  return captureAgentFetch(baseUrl, '/api/recording/toggle', accessCode, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

// 파이프라인 단계별 토글 — OFF 면 해당 단계 판정을 "항상 true(통과)"로 간주.
// [카테고리 판별] OFF → category LLM skip + 게이트 항상 통과.
export async function toggleCaptureAgentCategoryDetection(baseUrl, accessCode, enabled) {
  return captureAgentFetch(baseUrl, '/api/llm/monitor/category-detection/toggle', accessCode, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

// [자막 필요 판별] OFF → subtitle LLM skip + 자막 게이트 자동 우회(모든 STT 통과).
export async function toggleCaptureAgentSubtitleDetection(baseUrl, accessCode, enabled) {
  return captureAgentFetch(baseUrl, '/api/llm/monitor/subtitle-detection/toggle', accessCode, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

// [자막 교정] OFF → 교정 없이 원문(raw) 송출. (agent: correction_enabled)
export async function toggleCaptureAgentCorrection(baseUrl, accessCode, enabled) {
  return captureAgentFetch(baseUrl, '/api/llm/monitor/correction/toggle', accessCode, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

export async function fetchCaptureAgentRecordingStatus(baseUrl, accessCode) {
  return captureAgentFetch(baseUrl, '/api/recording/status', accessCode)
}

// 에이전트 로컬 channel index — pending/failed 업로드 추적.
export async function fetchCaptureAgentRecordingsLocal(baseUrl, accessCode) {
  return captureAgentFetch(baseUrl, '/api/recordings/local', accessCode)
}

// ---- 채널 녹화 영상 (서버 admin) ----

export async function fetchChannelRecordings(channelCode, params = {}) {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', params.page)
  if (params.page_size != null) qs.set('page_size', params.page_size)
  const q = qs.toString()
  const response = await authFetch(
    `${API_BASE}/schedules/by-channel/${encodeURIComponent(channelCode)}/recordings${q ? '?' + q : ''}`,
  )
  return response.json()
}

export async function fetchRecordingDownloadUrl(recordingId, opts = {}) {
  const qs = new URLSearchParams()
  if (opts.asAttachment) qs.set('as', 'attachment')
  const q = qs.toString()
  const response = await authFetch(
    `${API_BASE}/schedules/recordings/${encodeURIComponent(recordingId)}/url${q ? '?' + q : ''}`,
  )
  return response.json()
}

export async function deleteRecording(recordingId) {
  const response = await authFetch(
    `${API_BASE}/schedules/recordings/${encodeURIComponent(recordingId)}`,
    { method: 'DELETE' },
  )
  return response.json()
}

// 에이전트 로컬 .mp4 + index entry 삭제 (X-Access-Code 인증).
export async function deleteCaptureAgentRecordingLocal(baseUrl, accessCode, fileName) {
  return captureAgentFetch(
    baseUrl,
    `/api/recordings/local?file_name=${encodeURIComponent(fileName)}`,
    accessCode,
    { method: 'DELETE' },
  )
}

// --- Notification Logs ---

export async function getNotificationLogs(query) {
  // query = { from, to, types[], levels[], channel_code, tags[], page, page_size }
  const params = new URLSearchParams()
  if (query.from) params.set('from', query.from)
  if (query.to) params.set('to', query.to)
  ;(query.types || []).forEach((t) => params.append('types', t))
  ;(query.levels || []).forEach((l) => params.append('levels', String(l)))
  if (query.channel_code) params.set('channel_code', query.channel_code)
  ;(query.tags || []).forEach((t) => params.append('tags', t))
  if (query.page) params.set('page', String(query.page))
  if (query.page_size) params.set('page_size', String(query.page_size))
  const response = await authFetch(`${API_BASE}/notification-logs?${params.toString()}`)
  return response.json()
}

export async function createNotificationLog(payload) {
  // payload = { type, note?, tags?, channel_code?, level }
  const response = await authFetch(`${API_BASE}/notification-logs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return response.json()
}

export async function getNotificationLogMeta() {
  const response = await authFetch(`${API_BASE}/notification-logs/meta`)
  return response.json()
}

// --- Notification Settings ---

export async function getNotificationSettings() {
  const response = await authFetch(`${API_BASE}/notification-settings`)
  return response.json()
}

export async function getNotificationAdminCandidates() {
  const response = await authFetch(`${API_BASE}/notification-settings/admin-candidates`)
  return response.json()
}

export async function putNotificationRecipients(userIds) {
  const response = await authFetch(`${API_BASE}/notification-settings/recipients`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_ids: userIds }),
  })
  return response.json()
}

export async function putNotificationLevelChannels(levelChannels) {
  const response = await authFetch(`${API_BASE}/notification-settings/level-channels`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ level_channels: levelChannels }),
  })
  return response.json()
}

export async function getNotificationLogDispatches(logId) {
  const response = await authFetch(`${API_BASE}/notification-logs/${logId}/dispatches`)
  return response.json()
}

// Redis buffer + inflight 만 (DB 미참조). FaultsPanel 같은 실시간 위젯용.
export async function getNotificationBuffer(limit = 50) {
  const response = await authFetch(`${API_BASE}/notification-logs/buffer?limit=${limit}`)
  return response.json()
}

// --- DEPRECATED: 구 windows-agent prompt API ---
// windows-agent 의 PromptStore 로컬 파일 (prompts.json / prompts_history.json) 은 폐기됨.
// 이제 모든 prompt 는 server [Prompts] 라이브러리가 소유하고, windows-agent 는 schedule
// 트리거 시 server 의 public endpoint 로 받아온다. 본 함수들은 더 이상 호출되지 않으며
// 다음 정리 시 삭제 예정. (남겨둔 이유: 외부 코드 의존이 있으면 grep 으로 발견하기 쉽게.)

// --- Agent Versions (windows-updater 백엔드) ---

export async function fetchAgentVersions(page = 1, pageSize = 20, agentName) {
  let url = `${API_BASE}/admin/agent-versions?page=${page}&page_size=${pageSize}`
  if (agentName) url += `&agent_name=${encodeURIComponent(agentName)}`
  const response = await authFetch(url)
  return response.json()
}

export async function uploadAgentVersionZip({ agentName, version, minUpdaterVersion, file }) {
  let url = `${API_BASE}/admin/agent-versions/upload?agent_name=${encodeURIComponent(agentName)}&version=${encodeURIComponent(version)}`
  if (minUpdaterVersion) url += `&min_updater_version=${encodeURIComponent(minUpdaterVersion)}`
  const response = await authFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/zip' },
    body: file,
  })
  return response.json()
}

export async function releaseAgentVersion(id) {
  const response = await authFetch(`${API_BASE}/admin/agent-versions/${id}/release`, { method: 'POST' })
  return response.json()
}

export async function unreleaseAgentVersion(id) {
  const response = await authFetch(`${API_BASE}/admin/agent-versions/${id}/unrelease`, { method: 'POST' })
  return response.json()
}

export async function deleteAgentVersion(id) {
  await authFetch(`${API_BASE}/admin/agent-versions/${id}`, { method: 'DELETE' })
}
