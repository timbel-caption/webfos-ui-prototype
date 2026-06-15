import { useState, useEffect } from 'react'
import { io } from 'socket.io-client'
import { getAuthToken } from '../../services/adminApi'

/**
 * NestJS 백엔드 Socket.IO 연결 생존 여부를 boolean 으로 노출하는 경량 heartbeat 훅.
 * 어떤 room 에도 join 하지 않음.
 */
export function useApiSocket() {
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    const token = getAuthToken()
    if (!token) {
      setConnected(false)
      return
    }

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })

    socket.on('connect', () => {
      setConnected(true)
    })

    socket.on('disconnect', () => {
      setConnected(false)
    })

    socket.on('connect_error', () => {
      setConnected(false)
    })

    return () => {
      socket.disconnect()
    }
  }, [])

  return { connected }
}
