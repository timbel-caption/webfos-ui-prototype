import { useCallback, useEffect, useState } from 'react'
import {
  getNotificationSettings,
  getNotificationAdminCandidates,
  putNotificationRecipients,
  putNotificationLevelChannels,
} from '../services/adminApi'
import { useAuth } from '../contexts/AuthContext'

export function useNotificationSettings() {
  const { logout } = useAuth()
  const [settings, setSettings] = useState({ recipients: [], level_channels: {}, levels: [] })
  const [candidates, setCandidates] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [s, c] = await Promise.all([
        getNotificationSettings(),
        getNotificationAdminCandidates(),
      ])
      setSettings(s)
      setCandidates(c)
    } catch (e) {
      if (e?.message === 'UNAUTHORIZED') { logout(); return }
      setError(e?.message || '로드 실패')
    } finally {
      setLoading(false)
    }
  }, [logout])

  useEffect(() => { reload() }, [reload])

  const saveRecipients = useCallback(async (userIds) => {
    setError(null)
    try {
      await putNotificationRecipients(userIds)
      await reload()
    } catch (e) {
      if (e?.message === 'UNAUTHORIZED') { logout(); return }
      setError(e?.message || '저장 실패')
      throw e
    }
  }, [logout, reload])

  const saveLevelChannels = useCallback(async (levelChannelsArr) => {
    setError(null)
    try {
      await putNotificationLevelChannels(levelChannelsArr)
      await reload()
    } catch (e) {
      if (e?.message === 'UNAUTHORIZED') { logout(); return }
      setError(e?.message || '저장 실패')
      throw e
    }
  }, [logout, reload])

  return { settings, candidates, loading, error, saveRecipients, saveLevelChannels, reload }
}
