import { useState, useEffect, useCallback, useRef } from 'react'
import { io } from 'socket.io-client'
import { getAuthToken } from '../services/adminApi'

export function useWaitingRoomMonitor() {
  const [participants, setParticipants] = useState([])
  const [chatMessages, setChatMessages] = useState([])
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState(null)
  const [currentChannelId, setCurrentChannelId] = useState(null)

  const socketRef = useRef(null)
  const currentChannelRef = useRef(null)
  const newMessageListenersRef = useRef(new Set())

  // Create socket on mount
  useEffect(() => {
    const token = getAuthToken()
    if (!token) return

    console.log('[WRM] 소켓 초기화')
    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })
    socketRef.current = socket

    socket.on('connect', () => {
      console.log(`[WRM] 소켓 연결됨 (id: ${socket.id})`)
      setConnected(true)
      setError(null)
      // Rejoin current room on reconnect
      if (currentChannelRef.current) {
        console.log(`[WRM] ▶ room:join (channelId: ${currentChannelRef.current}) [재연결]`)
        socket.emit('room:join', { channelId: currentChannelRef.current })
      }
    })

    socket.on('disconnect', (reason) => {
      console.log(`[WRM] 소켓 연결 해제 (reason: ${reason})`)
      setConnected(false)
    })

    socket.on('connect_error', (err) => {
      console.error(`[WRM] 연결 오류:`, err.message)
      setError('소켓 연결 실패: ' + err.message)
      setConnected(false)
    })

    socket.on('room:state', (data) => {
      console.log(`[WRM] ◀ room:state (참가자 ${data.participants?.length ?? 0}명)`)
      setParticipants(data.participants || [])
    })

    socket.on('room:chat_history', (data) => {
      console.log(`[WRM] ◀ room:chat_history (${data.messages?.length ?? 0}건)`)
      setChatMessages(data.messages || [])
    })

    socket.on('room:user_joined', (user) => {
      console.log(`[WRM] ◀ room:user_joined: ${user.name} (${user.userId})`)
      setParticipants(prev => {
        if (prev.some(p => p.userId === user.userId)) return prev
        return [...prev, user]
      })
    })

    socket.on('room:user_left', (data) => {
      console.log(`[WRM] ◀ room:user_left: ${data.userId}`)
      setParticipants(prev => prev.filter(p => p.userId !== data.userId))
    })

    socket.on('room:status_changed', (data) => {
      console.log(`[WRM] ◀ room:status_changed: ${data.userId} → ${data.status}`)
      setParticipants(prev =>
        prev.map(p =>
          p.userId === data.userId ? { ...p, status: data.status } : p,
        ),
      )
    })

    socket.on('room:chat_message', (msg) => {
      console.log(`[WRM] ◀ room:chat_message: ${msg.userName}`)
      setChatMessages(prev => [...prev, msg])
      newMessageListenersRef.current.forEach(fn => {
        try { fn(msg) } catch { /* noop */ }
      })
    })

    socket.on('room:network_changed', ({ userId, network }) => {
      setParticipants(prev => prev.map(p =>
        p.userId === userId ? { ...p, network } : p,
      ))
    })

    socket.on('room:error', (data) => {
      console.warn(`[WRM] ◀ room:error: ${data.message}`)
      setError(data.message)
    })

    return () => {
      console.log('[WRM] 소켓 정리')
      if (currentChannelRef.current) {
        console.log(`[WRM] ▶ room:leave (channelId: ${currentChannelRef.current})`)
        socket.emit('room:leave', { channelId: currentChannelRef.current })
      }
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  const joinRoom = useCallback((channelId) => {
    const socket = socketRef.current
    if (!socket) return

    // Leave previous room
    if (currentChannelRef.current) {
      console.log(`[WRM] ▶ room:leave (channelId: ${currentChannelRef.current})`)
      socket.emit('room:leave', { channelId: currentChannelRef.current })
    }

    // Reset state
    setParticipants([])
    setChatMessages([])
    setError(null)

    // Join new room
    currentChannelRef.current = channelId
    setCurrentChannelId(channelId)
    console.log(`[WRM] ▶ room:join (channelId: ${channelId})`)
    socket.emit('room:join', { channelId })
  }, [])

  const leaveRoom = useCallback(() => {
    const socket = socketRef.current
    if (!socket || !currentChannelRef.current) return

    console.log(`[WRM] ▶ room:leave (channelId: ${currentChannelRef.current})`)
    socket.emit('room:leave', { channelId: currentChannelRef.current })
    currentChannelRef.current = null
    setCurrentChannelId(null)
    setParticipants([])
    setChatMessages([])
    setError(null)
  }, [])

  const sendChat = useCallback((message) => {
    if (!message?.trim() || !currentChannelRef.current) return
    console.log(`[WRM] ▶ room:chat (channelId: ${currentChannelRef.current})`)
    socketRef.current?.emit('room:chat', {
      channelId: currentChannelRef.current,
      message: message.trim(),
    })
  }, [])

  const onNewMessage = useCallback((fn) => {
    newMessageListenersRef.current.add(fn)
    return () => { newMessageListenersRef.current.delete(fn) }
  }, [])

  return {
    participants,
    chatMessages,
    connected,
    error,
    currentChannelId,
    joinRoom,
    leaveRoom,
    sendChat,
    onNewMessage,
  }
}
