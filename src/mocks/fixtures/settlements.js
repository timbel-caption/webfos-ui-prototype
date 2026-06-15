// 정산 더미 데이터 (프로토타입 전용)
import { USERS } from './users'

const workers = USERS.filter(u => u.role_code === 'worker')
const STATUSES = ['draft', 'confirmed', 'paid']
const PROGRAMS = ['KBS 뉴스9', '아침마당', '뉴스데스크', '8뉴스', '6시 내고향']

function pad(n) { return String(n).padStart(2, '0') }

export const SETTLEMENTS = workers.slice(0, 8).map((w, i) => ({
  id: `stl-${String(i + 1).padStart(3, '0')}`,
  worker_id: w.id,
  worker_name: w.name,
  worker_login_id: w.login_id,
  period_from: '2026-05-01',
  period_to: '2026-05-31',
  schedule_count: 8 + (i % 6),
  worked_minutes: 420 + (i * 35),
  total_amount: 380000 + (i * 42500),
  status: STATUSES[i % STATUSES.length],
  confirmed_at: i % 3 !== 0 ? '2026-06-02T10:00:00Z' : undefined,
  paid_at: i % 3 === 2 ? '2026-06-05T15:00:00Z' : undefined,
  notes: i % 4 === 0 ? '검수 완료' : '',
}))

// 상세 (worker_id 또는 settlement_id 로 조회) — 첫 정산 기준 더미
export function settlementDetail({ worker_id } = {}) {
  const base = SETTLEMENTS.find(s => s.worker_id === worker_id) || SETTLEMENTS[0]
  const items = Array.from({ length: 6 }).map((_, i) => {
    const workedMinutes = 45 + (i * 10)
    const perMinuteRate = 850 + (i % 3) * 100
    const baseAmount = workedMinutes * perMinuteRate
    const surchargeAmount = (i % 2) * 6000
    return {
      id: `stli-${base.id}-${i + 1}`,
      schedule_id: `sch-${String(i + 1).padStart(4, '0')}`,
      broadcast_date: `2026-05-${pad((i * 4) + 1)}`,
      start_time: `${pad(8 + i)}:00`,
      end_time: `${pad(8 + i)}:${pad(workedMinutes % 60)}`,
      program_name: PROGRAMS[i % PROGRAMS.length],
      worked_minutes: workedMinutes,
      per_minute_rate: perMinuteRate,
      surcharge_rates: surchargeAmount ? '야간 50%' : '',
      surcharge_amount: surchargeAmount,
      base_amount: baseAmount,
      total_amount: baseAmount + surchargeAmount,
      source_kind: i % 4 === 0 ? 'substitute' : 'scheduled',
      worked_from: `2026-05-${pad((i * 4) + 1)}T0${8 + i}:00:00Z`,
    }
  })
  return {
    id: base.id,
    worker_id: base.worker_id,
    worker_name: base.worker_name,
    worker_login_id: base.worker_login_id,
    period_from: base.period_from,
    period_to: base.period_to,
    status: base.status,
    confirmed_at: base.confirmed_at,
    paid_at: base.paid_at,
    notes: base.notes,
    items,
  }
}
