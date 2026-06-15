// 스케줄 더미 데이터 (프로토타입 전용) — 공개/관리자 공통 형태.
import { CHANNELS } from './channels'
import { USERS } from './users'

const PROGRAMS = [
  'KBS 뉴스9', '아침마당', '6시 내고향', '생생정보', '뉴스데스크', '8뉴스',
  '시사기획 창', '다큐인사이트', '한국인의 밥상', '동물의 왕국', '뉴스특보',
  '930 뉴스', '경제콘서트', '스포츠하이라이트', '날씨와 생활',
]
const BROADCAST_TYPES = ['LIVE', 'RECORDED', 'RERUN', 'SPECIAL']
const RATINGS = ['전체이용가', '7세이상', '12세이상', '15세이상']
const SUB_RATINGS = ['일반', '보도', '교양', '오락']
const REQUEST_TYPES = ['NORMAL', 'SUBSTITUTE', 'URGENT']
const GRADES = ['A', 'B', 'C', 'MIXED']
const STATUS = ['scheduled', 'on_air', 'completed']

const activeChannels = CHANNELS.filter(c => c.is_active)
const workers = USERS.filter(u => u.role_code === 'worker')

function pad(n) { return String(n).padStart(2, '0') }

// 2026-06 한 달치 스케줄 생성 (하루 2~3건)
export const SCHEDULES = (() => {
  const out = []
  let idx = 0
  for (let day = 1; day <= 30; day++) {
    const perDay = 2 + (day % 2)
    for (let k = 0; k < perDay; k++) {
      const ch = activeChannels[idx % activeChannels.length]
      const startHour = 6 + ((idx * 3) % 16)
      const durationMinutes = 30 + ((idx % 4) * 30)
      const endTotal = startHour * 60 + durationMinutes
      const perMinuteRate = 800 + ((idx % 5) * 100)
      const surchargeAmount = (idx % 3) * 5000
      const baseAmount = perMinuteRate * durationMinutes
      const assignedCount = (idx % 3)
      const workerCount = 1 + (idx % 2)
      const assignedWorkers = []
      for (let w = 0; w < assignedCount; w++) {
        const u = workers[(idx + w) % workers.length]
        assignedWorkers.push({ user_id: u.id, name: u.name })
      }
      const status = day < 11 ? 'completed' : (day === 11 ? 'on_air' : 'scheduled')
      out.push({
        id: `sch-${String(idx + 1).padStart(4, '0')}`,
        broadcast_date: `2026-06-${pad(day)}`,
        start_time: `${pad(startHour)}:00`,
        end_time: `${pad(Math.floor(endTotal / 60) % 24)}:${pad(endTotal % 60)}`,
        is_end_undetermined: false,
        duration_minutes: durationMinutes,
        channel_id: ch.id,
        channel_name: ch.name,
        program_name: PROGRAMS[idx % PROGRAMS.length],
        broadcast_type: BROADCAST_TYPES[idx % BROADCAST_TYPES.length],
        rating_label: RATINGS[idx % RATINGS.length],
        sub_rating_label: SUB_RATINGS[idx % SUB_RATINGS.length],
        request_type: REQUEST_TYPES[idx % REQUEST_TYPES.length],
        per_minute_rate: perMinuteRate,
        surcharge_rates: surchargeAmount ? '야간 50%' : '',
        surcharge_amount: surchargeAmount,
        total_amount: baseAmount + surchargeAmount,
        assigned_count: assignedCount,
        worker_count: workerCount,
        application_grade: GRADES[idx % GRADES.length],
        status_code: STATUS.includes(status) ? status : 'scheduled',
        assigned_workers: assignedWorkers,
        is_group: false,
        is_published: true,
      })
      idx++
    }
  }
  return out
})()

// 대시보드 개요 (내 다음 방송 + 월별 집계)
export const MY_OVERVIEW = {
  next_broadcast: {
    id: SCHEDULES[20]?.id,
    broadcast_date: SCHEDULES[20]?.broadcast_date,
    start_time: SCHEDULES[20]?.start_time,
    end_time: SCHEDULES[20]?.end_time,
    program_name: SCHEDULES[20]?.program_name,
    channel_id: SCHEDULES[20]?.channel_id,
    channel_name: SCHEDULES[20]?.channel_name,
  },
  following_broadcast: {
    id: SCHEDULES[24]?.id,
    broadcast_date: SCHEDULES[24]?.broadcast_date,
    start_time: SCHEDULES[24]?.start_time,
    end_time: SCHEDULES[24]?.end_time,
    program_name: SCHEDULES[24]?.program_name,
    channel_id: SCHEDULES[24]?.channel_id,
    channel_name: SCHEDULES[24]?.channel_name,
  },
  this_month: { count: 12, minutes: 640, amount: 612000 },
  last_month: { count: 18, minutes: 980, amount: 932000 },
  cumulative: { count: 142, minutes: 7820, amount: 7480000 },
}

export const MY_SUMMARY = { today: 2, this_week: 7, next_week: 5 }
