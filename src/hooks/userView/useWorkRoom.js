import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { io } from 'socket.io-client'
import { getAuthToken } from '../../services/adminApi'

const DRAFT_THROTTLE_MS = 50

/**
 * Work Room (scheduleId 기반) 소켓 훅.
 * worker는 진입 시 자동으로 active 슬롯에 들어가고, admin은 관전 상태로 진입한 뒤
 * promoteToActive(userId) 호출(모달의 "편입" 액션)로 슬롯에 명시적으로 들어간다.
 */
export function useWorkRoom(scheduleId, currentUserId) {
  const [participants, setParticipants] = useState([])
  const [turnHolderUserId, setTurnHolderUserId] = useState(null)
  const [otherDraft, setOtherDraft] = useState(null)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState(null)
  const [kicked, setKicked] = useState(null)
  const [activeWorkerUserIds, setActiveWorkerUserIds] = useState([])
  const [confirmedCaptions, setConfirmedCaptions] = useState([])
  const [callCooldownUntil, setCallCooldownUntil] = useState(0)
  // 상대가 "상대 첫 어절 삭제"를 요청하면 증가. 서버는 대상 소켓에만 보내므로
  // 이 시그널이 오르면 = 내가 삭제 대상이다. ChannelWorkPage가 구독해 내 pendingText 첫 어절을 지운다.
  const [peerDeleteFirstWordSignal, setPeerDeleteFirstWordSignal] = useState(0)

  const socketRef = useRef(null)
  const throttleRef = useRef({ lastSent: 0, pending: null, timer: null })
  const callCooldownRef = useRef(0)

  useEffect(() => {
    if (!scheduleId) return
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
      socket.emit('work:join', { scheduleId })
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
      setConfirmedCaptions(data.confirmedCaptions || [])
      if (data.draft && data.draft.userId !== currentUserId) {
        setOtherDraft(data.draft)
      } else {
        setOtherDraft(null)
      }
    })

    socket.on('work:user_joined', (u) => {
      setParticipants(prev => {
        if (prev.some(p => p.userId === u.userId)) return prev
        return [...prev, { userId: u.userId, name: u.name, roleCode: u.roleCode, status: u.status || '대기', joinedAt: u.joinedAt }]
      })
    })

    socket.on('work:user_left', (data) => {
      setParticipants(prev => prev.filter(p => p.userId !== data.userId))
      setOtherDraft(prev => (prev && prev.userId === data.userId ? null : prev))
    })

    socket.on('work:status_changed', (data) => {
      setParticipants(prev => prev.map(p => p.userId === data.userId ? { ...p, status: data.status } : p))
    })

    socket.on('work:slots_changed', (data) => {
      setActiveWorkerUserIds(data.activeWorkerUserIds || [])
    })

    socket.on('work:turn_changed', (data) => {
      setTurnHolderUserId(data.turnHolderUserId || null)
    })

    socket.on('caption:draft', (data) => {
      if (data.userId === currentUserId) return
      setOtherDraft({ userId: data.userId, text: data.text, confirmedLen: data.confirmedLen || 0 })
    })

    socket.on('caption:confirmed', (entry) => {
      setConfirmedCaptions(prev => [...prev, entry])
    })

    socket.on('work:kicked', (data) => {
      setKicked(data.reason || '작업실에서 내보내졌습니다')
    })

    socket.on('work:peer_delete_first_word', () => {
      setPeerDeleteFirstWordSignal(n => n + 1)
    })

    socket.on('work:error', (data) => {
      setError(data.message)
      // 같은 메시지가 다시 발생해도 useEffect가 재트리거되도록 일정 시간 후 클리어.
      setTimeout(() => setError(prev => (prev === data.message ? null : prev)), 4000)
    })

    socket.on('work:call_admin_ack', () => {
      const until = Date.now() + 30000
      callCooldownRef.current = until
      setCallCooldownUntil(until)
    })

    socket.on('work:call_admin_throttled', (data) => {
      const sec = data?.retryAfterSec || 30
      const until = Date.now() + sec * 1000
      callCooldownRef.current = until
      setCallCooldownUntil(until)
    })

    return () => {
      const t = throttleRef.current
      if (t.timer) clearTimeout(t.timer)
      socket.emit('work:leave', { scheduleId })
      socket.disconnect()
      socketRef.current = null
    }
  }, [scheduleId, currentUserId])

  const assignTurn = useCallback((targetUserId) => {
    if (!scheduleId) return
    socketRef.current?.emit('work:turn_assign', { scheduleId, targetUserId })
  }, [scheduleId])

  const kickUser = useCallback((targetUserId) => {
    if (!scheduleId) return
    socketRef.current?.emit('work:kick', { scheduleId, targetUserId })
  }, [scheduleId])

  const requestPeerDeleteFirstWord = useCallback((targetUserId) => {
    if (!scheduleId || !targetUserId) return
    socketRef.current?.emit('work:peer_delete_first_word', { scheduleId, targetUserId })
  }, [scheduleId])

  const promoteToActive = useCallback((targetUserId) => {
    if (!scheduleId || !targetUserId) return
    socketRef.current?.emit('work:promote_to_active', { scheduleId, targetUserId })
  }, [scheduleId])

  const demoteToObserver = useCallback((targetUserId) => {
    if (!scheduleId || !targetUserId) return
    socketRef.current?.emit('work:demote_to_observer', { scheduleId, targetUserId })
  }, [scheduleId])

  const sendDraft = useCallback((text, confirmedLen = 0) => {
    if (!scheduleId) return
    const now = Date.now()
    const t = throttleRef.current
    const elapsed = now - t.lastSent

    if (elapsed >= DRAFT_THROTTLE_MS) {
      t.lastSent = now
      t.pending = null
      if (t.timer) { clearTimeout(t.timer); t.timer = null }
      socketRef.current?.emit('work:caption_draft', { scheduleId, text, confirmedLen })
    } else {
      t.pending = { text, confirmedLen }
      if (!t.timer) {
        t.timer = setTimeout(() => {
          const p = t.pending
          t.pending = null
          t.timer = null
          t.lastSent = Date.now()
          if (p != null) {
            socketRef.current?.emit('work:caption_draft', { scheduleId, text: p.text, confirmedLen: p.confirmedLen })
          }
        }, DRAFT_THROTTLE_MS - elapsed)
      }
    }
  }, [scheduleId])

  const isMyTurn = useMemo(
    () => !!(currentUserId && turnHolderUserId && turnHolderUserId === currentUserId),
    [currentUserId, turnHolderUserId],
  )

  const isActiveWorker = useMemo(
    () => !!(currentUserId && activeWorkerUserIds.includes(currentUserId)),
    [currentUserId, activeWorkerUserIds],
  )

  const confirmCaption = useCallback((text, remainingText, remainingConfirmedLen = 0) => {
    if (!scheduleId) return
    socketRef.current?.emit('work:caption_confirm', { scheduleId, text, remainingText, remainingConfirmedLen })
  }, [scheduleId])

  const changeStatus = useCallback((status) => {
    socketRef.current?.emit('work:status_change', { scheduleId, status })
  }, [scheduleId])

  const callAdmin = useCallback(() => {
    if (!scheduleId) return false
    if (Date.now() < callCooldownRef.current) return false
    if (!socketRef.current) return false
    socketRef.current.emit('work:call_admin', { scheduleId })
    return true
  }, [scheduleId])

  return {
    participants,
    turnHolderUserId,
    otherDraft,
    isMyTurn,
    assignTurn,
    kickUser,
    requestPeerDeleteFirstWord,
    peerDeleteFirstWordSignal,
    promoteToActive,
    demoteToObserver,
    sendDraft,
    connected,
    error,
    kicked,
    activeWorkerUserIds,
    isActiveWorker,
    changeStatus,
    confirmedCaptions,
    confirmCaption,
    callAdmin,
    callCooldownUntil,
  }
}
