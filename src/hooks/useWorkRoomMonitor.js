import { useState, useEffect, useCallback, useRef } from 'react'
import { io } from 'socket.io-client'
import { getAuthToken } from '../services/adminApi'

/**
 * Admin 읽기 전용 Work Room 모니터.
 * scheduleId 단위로 join/leave. turn_assign/caption_draft 송신은 클라이언트에서도 하지 않으며,
 * 서버는 active worker 슬롯에 들어있지 않은 사용자의 mutating 이벤트를 거부한다.
 * 모니터링 진입은 active 슬롯에 영향을 주지 않는다(서버 측에서 worker만 자동 슬롯 진입).
 */
export function useWorkRoomMonitor() {
  const [participants, setParticipants] = useState([])
  const [turnHolderUserId, setTurnHolderUserId] = useState(null)
  const [activeWorkerUserIds, setActiveWorkerUserIds] = useState([])
  const [drafts, setDrafts] = useState({})
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState(null)
  const [currentScheduleId, setCurrentScheduleId] = useState(null)

  const socketRef = useRef(null)
  const currentRef = useRef(null)

  useEffect(() => {
    const token = getAuthToken()
    if (!token) return

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })
    socketRef.current = socket

    socket.on('connect', () => {
      setConnected(true)
      setError(null)
      if (currentRef.current) {
        socket.emit('work:join', { scheduleId: currentRef.current })
      }
    })
    socket.on('disconnect', () => setConnected(false))
    socket.on('connect_error', (err) => {
      setError('소켓 연결 실패: ' + err.message)
      setConnected(false)
    })

    socket.on('work:state', (data) => {
      setParticipants(data.participants || [])
      setTurnHolderUserId(data.turnHolderUserId || null)
      setActiveWorkerUserIds(data.activeWorkerUserIds || [])
      if (data.draft) {
        setDrafts({ [data.draft.userId]: data.draft.text })
      } else {
        setDrafts({})
      }
    })
    socket.on('work:slots_changed', (data) => {
      setActiveWorkerUserIds(data.activeWorkerUserIds || [])
    })
    socket.on('work:user_joined', (u) => {
      setParticipants(prev => {
        if (prev.some(p => p.userId === u.userId)) return prev
        return [...prev, { userId: u.userId, name: u.name, roleCode: u.roleCode }]
      })
    })
    socket.on('work:user_left', (data) => {
      setParticipants(prev => prev.filter(p => p.userId !== data.userId))
      setDrafts(prev => {
        if (!(data.userId in prev)) return prev
        const next = { ...prev }
        delete next[data.userId]
        return next
      })
    })
    socket.on('work:turn_changed', (data) => {
      setTurnHolderUserId(data.turnHolderUserId || null)
    })
    socket.on('caption:draft', (data) => {
      setDrafts(prev => ({ ...prev, [data.userId]: data.text }))
    })
    socket.on('work:error', (data) => {
      console.warn('[WRM-Work] work:error:', data.message)
      setError(data.message)
    })

    return () => {
      if (currentRef.current) {
        socket.emit('work:leave', { scheduleId: currentRef.current })
      }
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  const joinWorkRoom = useCallback((scheduleId) => {
    const socket = socketRef.current
    if (!socket || !scheduleId) return
    if (currentRef.current === scheduleId) return

    if (currentRef.current) {
      socket.emit('work:leave', { scheduleId: currentRef.current })
    }
    setParticipants([])
    setTurnHolderUserId(null)
    setActiveWorkerUserIds([])
    setDrafts({})
    setError(null)
    currentRef.current = scheduleId
    setCurrentScheduleId(scheduleId)
    socket.emit('work:join', { scheduleId })
  }, [])

  const leaveWorkRoom = useCallback(() => {
    const socket = socketRef.current
    if (!socket || !currentRef.current) return
    socket.emit('work:leave', { scheduleId: currentRef.current })
    currentRef.current = null
    setCurrentScheduleId(null)
    setParticipants([])
    setTurnHolderUserId(null)
    setActiveWorkerUserIds([])
    setDrafts({})
  }, [])

  return {
    participants,
    turnHolderUserId,
    activeWorkerUserIds,
    drafts,
    connected,
    error,
    currentScheduleId,
    joinWorkRoom,
    leaveWorkRoom,
  }
}
