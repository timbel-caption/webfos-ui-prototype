import { useState, useCallback, useRef, useMemo } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchSchedules as apiFetchSchedules,
  createSchedule as apiCreateSchedule,
  updateSchedule as apiUpdateSchedule,
  deleteSchedule as apiDeleteSchedule,
  fetchGroupChildren as apiFetchGroupChildren,
  ungroupSchedule as apiUngroupSchedule,
  batchPublishSchedules as apiBatchPublish,
} from '../services/adminApi'

export function useSchedules() {
  const { logout } = useAuth()
  const [schedules, setSchedules] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [hasMore, setHasMore] = useState(true)
  const loadingRef = useRef(false)

  // 그룹 펼침/접힘 상태: Map<groupId, children[]>
  const [expandedGroups, setExpandedGroups] = useState(new Map())

  const pageSize = 20

  const handleError = useCallback((err) => {
    if (err.message === 'UNAUTHORIZED') {
      logout()
      return
    }
    setError(err.message)
  }, [logout])

  const loadSchedules = useCallback(async (params = {}, append = false) => {
    if (append && loadingRef.current) return
    loadingRef.current = true
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchSchedules(params)
      if (append) {
        setSchedules(prev => {
          const updated = [...prev, ...data.schedules]
          setHasMore(updated.length < data.total)
          return updated
        })
      } else {
        setSchedules(data.schedules)
        setHasMore(data.schedules.length < data.total)
        // 리로드 시 펼침 상태 초기화
        setExpandedGroups(new Map())
      }
      setTotal(data.total)
      setPage(data.page)
    } catch (err) {
      handleError(err)
      setHasMore(false)  // 에러 발생 시 무한스크롤 재시도 방지
    } finally {
      setLoading(false)
      loadingRef.current = false
    }
  }, [handleError])

  const createSchedule = useCallback(async (data) => {
    await apiCreateSchedule(data)
  }, [])

  const updateSchedule = useCallback(async (id, data) => {
    await apiUpdateSchedule(id, data)
  }, [])

  const deleteSchedule = useCallback(async (id) => {
    await apiDeleteSchedule(id)
  }, [])

  const ungroupSchedule = useCallback(async (groupId) => {
    await apiUngroupSchedule(groupId)
    setExpandedGroups(prev => {
      const next = new Map(prev)
      next.delete(groupId)
      return next
    })
  }, [])

  const batchPublish = useCallback(async (ids, isPublished) => {
    await apiBatchPublish(ids, isPublished)
  }, [])

  const toggleGroup = useCallback(async (groupId) => {
    if (expandedGroups.has(groupId)) {
      setExpandedGroups(prev => {
        const next = new Map(prev)
        next.delete(groupId)
        return next
      })
    } else {
      try {
        const children = await apiFetchGroupChildren(groupId)
        setExpandedGroups(prev => {
          const next = new Map(prev)
          next.set(groupId, children)
          return next
        })
      } catch (err) {
        handleError(err)
      }
    }
  }, [expandedGroups, handleError])

  // schedules 배열을 순회하며 펼쳐진 그룹 뒤에 자식 삽입
  const displaySchedules = useMemo(() => {
    const result = []
    for (const s of schedules) {
      result.push(s)
      if (s.is_group && expandedGroups.has(s.id)) {
        const children = expandedGroups.get(s.id) || []
        for (const child of children) {
          result.push({ ...child, _isChild: true })
        }
      }
    }
    return result
  }, [schedules, expandedGroups])

  return {
    schedules, displaySchedules, total, page, pageSize, loading, error, hasMore,
    expandedGroups,
    loadSchedules, createSchedule, updateSchedule, deleteSchedule,
    ungroupSchedule, toggleGroup, batchPublish,
  }
}
