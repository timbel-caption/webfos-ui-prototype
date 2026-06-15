import { useState, useEffect, useCallback, useRef } from 'react'
import { io } from 'socket.io-client'
import { getAuthToken } from '../../services/adminApi'

export function useWaitingRoom(channelId) {
  const [participants, setParticipants] = useState([])
  const [chatMessages, setChatMessages] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState(null)
  const socketRef = useRef(null)

  useEffect(() => {
    if (!channelId) return

    const token = getAuthToken()
    if (!token) {
      setError('인증 토큰이 없습니다')
      return
    }

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })
    socketRef.current = socket

    socket.on('connect', () => {
      setConnected(true)
      setError(null)
      socket.emit('room:join', { channelId })
    })

    socket.on('disconnect', () => {
      setConnected(false)
    })

    socket.on('connect_error', (err) => {
      setError('소켓 연결 실패: ' + err.message)
      setConnected(false)
    })

    socket.on('room:state', (data) => {
      setParticipants(data.participants || [])
    })

    socket.on('room:chat_history', (data) => {
      setChatMessages(data.messages || [])
    })

    socket.on('room:user_joined', (user) => {
      setParticipants(prev => {
        if (prev.some(p => p.userId === user.userId)) return prev
        return [...prev, user]
      })
    })

    socket.on('room:user_left', (data) => {
      setParticipants(prev => prev.filter(p => p.userId !== data.userId))
    })

    socket.on('room:status_changed', (data) => {
      setParticipants(prev =>
        prev.map(p =>
          p.userId === data.userId ? { ...p, status: data.status } : p,
        ),
      )
    })

    socket.on('room:chat_message', (msg) => {
      setChatMessages(prev => [...prev, msg])
      setUnreadCount(prev => prev + 1)
    })

    socket.on('room:error', (data) => {
      setError(data.message)
    })

    return () => {
      socket.emit('room:leave', { channelId })
      socket.disconnect()
      socketRef.current = null
    }
  }, [channelId])

  const changeStatus = useCallback(
    (status) => {
      socketRef.current?.emit('room:status', { channelId, status })
    },
    [channelId],
  )

  const sendChat = useCallback(
    (message) => {
      if (!message?.trim()) return
      socketRef.current?.emit('room:chat', { channelId, message: message.trim() })
    },
    [channelId],
  )

  const markAsRead = useCallback(() => {
    setUnreadCount(0)
  }, [])

  const reportNetwork = useCallback(
    (payload) => {
      const sock = socketRef.current
      if (!sock || !sock.connected || !channelId) return
      sock.emit('room:network_report', { channelId, ...payload })
    },
    [channelId],
  )

  const requestRoomState = useCallback(() => {
    const sock = socketRef.current
    if (!sock || !sock.connected || !channelId) return
    sock.emit('room:join', { channelId })
  }, [channelId])

  return { participants, chatMessages, unreadCount, connected, error, changeStatus, sendChat, markAsRead, reportNetwork, requestRoomState }
}
