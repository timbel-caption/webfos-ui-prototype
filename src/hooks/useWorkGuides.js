import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchWorkGuides as apiFetchWorkGuides,
  createWorkGuide as apiCreateWorkGuide,
  updateWorkGuide as apiUpdateWorkGuide,
  deleteWorkGuide as apiDeleteWorkGuide,
} from '../services/adminApi'

export function useWorkGuides() {
  const { logout } = useAuth()
  const [guides, setGuides] = useState([])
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

  const loadGuides = useCallback(async (p = 1) => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchWorkGuides(p, pageSize)
      setGuides(data.guides)
      setTotal(data.total)
      setPage(data.page)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const createGuide = useCallback(async (data) => {
    await apiCreateWorkGuide(data)
    await loadGuides(page)
  }, [loadGuides, page])

  const updateGuide = useCallback(async (id, data) => {
    await apiUpdateWorkGuide(id, data)
    await loadGuides(page)
  }, [loadGuides, page])

  const deleteGuide = useCallback(async (id) => {
    await apiDeleteWorkGuide(id)
    await loadGuides(page)
  }, [loadGuides, page])

  return { guides, total, page, pageSize, loading, error, loadGuides, createGuide, updateGuide, deleteGuide }
}
