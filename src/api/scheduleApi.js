/**
 * 공개 스케쥴/채널 API
 */

import { authFetch } from '../services/adminApi'

const API_BASE = import.meta.env.VITE_API_BASE_URL || ''

/**
 * 활성 채널 목록 조회 (공개, id/name/code 반환)
 */
export async function listPublicChannels() {
  const res = await fetch(`${API_BASE}/api/public/channels`)
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || '채널 조회 실패')
  }
  return res.json()
}

/**
 * 최신 공지사항 (인증 필요)
 */
export async function listPublicNotices(limit = 5) {
  try {
    const res = await authFetch(`${API_BASE}/api/public/notices?limit=${limit}`)
    return res.json()
  } catch (err) {
    if (err.message === 'UNAUTHORIZED') throw err
    throw new Error(err.message || '공지사항 조회 실패')
  }
}

/**
 * 최신 업무 가이드 (인증 필요)
 */
export async function listPublicWorkGuides(limit = 5) {
  try {
    const res = await authFetch(`${API_BASE}/api/public/work-guides?limit=${limit}`)
    return res.json()
  } catch (err) {
    if (err.message === 'UNAUTHORIZED') throw err
    throw new Error(err.message || '업무 가이드 조회 실패')
  }
}

/**
 * 공통코드 조회 (공개, 인증 불필요)
 */
export async function listPublicCodes(groupCode) {
  const res = await fetch(`${API_BASE}/api/public/codes/${groupCode}`)
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || '코드 조회 실패')
  }
  return res.json()
}

/**
 * 발행된 스케쥴 목록 조회 (인증 불필요)
 */
export async function listPublicSchedules({ page = 1, pageSize = 20, channelId, dateFrom, dateTo, programName } = {}) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('page_size', String(pageSize))
  if (channelId) params.set('channel_id', channelId)
  if (dateFrom) params.set('broadcast_date_from', dateFrom)
  if (dateTo) params.set('broadcast_date_to', dateTo)
  if (programName) params.set('program_name', programName)

  const res = await fetch(`${API_BASE}/api/public/schedules?${params}`)
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    const error = new Error(err.detail || '스케쥴 조회 실패')
    error.status = res.status
    throw error
  }
  return res.json()
}

/**
 * 스케쥴 자기배정 신청 (인증 필요)
 */
export async function applySchedule(scheduleId) {
  try {
    const res = await authFetch(`${API_BASE}/api/public/schedules/${scheduleId}/apply`, {
      method: 'POST',
    })
    return res.json()
  } catch (err) {
    // authFetch throws with raw text body; parse JSON message if possible
    try {
      const parsed = JSON.parse(err.message)
      throw new Error(parsed.message || err.message)
    } catch (parseErr) {
      if (parseErr instanceof SyntaxError) throw err
      throw parseErr
    }
  }
}

/**
 * 현재 사용자의 신청 내역 조회 (인증 필요)
 */
export async function listMyAssignments({ page = 1, pageSize = 20, channelId, dateFrom, dateTo, programName } = {}) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('page_size', String(pageSize))
  if (channelId) params.set('channel_id', channelId)
  if (dateFrom) params.set('broadcast_date_from', dateFrom)
  if (dateTo) params.set('broadcast_date_to', dateTo)
  if (programName) params.set('program_name', programName)

  try {
    const res = await authFetch(`${API_BASE}/api/public/schedules/my?${params}`)
    return res.json()
  } catch (err) {
    if (err.message === 'UNAUTHORIZED') throw err
    const error = new Error(err.message || '신청 내역 조회 실패')
    throw error
  }
}

/**
 * 대시보드 overview 조회 (인증 필요).
 * 이번 달 / 지난 달 / 누적 활동(스케쥴 수, 송출 시간, 예상 정산액) + 다음 방송 정보 반환.
 */
export async function fetchMyDashboardOverview() {
  try {
    const res = await authFetch(`${API_BASE}/api/public/schedules/my-overview`)
    return res.json()
  } catch (err) {
    if (err.message === 'UNAUTHORIZED') throw err
    throw new Error(err.message || '대시보드 개요 조회 실패')
  }
}

/**
 * 대시보드 stats 카드용 집계 조회 (인증 필요).
 * 서버가 KST 기준 오늘 / 이번 주(월~일) / 다음 주(월~일) 내 내 배정 스케쥴 수를 계산해 반환.
 * 사용자 탐색(weekOffset) 과 무관하게 호출 결과가 변하지 않는다.
 */
export async function fetchMyScheduleSummary() {
  try {
    const res = await authFetch(`${API_BASE}/api/public/schedules/my-summary`)
    return res.json()
  } catch (err) {
    if (err.message === 'UNAUTHORIZED') throw err
    throw new Error(err.message || '스케쥴 요약 조회 실패')
  }
}

/**
 * 자기 신청 취소 (인증 필요, status_code === 'scheduled' 만 허용)
 */
export async function cancelMyApply(scheduleId) {
  try {
    const res = await authFetch(`${API_BASE}/api/public/schedules/${scheduleId}/apply`, {
      method: 'DELETE',
    })
    return res.json()
  } catch (err) {
    try {
      const parsed = JSON.parse(err.message)
      throw new Error(parsed.detail || parsed.message || err.message)
    } catch (parseErr) {
      if (parseErr instanceof SyntaxError) throw err
      throw parseErr
    }
  }
}
