import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchCodeGroups as apiFetchGroups,
  fetchCodesByGroup as apiFetchCodes,
  createCode as apiCreateCode,
  updateCode as apiUpdateCode,
  deleteCode as apiDeleteCode,
} from '../services/adminApi'

export function useCodes() {
  const { logout } = useAuth()
  const [groups, setGroups] = useState([])
  const [codes, setCodes] = useState([])
  const [selectedGroup, setSelectedGroup] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleError = useCallback((err) => {
    if (err.message === 'UNAUTHORIZED') {
      logout()
      return
    }
    setError(err.message)
  }, [logout])

  const loadGroups = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchGroups()
      setGroups(data.groups)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const loadCodes = useCallback(async (group) => {
    setSelectedGroup(group)
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchCodes(group)
      setCodes(data.codes)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const createCode = useCallback(async (data) => {
    await apiCreateCode(data)
    await loadGroups()
    if (selectedGroup) {
      await loadCodes(data.code_group)
    }
  }, [loadGroups, loadCodes, selectedGroup])

  const updateCode = useCallback(async (id, data) => {
    await apiUpdateCode(id, data)
    if (selectedGroup) {
      await loadCodes(selectedGroup)
    }
  }, [loadCodes, selectedGroup])

  const deleteCode = useCallback(async (id) => {
    await apiDeleteCode(id)
    await loadGroups()
    if (selectedGroup) {
      await loadCodes(selectedGroup)
    }
  }, [loadGroups, loadCodes, selectedGroup])

  return { groups, codes, selectedGroup, loading, error, loadGroups, loadCodes, createCode, updateCode, deleteCode }
}
