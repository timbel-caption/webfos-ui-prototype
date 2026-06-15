import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Hls from 'hls.js'
import { useAuth } from '../../contexts/AuthContext'
import { useFavorites } from '../../contexts/FavoritesContext'
import { useWaitingRoomMonitor } from '../../hooks/useWaitingRoomMonitor'
import { useWorkRoomMonitor } from '../../hooks/useWorkRoomMonitor'
import { useCaptureAgent } from '../../hooks/useCaptureAgent'
import { useLocalStorageState } from '../../hooks/useLocalStorageState'
import { fetchSchedules, createAiEvalSession, stopAiEvalSession } from '../../services/adminApi'
import MonitoringTabs from './MonitoringTabs'
import RefreshIntervalSelect from '../../components/RefreshIntervalSelect'
import NetworkBadge from './NetworkBadge'
import AgentMonitorPanel from '../AgentMonitorPage/AgentMonitorPanel'
import RecordingsModal from './RecordingsModal'
import './styles.css'

const STATUS_LABELS = {
  '대기': { label: '대기', className: 'wrm-badge-waiting' },
  '자리비움': { label: '자리비움', className: 'wrm-badge-away' },
  '준비완료': { label: '준비완료', className: 'wrm-badge-ready' },
}

const metricLevel = (v) => {
  const n = typeof v === 'number' ? v : 0
  return n >= 90 ? 'critical' : n >= 70 ? 'warning' : 'normal'
}

function WaitingRoomPage() {
  const { user } = useAuth()
  const { channelId: routeChannelId } = useParams()
  const navigate = useNavigate()
  const {
    participants, chatMessages, connected, error,
    currentChannelId, joinRoom, leaveRoom, sendChat, onNewMessage,
  } = useWaitingRoomMonitor()
  const {
    participants: workParticipants,
    turnHolderUserId: workTurnHolderUserId,
    activeWorkerUserIds: workActiveWorkerUserIds,
    drafts: workDrafts,
    currentScheduleId: workCurrentScheduleId,
    joinWorkRoom, leaveWorkRoom,
  } = useWorkRoomMonitor()

  // 글로벌 즐겨찾기 context 가 폴링/상태를 단일 관리. 본 페이지는 데이터 + 액션만 소비.
  const {
    channels, rooms, channelDetails, channelHealthMap, channelProgramMap, roomsLoading,
    previewEnabled, togglePreview,
    setChannelHealthMap,
    updateChannelDescription,
    getChannelName,
  } = useFavorites()

  // 채널별 메인/백업 선택 — channelId 마다 'main' | 'backup' 보존.
  const [selectedSourceByChannel, setSelectedSourceByChannel] = useState({})
  // 채널별 영상 소스 — 'main'(메인 영역) | 'monitoring'(모니터링 영역). 기본 'main'.
  const [videoSourceByChannel, setVideoSourceByChannel] = useState({})
  // 채널별 AI 품질 평가 세션 id (있으면 평가 진행 중). 토글로 시작/종료.
  const [aiEvalSessionByChannel, setAiEvalSessionByChannel] = useState({})
  const [aiEvalLoading, setAiEvalLoading] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [currentSchedule, setCurrentSchedule] = useState(null)
  const [nextSchedule, setNextSchedule] = useState(null)
  const [monitorTab, setMonitorTab] = useState('current')  // 'current' | 'next'
  const [chatOpen, setChatOpen] = useState(false)
  const [recordingsModalOpen, setRecordingsModalOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  // 채널 상세 비디오 음소거 — 모니터링은 다채널 동시 청취가 부담스러우므로 기본 muted.
  const [videoMuted, setVideoMuted] = useState(true)
  // 채널 상세 폴링 주기 (ms) — useCaptureAgent 에 전달. 새로고침 후에도 유지.
  const [detailPollMs, setDetailPollMs] = useLocalStorageState('wrm.detail.pollMs', 5000)
  // URL 의 :channelId 유무로 derive — 별도 state 없음 (라우팅이 단일 소스)
  const dashboardMode = !routeChannelId
  const isAdmin = user?.role_code === 'admin'

  const videoRef = useRef(null)
  const hlsRef = useRef(null)
  const pcRef = useRef(null)
  const wsRef = useRef(null)
  const chatEndRef = useRef(null)

  // 폴링 / channels / health / programs 는 모두 FavoritesContext 가 관리.
  // 본 페이지는 데이터 + 액션만 소비 (handleTogglePreview / handleUpdateChannelDescription
  // 도 context 의 togglePreview / updateChannelDescription 사용).
  const handleTogglePreview = togglePreview
  const handleUpdateChannelDescription = updateChannelDescription

  const currentDetail = channelDetails[currentChannelId]

  // 현재 활성 채널의 source 선택값. selectedSourceByChannel 의 파생값 — 채널마다 독립 보존.
  // 이후 코드는 기존 selectedSource 이름 그대로 사용 (URL/AccessCode/AgentMonitorPanel 등 호출부 무수정).
  const selectedSource = (currentChannelId && selectedSourceByChannel[currentChannelId]) || 'main'
  // 영상 소스 파생값 — 'monitoring' 이면 에이전트 /monitoring 영역을 표시.
  const videoSource = (currentChannelId && videoSourceByChannel[currentChannelId]) || 'main'
  // AI 품질 평가 — 현재 채널의 진행 중 세션 id (있으면 평가 중).
  const aiEvalSessionId = (currentChannelId && aiEvalSessionByChannel[currentChannelId]) || null
  const aiEvalActive = !!aiEvalSessionId

  const handleToggleAiEval = useCallback(async () => {
    if (!currentChannelId || aiEvalLoading) return
    setAiEvalLoading(true)
    try {
      if (aiEvalActive) {
        await stopAiEvalSession(aiEvalSessionId)
        setAiEvalSessionByChannel(prev => ({ ...prev, [currentChannelId]: null }))
      } else {
        const session = await createAiEvalSession({ channel_id: currentChannelId })
        setAiEvalSessionByChannel(prev => ({ ...prev, [currentChannelId]: session.id }))
      }
    } catch (e) {
      alert('AI 품질 평가 토글 실패: ' + (e?.message || e))
    } finally {
      setAiEvalLoading(false)
    }
  }, [currentChannelId, aiEvalActive, aiEvalSessionId, aiEvalLoading])

  // CaptureAgent HTTP API.
  // captureAgentUrl: 서버 프록시 경유 URL (signaling_http_url 베이스) — /api/* 호출용 (useCaptureAgent).
  // agentDirectUrl: 에이전트 원본 signaling_http_url — /config.html, /remote.html 등 정적 페이지를
  //                 새 창으로 직접 열 때 사용. 프록시 경유 iframe/페이지는 root-relative 경로 깨짐.
  const captureAgentUrl = currentDetail
    ? (selectedSource === 'backup' ? currentDetail.signalingHttpUrlBackup : currentDetail.signalingHttpUrlMain)
    : null
  const agentDirectUrl = currentDetail
    ? (selectedSource === 'backup' ? currentDetail.agentDirectUrlBackup : currentDetail.agentDirectUrlMain)
    : null
  const captureAgentCode = currentDetail
    ? (selectedSource === 'backup' ? currentDetail.accessCodeBackup : currentDetail.accessCodeMain)
    : null
  const currentChannelCode = currentChannelId
    ? channels.find(c => c.id === currentChannelId)?.code || null
    : null
  // signaling WS URL — useCaptureAgent 가 토글 상태 실시간 동기화를 위해 구독.
  // (5초 polling 의 보완 — 외부 UI 토글이 즉시 반영되도록.)
  const captureAgentWsUrl = currentDetail
    ? (selectedSource === 'backup' ? currentDetail.signalingWsUrlBackup : currentDetail.signalingWsUrlMain)
    : null
  const {
    status: caStatus, health: caHealth, config: caConfig,
    sttStatus: caSttStatus, recordingStatus: caRecordingStatus,
    connected: caConnected,
    toggleSTT: caToggleSTT, toggleEmergency: caToggleEmergency,
    toggleBreakingNews: caToggleBreakingNews,
    toggleCaptionBroadcast: caToggleCaptionBroadcast,
    toggleRecording: caToggleRecording,
  } = useCaptureAgent(captureAgentUrl, captureAgentCode, captureAgentWsUrl, { pollMs: detailPollMs })
  // 긴급 속보/특보 모니터링 단독 토글 상태. config 미수신 (null) 시 기본 ON 으로 가정 (agent default).
  const caBreakingNewsEnabled = caConfig?.monitor?.breaking_news_enabled !== false
  // 폐쇄자막 송출 감지 단독 토글. agent default true 라 명시적 false 일 때만 OFF.
  const caCaptionBroadcastEnabled = caConfig?.monitor?.caption_broadcast_enabled !== false
  // 모니터링 영상 소스 토글 가용 여부 — 에이전트가 모니터링 송출을 켜고, whip(WebRTC) 채널일 때만.
  const caMonitoringStreamEnabled = caConfig?.capture?.monitoring?.enabled === true
  const monitoringVideoAvailable = caMonitoringStreamEnabled && currentDetail?.sourceType === 'whip'

  // Video player (HLS / WHIP)
  useEffect(() => {
    if (!currentChannelId || !videoRef.current) return

    const detail = channelDetails[currentChannelId]
    if (!detail) return

    const isBackup = selectedSource === 'backup' && detail.signalingWsUrlBackup
    const rawUrl = isBackup ? detail.signalingWsUrlBackup : detail.signalingWsUrlMain
    const accessCode = isBackup ? detail.accessCodeBackup : detail.accessCodeMain
    let url = accessCode && rawUrl ? `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}code=${encodeURIComponent(accessCode)}` : rawUrl
    // 영상 소스가 모니터링이면 프록시가 에이전트 /monitoring 경로로 연결하도록 path 파라미터 추가.
    // (whip/WebRTC 소스에만 의미 있음 — HLS 는 단일 매니페스트라 무시)
    if (url && videoSource === 'monitoring' && detail.sourceType === 'whip') {
      url += (url.includes('?') ? '&' : '?') + 'path=monitoring'
    }

    // Cleanup previous
    if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null }
    if (pcRef.current) { pcRef.current.close(); pcRef.current = null }
    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) { wsRef.current.close(); wsRef.current = null }

    if (!url) return

    const video = videoRef.current
    video.srcObject = null
    video.src = ''

    if (detail.sourceType === 'whip') {
      // WebRTC via WebSocket signaling
      try {
        const ws = new WebSocket(url)
        wsRef.current = ws

        ws.onopen = () => console.log('[WaitingRoom] Signaling WS opened')
        ws.onerror = (e) => console.warn('[WaitingRoom] Signaling WS error', e)
        ws.onclose = (e) => console.log('[WaitingRoom] Signaling WS closed', e.code, e.reason)

        ws.onmessage = async (event) => {
          const msg = JSON.parse(event.data)
          if (msg.type === 'offer') {
            const pc = new RTCPeerConnection({
              iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
            })
            pcRef.current = pc

            // 비디오/오디오 트랙이 서로 다른 스트림으로 도착하므로(agent 측 SSRC 분리),
            // 트랙마다 srcObject 를 교체하면 마지막 한 트랙만 남는다.
            // 하나의 MediaStream 에 누적해 비디오+오디오를 모두 유지한다.
            const inboundStream = new MediaStream()
            pc.ontrack = (e) => {
              inboundStream.addTrack(e.track)
              if (video.srcObject !== inboundStream) video.srcObject = inboundStream
              video.play().catch(() => {})
            }

            pc.onicecandidate = (e) => {
              if (e.candidate && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                  type: 'candidate',
                  candidate: e.candidate.candidate,
                  mid: e.candidate.sdpMid
                }))
              }
            }

            await pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp })
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            ws.send(JSON.stringify({ type: 'answer', sdp: answer.sdp }))
          } else if (msg.type === 'candidate' && pcRef.current) {
            await pcRef.current.addIceCandidate({
              candidate: msg.candidate,
              sdpMid: msg.mid || '0'
            })
          }
        }
      } catch (e) {
        console.error('[WaitingRoom] WebSocket 생성 실패:', e.message)
      }
    } else if (detail.sourceType === 'hls' && Hls.isSupported()) {
      const hls = new Hls()
      hls.loadSource(url)
      hls.attachMedia(video)
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {})
      })
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) console.warn('[WaitingRoom] HLS fatal error', data.type, data.details)
      })
      hlsRef.current = hls
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url
      video.play().catch(() => {})
    }

    return () => {
      if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null }
      if (pcRef.current) { pcRef.current.close(); pcRef.current = null }
      if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) { wsRef.current.close(); wsRef.current = null }
    }
  }, [currentChannelId, channelDetails, selectedSource, videoSource, caConnected])

  // Fetch schedules for current channel
  const loadSchedules = useCallback(async () => {
    if (!currentChannelId) { setCurrentSchedule(null); setNextSchedule(null); return }
    try {
      const today = new Date().toISOString().slice(0, 10)
      console.log('[WaitingRoom] 스케줄 조회 시작:', { channelId: currentChannelId, date: today })
      const res = await fetchSchedules({
        channel_id: currentChannelId,
        broadcast_date_from: today,
        broadcast_date_to: today,
        page_size: 100,
        top_level_only: true,
      })
      console.log('[WaitingRoom] 스케줄 API 응답:', res)
      const schedules = res?.schedules || res?.data || []
      const now = new Date()
      console.log('[WaitingRoom] 파싱된 스케줄 목록:', schedules.length, '건', schedules.map(s => ({
        name: s.program_name, status: s.status_code,
        scheduled_start_at: s.scheduled_start_at, scheduled_end_at: s.scheduled_end_at,
      })))

      // 현재 방송: status_code가 on_air이거나, 현재 시간이 scheduled_start_at ~ scheduled_end_at 사이
      const onAir = schedules.find(s => {
        if (s.status_code === 'on_air') return true
        const start = new Date(s.scheduled_start_at)
        const end = s.scheduled_end_at ? new Date(s.scheduled_end_at) : null
        return start <= now && (!end || now <= end)
      }) || null

      // 다음 방송: 현재 방송이 아닌 것 중 scheduled_start_at이 미래인 가장 빠른 것
      const next = schedules
        .filter(s => s !== onAir && new Date(s.scheduled_start_at) > now)
        .sort((a, b) => new Date(a.scheduled_start_at) - new Date(b.scheduled_start_at))
        [0] || null

      console.log('[WaitingRoom] 현재 방송:', onAir?.program_name || '없음', '| 다음 방송:', next?.program_name || '없음')
      setCurrentSchedule(onAir)
      setNextSchedule(next)
    } catch (err) {
      console.error('[WaitingRoom] 스케줄 조회 실패:', err)
      setCurrentSchedule(null); setNextSchedule(null)
    }
  }, [currentChannelId])

  useEffect(() => {
    loadSchedules()
    const interval = setInterval(loadSchedules, 30000)
    return () => clearInterval(interval)
  }, [loadSchedules])

  // 탭 자동 보정: 선택된 탭의 스케줄이 사라지면 유효한 탭으로 폴백
  useEffect(() => {
    if (monitorTab === 'next' && !nextSchedule && currentSchedule) {
      setMonitorTab('current')
    } else if (monitorTab === 'current' && !currentSchedule && nextSchedule) {
      setMonitorTab('next')
    }
  }, [monitorTab, currentSchedule, nextSchedule])

  const activeSchedule = monitorTab === 'next' ? nextSchedule : currentSchedule

  // 채널 전환 시 unread 만 리셋. source 선택은 selectedSourceByChannel 에 channelId 별로 기억되므로 reset 안 함.
  useEffect(() => {
    setUnreadCount(0)
  }, [currentChannelId])

  // Auto-scroll chat when modal is open; reset unread
  useEffect(() => {
    if (chatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      setUnreadCount(0)
    }
  }, [chatMessages, chatOpen])

  // Track unread: only count actually-new incoming messages (not history on join)
  const chatOpenRef = useRef(chatOpen)
  useEffect(() => { chatOpenRef.current = chatOpen }, [chatOpen])
  useEffect(() => {
    return onNewMessage(() => {
      if (!chatOpenRef.current) setUnreadCount(n => n + 1)
    })
  }, [onNewMessage])

  const handleSendChat = useCallback((e) => {
    e.preventDefault()
    if (!chatInput.trim()) return
    sendChat(chatInput)
    setChatInput('')
  }, [chatInput, sendChat])

  // URL 만 바꾸고, 실제 socket join/leave 는 아래 sync effect 가 담당.
  // 이렇게 분리해야 사이드바 클릭·딥링크·뒤로/앞으로가 모두 같은 경로를 탄다.
  const handleSelectRoom = useCallback((channelId) => {
    if (channelId === routeChannelId) return
    navigate(`/monitoring/${encodeURIComponent(channelId)}`)
  }, [routeChannelId, navigate])

  // URL :channelId ↔ socket room 동기화.
  // 라우트 변경(클릭/딥링크/뒤로/앞으로/새로고침) 시 일관되게 join/leave.
  useEffect(() => {
    if (routeChannelId) {
      if (routeChannelId !== currentChannelId) joinRoom(routeChannelId)
    } else if (currentChannelId) {
      leaveRoom?.()
    }
  }, [routeChannelId, currentChannelId, joinRoom, leaveRoom])

  // 잘못된 channelId 진입(존재하지 않는 채널) → 대시보드로 replace.
  // 채널 목록 로딩 끝난 시점에만 판정 (loading 중에는 alse-positive 방지).
  useEffect(() => {
    if (!routeChannelId || roomsLoading) return
    if (channels.length === 0) return
    const exists = channels.some(ch => ch.id === routeChannelId)
    if (!exists) navigate('/monitoring', { replace: true })
  }, [routeChannelId, channels, roomsLoading, navigate])

  // Signaling URL — AgentMonitorPanel 이 WS 구독에 사용. (옛 useCaptureAgentStt 는 패널의
  // 자막 Preview / 이벤트 로그 탭이 같은 정보를 제공하므로 제거)
  const signalingWsUrl = currentDetail
    ? (selectedSource === 'backup' ? currentDetail.signalingWsUrlBackup : currentDetail.signalingWsUrlMain)
    : null
  const signalingAccessCode = currentDetail
    ? (selectedSource === 'backup' ? currentDetail.accessCodeBackup : currentDetail.accessCodeMain)
    : null

  // 작업 중인 작업자: work room 의 active worker slot 에 들어있는 사용자만.
  // (role 로 거르면 [작업시작] 로 진입해 작업자로 편입된 admin 이 누락됨 — slot 기준이어야
  // monitoring-only admin 은 빼고 실제 작업자 admin 은 포함된다.)
  const stenographers = [...workParticipants]
    .filter(p => workActiveWorkerUserIds.includes(p.userId))
    .sort((a, b) => String(a.userId).localeCompare(String(b.userId)))

  // 선택된 탭(activeSchedule)의 work room 자동 구독
  useEffect(() => {
    const sid = activeSchedule?.id || null
    if (sid) {
      if (workCurrentScheduleId !== sid) joinWorkRoom(sid)
    } else if (workCurrentScheduleId) {
      leaveWorkRoom()
    }
  }, [activeSchedule, workCurrentScheduleId, joinWorkRoom, leaveWorkRoom])

  const stenographerDrafts = workDrafts

  const [caActionLoading, setCaActionLoading] = useState(null)

  const handleToggleSTT = async () => {
    const next = !(caSttStatus?.enabled)
    setCaActionLoading('stt')
    try {
      await caToggleSTT(next)
      // STT OFF → 자동송출 / 폐쇄자막 감지 도 agent 측 applyGatesOffOnSttDown 으로 함께 OFF (WS 로 자동 반영).
    } catch (e) { console.error('STT 토글 실패:', e) }
    finally { setCaActionLoading(null) }
  }

  const handleToggleEmergency = async () => {
    const next = !(caStatus?.emergencyBroadcast)
    setCaActionLoading('emergency')
    try { await caToggleEmergency(next) } catch (e) { console.error('자동송출 토글 실패:', e) }
    finally { setCaActionLoading(null) }
  }

  const handleToggleBreakingNews = async () => {
    const next = !caBreakingNewsEnabled
    setCaActionLoading('breakingNews')
    try { await caToggleBreakingNews(next) } catch (e) { console.error('속보 감지 토글 실패:', e) }
    finally { setCaActionLoading(null) }
  }

  const handleToggleCaptionBroadcast = async () => {
    const next = !caCaptionBroadcastEnabled
    setCaActionLoading('captionBroadcast')
    try { await caToggleCaptionBroadcast(next) } catch (e) { console.error('폐쇄자막 송출 감지 토글 실패:', e) }
    finally { setCaActionLoading(null) }
  }

  const handleToggleRecording = async () => {
    if (!activeSchedule?.id) return  // 편성된 스케줄 없으면 녹화 토글 자체를 무시
    const next = !(caRecordingStatus?.recording)
    setCaActionLoading('recording')
    try { await caToggleRecording(next) } catch (e) { console.error('녹화 토글 실패:', e) }
    finally { setCaActionLoading(null) }
  }


  return (
    <div className="wrm-page">
      <header className="wrm-header">
        <h1>모니터링</h1>
      </header>

      <div className="wrm-content">
        {/* Center: Room detail (좌측 채널 목록 사이드바는 제거됨 — 대시보드/즐겨찾기 사이드바로 일원화) */}
        <div className="wrm-detail">
          {dashboardMode ? (
            <MonitoringTabs
              rooms={rooms}
              channels={channels}
              channelDetails={channelDetails}
              channelHealthMap={channelHealthMap}
              channelProgramMap={channelProgramMap}
              previewEnabled={previewEnabled}
              onTogglePreview={handleTogglePreview}
              getChannelName={getChannelName}
              onSelectChannel={handleSelectRoom}
              setChannelHealthMap={setChannelHealthMap}
              onUpdateChannelDescription={handleUpdateChannelDescription}
            />
          ) : !currentChannelId ? (
            <div className="wrm-placeholder">
              왼쪽에서 채널을 선택하세요
            </div>
          ) : (
            <>
              <div className="wrm-detail-header">
                {/* 이전 페이지로 — 브라우저 history 뒤로 (없으면 /monitoring 으로 fallback) */}
                <button
                  type="button"
                  className="wrm-detail-back-btn"
                  onClick={() => {
                    if (window.history.length > 1) navigate(-1)
                    else navigate('/monitoring')
                  }}
                  title="이전 페이지로"
                  aria-label="이전 페이지로"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </button>
                {/* 자막 미송출 / 속보 탐지 알림 배지 — 채널명 앞에 강조 노출 */}
                {(() => {
                  const v = channelHealthMap[currentChannelId]?.[selectedSource]
                  const f = v?.faults?.subtitle_not_emitted
                  const subtitleAlert = !!f?.active
                  const breakingAlert = !!v?.breakingNewsConfirmed
                  if (!subtitleAlert && !breakingAlert) return null
                  const formatDur = (ms) => {
                    if (typeof ms !== 'number' || ms <= 0) return ''
                    const s = Math.round(ms / 1000)
                    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
                  }
                  return (
                    <>
                      {subtitleAlert && (
                        <span className="wrm-detail-alert subtitle" title="자막 송출 두절 (caption_broadcast 모니터링)">
                          🚨 자막 미송출 {formatDur(f.durationMs)}
                        </span>
                      )}
                      {breakingAlert && (
                        <span className="wrm-detail-alert breaking" title="속보/특보 탐지 (breaking_news LLM consensus 확정)">
                          📢 속보/특보 탐지
                        </span>
                      )}
                    </>
                  )
                })()}
                <span className="wrm-detail-title">
                  {getChannelName(currentChannelId)}
                </span>
                {/* 채널 상세 폴링 주기 select — useCaptureAgent 의 갱신 속도 제어 */}
                <RefreshIntervalSelect
                  value={detailPollMs}
                  onChange={setDetailPollMs}
                  options={[1000, 2000, 5000, 10000, 30000]}
                  title="Agent 상태 갱신 주기"
                />
                {/* 메인/백업 선택은 좌측 채널 목록의 항목 안에서 — 여기는 현재 선택된 source 라벨만 표시.
                    backup URL 자체가 없는 채널은 라벨도 생략 (단일 source 자명). */}
                {currentDetail?.signalingWsUrlBackup && (
                  <span className={`wrm-detail-source-label ${selectedSource}`}
                        title="좌측 채널 목록에서 변경">
                    {selectedSource === 'backup' ? '백업' : '메인'}
                  </span>
                )}
                {chatMessages.length > 0 && (() => {
                  const latestChat = chatMessages[chatMessages.length - 1]
                  return (
                    <div
                      className={`wrm-chat-preview${unreadCount > 0 ? ' has-unread' : ''}`}
                      onClick={() => { setChatOpen(true); setUnreadCount(0) }}
                      title={`${latestChat.userName}: ${latestChat.message}`}
                    >
                      <span className="wrm-chat-preview-sender">{latestChat.userName}</span>
                      <span className="wrm-chat-preview-text">{latestChat.message}</span>
                      <span className="wrm-chat-preview-time">
                        {new Date(latestChat.timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  )
                })()}
                {/* 채팅 버튼은 화면 우측하단 floating FAB 으로 이동 (아래 .wrm-chat-fab 참조).
                    헤더에는 위 wrm-chat-preview 만 남아 최근 메시지 inline 노출. */}
                {captureAgentUrl && (
                  <div className="wrm-detail-actions">
                    <button
                      type="button"
                      className={`wrm-detail-action-btn monitoring-video${videoSource === 'monitoring' ? ' on' : ''}`}
                      onClick={() => setVideoSourceByChannel(prev => ({
                        ...prev,
                        [currentChannelId]: videoSource === 'monitoring' ? 'main' : 'monitoring',
                      }))}
                      disabled={!monitoringVideoAvailable}
                      title={monitoringVideoAvailable
                        ? '영상 소스 전환: 메인 영역 ↔ 모니터링 영역'
                        : '모니터링 송출이 활성화된 WebRTC 채널에서만 사용 가능'}
                    >
                      {videoSource === 'monitoring' ? '모니터링 영상 ON' : '모니터링 영상 OFF'}
                    </button>
                    <button
                      type="button"
                      className={`wrm-detail-action-btn ai-eval${aiEvalActive ? ' on' : ''}`}
                      onClick={handleToggleAiEval}
                      disabled={aiEvalLoading}
                      title="AI 품질 평가 기록 시작/종료 (구간 STT·LLM 로그를 DB에 저장)"
                    >
                      {aiEvalLoading ? '...' : (aiEvalActive ? '평가 종료' : '평가 시작')}
                    </button>
                    <button
                      type="button"
                      className={`wrm-detail-action-btn${caSttStatus?.enabled ? ' on' : ''}`}
                      onClick={handleToggleSTT}
                      disabled={!caConnected || caActionLoading === 'stt'}
                      title="STT 토글 (OFF 시 자동송출/폐쇄자막 감지도 함께 OFF)"
                    >
                      {caActionLoading === 'stt' ? '...' : (caSttStatus?.enabled ? 'STT ON' : 'STT OFF')}
                    </button>
                    <button
                      type="button"
                      className={`wrm-detail-action-btn breaking-news${caBreakingNewsEnabled ? ' on' : ''}`}
                      onClick={handleToggleBreakingNews}
                      disabled={!caConnected || caActionLoading === 'breakingNews'}
                      title="긴급 속보/특보 모니터링 토글 (LLM 모니터 내 다른 서비스와 독립)"
                    >
                      {caActionLoading === 'breakingNews' ? '...' : (caBreakingNewsEnabled ? '속보/특보 감지 ON' : '속보/특보 감지 OFF')}
                    </button>
                    <button
                      type="button"
                      className={`wrm-detail-action-btn caption-broadcast${caCaptionBroadcastEnabled ? ' on' : ''}`}
                      onClick={handleToggleCaptionBroadcast}
                      disabled={!caConnected || caActionLoading === 'captionBroadcast'}
                      title="폐쇄자막 송출 감지 토글 (ON 시 카테고리/자막필요 판별도 함께 동작 + STT 자동 ON)"
                    >
                      {caActionLoading === 'captionBroadcast' ? '...' : (caCaptionBroadcastEnabled ? '폐쇄자막 감지 ON' : '폐쇄자막 감지 OFF')}
                    </button>
                    <button
                      type="button"
                      className={`wrm-detail-action-btn emergency${caStatus?.emergencyBroadcast ? ' on' : ''}`}
                      onClick={handleToggleEmergency}
                      disabled={!caConnected || caActionLoading === 'emergency'}
                      title="자동송출 토글 — ON 시 카테고리/자막필요/자막교정 LLM 동작 + STT 자동 ON"
                    >
                      {caActionLoading === 'emergency' ? '...' : (caStatus?.emergencyBroadcast ? '자동송출 ON' : '자동송출 OFF')}
                    </button>
                    <button
                      type="button"
                      className={`wrm-detail-action-btn recording${caRecordingStatus?.recording ? ' on' : ''}`}
                      onClick={handleToggleRecording}
                      disabled={!caConnected || caActionLoading === 'recording' || !activeSchedule?.id}
                      title={!activeSchedule?.id
                        ? '편성된 스케줄이 없어 녹화를 사용할 수 없습니다'
                        : (caRecordingStatus?.currentFile
                            ? `녹화중: ${caRecordingStatus.currentFile}`
                            : '녹화 토글 (서버측 파일 저장)')}
                    >
                      {caActionLoading === 'recording' ? '...' : (caRecordingStatus?.recording ? '녹화 ON' : '녹화 OFF')}
                    </button>
                    <button
                      type="button"
                      className="wrm-detail-action-btn media"
                      onClick={() => setRecordingsModalOpen(true)}
                      disabled={!currentChannelCode}
                      title={currentChannelCode ? '녹화된 영상 목록' : '채널 코드 없음'}
                    >
                      녹화영상
                    </button>
                    {/* 자막미송출 fault 알림은 헤더 채널명 앞 .wrm-detail-alert 배지로 이동됨 */}
                    <button
                      type="button"
                      className="wrm-detail-action-btn work-start push-right"
                      onClick={() => {
                        if (!routeChannelId || !activeSchedule?.id) return
                        // 대시보드 [채널 바로가기] 와 동일한 named window + 사이즈 — noopener 를
                        // 쓰면 새 탭이 별도 browsing context group 으로 분리되어 sessionStorage
                        // (client-active-user) 가 상속되지 않아 로그인 화면이 뜬다. 같은 React 앱
                        // 으로 진입하는 경우 noopener/noreferrer 를 붙이지 않아야 한다.
                        const url = `/channel/${encodeURIComponent(routeChannelId)}/work?scheduleId=${encodeURIComponent(activeSchedule.id)}`
                        const w = window.open(url, 'webfos-work', 'width=1600,height=900')
                        if (w) w.focus()
                      }}
                      disabled={!routeChannelId || !activeSchedule?.id}
                      title={
                        !activeSchedule?.id
                          ? '선택된 편성이 없어 작업실에 진입할 수 없습니다 (방송중/다음 탭 확인)'
                          : '작업실 페이지 열기 (새 창)'
                      }
                    >
                      작업참여
                    </button>
                    <button
                      type="button"
                      className="wrm-detail-action-btn remote"
                      onClick={() => {
                        if (!agentDirectUrl || !captureAgentCode) return
                        const base = agentDirectUrl.replace(/\/$/, '')
                        const url = `${base}/remote.html?code=${encodeURIComponent(captureAgentCode)}`
                        window.open(url, '_blank', 'noopener,noreferrer')
                      }}
                      disabled={!agentDirectUrl || !captureAgentCode}
                      title={
                        !agentDirectUrl || !captureAgentCode
                          ? 'Signaling HTTP URL 또는 Access Code 가 채널에 설정돼 있지 않습니다'
                          : '원격제어 페이지 열기 (새 창)'
                      }
                    >
                      원격제어
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        className="wrm-detail-action-btn config"
                        onClick={() => {
                          if (!agentDirectUrl || !captureAgentCode) return
                          const base = agentDirectUrl.replace(/\/$/, '')
                          const url = `${base}/config.html?code=${encodeURIComponent(captureAgentCode)}`
                          window.open(url, '_blank', 'noopener,noreferrer')
                        }}
                        disabled={!agentDirectUrl || !captureAgentCode}
                        title={
                          !agentDirectUrl || !captureAgentCode
                            ? '환경설정 URL 또는 Access Code 가 채널에 설정돼 있지 않습니다'
                            : '채널 에이전트 환경설정 (새 창)'
                        }
                      >
                        환경설정
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="wrm-ca-summary-bar">
                <span className={`wrm-ca-sum-item${!connected ? ' disconnected' : ''}`}>
                  <span className={`wrm-ca-sum-dot${connected ? ' ok' : ' bad'}`} />
                  API {connected ? '연결됨' : '끊김'}
                </span>
                {(() => {
                  const caOnline = !!caStatus
                  const disCls = caOnline ? '' : ' disconnected'
                  return (
                    <>
                      <span className={`wrm-ca-sum-item${disCls}`}>
                        <span className={`wrm-ca-sum-dot${caOnline ? (caStatus.running ? ' ok' : ' off') : ' bad'}`} />
                        송출 Agent {caOnline ? (caStatus.running ? '실행중' : '중지') : '-'}
                      </span>
                      <span className={`wrm-ca-sum-item${disCls}`}>
                        <span className={`wrm-ca-sum-dot${caOnline ? (caStatus.videoHealthy ? ' ok' : ' bad') : ' bad'}`} />
                        비디오{caOnline ? '' : ' -'}
                      </span>
                      <span className={`wrm-ca-sum-item${disCls}`}>
                        <span className={`wrm-ca-sum-dot${caOnline ? (caStatus.audioHealthy ? ' ok' : ' bad') : ' bad'}`} />
                        오디오{caOnline ? '' : ' -'}
                      </span>
                      <span className={`wrm-ca-sum-item${disCls}`} title="STT 동작 상태 (자동송출/폐쇄자막 감지 토글이 자동 관리)">
                        <span className={`wrm-ca-sum-dot${caOnline ? (caSttStatus?.enabled ? ' ok' : ' off') : ' bad'}`} />
                        STT {caOnline ? (caSttStatus?.enabled ? 'ON' : 'OFF') : '-'}
                      </span>
                      <span className={`wrm-ca-sum-item${disCls}`} title="현재 연결된 viewer 수">
                        <svg className="wrm-ca-sum-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                        </svg>
                        피어 {caOnline ? (caStatus.peers ?? 0) : '-'}
                      </span>
                      <span className="wrm-ca-sum-chip" title="프로필">
                        {caOnline
                          ? (caStatus.profile
                              ? (/p\d+$/i.test(caStatus.profile) ? `${caStatus.profile}fps` : caStatus.profile)
                              : '-')
                          : '-'}
                      </span>
                      <span className="wrm-ca-sum-metrics">
                        <span className={`wrm-ca-sum-metric ${caHealth ? metricLevel(caHealth.cpuPercent) : 'disconnected'}`}>
                          CPU {caHealth ? `${Math.round(caHealth.cpuPercent)}%` : '-'}
                        </span>
                        <span className={`wrm-ca-sum-metric ${caHealth ? metricLevel(caHealth.memoryPercent) : 'disconnected'}`}>
                          RAM {caHealth ? `${Math.round(caHealth.memoryPercent)}%` : '-'}
                        </span>
                        <span className={`wrm-ca-sum-metric ${caHealth ? metricLevel(caHealth.diskPercent) : 'disconnected'}`}>
                          DISK {caHealth ? `${Math.round(caHealth.diskPercent)}%` : '-'}
                        </span>
                      </span>
                    </>
                  )
                })()}
              </div>

              {error && <div className="wrm-error">{error}</div>}

              {/* Schedule Info */}
              <div className="wrm-schedule-bar">
                <div className="wrm-schedule-tabs">
                  <button
                    type="button"
                    className={`wrm-schedule-tab on-air${monitorTab === 'current' ? ' active' : ''}`}
                    onClick={() => setMonitorTab('current')}
                    disabled={!currentSchedule}
                  >
                    <span className="wrm-schedule-badge on-air">방송중</span>
                    {currentSchedule ? (
                      <>
                        <span className="wrm-schedule-name">{currentSchedule.program_name}</span>
                        <span className="wrm-schedule-time">
                          {currentSchedule.start_time || '미정'} ~ {currentSchedule.end_time || '미정'}
                        </span>
                      </>
                    ) : (
                      <span className="wrm-schedule-name wrm-schedule-empty">편성 없음</span>
                    )}
                  </button>
                  <button
                    type="button"
                    className={`wrm-schedule-tab next${monitorTab === 'next' ? ' active' : ''}`}
                    onClick={() => setMonitorTab('next')}
                    disabled={!nextSchedule}
                  >
                    <span className="wrm-schedule-badge next">다음</span>
                    {nextSchedule ? (
                      <>
                        <span className="wrm-schedule-name">{nextSchedule.program_name}</span>
                        <span className="wrm-schedule-time">
                          {nextSchedule.start_time || '미정'} ~ {nextSchedule.end_time || '미정'}
                        </span>
                      </>
                    ) : (
                      <span className="wrm-schedule-name wrm-schedule-empty">다음 편성 없음</span>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  className="wrm-schedule-refresh"
                  onClick={loadSchedules}
                  title="편성 새로고침"
                >
                  ↻
                </button>
              </div>

              {/* Video + Participants */}
              <div className="wrm-media-row">
                <div className="wrm-video-panel">
                  <div className="wrm-video-container">
                    <video ref={videoRef} autoPlay playsInline muted={videoMuted} />
                    {!currentDetail?.signalingWsUrlMain && (
                      <div className="wrm-video-placeholder">Signaling WS URL이 없습니다</div>
                    )}
                    <button
                      type="button"
                      className="wrm-mute-btn"
                      onClick={() => setVideoMuted(m => !m)}
                      title={videoMuted ? '음소거 해제' : '음소거'}
                      aria-label={videoMuted ? '음소거 해제' : '음소거'}
                    >
                      {videoMuted ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                          <line x1="23" y1="9" x2="17" y2="15" />
                          <line x1="17" y1="9" x2="23" y2="15" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                {/* Participants (height matches video) */}
                <div className="wrm-side-panel">
                  <div className="wrm-section wrm-participants-section">
                    <div className="wrm-section-title">참가자 ({participants.length})</div>
                    <div className="wrm-participant-list">
                      {participants.length === 0 && (
                        <div className="wrm-empty">참가자가 없습니다</div>
                      )}
                      {participants.map(p => {
                        const badge = STATUS_LABELS[p.status] || { label: p.status, className: '' }
                        return (
                          <div key={p.userId} className="wrm-participant">
                            <NetworkBadge net={p.roleCode !== 'admin' ? p.network : null} />
                            <span className="wrm-participant-name">
                              {p.name}
                              {p.userId === user?.id && <span className="wrm-me-badge">나</span>}
                            </span>
                            <span className="wrm-participant-role">{p.roleCode || ''}</span>
                            <span className={`wrm-participant-status ${badge.className}`}>
                              {badge.label}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  {activeSchedule && (
                    <div className="wrm-steno-drafts">
                      {stenographers.length === 0 && (
                        <div className="wrm-steno-empty">작업 중인 작업자가 없습니다</div>
                      )}
                      {stenographers.map(p => (
                        <div
                          key={p.userId}
                          className={`wrm-steno-card${workTurnHolderUserId === p.userId ? ' is-turn' : ''}`}
                        >
                          <div className="wrm-steno-card-header">
                            <span className="wrm-steno-card-name">
                              {p.name}
                              {workTurnHolderUserId === p.userId && (
                                <span className="wrm-steno-turn-badge">턴</span>
                              )}
                            </span>
                            <span className={`wrm-steno-card-status ${p.status === '준비완료' ? 'ready' : ''}`}>
                              {p.status || ''}
                            </span>
                          </div>
                          <div className="wrm-steno-card-body">
                            {stenographerDrafts[p.userId]
                              ? stenographerDrafts[p.userId]
                              : <span className="wrm-steno-empty">대기 중...</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 에이전트 모니터링 인라인 패널 — LLM 카드 + STT 이벤트/문장/교정/장애 탭 +
                  자막 Preview/판별 히스토리/이미지 처리 탭. 영상은 위 비디오 플레이어가
                  이미 보여주므로 패널에는 별도 video cell 없음.
                  ★ 스크롤은 이 wrapper 안에서만 발생 — 상단 영역 (헤더/요약/일정/비디오) 은
                     wrm-detail 의 flex 자식으로 고정되어 항상 보임. */}
              <div className="wrm-agent-panel-scroll">
                {captureAgentUrl && signalingWsUrl && (
                  <AgentMonitorPanel
                    httpBase={captureAgentUrl}
                    wsUrl={signalingWsUrl}
                    accessCode={signalingAccessCode}
                    sourceVariant={selectedSource}
                    channelId={currentChannelId}
                    /* 헤더 토글의 useCaptureAgent WS 상태를 직접 주입 — AgentMonitorPanel 의
                       useAgentMonitorSocket 내부 state 와 무관하게, 헤더와 panel 의 dim 동기 보장. */
                    emergencyBroadcastOverride={caStatus ? !!caStatus.emergencyBroadcast : undefined}
                    captionBroadcastOverride={caConfig ? caConfig.monitor?.caption_broadcast_enabled !== false : undefined}
                    breakingNewsOverride={caConfig ? caConfig.monitor?.breaking_news_enabled !== false : undefined}
                  />
                )}
              </div>
            </>
          )}
        </div>


        {/* Recordings Modal */}
        {recordingsModalOpen && currentChannelCode && (
          <RecordingsModal
            channelCode={currentChannelCode}
            channelName={getChannelName(currentChannelId)}
            agentBaseUrl={captureAgentUrl}
            agentAccessCode={captureAgentCode}
            onClose={() => setRecordingsModalOpen(false)}
          />
        )}

        {/* 채팅 FAB — 화면 우측하단 고정. 채널 선택 + 모달 닫힌 상태에서만 노출.
            unread 가 있으면 우상단에 빨간 카운트 배지. 클릭 시 모달 열고 unread 리셋. */}
        {currentChannelId && !chatOpen && (
          <button
            type="button"
            className={`wrm-chat-fab${unreadCount > 0 ? ' has-unread' : ''}`}
            onClick={() => { setChatOpen(true); setUnreadCount(0) }}
            title="채팅 열기"
            aria-label="채팅 열기"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            {unreadCount > 0 && (
              <span className="wrm-chat-fab-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
            )}
          </button>
        )}

        {/* Chat Modal */}
        {chatOpen && currentChannelId && (
          <div className="wrm-chat-modal-overlay" onClick={() => setChatOpen(false)}>
            <div className="wrm-chat-modal" onClick={e => e.stopPropagation()}>
              <div className="wrm-chat-modal-header">
                <span>채팅</span>
                <button onClick={() => setChatOpen(false)}>✕</button>
              </div>
              <div className="wrm-chat-messages">
                {chatMessages.length === 0 && (
                  <div className="wrm-empty">채팅 메시지가 없습니다</div>
                )}
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`wrm-chat-msg${msg.userId === user?.id ? ' mine' : ''}`}>
                    <span className="wrm-chat-sender">{msg.userName}</span>
                    <span className="wrm-chat-text">{msg.message}</span>
                    <span className="wrm-chat-time">
                      {new Date(msg.timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
              <form className="wrm-chat-input" onSubmit={handleSendChat}>
                <input
                  type="text"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  placeholder="메시지 입력..."
                  maxLength={500}
                />
                <button type="submit" disabled={!chatInput.trim() || !connected}>전송</button>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

export default WaitingRoomPage
