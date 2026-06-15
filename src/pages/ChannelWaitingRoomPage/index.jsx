import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Hls from 'hls.js'
import { useAuth } from '../../contexts/AuthContext'
import { useWaitingRoomCtx } from '../../contexts/userView/WaitingRoomContext'
import { useChannelPrograms } from '../../hooks/userView/useChannelPrograms'
import { getChannelDetail } from '../../api/waitingRoomApi'
import { CaptureAgentHealthBar } from '../../components/UserView/CaptureAgentHealthBar'
import './styles.css'

function formatTimeRange(schedule) {
  if (!schedule) return ''
  const start = (schedule.start_time || '').slice(0, 5)
  const end = schedule.is_end_undetermined ? '미정' : (schedule.end_time || '').slice(0, 5)
  return `${start} ~ ${end}`
}

function ProgramCard({ schedule, variant, onStart }) {
  const isCurrent = variant === 'current'
  if (!schedule) {
    return (
      <div className={`wr-program-card wr-program-card-${variant} wr-program-card-empty`}>
        <span className={`wr-program-badge wr-program-badge-${variant}`}>
          {isCurrent ? '방송중' : '다음 방송'}
        </span>
        <div className="wr-program-empty">
          {isCurrent ? '현재 방송 중인 프로그램이 없습니다' : '예정된 다음 프로그램이 없습니다'}
        </div>
      </div>
    )
  }
  return (
    <div className={`wr-program-card wr-program-card-${variant}`}>
      <span className={`wr-program-badge wr-program-badge-${variant}`}>
        {isCurrent ? '방송중' : '다음 방송'}
      </span>
      <span className="wr-program-time">{formatTimeRange(schedule)}</span>
      <div
        className="wr-program-name"
        title={schedule.description || undefined}
      >
        {schedule.program_name || '(프로그램명 미지정)'}
      </div>
      <button className="wr-program-start-btn" onClick={() => onStart(schedule)}>
        작업 시작 →
      </button>
    </div>
  )
}

function classifyNetworkQuality({ rttMs, lossPct }) {
  if (rttMs == null && lossPct == null) return 'unknown'
  if ((lossPct ?? 0) >= 3 || (rttMs ?? 0) >= 200) return 'poor'
  if ((lossPct ?? 0) >= 1 || (rttMs ?? 0) >= 100) return 'fair'
  return 'good'
}

const STATUS_LABELS = {
  '대기': { label: '대기', className: 'wr-badge-waiting' },
  '자리비움': { label: '자리비움', className: 'wr-badge-away' },
  '준비완료': { label: '준비완료', className: 'wr-badge-ready' },
}

function ChannelWaitingRoomPage() {
  const { channelId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { participants, chatMessages, error, changeStatus, sendChat, reportNetwork, requestRoomState } = useWaitingRoomCtx()
  const { current: currentProgram, next: nextProgram, refresh: refreshPrograms } = useChannelPrograms(channelId)

  const handleStartWork = useCallback((schedule) => {
    navigate(`/channel/${channelId}/work?scheduleId=${schedule.id}`)
  }, [channelId, navigate])

  const handleBack = useCallback(() => {
    if (window.confirm('대기실을 나가시겠습니까?')) {
      navigate('/dashboard')
    }
  }, [navigate])

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await Promise.all([
        refreshPrograms(),
        getChannelDetail(channelId).then(setChannel).catch(() => {}),
      ])
      requestRoomState()
    } finally {
      setRefreshing(false)
    }
  }, [channelId, refreshPrograms, requestRoomState])

  // Warn on window close / refresh
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [])

  const [channel, setChannel] = useState(null)
  const [channelError, setChannelError] = useState(null)
  const [selectedSource, setSelectedSource] = useState('main')
  const [chatInput, setChatInput] = useState('')
  const [retryTick, setRetryTick] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [muted, setMuted] = useState(true)

  const videoRef = useRef(null)
  const hlsRef = useRef(null)
  const pcRef = useRef(null)
  const wsRef = useRef(null)
  const chatEndRef = useRef(null)

  // Fetch channel detail
  useEffect(() => {
    if (!channelId) return
    getChannelDetail(channelId)
      .then(setChannel)
      .catch(() => setChannelError('채널 정보를 불러올 수 없습니다'))
  }, [channelId])

  // Reset retry tick when channel/source changes
  useEffect(() => {
    setRetryTick(0)
  }, [channel, selectedSource])

  // Video player (HLS / WHIP)
  useEffect(() => {
    if (!channel || !videoRef.current) return

    const isBackup = selectedSource === 'backup' && channel.signalingWsUrlBackup
    const rawUrl = isBackup ? channel.signalingWsUrlBackup : channel.signalingWsUrlMain
    const accessCode = isBackup ? channel.accessCodeBackup : channel.accessCodeMain
    const url = accessCode && rawUrl ? `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}code=${encodeURIComponent(accessCode)}` : rawUrl

    if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null }
    if (pcRef.current) { pcRef.current.close(); pcRef.current = null }
    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) { wsRef.current.close(); wsRef.current = null }

    if (!url) return

    const video = videoRef.current
    video.srcObject = null
    video.src = ''

    let retryTimer = null
    const scheduleRetry = () => {
      if (retryTimer) return
      retryTimer = setTimeout(() => {
        retryTimer = null
        setRetryTick(t => t + 1)
      }, 3000)
    }

    let intentionalClose = false
    let handshakeDone = false

    if (channel.sourceType === 'whip') {
      try {
        const ws = new WebSocket(url)
        wsRef.current = ws

        ws.onclose = () => {
          if (intentionalClose) return
          if (handshakeDone) return
          scheduleRetry()
        }
        ws.onerror = () => {
          if (intentionalClose) return
          scheduleRetry()
        }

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

            pc.onconnectionstatechange = () => {
              const st = pc.connectionState
              if (st === 'failed' || st === 'disconnected' || st === 'closed') {
                if (!intentionalClose) scheduleRetry()
              }
            }

            await pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp })
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            ws.send(JSON.stringify({ type: 'answer', sdp: answer.sdp }))
            handshakeDone = true
          } else if (msg.type === 'candidate' && pcRef.current) {
            await pcRef.current.addIceCandidate({
              candidate: msg.candidate,
              sdpMid: msg.mid || '0'
            })
          }
        }
      } catch (e) {
        console.error('[WaitingRoom] WebSocket 생성 실패:', e.message)
        scheduleRetry()
      }
    } else if (channel.sourceType === 'hls' && Hls.isSupported()) {
      const hls = new Hls()
      hls.loadSource(url)
      hls.attachMedia(video)
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {})
      })
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data?.fatal) scheduleRetry()
      })
      hlsRef.current = hls
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url
      video.play().catch(() => {})
    }

    return () => {
      intentionalClose = true
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
      if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null }
      if (pcRef.current) { pcRef.current.close(); pcRef.current = null }
      if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
        wsRef.current.close()
        wsRef.current = null
      }
    }
  }, [channel, selectedSource, retryTick])

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  const handleSendChat = useCallback((e) => {
    e.preventDefault()
    if (!chatInput.trim()) return
    sendChat(chatInput)
    setChatInput('')
  }, [chatInput, sendChat])

  // Network quality polling
  const lastQualityRef = useRef(null)
  useEffect(() => {
    const id = setInterval(async () => {
      if (document.hidden) return
      const pc = pcRef.current
      if (!pc || pc.connectionState !== 'connected') return

      const stats = await pc.getStats()
      let rttMs = null, jitterMs = null, lossPct = null

      stats.forEach(r => {
        if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') {
          if (typeof r.currentRoundTripTime === 'number') rttMs = r.currentRoundTripTime * 1000
        }
        if (r.type === 'inbound-rtp' && r.kind === 'video') {
          if (typeof r.jitter === 'number') jitterMs = r.jitter * 1000
          const recv = r.packetsReceived || 0
          const lost = r.packetsLost || 0
          if (recv + lost > 0) lossPct = (lost / (recv + lost)) * 100
        }
      })

      const quality = classifyNetworkQuality({ rttMs, lossPct })
      if (quality !== lastQualityRef.current) {
        lastQualityRef.current = quality
        reportNetwork({ quality, rttMs, jitterMs, lossPct })
      }
    }, 2000)
    return () => clearInterval(id)
  }, [reportNetwork])

  if (channelError) {
    return (
      <div className="waiting-room">
        <div className="wr-error">{channelError}</div>
        <button className="wr-back-btn" onClick={() => navigate('/dashboard')}>돌아가기</button>
      </div>
    )
  }

  return (
    <div className="waiting-room">
      {/* Header */}
      <div className="wr-header">
        <h2 className="wr-channel-name">
          {channel?.name ? `${channel.name} · 대기실` : '로딩 중...'}
        </h2>
        <button className="wr-refresh-btn" onClick={handleRefresh} disabled={refreshing}>
          {refreshing ? '갱신 중...' : '새로고침'}
        </button>
        <button className="wr-close-btn" onClick={handleBack}>
          닫기
        </button>
      </div>

      <CaptureAgentHealthBar
        agentHttpBase={selectedSource === 'backup' && channel?.signalingHttpUrlBackup
          ? channel.signalingHttpUrlBackup
          : channel?.signalingHttpUrlMain}
        accessCode={selectedSource === 'backup' && channel?.signalingHttpUrlBackup
          ? channel?.accessCodeBackup
          : channel?.accessCodeMain}
        selectedSource={selectedSource}
        onSourceChange={setSelectedSource}
        hasBackup={!!channel?.signalingWsUrlBackup}
      />

      {error && <div className="wr-error">{error}</div>}

      <div className="wr-content">
        {/* Video Panel */}
        <div className="wr-video-panel">
          <div className="wr-video-container">
            <video ref={videoRef} autoPlay playsInline muted={muted} />
            {!channel?.signalingWsUrlMain && (
              <div className="wr-video-placeholder">Signaling WS URL이 없습니다</div>
            )}
            <button className="wr-mute-btn" onClick={() => setMuted(m => !m)} title={muted ? '음소거 해제' : '음소거'}>
              {muted ? (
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

          <div className="wr-programs">
            <ProgramCard schedule={currentProgram} variant="current" onStart={handleStartWork} />
            <ProgramCard schedule={nextProgram} variant="next" onStart={handleStartWork} />
          </div>
        </div>

        {/* Sidebar */}
        <div className="wr-sidebar">
          <div className="wr-section">
            <h3 className="wr-section-title">참가자 ({participants.length})</h3>
            <div className="wr-participant-list">
              {participants.map(p => {
                const badge = STATUS_LABELS[p.status] || { label: p.status, className: '' }
                return (
                  <div key={p.userId} className="wr-participant">
                    <span className="wr-participant-name">
                      {p.name}
                      {p.userId === user?.id && <span className="wr-me-badge">나</span>}
                    </span>
                    <span className={`wr-participant-status ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                )
              })}
              {participants.length === 0 && (
                <div className="wr-empty">참가자가 없습니다</div>
              )}
            </div>
          </div>

          <div className="wr-section">
            <h3 className="wr-section-title">내 상태</h3>
            <div className="wr-status-buttons">
              {['대기', '자리비움', '준비완료'].map(status => {
                const myStatus = participants.find(p => p.userId === user?.id)?.status
                return (
                  <button
                    key={status}
                    className={`wr-status-btn ${myStatus === status ? 'active' : ''}`}
                    onClick={() => changeStatus(status)}
                  >
                    {status}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="wr-section wr-chat-section">
            <h3 className="wr-section-title">채팅</h3>
            <div className="wr-chat-messages">
              {chatMessages.map((msg, i) => (
                <div key={i} className={`wr-chat-msg ${msg.userId === user?.id ? 'mine' : ''}`}>
                  <span className="wr-chat-sender">{msg.userName}</span>
                  <span className="wr-chat-text">{msg.message}</span>
                  <span className="wr-chat-time">
                    {new Date(msg.timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <form className="wr-chat-input" onSubmit={handleSendChat}>
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="메시지 입력..."
                maxLength={500}
              />
              <button type="submit" disabled={!chatInput.trim()}>전송</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ChannelWaitingRoomPage
