import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchBulletins as apiFetchBulletins,
  createBulletin as apiCreateBulletin,
  updateBulletin as apiUpdateBulletin,
  deleteBulletin as apiDeleteBulletin,
} from '../services/adminApi'

export function useBulletins() {
  const { logout } = useAuth()
  const [bulletins, setBulletins] = useState([])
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

  const loadBulletins = useCallback(async (p = 1) => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchBulletins(p, pageSize)
      setBulletins(data.bulletins)
      setTotal(data.total)
      setPage(data.page)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const createBulletin = useCallback(async (data) => {
    await apiCreateBulletin(data)
    await loadBulletins(page)
  }, [loadBulletins, page])

  const updateBulletin = useCallback(async (id, data) => {
    await apiUpdateBulletin(id, data)
    await loadBulletins(page)
  }, [loadBulletins, page])

  const deleteBulletin = useCallback(async (id) => {
    await apiDeleteBulletin(id)
    await loadBulletins(page)
  }, [loadBulletins, page])

  return { bulletins, total, page, pageSize, loading, error, loadBulletins, createBulletin, updateBulletin, deleteBulletin }
}
