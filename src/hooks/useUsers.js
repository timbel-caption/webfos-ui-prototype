import { useState, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchUsers as apiFetchUsers,
  createUser as apiCreateUser,
  updateUser as apiUpdateUser,
  deleteUser as apiDeleteUser,
} from '../services/adminApi'

export function useUsers() {
  const { logout } = useAuth()
  const [users, setUsers] = useState([])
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

  const loadUsers = useCallback(async (p = 1) => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetchUsers(p, pageSize)
      setUsers(data.users)
      setTotal(data.total)
      setPage(data.page)
    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }, [handleError])

  const createUser = useCallback(async (data) => {
    await apiCreateUser(data)
    await loadUsers(page)
  }, [loadUsers, page])

  const updateUser = useCallback(async (id, data) => {
    await apiUpdateUser(id, data)
    await loadUsers(page)
  }, [loadUsers, page])

  const deleteUser = useCallback(async (id) => {
    await apiDeleteUser(id)
    await loadUsers(page)
  }, [loadUsers, page])

  return { users, total, page, pageSize, loading, error, loadUsers, createUser, updateUser, deleteUser }
}
