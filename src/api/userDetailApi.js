import { authFetch } from '../services/adminApi'

const API_BASE = '/api'

// 사용자 정보 조회 (admin)
export async function fetchUserById(userId) {
  const res = await authFetch(`${API_BASE}/users/${userId}`)
  return res.json()
}

// 사용자의 자막 송출이력 schedule 목록 (admin)
// from/to: datetime-local 입력값(YYYY-MM-DDTHH:mm) 또는 null/''.
export async function fetchUserCaptionSchedules(userId, page = 1, pageSize = 20, from = null, to = null) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('page_size', String(pageSize))
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const res = await authFetch(`${API_BASE}/caption-logs/users/${userId}/schedules?${params.toString()}`)
  return res.json()
}

// 사용자의 특정 schedule 자막 row 목록 (admin)
export async function fetchUserCaptionLogs(userId, scheduleId, page = 1, pageSize = 100) {
  const res = await authFetch(`${API_BASE}/caption-logs/users/${userId}/schedule/${scheduleId}?page=${page}&page_size=${pageSize}`)
  return res.json()
}

// 사용자의 특정 schedule 자막 TXT 다운로드 (admin)
export async function downloadUserCaptionText(userId, scheduleId) {
  const res = await authFetch(`${API_BASE}/caption-logs/users/${userId}/schedule/${scheduleId}/download`)
  return res.text()
}

// 사용자의 스케줄 배정 내역 (admin /schedules?assigned_user_id=...)
// dateFrom/dateTo: YYYY-MM-DD 또는 null/''.
export async function fetchUserAssignments(userId, page = 1, pageSize = 20, dateFrom = null, dateTo = null) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('page_size', String(pageSize))
  params.set('assigned_user_id', userId)
  if (dateFrom) params.set('broadcast_date_from', dateFrom)
  if (dateTo) params.set('broadcast_date_to', dateTo)
  const res = await authFetch(`${API_BASE}/schedules?${params.toString()}`)
  return res.json()
}
