import { useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'

// admin 전용. App 최상단에서 1회만 마운트.
// notification:web event 를 수신해 toast 표시.
export default function useNotificationStream() {
  const { user, token } = useAuth()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const socketRef = useRef(null)
  const seenIdsRef = useRef(new Map())

  useEffect(() => {
    if (!user || user.role_code !== 'admin' || !token) return

    const socket = io('/', {
      auth: { token, clientType: 'admin_web' },
      transports: ['websocket', 'polling'],
    })
    socketRef.current = socket

    const onNotification = (payload) => {
      // dedup 30초 윈도우
      const now = Date.now()
      for (const [id, expire] of seenIdsRef.current) {
        if (expire < now) seenIdsRef.current.delete(id)
      }
      if (seenIdsRef.current.has(payload.id)) return
      seenIdsRef.current.set(payload.id, now + 30000)

      const channelTxt = payload.channel_code ? `(${payload.channel_code}) ` : ''
      const message = `[${payload.level}] ${payload.type} ${channelTxt}${payload.note ?? ''}`
      const variant =
        payload.level === 'CRITICAL' || payload.level === 'ERROR' ? 'error' : 'warning'
      showToast(message, variant)

      // FaultsPanel 등 다른 컴포넌트가 즉시 갱신 trigger 로 사용.
      // socket 을 중복 연결 안 하기 위해 window CustomEvent 로 fanout.
      window.dispatchEvent(new CustomEvent('webfos:notification', { detail: payload }))
    }
    socket.on('notification:web', onNotification)

    return () => {
      socket.off('notification:web', onNotification)
      socket.disconnect()
      socketRef.current = null
    }
  }, [user, token, navigate, showToast])

  return null
}
