import { useState, useEffect, useCallback } from 'react'
import { listPublicSchedules } from '../../api/scheduleApi'

function fmt(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

function toDateTime(schedule, field) {
  const utcField = field === 'start_time' ? 'scheduled_start_at' : 'scheduled_end_at'
  if (schedule?.[utcField]) return new Date(schedule[utcField])

  if (!schedule?.broadcast_date || !schedule?.[field]) return null
  const t = schedule[field]
  const [hh, mm, ss] = t.split(':').map(Number)

  const [y, m, d] = schedule.broadcast_date.split('-').map(Number)
  const base = new Date(y, m - 1, d)

  if (hh >= 24) {
    base.setDate(base.getDate() + 1)
    base.setHours(hh - 24, mm, ss || 0, 0)
  } else {
    base.setHours(hh, mm, ss || 0, 0)
  }
  return base
}

/**
 * 채널별 현재 방송중/다음 프로그램 조회 훅
 */
export function useChannelPrograms(channelId) {
  const [current, setCurrent] = useState(null)
  const [next, setNext] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchPrograms = useCallback(async () => {
    if (!channelId) return
    setLoading(true)
    setError(null)
    try {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const tomorrow = new Date(today)
      tomorrow.setDate(tomorrow.getDate() + 1)

      const data = await listPublicSchedules({
        page: 1,
        pageSize: 100,
        channelId,
        dateFrom: fmt(today),
        dateTo: fmt(tomorrow),
      })
      const schedules = (data.schedules || []).slice().sort((a, b) => {
        const ak = `${a.broadcast_date} ${a.start_time || ''}`
        const bk = `${b.broadcast_date} ${b.start_time || ''}`
        return ak.localeCompare(bk)
      })

      const now = new Date()

      let cur = schedules.find(s => s.status_code === 'on_air') || null
      if (!cur) {
        cur = schedules.find(s => {
          const start = toDateTime(s, 'start_time')
          const end = toDateTime(s, 'end_time')
          if (!start) return false
          if (end) return start <= now && now <= end
          return start <= now
        }) || null
      }

      const nxt = schedules.find(s => {
        if (s.status_code !== 'scheduled') return false
        if (cur && s.id === cur.id) return false
        const start = toDateTime(s, 'start_time')
        return start && start > now
      }) || null

      setCurrent(cur)
      setNext(nxt)
    } catch (err) {
      console.error('[useChannelPrograms] 조회 실패:', err)
      setError(err.message)
      setCurrent(null)
      setNext(null)
    } finally {
      setLoading(false)
    }
  }, [channelId])

  useEffect(() => {
    fetchPrograms()
  }, [fetchPrograms])

  return { current, next, loading, error, refresh: fetchPrograms }
}
