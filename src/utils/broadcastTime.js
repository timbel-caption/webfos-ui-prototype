// 편성 시간(HH:MM, 방송국 기준 00:00~28:59) 입력/검증 유틸.
// ScheduleFormModal 과 ScheduleManagementPage 인라인 편집에서 공용으로 사용.

/** 사용자가 입력한 시간 문자열에서 숫자만 추출해 HH:MM 형태로 포맷. */
export function formatTimeInput(value) {
  const digits = value.replace(/\D/g, '')
  if (digits.length <= 2) return digits
  return digits.slice(0, 2) + ':' + digits.slice(2, 4)
}

/** HH:MM 형식이며 방송국 기준 범위(00~28시, 00~59분) 인지 검증. */
export function validateBroadcastTime(time) {
  if (!/^\d{2}:\d{2}$/.test(time)) return false
  const h = parseInt(time.slice(0, 2), 10)
  const m = parseInt(time.slice(3, 5), 10)
  return h >= 0 && h <= 28 && m >= 0 && m <= 59
}

/**
 * scheduled_start_at (ISO) → { broadcast_date, start_time, end_time } 역변환 (KST 기준).
 * 레거시 데이터에 broadcast_date가 없을 때 사용.
 */
export function utcToBroadcastTime(startIso, endIso) {
  if (!startIso) return { broadcast_date: '', start_time: '', end_time: '' }
  const toKST = (iso) => {
    const d = new Date(iso)
    return new Date(d.getTime() + 9 * 60 * 60000)
  }
  const kstStart = toKST(startIso)
  const kstEnd = toKST(endIso)

  // 방송국 기준 날짜: 03:00 미만이면 전날 날짜로 취급, 시간 +24
  let baseDate = new Date(kstStart)
  let startH = kstStart.getUTCHours()
  let startM = kstStart.getUTCMinutes()
  if (startH < 3) {
    baseDate.setUTCDate(baseDate.getUTCDate() - 1)
    startH += 24
  }

  let endH = kstEnd.getUTCHours()
  let endM = kstEnd.getUTCMinutes()
  // 종료 시간이 시작 날짜 다음날이거나 03:00 미만이면 +24
  const startDateStr = baseDate.toISOString().slice(0, 10)
  const kstEndDate = new Date(kstEnd)
  if (endH < 3 || kstEndDate.toISOString().slice(0, 10) !== kstStart.toISOString().slice(0, 10)) {
    endH += 24
  }

  const pad = (n) => String(n).padStart(2, '0')
  return {
    broadcast_date: startDateStr,
    start_time: `${pad(startH)}:${pad(startM)}`,
    end_time: `${pad(endH)}:${pad(endM)}`,
  }
}
