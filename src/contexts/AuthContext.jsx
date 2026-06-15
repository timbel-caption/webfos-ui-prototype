import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import {
  login as apiLogin,
  fetchMe,
  fetchMeWithToken,
  getAuthToken,
  getAccounts,
  addAccount,
  removeAccountFromStorage,
  setActiveUserId,
  getActiveUserId,
  clearActiveUser,
  saveAccounts,
} from '../services/adminApi'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getAuthToken())
  const [user, setUser] = useState(null)
  const [accounts, setAccountsState] = useState(() => getAccounts())
  const [loading, setLoading] = useState(true)

  const isAuthenticated = !!token && !!user

  const refreshAccounts = useCallback(() => {
    setAccountsState(getAccounts())
  }, [])

  const logout = useCallback(() => {
    const activeUserId = getActiveUserId()
    if (activeUserId && activeUserId !== '__migrating__') {
      removeAccountFromStorage(activeUserId)
    }
    clearActiveUser()
    setToken(null)
    setUser(null)
    refreshAccounts()
  }, [refreshAccounts])

  const logoutAll = useCallback(() => {
    saveAccounts([])
    clearActiveUser()
    setToken(null)
    setUser(null)
    refreshAccounts()
  }, [refreshAccounts])

  const removeAccount = useCallback((userId) => {
    removeAccountFromStorage(userId)
    const activeUserId = getActiveUserId()
    if (activeUserId === userId) {
      clearActiveUser()
      setToken(null)
      setUser(null)
    }
    refreshAccounts()
  }, [refreshAccounts])

  const switchAccount = useCallback(async (userId) => {
    const accts = getAccounts()
    const target = accts.find(a => a.userId === userId)
    if (!target) return
    setActiveUserId(userId)
    try {
      const me = await fetchMe()
      setToken(target.token)
      setUser(me)
    } catch {
      removeAccountFromStorage(userId)
      clearActiveUser()
      refreshAccounts()
      setToken(null)
      setUser(null)
    }
  }, [refreshAccounts])

  const login = useCallback(async (login_id, password) => {
    const data = await apiLogin(login_id, password)
    const me = await fetchMeWithToken(data.access_token)
    const account = { userId: me.id, name: me.name, loginId: login_id, token: data.access_token }
    addAccount(account)
    setActiveUserId(me.id)
    refreshAccounts()
    setToken(data.access_token)
    setUser(me)
  }, [refreshAccounts])

  useEffect(() => {
    const activeUserId = getActiveUserId()

    if (activeUserId && activeUserId !== '__migrating__') {
      fetchMe()
        .then(me => {
          setToken(getAuthToken())
          setUser(me)
        })
        .catch(() => {
          removeAccountFromStorage(activeUserId)
          clearActiveUser()
          refreshAccounts()
          setToken(null)
          setUser(null)
        })
        .finally(() => setLoading(false))
    } else if (activeUserId === '__migrating__') {
      fetchMe()
        .then(me => {
          const accts = getAccounts()
          if (accts.length > 0) {
            accts[0] = { ...accts[0], userId: me.id, name: me.name }
            saveAccounts(accts)
          }
          setActiveUserId(me.id)
          refreshAccounts()
          setToken(getAuthToken())
          setUser(me)
        })
        .catch(() => {
          saveAccounts([])
          clearActiveUser()
          refreshAccounts()
        })
        .finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [refreshAccounts])

  if (loading) return null

  return (
    <AuthContext.Provider value={{
      token, user, accounts, isAuthenticated,
      login, logout, logoutAll, switchAccount, removeAccount,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
