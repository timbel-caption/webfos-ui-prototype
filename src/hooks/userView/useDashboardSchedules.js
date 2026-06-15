import { useState, useEffect, useCallback, useMemo } from 'react'
import { listPublicSchedules, fetchMyScheduleSummary } from '../../api/scheduleApi'

const EMPTY_SUMMARY = { today: 0, this_week: 0, next_week: 0 }

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']

function fmt(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

function getMonday(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1))
  return d
}

function groupByDate(schedules) {
  const map = {}
  for (const s of schedules) {
    const key = s.broadcast_date || 'unknown'
    if (!map[key]) map[key] = []
    map[key].push(s)
  }
  // sort each group by start_time
  for (const key of Object.keys(map)) {
    map[key].sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''))
  }
  return map
}

export function useDashboardSchedules(userId) {
  const [allSchedules, setAllSchedules] = useState([])
  const [summary, setSummary] = useState(EMPTY_SUMMARY)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [weekOffset, setWeekOffset] = useState(0)

  const dateRange = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const monday = getMonday(today)
    // shift by weekOffset weeks, then -1 day for buffer
    const start = new Date(monday)
    start.setDate(start.getDate() + weekOffset * 7 - 1)
    const end = new Date(start)
    end.setDate(start.getDate() + 14)
    return { start, end, dateFrom: fmt(start), dateTo: fmt(end) }
  }, [weekOffset])

  const fetchSchedules = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listPublicSchedules({
        page: 1,
        pageSize: 200,
        dateFrom: dateRange.dateFrom,
        dateTo: dateRange.dateTo,
      })
      setAllSchedules(data.schedules || [])
    } catch (err) {
      console.error('대시보드 스케쥴 조회 실패:', err)
      setError(err.message)
      setAllSchedules([])
    } finally {
      setLoading(false)
    }
  }, [dateRange.dateFrom, dateRange.dateTo])

  useEffect(() => {
    fetchSchedules()
  }, [fetchSchedules])

  // stats 카드는 weekOffset 과 독립적인 별도 집계 API 사용
  const fetchSummary = useCallback(async () => {
    if (!userId) {
      setSummary(EMPTY_SUMMARY)
      return
    }
    try {
      const data = await fetchMyScheduleSummary()
      setSummary({
        today: data.today ?? 0,
        this_week: data.this_week ?? 0,
        next_week: data.next_week ?? 0,
      })
    } catch (err) {
      console.error('대시보드 stats 조회 실패:', err)
      setSummary(EMPTY_SUMMARY)
    }
  }, [userId])

  useEffect(() => {
    fetchSummary()
  }, [fetchSummary])

  const { mySchedules, otherSchedules } = useMemo(() => {
    if (!userId) return { mySchedules: [], otherSchedules: [] }
    const my = []
    const other = []
    for (const s of allSchedules) {
      const isAssigned = s.assigned_workers?.some(w => w.user_id === userId)
      if (isAssigned) my.push(s)
      else other.push(s)
    }
    return { mySchedules: my, otherSchedules: other }
  }, [allSchedules, userId])

  const myByDate = useMemo(() => groupByDate(mySchedules), [mySchedules])
  const otherByDate = useMemo(() => groupByDate(otherSchedules), [otherSchedules])

  const shiftWeek = useCallback((delta) => {
    setWeekOffset(prev => prev + delta)
  }, [])

  return { myByDate, otherByDate, mySchedules, otherSchedules, summary, loading, error, weekOffset, shiftWeek, refresh: fetchSchedules, refreshSummary: fetchSummary, dateRange }
}

export { DAY_LABELS, fmt }
