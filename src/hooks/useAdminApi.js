import { useState, useCallback } from 'react'
import * as adminApi from '../services/adminApi'

export function useAdminApi() {
  const [channels, setChannels] = useState([])
  const [rooms, setRooms] = useState([])
  const [roomDetail, setRoomDetail] = useState(null)
  const [waitingRoomStatuses, setWaitingRoomStatuses] = useState([])
  const [waitingRoomDetail, setWaitingRoomDetail] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchChannels = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const data = await adminApi.fetchDashboardChannels()
      setChannels(data.channels || [])
    } catch (err) {
      console.error('[useAdminApi] fetchDashboardChannels 오류:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchRooms = useCallback(async () => {
    try {
      const data = await adminApi.fetchRooms()
      setRooms(data.rooms || data || [])
    } catch (err) {
      console.error('[useAdminApi] fetchRooms 오류:', err)
    }
  }, [])

  const fetchRoomDetail = useCallback(async (roomName) => {
    try {
      const data = await adminApi.fetchRoomDetail(roomName)
      setRoomDetail(data)
    } catch (err) {
      console.error('[useAdminApi] fetchRoomDetail 오류:', err)
      setRoomDetail(null)
    }
  }, [])

  const fetchWaitingRoomData = useCallback(async () => {
    try {
      const data = await adminApi.fetchWaitingRoomStatuses()
      setWaitingRoomStatuses(Array.isArray(data) ? data : [])
    } catch (err) {
      console.error('[useAdminApi] fetchWaitingRoomStatuses 오류:', err)
    }
  }, [])

  const fetchWaitingRoomDetailById = useCallback(async (channelId) => {
    try {
      const data = await adminApi.fetchWaitingRoomState(channelId)
      setWaitingRoomDetail(data)
    } catch (err) {
      console.error('[useAdminApi] fetchWaitingRoomState 오류:', err)
      setWaitingRoomDetail(null)
    }
  }, [])

  return {
    channels,
    rooms,
    roomDetail,
    waitingRoomStatuses,
    waitingRoomDetail,
    loading,
    error,
    fetchChannels,
    fetchRooms,
    fetchRoomDetail,
    fetchWaitingRoomData,
    fetchWaitingRoomDetailById,
  }
}
