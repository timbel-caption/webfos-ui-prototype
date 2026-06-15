import { authFetch } from '../services/adminApi'

const API_BASE = '/api'

export async function saveCaptionLog(data) {
  const res = await authFetch(`${API_BASE}/caption-logs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function saveCaptionLogBulk(items) {
  const res = await authFetch(`${API_BASE}/caption-logs/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  })
  return res.json()
}

// sequence 는 (channel_id, worker_id) 스코프. 작업 시작 시 1회 호출해 captionSeqRef 를 복원.
export async function getLastSequence(channelId) {
  const res = await authFetch(`${API_BASE}/caption-logs/last-sequence/${channelId}`)
  return res.json()
}

// from/to 는 datetime-local 입력값(YYYY-MM-DDTHH:mm) 또는 null/''.
// 비어있으면 서버 기본 윈도우(최근 30일) 적용.
export async function fetchMySchedules(page = 1, pageSize = 20, from = null, to = null) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('page_size', String(pageSize))
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const res = await authFetch(`${API_BASE}/caption-logs/schedules?${params.toString()}`)
  return res.json()
}

export async function fetchScheduleLogs(scheduleId, page = 1, pageSize = 100) {
  const res = await authFetch(`${API_BASE}/caption-logs/schedule/${scheduleId}?page=${page}&page_size=${pageSize}`)
  return res.json()
}

export async function downloadScheduleText(scheduleId) {
  const res = await authFetch(`${API_BASE}/caption-logs/schedule/${scheduleId}/download`)
  return res.text()
}
