/**
 * 정산(Settlement) API 클라이언트.
 *
 * 서버 계약:
 * - GET    /api/settlements?period_from&period_to&worker_id?&status?
 * - GET    /api/settlements/detail?settlement_id    (확정된 정산)
 * - GET    /api/settlements/detail?worker_id&period_from&period_to  (draft)
 * - POST   /api/settlements/confirm        body { worker_id, period_from, period_to, notes? }
 * - POST   /api/settlements/{id}/revert
 * - POST   /api/settlements/{id}/mark-paid
 * - POST   /api/settlements/{id}/unmark-paid
 *
 * 모든 함수는 UNAUTHORIZED 는 그대로 throw 하여 AuthContext.logout 트리거가
 * 동작하도록 한다.
 */

import { authFetch } from '../services/adminApi'

const API_BASE = import.meta.env.VITE_API_BASE_URL || ''

function rethrow(err, fallback) {
  if (err && err.message === 'UNAUTHORIZED') throw err
  // authFetch 는 body 텍스트(JSON 문자열일 수도 있음) 그대로 던진다.
  // 가능하면 detail/message 만 추출하여 사용자에게 노출.
  try {
    const parsed = JSON.parse(err.message)
    throw new Error(parsed.detail || parsed.message || fallback)
  } catch (parseErr) {
    if (parseErr instanceof SyntaxError) throw new Error(err.message || fallback)
    throw parseErr
  }
}

/**
 * 정산 목록 조회.
 * @param {{ period_from: string, period_to: string, worker_id?: string, status?: 'draft' | 'confirmed' | 'paid' }} params
 * @returns {Promise<Array>} SettlementListRow[]
 */
export async function fetchSettlements({ period_from, period_to, worker_id, status } = {}) {
  const qs = new URLSearchParams()
  if (period_from) qs.set('period_from', period_from)
  if (period_to) qs.set('period_to', period_to)
  if (worker_id) qs.set('worker_id', worker_id)
  if (status) qs.set('status', status)

  try {
    const res = await authFetch(`${API_BASE}/api/settlements?${qs.toString()}`)
    const data = await res.json()
    return data.items || []
  } catch (err) {
    return rethrow(err, '정산 목록 조회 실패')
  }
}

/**
 * 정산 상세 조회.
 * - settlement_id 가 있으면 확정된 정산을 그대로 반환
 * - 아니면 worker_id + 기간으로 draft 를 즉석 계산하여 반환
 * @param {{ settlement_id?: string, worker_id?: string, period_from?: string, period_to?: string }} params
 */
export async function fetchSettlementDetail({ settlement_id, worker_id, period_from, period_to } = {}) {
  const qs = new URLSearchParams()
  if (settlement_id) qs.set('settlement_id', settlement_id)
  if (worker_id) qs.set('worker_id', worker_id)
  if (period_from) qs.set('period_from', period_from)
  if (period_to) qs.set('period_to', period_to)

  try {
    const res = await authFetch(`${API_BASE}/api/settlements/detail?${qs.toString()}`)
    return res.json()
  } catch (err) {
    return rethrow(err, '정산 상세 조회 실패')
  }
}

/**
 * 정산 확정 (draft → confirmed).
 * @param {{ worker_id: string, period_from: string, period_to: string, notes?: string }} payload
 */
export async function confirmSettlement({ worker_id, period_from, period_to, notes } = {}) {
  try {
    const res = await authFetch(`${API_BASE}/api/settlements/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ worker_id, period_from, period_to, notes }),
    })
    return res.json()
  } catch (err) {
    return rethrow(err, '정산 확정 실패')
  }
}

/**
 * 정산 확정 되돌리기 (confirmed → draft, 또는 paid → confirmed 를 한 번에).
 */
export async function revertSettlement(id) {
  try {
    const res = await authFetch(`${API_BASE}/api/settlements/${id}/revert`, { method: 'POST' })
    return res.json()
  } catch (err) {
    return rethrow(err, '정산 되돌리기 실패')
  }
}

/**
 * 지급 완료 처리 (confirmed → paid).
 */
export async function markSettlementPaid(id) {
  try {
    const res = await authFetch(`${API_BASE}/api/settlements/${id}/mark-paid`, { method: 'POST' })
    return res.json()
  } catch (err) {
    return rethrow(err, '지급 완료 처리 실패')
  }
}

/**
 * 지급 취소 처리 (paid → confirmed).
 */
export async function unmarkSettlementPaid(id) {
  try {
    const res = await authFetch(`${API_BASE}/api/settlements/${id}/unmark-paid`, { method: 'POST' })
    return res.json()
  } catch (err) {
    return rethrow(err, '지급 취소 실패')
  }
}
