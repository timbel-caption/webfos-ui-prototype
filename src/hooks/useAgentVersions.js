import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchAgentVersions,
  uploadAgentVersionZip,
  releaseAgentVersion,
  unreleaseAgentVersion,
  deleteAgentVersion,
} from '../services/adminApi'

export function useAgentVersions() {
  const { logout } = useAuth()
  const [agentVersions, setAgentVersions] = useState([])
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

  const loadAgentVersions = useCallback(async (p = 1) => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchAgentVersions(p, pageSize)
      setAgentVersions(data.agent_versions)
      setTotal(data.total)
      setPage(data.page)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const uploadAgentVersion = useCallback(async (payload) => {
    await uploadAgentVersionZip(payload)
    await loadAgentVersions(page)
  }, [loadAgentVersions, page])

  const releaseVersion = useCallback(async (id) => {
    await releaseAgentVersion(id)
    await loadAgentVersions(page)
  }, [loadAgentVersions, page])

  const unreleaseVersion = useCallback(async (id) => {
    await unreleaseAgentVersion(id)
    await loadAgentVersions(page)
  }, [loadAgentVersions, page])

  const removeVersion = useCallback(async (id) => {
    await deleteAgentVersion(id)
    await loadAgentVersions(page)
  }, [loadAgentVersions, page])

  return {
    agentVersions, total, page, pageSize, loading, error,
    loadAgentVersions, uploadAgentVersion, releaseVersion, unreleaseVersion, removeVersion,
  }
}
