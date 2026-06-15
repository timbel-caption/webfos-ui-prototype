import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchChannels as apiFetchChannels,
  createChannel as apiCreateChannel,
  updateChannel as apiUpdateChannel,
  deleteChannel as apiDeleteChannel,
} from '../services/adminApi'

export function useChannels() {
  const { logout } = useAuth()
  const [channels, setChannels] = useState([])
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

  const loadChannels = useCallback(async (p = 1) => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchChannels(p, pageSize)
      setChannels(data.channels)
      setTotal(data.total)
      setPage(data.page)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const createChannel = useCallback(async (data) => {
    await apiCreateChannel(data)
    await loadChannels(page)
  }, [loadChannels, page])

  const updateChannel = useCallback(async (id, data) => {
    await apiUpdateChannel(id, data)
    await loadChannels(page)
  }, [loadChannels, page])

  const deleteChannel = useCallback(async (id) => {
    await apiDeleteChannel(id)
    await loadChannels(page)
  }, [loadChannels, page])

  return { channels, total, page, pageSize, loading, error, loadChannels, createChannel, updateChannel, deleteChannel }
}
