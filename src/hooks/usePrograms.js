import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchPrograms as apiFetchPrograms,
  createProgram as apiCreate,
  updateProgram as apiUpdate,
  deleteProgram as apiDelete,
} from '../services/adminApi'

export function usePrograms() {
  const { logout } = useAuth()
  const [programs, setPrograms] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleError = useCallback((err) => {
    if (err.message === 'UNAUTHORIZED') {
      logout()
      return
    }
    setError(err.message)
  }, [logout])

  const loadPrograms = useCallback(async (params = {}) => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchPrograms(params)
      setPrograms(data.programs || [])
      setTotal(data.total || 0)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const createProgram = useCallback(async (data) => {
    await apiCreate(data)
  }, [])

  const updateProgram = useCallback(async (id, data) => {
    await apiUpdate(id, data)
  }, [])

  const deleteProgram = useCallback(async (id) => {
    await apiDelete(id)
  }, [])

  return {
    programs, total, loading, error,
    loadPrograms,
    createProgram, updateProgram, deleteProgram,
  }
}
