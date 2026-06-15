import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { getAuthToken } from '../services/adminApi'

// 서버 시스템 메트릭 실시간 구독.
// /monitoring socket.io namespace 에서 system:snapshot(초기) + system:metrics(5초마다)를 받음.
// 반환: { current, history(60샘플), connected, error }
export function useServerMetrics() {
  // token 부재 시 'login' 으로 초기화 — effect 내부에서 추가 setState 하지 않도록.
  const initialError = typeof window !== 'undefined' && !getAuthToken() ? '로그인이 필요합니다' : null
  const [current, setCurrent] = useState(null)
  const [history, setHistory] = useState([])
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState(initialError)
  const socketRef = useRef(null)

  useEffect(() => {
    const token = getAuthToken()
    if (!token) return  // 초기 error 가 이미 설정됨

    const socket = io('/monitoring', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })
    socketRef.current = socket

    socket.on('connect', () => {
      setConnected(true)
      setError(null)
      socket.emit('system:subscribe')
    })

    socket.on('disconnect', () => {
      setConnected(false)
    })

    socket.on('connect_error', (err) => {
      setConnected(false)
      setError(err?.message || '연결 실패')
    })

    socket.on('system:snapshot', (snap) => {
      setCurrent(snap?.current || null)
      setHistory(Array.isArray(snap?.history) ? snap.history : [])
    })

    socket.on('system:metrics', (sample) => {
      if (!sample) return
      setCurrent(sample)
      setHistory(prev => {
        const next = [...prev, sample]
        if (next.length > 60) next.shift()
        return next
      })
    })

    return () => {
      try { socket.emit('system:unsubscribe') } catch { /* noop */ }
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  return { current, history, connected, error }
}
