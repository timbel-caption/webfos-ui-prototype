import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchTimeSurcharges as apiFetchSurcharges,
  createTimeSurcharge as apiCreateSurcharge,
  updateTimeSurcharge as apiUpdateSurcharge,
  deleteTimeSurcharge as apiDeleteSurcharge,
} from '../services/adminApi'

export function usePricing() {
  const { logout } = useAuth()
  const [surcharges, setSurcharges] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleError = useCallback((err) => {
    if (err.message === 'UNAUTHORIZED') {
      logout()
      return
    }
    setError(err.message)
  }, [logout])

  const loadSurcharges = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchSurcharges()
      setSurcharges(data.surcharges)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const createSurcharge = useCallback(async (data) => {
    await apiCreateSurcharge(data)
    await loadSurcharges()
  }, [loadSurcharges])

  const updateSurcharge = useCallback(async (id, data) => {
    await apiUpdateSurcharge(id, data)
    await loadSurcharges()
  }, [loadSurcharges])

  const deleteSurcharge = useCallback(async (id) => {
    await apiDeleteSurcharge(id)
    await loadSurcharges()
  }, [loadSurcharges])

  return {
    surcharges, loading, error,
    loadSurcharges, createSurcharge, updateSurcharge, deleteSurcharge,
  }
}
