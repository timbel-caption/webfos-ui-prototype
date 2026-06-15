import { useState, useCallback, useEffect, useRef } from 'react'
import { listPublicSchedules } from '../../api/scheduleApi'

const PAGE_SIZE = 20
const BURST_LIMIT = 3
const COOLDOWN_MS = 5000

export function useSchedules() {
  const [schedules, setSchedules] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [cooldownRemaining, setCooldownRemaining] = useState(0)
  const [filters, setFilters] = useState({
    channelId: null,
    dateFrom: null,
    dateTo: null,
    programName: null,
  })
  const filtersRef = useRef(filters)
  filtersRef.current = filters
  const loadingRef = useRef(false)
  const refreshCountRef = useRef(0)
  const cooldownIntervalRef = useRef(null)
  const cooldownEndRef = useRef(0)

  const fetchPage = useCallback(async (pageNum) => {
    if (loadingRef.current) return
    loadingRef.current = true
    setLoading(true)
    setError(null)
    try {
      const f = filtersRef.current
      const data = await listPublicSchedules({
        page: pageNum,
        pageSize: PAGE_SIZE,
        channelId: f.channelId,
        dateFrom: f.dateFrom,
        dateTo: f.dateTo,
        programName: f.programName,
      })
      const items = data.schedules || []
      setSchedules(items)
      setTotal(data.total || 0)
    } catch (err) {
      if (err.status === 429) {
        setError('요청이 너무 많습니다. 잠시 후 다시 시도해주세요.')
      } else {
        console.error('스케쥴 조회 실패:', err)
        setSchedules([])
        setTotal(0)
      }
    } finally {
      loadingRef.current = false
      setLoading(false)
    }
  }, [])

  // 필터 변경 시 1페이지로 리셋
  useEffect(() => {
    setPage(1)
    fetchPage(1)
  }, [filters, fetchPage])

  const goToPage = useCallback((p) => {
    setPage(p)
    fetchPage(p)
  }, [fetchPage])

  const startCooldown = useCallback(() => {
    // 이미 쿨다운 중이면 무시 (병렬 fetch 중복 호출 방지)
    if (cooldownIntervalRef.current) return
    cooldownEndRef.current = Date.now() + COOLDOWN_MS
    setCooldownRemaining(Math.ceil(COOLDOWN_MS / 1000))
    cooldownIntervalRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((cooldownEndRef.current - Date.now()) / 1000))
      setCooldownRemaining(remaining)
      if (remaining <= 0) {
        clearInterval(cooldownIntervalRef.current)
        cooldownIntervalRef.current = null
        refreshCountRef.current = 0
      }
    }, 1000)
  }, [])

  const refresh = useCallback(async () => {
    if (cooldownEndRef.current > Date.now()) return
    refreshCountRef.current += 1
    loadingRef.current = false // 가드 우회
    await fetchPage(page)
    if (refreshCountRef.current >= BURST_LIMIT) {
      startCooldown()
    }
  }, [fetchPage, page, startCooldown])

  // cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (cooldownIntervalRef.current) clearInterval(cooldownIntervalRef.current)
    }
  }, [])

  const updateFilters = useCallback((partial) => {
    setFilters(prev => ({ ...prev, ...partial }))
  }, [])

  return { schedules, loading, page, total, pageSize: PAGE_SIZE, goToPage, filters, updateFilters, refresh, cooldownRemaining, error }
}
