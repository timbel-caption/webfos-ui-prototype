import { useCallback, useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { Mosaic, MosaicWindow } from 'react-mosaic-component'
import { listPublicSchedules } from '../../api/scheduleApi'
import { getChannelDetail } from '../../api/waitingRoomApi'
import { fetchCaptureAgentConfig } from '../../services/adminApi'
import { DirectPlayer } from '../../components/UserView/DirectPlayer'
import { CaptureAgentHealthBar } from '../../components/UserView/CaptureAgentHealthBar'
import ChatPreview from '../../components/UserView/ChatPreview'
import { useToast } from '../../components/UserView/Toast'
import { useAuth } from '../../contexts/AuthContext'
import { useWaitingRoomCtx } from '../../contexts/userView/WaitingRoomContext'
import Modal from '../../components/UserView/Modal'
import SettingsModal from '../../components/UserView/SettingsModal'
import PhrasesModal from '../../components/UserView/PhrasesModal'
import WorkHistoryModal from '../../components/UserView/WorkHistoryModal'
import WorkerManageModal from '../../components/UserView/WorkerManageModal'
import { saveCaptionLog, getLastSequence } from '../../api/captionLogApi'
import { useWorkRoom } from '../../hooks/userView/useWorkRoom'
import { useKeyboardSettings } from '../../hooks/userView/useKeyboardSettings'
import { useCaptureAgentStt } from '../../hooks/userView/useCaptureAgentStt'
import { loadLayout, saveLayout, resetLayout as clearLayout } from '../../utils/userView/workLayoutStorage'
import 'react-mosaic-component/react-mosaic-component.css'
import './styles.css'

const WIDGET_TITLES = {
  source: '영상 소스',
  self: '내 자막 입력',
  other: '다른 속기사 입력',
  final: '확정 송출',
}

const WIDGET_ACCENTS = { source: 'source', self: 'self', other: 'other', final: 'final' }

// 마지막 어절(공백 단위) + 앞 공백 제거. "안녕 하세요" → "안녕", "하세요" → ""
const removeLastWord = (s) => s.replace(/\s*\S+\s*$/, '')
// 첫 어절(공백 단위) + 뒤 공백 제거. "안녕 하세요" → "하세요", "하세요" → ""
const removeFirstWord = (s) => s.replace(/^\s*\S+\s*/, '')

const DEFAULT_TREE = {
  direction: 'row',
  first: 'source',
  second: {
    direction: 'row',
    first: {
      direction: 'column',
      first: 'self',
      second: 'other',
      splitPercentage: 50,
    },
    second: 'final',
    splitPercentage: 50,
  },
  splitPercentage: 30,
}

function ChannelWorkPage() {
  const { channelId } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const scheduleId = searchParams.get('scheduleId')

  const { user } = useAuth()
  const { showToast } = useToast()
  const { chatMessages: wrChatMessages, sendChat, unreadCount, markAsRead, changeStatus: wrChangeStatus } = useWaitingRoomCtx()
  const [tree, setTree] = useState(() => loadLayout(channelId) || DEFAULT_TREE)
  const [programName, setProgramName] = useState('')
  const [programTime, setProgramTime] = useState('')
  const [channel, setChannel] = useState(null)
  const [selectedSource, setSelectedSource] = useState('main')
  const [activeSource, setActiveSource] = useState('main')
  // 영상 소스 — 'main'(메인 영역) | 'monitoring'(모니터링 영역). 토글로 전환.
  const [videoSource, setVideoSource] = useState('main')
  // 에이전트 모니터링 송출 활성 여부 (toggle 게이트용) — config.capture.monitoring.enabled
  const [monitoringEnabled, setMonitoringEnabled] = useState(false)
  const [confirmedPrefix, setConfirmedPrefix] = useState('')
  const [pendingText, setPendingText] = useState('')
  const captionSeqRef = useRef(0)
  const autoSendCheckRef = useRef(false)
  const composingRef = useRef(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [phrasesOpen, setPhrasesOpen] = useState(false)
  const [workHistoryOpen, setWorkHistoryOpen] = useState(false)
  const [phraseOverwrite, setPhraseOverwrite] = useState(null)
  const { keys, updateKey, resetKeys, DEFAULT_KEYS, highlightColor, setHighlightColor, resetHighlightColor, DEFAULT_HIGHLIGHT, autoSend, setAutoSend, resetAutoSend, DEFAULT_AUTOSEND } = useKeyboardSettings()

  useEffect(() => {
    if (!channelId) return
    getLastSequence(channelId)
      .then(data => {
        captionSeqRef.current = data.sequence || 0
      })
      .catch(() => {})
  }, [channelId])

  // 송출이력 모델 변경(2026-05): caption_logs 가 channel_id 기준으로 저장된다.
  // 모델 변경 전에 쌓인 실패 큐(schedule_id 만 있고 channel_id 가 없는 항목) 는 새 API 로 보낼 수 없으므로
  // 마운트 시 1회 정리한다. 정리된 항목이 있으면 토스트로 알려준다.
  useEffect(() => {
    const FAILED_KEY = 'user-client-failed-caption-logs'
    let raw
    try { raw = JSON.parse(localStorage.getItem(FAILED_KEY) || '[]') }
    catch { raw = [] }
    if (!Array.isArray(raw) || raw.length === 0) return
    const kept = raw.filter(item => item && item.channel_id)
    if (kept.length === raw.length) return
    localStorage.setItem(FAILED_KEY, JSON.stringify(kept))
    const dropped = raw.length - kept.length
    showToast({ message: `구버전 실패 자막 ${dropped}건은 새 형식과 호환되지 않아 제거되었습니다`, type: 'warning' })
  }, [showToast])

  useEffect(() => {
    if (selectedSource === activeSource) return
    setActiveSource(null)
    const t = setTimeout(() => {
      setActiveSource(selectedSource)
    }, 400)
    return () => clearTimeout(t)
  }, [selectedSource, activeSource])

  const {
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
    connected: workConnected,
    error: workError,
    kicked,
    activeWorkerUserIds,
    isActiveWorker,
    changeStatus,
    confirmedCaptions,
    confirmCaption,
    callAdmin,
    callCooldownUntil,
  } = useWorkRoom(scheduleId, user?.id)

  // 쿨다운 표시 갱신을 위해 1초마다 rerender (쿨다운 중일 때만)
  const [, setCooldownTick] = useState(0)
  useEffect(() => {
    if (!callCooldownUntil) return
    const remaining = callCooldownUntil - Date.now()
    if (remaining <= 0) return
    const timer = setInterval(() => {
      setCooldownTick(t => t + 1)
      if (Date.now() >= callCooldownUntil) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [callCooldownUntil])

  const isCallCooldown = Date.now() < callCooldownUntil
  const handleCallAdmin = useCallback(() => {
    const ok = callAdmin()
    if (ok) {
      showToast({ message: '관리자에게 호출이 전송되었습니다', type: 'success' })
    } else if (Date.now() < callCooldownUntil) {
      showToast({ message: '잠시 후 다시 시도해주세요', type: 'info' })
    }
  }, [callAdmin, callCooldownUntil, showToast])

  const [kickModalTarget, setKickModalTarget] = useState(null)
  const [workerManageOpen, setWorkerManageOpen] = useState(false)

  useEffect(() => {
    if (workError) showToast({ message: workError, type: 'error' })
  }, [workError, showToast])

  useEffect(() => {
    if (!kicked) return
    alert(kicked)
    navigate(`/channel/${channelId}`)
  }, [kicked, navigate, channelId])

  const turnHolder = useMemo(
    () => participants.find(p => p.userId === turnHolderUserId) || null,
    [participants, turnHolderUserId],
  )

  const otherWorker = useMemo(() => {
    return participants.find(
      p => p.userId !== user?.id && activeWorkerUserIds.includes(p.userId)
    ) || null
  }, [participants, user?.id, activeWorkerUserIds])

  useEffect(() => {
    if (!channelId) return
    getChannelDetail(channelId).then(setChannel).catch(() => {})
  }, [channelId])

  const channelName = channel?.name || ''
  const hasBackup = !!channel?.signalingWsUrlBackup
  const isBackup = activeSource === 'backup' && hasBackup
  const rawUrl = activeSource == null
    ? null
    : isBackup ? channel?.signalingWsUrlBackup : channel?.signalingWsUrlMain
  const accessCode = activeSource == null
    ? null
    : isBackup ? channel?.accessCodeBackup : channel?.accessCodeMain
  let sourceUrl = accessCode && rawUrl
    ? `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}code=${encodeURIComponent(accessCode)}`
    : rawUrl
  // 영상 소스가 모니터링이면 프록시가 에이전트 /monitoring 경로로 연결하도록 path 파라미터 추가.
  // (whip/WebRTC 소스에만 의미 있음 — HLS 는 단일 매니페스트라 무시)
  if (sourceUrl && videoSource === 'monitoring' && channel?.sourceType === 'whip') {
    sourceUrl += (sourceUrl.includes('?') ? '&' : '?') + 'path=monitoring'
  }

  const agentHttpBase = activeSource == null
    ? null
    : isBackup ? channel?.signalingHttpUrlBackup : channel?.signalingHttpUrlMain
  const remoteAccessCode = activeSource == null
    ? null
    : isBackup ? channel?.accessCodeBackup : channel?.accessCodeMain

  // 에이전트 config 에서 모니터링 송출 활성 여부 조회 — 영상 소스 토글 게이트.
  // (실패/미수신 시 false 유지 → 토글 disabled 로 안전)
  useEffect(() => {
    if (!agentHttpBase) { setMonitoringEnabled(false); return }
    let cancelled = false
    fetchCaptureAgentConfig(agentHttpBase, remoteAccessCode)
      .then(cfg => { if (!cancelled) setMonitoringEnabled(cfg?.capture?.monitoring?.enabled === true) })
      .catch(() => { if (!cancelled) setMonitoringEnabled(false) })
    return () => { cancelled = true }
  }, [agentHttpBase, remoteAccessCode])

  const monitoringVideoAvailable = monitoringEnabled && channel?.sourceType === 'whip'

  const [sttSubscribe, setSttSubscribe] = useState(false)

  const sttSubscribeUrl = sttSubscribe ? rawUrl : null
  const sttSubscribeAccessCode = sttSubscribe ? accessCode : null
  const { convertedItems } = useCaptureAgentStt(sttSubscribeUrl, sttSubscribeAccessCode)

  const lastConsumedIdxRef = useRef(0)
  const textareaRef = useRef(null)
  const pendingSelectionRef = useRef(null)
  const finalListRef = useRef(null)
  // 상대 어절 삭제 수신 effect에서 최신 confirmedPrefix를 스테일 클로저 없이 참조하기 위한 ref
  const confirmedPrefixRef = useRef(confirmedPrefix)
  confirmedPrefixRef.current = confirmedPrefix

  const handleToggleStt = useCallback(() => {
    setSttSubscribe(v => !v)
  }, [])

  useEffect(() => {
    if (convertedItems.length <= lastConsumedIdxRef.current) return
    const delta = convertedItems
      .slice(lastConsumedIdxRef.current)
      .map(it => String(it.text || ''))
      .join('')
    lastConsumedIdxRef.current = convertedItems.length
    if (!delta) return
    const el = textareaRef.current
    if (el) {
      pendingSelectionRef.current = {
        start: el.selectionStart,
        end: el.selectionEnd,
        hadFocus: document.activeElement === el,
      }
    }
    setPendingText(prev => {
      const next = `${prev}${delta}`
      sendDraft(confirmedPrefix + next, confirmedPrefix.length)
      return next
    })
  }, [convertedItems, sendDraft, confirmedPrefix])

  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current
    if (!pending) return
    pendingSelectionRef.current = null
    const el = textareaRef.current
    if (!el) return
    if (pending.hadFocus) el.focus()
    try { el.setSelectionRange(pending.start, pending.end) } catch {
      // ignore if unsupported
    }
  }, [pendingText])

  useEffect(() => {
    if (convertedItems.length === 0) lastConsumedIdxRef.current = 0
  }, [convertedItems])

  useEffect(() => {
    if (finalListRef.current) {
      finalListRef.current.scrollTop = finalListRef.current.scrollHeight
    }
  }, [confirmedCaptions])

  const saveCaptionToDb = useCallback((confirmedText) => {
    if (!channelId || !confirmedText) return
    const seq = ++captionSeqRef.current
    const logData = {
      channel_id: channelId,
      sequence: seq,
      text: confirmedText,
      source: 'realtime',
      client_timestamp: new Date().toISOString(),
    }
    saveCaptionLog(logData).catch(() => {
      const FAILED_KEY = 'user-client-failed-caption-logs'
      const failed = JSON.parse(localStorage.getItem(FAILED_KEY) || '[]')
      failed.push(logData)
      localStorage.setItem(FAILED_KEY, JSON.stringify(failed))
    })
  }, [channelId])

  useEffect(() => {
    if (!autoSendCheckRef.current) return
    autoSendCheckRef.current = false
    if (autoSend < 2 || !isMyTurn) return
    const trimmed = pendingText.trimStart()
    const words = trimmed.split(/\s+/).filter(Boolean)
    if (words.length < autoSend) return

    const leadingSpaces = pendingText.length - trimmed.length
    // 단어 경계는 모든 whitespace(공백·\n·\t). 이전 작업 조회로 \n 으로 join 된
    // 텍스트가 들어와도 한 단어씩 잘려나가도록.
    const idx = trimmed.search(/\s/)
    if (idx === -1) return
    const confirmed = pendingText.slice(0, leadingSpaces + idx + 1)
    const remaining = pendingText.slice(leadingSpaces + idx + 1)

    const newCpLen = confirmedPrefix.length + confirmed.length
    setConfirmedPrefix(prev => prev + confirmed)
    setPendingText(remaining)
    const fullRemaining = confirmedPrefix + confirmed + remaining
    sendDraft(fullRemaining, newCpLen)
    confirmCaption(confirmed, fullRemaining, newCpLen)
    saveCaptionToDb(confirmed)
  }, [pendingText, confirmedPrefix, autoSend, isMyTurn, sendDraft, confirmCaption, saveCaptionToDb])

  const mirrorRef = useRef(null)

  const enforceSelection = useCallback(() => {
    const el = textareaRef.current
    if (!el || !confirmedPrefix) return
    const min = confirmedPrefix.length
    if (el.selectionStart < min) {
      el.setSelectionRange(min, Math.max(el.selectionEnd, min))
    }
  }, [confirmedPrefix])

  const handleSelfKeyDown = useCallback((e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      autoSendCheckRef.current = true
    }

    if (e.key === keys.phraseSubstitute) {
      e.preventDefault()
      const el = textareaRef.current
      if (!el) return
      const cursorPos = el.selectionStart
      const cpLen = confirmedPrefix.length
      const relPos = cursorPos - cpLen
      if (relPos <= 0) return

      const textBefore = pendingText.slice(0, relPos)
      const lastSpaceIdx = textBefore.lastIndexOf(' ')
      const word = textBefore.slice(lastSpaceIdx + 1)
      if (!word) return

      let phrases
      try { phrases = JSON.parse(localStorage.getItem('user-client-phrases')) || [] }
      catch { return }
      const match = phrases.find(p => p.from === word)
      if (!match) return

      const wordStart = lastSpaceIdx + 1
      const newPending = pendingText.slice(0, wordStart) + match.to + pendingText.slice(relPos)
      setPendingText(newPending)
      const fullText = confirmedPrefix + newPending
      sendDraft(fullText, cpLen)

      const newCursorPos = cpLen + wordStart + match.to.length
      setTimeout(() => el.setSelectionRange(newCursorPos, newCursorPos), 0)
      return
    }

    if (e.key === keys.phraseRegister) {
      e.preventDefault()
      const colonIdx = pendingText.indexOf(':')
      if (colonIdx === -1) return
      const a = pendingText.slice(0, colonIdx)
      const b = pendingText.slice(colonIdx + 1)
      if (!a || !b) return

      let phrases
      try { phrases = JSON.parse(localStorage.getItem('user-client-phrases')) || [] }
      catch { phrases = [] }
      if (phrases.some(p => p.from === a)) {
        setPhraseOverwrite({ a, b, existingTo: phrases.find(p => p.from === a).to })
        return
      }

      phrases.push({ id: crypto.randomUUID(), from: a, to: b })
      localStorage.setItem('user-client-phrases', JSON.stringify(phrases))
      showToast({ message: `상용구 등록: ${a} → ${b}`, type: 'success' })

      setPendingText('')
      sendDraft(confirmedPrefix, confirmedPrefix.length)
      return
    }

    if (e.key === keys.clearAll) {
      e.preventDefault()
      // 내 편집영역 전체 초기화 (확정 프리픽스 + 편집 중 텍스트). 턴 무관.
      setConfirmedPrefix('')
      setPendingText('')
      sendDraft('', 0)
      return
    }

    if (e.key === keys.deleteLastWord) {
      e.preventDefault()
      // 편집 가능 영역(pendingText)의 마지막 어절 삭제. 확정 프리픽스는 건드리지 않음.
      if (!pendingText) return
      const next = removeLastWord(pendingText)
      if (next === pendingText) return
      setPendingText(next)
      sendDraft(confirmedPrefix + next, confirmedPrefix.length)
      const el = textareaRef.current
      if (el) {
        const pos = confirmedPrefix.length + next.length
        setTimeout(() => el.setSelectionRange(pos, pos), 0)
      }
      return
    }

    if (e.key === keys.deletePeerFirstWord) {
      e.preventDefault()
      // 상대 속기사가 입력 중인 텍스트의 첫 어절을 서버 경유로 실제 삭제.
      if (!isActiveWorker || !otherWorker) return
      requestPeerDeleteFirstWord(otherWorker.userId)
      return
    }

    if (e.key === keys.fullConfirmAndPass) {
      e.preventDefault()
      if (!isMyTurn) return
      if (!pendingText.trim() && !confirmedPrefix.trim()) return

      if (pendingText.trim()) {
        confirmCaption(pendingText, '', 0)
        saveCaptionToDb(pendingText)
      }

      setConfirmedPrefix('')
      setPendingText('')
      sendDraft('', 0)

      if (otherWorker) assignTurn(otherWorker.userId)
      return
    }

    if (e.key !== keys.partialConfirm) return
    e.preventDefault()
    if (!isMyTurn || !pendingText.trim()) return

    const firstNonSpace = pendingText.search(/\S/)
    if (firstNonSpace === -1) return
    // 단어 경계는 모든 whitespace(공백·\n·\t). \n 으로 join 된 prepend 텍스트도 한 단어씩 잘리도록.
    const remainderAfterWord = pendingText.slice(firstNonSpace).search(/\s/)
    const spaceAfterWord = remainderAfterWord === -1 ? -1 : firstNonSpace + remainderAfterWord
    let confirmed, remaining
    if (spaceAfterWord !== -1) {
      confirmed = pendingText.slice(0, spaceAfterWord + 1)
      remaining = pendingText.slice(spaceAfterWord + 1)
    } else {
      confirmed = pendingText + ' '
      remaining = ''
    }

    const newCpLen = confirmedPrefix.length + confirmed.length
    setConfirmedPrefix(prev => prev + confirmed)
    setPendingText(remaining)
    const fullRemaining = confirmedPrefix + confirmed + remaining
    sendDraft(fullRemaining, newCpLen)
    confirmCaption(confirmed, fullRemaining, newCpLen)
    saveCaptionToDb(confirmed)
  }, [pendingText, confirmedPrefix, sendDraft, confirmCaption, isMyTurn, otherWorker, assignTurn, keys, showToast, saveCaptionToDb, isActiveWorker, requestPeerDeleteFirstWord])

  // 상대가 "상대 첫 어절 삭제"를 요청 → 내 pendingText의 첫 어절을 삭제하고 재전송.
  // confirmedPrefix는 ref로 최신값을 참조해 스테일 클로저를 피한다(sendDraft는 안정적).
  useEffect(() => {
    if (!peerDeleteFirstWordSignal) return
    setPendingText(prev => {
      const next = removeFirstWord(prev)
      if (next === prev) return prev
      sendDraft(confirmedPrefixRef.current + next, confirmedPrefixRef.current.length)
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peerDeleteFirstWordSignal])

  useEffect(() => {
    if (!scheduleId) return
    listPublicSchedules({ page: 1, pageSize: 200, channelId }).then(data => {
      const s = (data.schedules || []).find(x => String(x.id) === String(scheduleId))
      if (s) {
        setProgramName(s.program_name || '')
        const fmt = (t) => (t ? String(t).slice(0, 5) : '')
        const start = fmt(s.start_time)
        const end = fmt(s.end_time)
        if (start && end) setProgramTime(`${start} ~ ${end}`)
        else if (start) setProgramTime(start)
        else setProgramTime('')
      }
    }).catch(() => {})
  }, [channelId, scheduleId])

  const handleChange = useCallback((next) => {
    const value = next || DEFAULT_TREE
    setTree(value)
    saveLayout(channelId, value)
  }, [channelId])

  const handleReset = useCallback(() => {
    clearLayout(channelId)
    setTree(DEFAULT_TREE)
  }, [channelId])

  const handleApplyWorkHistory = useCallback((joinedText) => {
    if (!joinedText) { setWorkHistoryOpen(false); return }
    setPendingText(prev => {
      const merged = joinedText + prev
      sendDraft(confirmedPrefix + merged, confirmedPrefix.length)
      return merged
    })
    setWorkHistoryOpen(false)
  }, [confirmedPrefix, sendDraft])

  const renderWidgetBody = (id) => {
    if (id === 'source') {
      return (
        <div className="wp-video-wrap">
          {sourceUrl ? (
            <DirectPlayer
              key={`${channel?.sourceType || 'none'}-${activeSource || 'idle'}-${videoSource}`}
              sourceType={channel?.sourceType}
              url={sourceUrl}
            />
          ) : (
            <div className="wp-final-placeholder">영상 소스가 설정되지 않았습니다</div>
          )}
        </div>
      )
    }
    if (id === 'self') {
      return (
        <div className="wp-self-wrap">
          <div className="wp-self-header">
            {isMyTurn ? (
              <span className="wp-turn-badge mine">내 턴</span>
            ) : turnHolder ? (
              <span className="wp-turn-badge">{turnHolder.name}의 턴</span>
            ) : (
              <span className="wp-turn-badge idle">턴 없음</span>
            )}
            {participants.length > 0 && isActiveWorker && isMyTurn && (
              <div className="wp-turn-handoff">
                <span className="wp-turn-handoff-label">턴 넘기기:</span>
                {participants
                  .filter(p => p.userId !== user?.id && activeWorkerUserIds.includes(p.userId))
                  .map(p => (
                    <button
                      key={p.userId}
                      type="button"
                      className="wp-turn-handoff-btn"
                      onClick={() => assignTurn(p.userId)}
                    >
                      {p.name}
                    </button>
                  ))}
              </div>
            )}
          </div>
          <div className="wp-input-container">
            <div className="wp-input-mirror" ref={mirrorRef} aria-hidden="true">
              {confirmedPrefix && <span className="wp-confirmed-mark">{confirmedPrefix}</span>}
              {pendingText}
            </div>
            <textarea
              ref={textareaRef}
              className={`wp-input ${!isActiveWorker ? 'wp-input-disabled' : ''}`}
              placeholder={!isActiveWorker ? '관전 중입니다' : (isMyTurn ? '자막을 입력하세요...' : '미리 입력할 수 있습니다')}
              value={confirmedPrefix + pendingText}
              disabled={!isActiveWorker}
              onKeyDown={handleSelfKeyDown}
              onClick={enforceSelection}
              onKeyUp={enforceSelection}
              onSelect={enforceSelection}
              onCompositionStart={() => { composingRef.current = true }}
              onCompositionEnd={(e) => {
                composingRef.current = false
                const v = e.target.value
                if (!v.startsWith(confirmedPrefix)) {
                  e.target.value = confirmedPrefix + pendingText
                  return
                }
                const newPending = v.slice(confirmedPrefix.length)
                setPendingText(newPending)
                sendDraft(v, confirmedPrefix.length)
              }}
              onScroll={(e) => {
                if (mirrorRef.current) mirrorRef.current.scrollTop = e.target.scrollTop
              }}
              onChange={(e) => {
                const v = e.target.value
                if (composingRef.current) {
                  setPendingText(v.slice(confirmedPrefix.length))
                  sendDraft(v, confirmedPrefix.length)
                  return
                }
                if (!v.startsWith(confirmedPrefix)) {
                  e.target.value = confirmedPrefix + pendingText
                  return
                }
                const newPending = v.slice(confirmedPrefix.length)
                setPendingText(newPending)
                sendDraft(v, confirmedPrefix.length)
              }}
            />
          </div>
        </div>
      )
    }
    if (id === 'other') {
      // 본인 외 active worker만 kick 대상. 본인이 active가 아니면 kick 버튼은 안 보여준다.
      const kickTargets = isActiveWorker
        ? participants.filter(p => p.userId !== user?.id && activeWorkerUserIds.includes(p.userId))
        : []
      const hasOther = !!otherWorker
      const statusLabel = otherWorker?.status || '대기'
      const statusClass = { '대기': 'standby', '자리비움': 'away', '준비완료': 'ready' }[statusLabel] || 'standby'
      return (
        <div className={`wp-self-wrap ${!hasOther ? 'wp-panel-disabled' : ''} ${hasOther && !!(otherDraft?.text?.trim()) && isMyTurn ? 'wp-other-highlight' : ''}`} style={{ '--highlight-color': highlightColor }}>
          <div className="wp-self-header">
            {hasOther ? (
              <span className="wp-turn-badge wp-other-chip">
                <span className={`wp-pchip-dot ${statusClass}`} />
                {otherWorker.name}
                <span className="wp-other-status">{statusLabel}</span>
              </span>
            ) : (
              <span className="wp-turn-badge idle">상대 속기사 없음</span>
            )}
            {kickTargets.length > 0 && (
              <div className="wp-kick-area">
                {kickTargets.map(p => (
                  <button
                    key={p.userId}
                    type="button"
                    className="wp-kick-btn"
                    onClick={() => setKickModalTarget(p)}
                  >
                    {p.name} 내보내기
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="wp-input-container">
            <div className="wp-input-mirror" aria-hidden="true">
              {otherDraft?.confirmedLen > 0 && (
                <span className="wp-confirmed-mark">{(otherDraft.text || '').slice(0, otherDraft.confirmedLen)}</span>
              )}
              {(otherDraft?.text || '').slice(otherDraft?.confirmedLen || 0)}
            </div>
            <textarea
              className={`wp-input wp-readonly ${!hasOther ? 'wp-input-disabled' : ''} ${hasOther && !!(otherDraft?.text?.trim()) && isMyTurn ? 'wp-other-input-highlight' : ''}`}
              placeholder={hasOther ? '다른 속기사의 입력이 여기에 표시됩니다' : '다른 속기사가 없습니다'}
              readOnly
              disabled={!hasOther}
              value={otherDraft?.text || ''}
            />
          </div>
        </div>
      )
    }
    if (id === 'final') {
      return (
        <div className="wp-final-list" ref={finalListRef}>
          {confirmedCaptions.length === 0 ? (
            <div className="wp-final-placeholder">확정된 자막이 여기에 순차적으로 표시됩니다</div>
          ) : (
            confirmedCaptions.map((c, i) => (
              <span key={i} className="wp-final-item">{c.text}</span>
            ))
          )}
        </div>
      )
    }
    return null
  }

  return (
    <div className="work-page">
      <div className="wp-header-bar">
        <CaptureAgentHealthBar
          agentHttpBase={agentHttpBase}
          accessCode={remoteAccessCode}
          selectedSource={selectedSource}
          onSourceChange={setSelectedSource}
          hasBackup={hasBackup}
          workConnected={workConnected}
          showWorkConnected={!!scheduleId}
        />
      </div>
      <header className="work-header">
        <button className="wp-back-btn" onClick={() => navigate(`/channel/${channelId}`)}>
          ← 돌아가기
        </button>
        <div className="wp-header-info">
          <span className="wp-header-channel">{channelName || '채널'}</span>
          {programName && <span className="wp-header-sep">·</span>}
          {programName && <span className="wp-header-program">{programName}</span>}
          {programTime && <span className="wp-header-time">{programTime}</span>}
          <ChatPreview
            messages={wrChatMessages || []}
            unreadCount={unreadCount}
            onSend={sendChat}
            currentUserId={user?.id}
            onMarkRead={markAsRead}
          />
        </div>
        <div className="wp-participant-list">
          {participants.map(p => {
            const isActive = activeWorkerUserIds.includes(p.userId)
            const isAdmin = p.roleCode === 'admin'
            const isMe = p.userId === user?.id
            // admin이면 active 여부와 무관하게 chip은 항상 "관리"로 표기.
            const tagKind = isAdmin ? 'admin' : isActive ? 'worker' : 'spectator'
            const tagLabel = isAdmin ? '관리' : isActive ? '작업' : '관전'
            const statusClass = { '대기': 'standby', '자리비움': 'away', '준비완료': 'ready' }[p.status] || 'standby'
            return (
              <div key={p.userId} className={`wp-pchip ${isActive ? 'worker' : ''} ${isAdmin ? 'admin' : ''} ${isMe ? 'me' : ''}`}>
                <span className={`wp-pchip-dot ${statusClass}`} />
                <span className="wp-pchip-name">{p.name}</span>
                <span className={`wp-pchip-tag ${tagKind}`}>
                  {tagLabel}
                </span>
                {isMe && (
                  <select
                    className="wp-status-select"
                    value={p.status || '대기'}
                    onChange={e => { changeStatus(e.target.value); wrChangeStatus(e.target.value) }}
                  >
                    <option value="대기">대기</option>
                    <option value="준비완료">준비완료</option>
                    <option value="자리비움">자리비움</option>
                  </select>
                )}
              </div>
            )
          })}
        </div>
        <div className="wp-header-actions">
          <button
            type="button"
            className={`wp-action-btn${videoSource === 'monitoring' ? ' wp-action-on' : ''}`}
            onClick={() => setVideoSource(v => (v === 'monitoring' ? 'main' : 'monitoring'))}
            disabled={!monitoringVideoAvailable}
            title={monitoringVideoAvailable
              ? '영상 소스 전환: 메인 영역 ↔ 모니터링 영역'
              : '모니터링 송출이 활성화된 WebRTC 채널에서만 사용 가능'}
          >
            {videoSource === 'monitoring' ? '모니터링 영상 ON' : '모니터링 영상 OFF'}
          </button>
          {user?.role_code === 'admin' && (
            <button type="button" className="wp-action-btn" onClick={() => setWorkerManageOpen(true)}>
              작업자 관리
            </button>
          )}
          {user?.role_code !== 'admin' && (
            <button
              type="button"
              className="wp-action-btn wp-action-emergency"
              disabled={isCallCooldown}
              onClick={handleCallAdmin}
            >
              {isCallCooldown ? '호출 전송됨' : '관리자 호출'}
            </button>
          )}
          <button type="button" className="wp-action-btn" onClick={() => setPhrasesOpen(true)}>상용구 관리</button>
          <button type="button" className="wp-action-btn" onClick={() => setWorkHistoryOpen(true)}>작업 조회</button>
          <button className="wp-settings-btn" onClick={() => setSettingsOpen(true)}>&#9881; 환경설정</button>
        </div>
      </header>
      {!scheduleId && (
        <div className="wp-warning-banner">
          scheduleId가 없어 작업실에 연결되지 않았습니다. 대기실에서 방송중 프로그램의 "작업 시작"을 눌러 진입하세요.
        </div>
      )}
      {workError && (
        <div className="wp-warning-banner">작업실 오류: {workError}</div>
      )}

      <Mosaic
        className="wp-mosaic"
        value={tree}
        onChange={handleChange}
        renderTile={(id, path) => (
          <MosaicWindow
            path={path}
            title={WIDGET_TITLES[id] || ''}
            toolbarControls={[]}
            renderToolbar={() => (
              <div className={`wp-window-toolbar wp-widget-${WIDGET_ACCENTS[id] || 'self'}`}>
                <span className="wp-widget-title">{WIDGET_TITLES[id]}</span>
                {id === 'self' && (
                  <button
                    type="button"
                    className={`wp-stt-toggle ${sttSubscribe ? 'on' : ''}`}
                    onClick={handleToggleStt}
                    disabled={!rawUrl || !accessCode}
                  >
                    {sttSubscribe ? 'STT ON' : 'STT OFF'}
                  </button>
                )}
              </div>
            )}
          >
            {renderWidgetBody(id)}
          </MosaicWindow>
        )}
      />

      <Modal
        open={!!kickModalTarget}
        title="속기사 내보내기"
        confirmText="내보내기"
        onConfirm={() => {
          if (kickModalTarget) kickUser(kickModalTarget.userId)
          setKickModalTarget(null)
        }}
        onCancel={() => setKickModalTarget(null)}
      >
        <p><strong>{kickModalTarget?.name}</strong>님을 작업실에서 내보내시겠습니까?</p>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
          내보내진 사용자는 대기실로 이동됩니다.
        </p>
      </Modal>

      <Modal
        open={!!phraseOverwrite}
        title="상용구 덮어쓰기"
        confirmText="덮어쓰기"
        cancelText="취소"
        onConfirm={() => {
          const { a, b } = phraseOverwrite
          let ph
          try { ph = JSON.parse(localStorage.getItem('user-client-phrases')) || [] }
          catch { ph = [] }
          const idx = ph.findIndex(p => p.from === a)
          if (idx !== -1) ph[idx] = { ...ph[idx], to: b }
          else ph.push({ id: crypto.randomUUID(), from: a, to: b })
          localStorage.setItem('user-client-phrases', JSON.stringify(ph))
          showToast({ message: `상용구 덮어쓰기: ${a} → ${b}`, type: 'success' })
          setPhraseOverwrite(null)
          setPendingText('')
          sendDraft(confirmedPrefix, confirmedPrefix.length)
        }}
        onCancel={() => setPhraseOverwrite(null)}
      >
        <p>'{phraseOverwrite?.a}' 상용구가 이미 등록되어 있습니다.<br/>덮어쓰시겠습니까?</p>
        <p style={{ color: '#888', fontSize: 13 }}>
          기존: {phraseOverwrite?.a} → {phraseOverwrite?.existingTo}<br/>
          변경: {phraseOverwrite?.a} → {phraseOverwrite?.b}
        </p>
      </Modal>

      <PhrasesModal open={phrasesOpen} onClose={() => setPhrasesOpen(false)} />

      <WorkHistoryModal
        open={workHistoryOpen}
        channelId={channelId}
        onApply={handleApplyWorkHistory}
        onClose={() => setWorkHistoryOpen(false)}
      />

      <WorkerManageModal
        open={workerManageOpen}
        onClose={() => setWorkerManageOpen(false)}
        participants={participants}
        activeWorkerUserIds={activeWorkerUserIds}
        currentUserId={user?.id}
        onPromote={(uid) => promoteToActive(uid)}
        onDemote={(uid) => demoteToObserver(uid)}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        keys={keys}
        updateKey={updateKey}
        resetKeys={resetKeys}
        DEFAULT_KEYS={DEFAULT_KEYS}
        highlightColor={highlightColor}
        setHighlightColor={setHighlightColor}
        resetHighlightColor={resetHighlightColor}
        DEFAULT_HIGHLIGHT={DEFAULT_HIGHLIGHT}
        autoSend={autoSend}
        setAutoSend={setAutoSend}
        resetAutoSend={resetAutoSend}
        DEFAULT_AUTOSEND={DEFAULT_AUTOSEND}
        onResetLayout={handleReset}
      />
    </div>
  )
}

export default ChannelWorkPage
