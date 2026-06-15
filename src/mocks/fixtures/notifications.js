// 알림 로그/설정 더미 데이터 (프로토타입 전용)
import { USERS } from './users'
import { CHANNELS } from './channels'

const LEVELS = [
  { code: 'CRITICAL', label: '심각' },
  { code: 'ERROR', label: '오류' },
  { code: 'WARN', label: '경고' },
  { code: 'NOTICE', label: '알림' },
  { code: 'INFO', label: '정보' },
]
const TYPES = [
  { code: 'system_error', label: '시스템 오류' },
  { code: 'broadcast_issue', label: '방송 문제' },
  { code: 'agent_offline', label: '에이전트 오프라인' },
  { code: 'quality_drop', label: '품질 저하' },
]
const activeChannels = CHANNELS.filter(c => c.is_active)
const admins = USERS.filter(u => u.role_code === 'admin')

export const NOTIFICATION_LOG_META = {
  types: TYPES,
  levels: LEVELS,
  channels: activeChannels.map(c => ({ code: c.code, name: c.name })),
}

export const NOTIFICATION_LOGS = Array.from({ length: 40 }).map((_, i) => {
  const u = admins[i % admins.length] || USERS[0]
  const ch = activeChannels[i % activeChannels.length]
  const type = TYPES[i % TYPES.length]
  const level = LEVELS[i % LEVELS.length]
  return {
    id: `nlog-${String(i + 1).padStart(3, '0')}`,
    created_at: `2026-06-${String((i % 11) + 1).padStart(2, '0')}T${String(8 + (i % 12)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}:00Z`,
    level: level.code,
    type: type.code,
    channel_code: ch.code,
    note: `${type.label} 발생 — ${ch.name}`,
    tags: i % 3 === 0 ? ['critical', 'network'] : ['routine'],
    source: `agent-${String((i % 5) + 1).padStart(2, '0')}`,
    created_by: u.login_id,
    created_by_user: { id: u.id, name: u.name, login_id: u.login_id },
  }
})

export function notificationDispatches(logId) {
  return admins.slice(0, 3).map((u, i) => ({
    id: `disp-${logId}-${i + 1}`,
    dispatched_at: '2026-06-11T10:31:00Z',
    method: (i % 3) + 1,
    recipient: { id: u.id, name: u.name, login_id: u.login_id },
    recipient_user_id: u.id,
    success: i !== 2,
    error_message: i === 2 ? '전송 실패(시간초과)' : null,
  }))
}

export const NOTIFICATION_SETTINGS = {
  recipients: admins.slice(0, 3).map(u => u.id),
  level_channels: LEVELS.reduce((acc, lv, i) => {
    acc[lv.code] = { alimtalk: i < 2, desktop: i < 3, webtoast: i < 4 }
    return acc
  }, {}),
  levels: LEVELS,
}

export const NOTIFICATION_ADMIN_CANDIDATES = admins.map(u => ({ id: u.id, name: u.name, login_id: u.login_id }))
