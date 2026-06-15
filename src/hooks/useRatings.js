import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchRatingsTree as apiFetchTree,
  fetchRootRatings as apiFetchRoots,
  fetchSubRatings as apiFetchSubs,
  createRating as apiCreate,
  updateRating as apiUpdate,
  deleteRating as apiDelete,
} from '../services/adminApi'

export function useRatings() {
  const { logout } = useAuth()
  const [ratingsTree, setRatingsTree] = useState([])
  const [rootRatings, setRootRatings] = useState([])
  const [subRatings, setSubRatings] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleError = useCallback((err) => {
    if (err.message === 'UNAUTHORIZED') {
      logout()
      return
    }
    setError(err.message)
  }, [logout])

  const loadRatingsTree = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchTree()
      setRatingsTree(data.ratings || [])
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const loadRootRatings = useCallback(async () => {
    setError(null)
    try {
      const data = await apiFetchRoots()
      setRootRatings(data)
    } catch (err) {
      handleError(err)
    }
  }, [handleError])

  const loadSubRatings = useCallback(async (parentId) => {
    setError(null)
    try {
      const data = await apiFetchSubs(parentId)
      setSubRatings(data)
      return data
    } catch (err) {
      handleError(err)
      return []
    }
  }, [handleError])

  const createRating = useCallback(async (data) => {
    await apiCreate(data)
    await loadRatingsTree()
  }, [loadRatingsTree])

  const updateRating = useCallback(async (id, data) => {
    await apiUpdate(id, data)
    await loadRatingsTree()
  }, [loadRatingsTree])

  const deleteRating = useCallback(async (id) => {
    await apiDelete(id)
    await loadRatingsTree()
  }, [loadRatingsTree])

  return {
    ratingsTree, rootRatings, subRatings, loading, error,
    loadRatingsTree, loadRootRatings, loadSubRatings,
    createRating, updateRating, deleteRating,
  }
}
