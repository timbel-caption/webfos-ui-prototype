import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchNotices as apiFetchNotices,
  createNotice as apiCreateNotice,
  updateNotice as apiUpdateNotice,
  deleteNotice as apiDeleteNotice,
} from '../services/adminApi'

export function useNotices() {
  const { logout } = useAuth()
  const [notices, setNotices] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const pageSize = 20

  const handleError = useCallback((err) => {
    if (err.message === 'UNAUTHORIZED') {
      logout()
      return
    }
    setError(err.message)
  }, [logout])

  const loadNotices = useCallback(async (p = 1) => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchNotices(p, pageSize)
      setNotices(data.notices)
      setTotal(data.total)
      setPage(data.page)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const createNotice = useCallback(async (data) => {
    await apiCreateNotice(data)
    await loadNotices(page)
  }, [loadNotices, page])

  const updateNotice = useCallback(async (id, data) => {
    await apiUpdateNotice(id, data)
    await loadNotices(page)
  }, [loadNotices, page])

  const deleteNotice = useCallback(async (id) => {
    await apiDeleteNotice(id)
    await loadNotices(page)
  }, [loadNotices, page])

  return { notices, total, page, pageSize, loading, error, loadNotices, createNotice, updateNotice, deleteNotice }
}
