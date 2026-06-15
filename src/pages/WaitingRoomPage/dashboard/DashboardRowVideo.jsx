import { useEffect, useMemo, useRef, useState, memo } from 'react'
import Hls from 'hls.js'
import { BroadcastCells, SystemCells } from './StatusCells'
import FavoriteToggle from './FavoriteToggle'

// 영상 init/cleanup 로직은 DashboardTileVideo 와 동일 패턴 (inline 복제 — 후속에 hook 추출 검토).
// react-window 가 viewport 밖 row 를 unmount → 이 컴포넌트의 useEffect cleanup 이 자동 호출되어
// HLS instance / WebSocket / RTCPeerConnection 정리.

function buildStreamUrl(detail, variant) {
  if (!detail) return null
  const rawUrl = variant === 'backup' ? detail.signalingWsUrlBackup : detail.signalingWsUrlMain
  const accessCode = variant === 'backup' ? detail.accessCodeBackup : detail.accessCodeMain
  if (!rawUrl) return null
  if (!accessCode) return rawUrl
  return `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}code=${encodeURIComponent(accessCode)}`
}

function hasVariantUrl(detail, variant) {
  if (!detail) return false
  return variant === 'backup' ? !!detail.signalingWsUrlBackup : !!detail.signalingWsUrlMain
}

function formatFaultDuration(ms) {
  if (typeof ms !== 'number' || ms <= 0) return ''
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${s % 60}s`
}

// react-window 2.x 의 List 가 호출하는 row 컴포넌트.
// props 는 { index, style, ...rowProps } 형태로 spread 됨.
function DashboardRowVideo({
  index, style, ariaAttributes,
  items, channelDetails, channelHealthMap, channelProgramMap,
  favorites, onToggleFavorite,
  previewEnabled,
  onToggleAction, actionLoadingByChannel,
  onSelectChannel, getChannelName,
  issuedSet, onDismissIssue,
}) {
  const r = items[index]
  if (!r) return <div style={style} />

  const channelId = r.channelId
  const channelName = getChannelName ? getChannelName(channelId) : (r.channelName || channelId)
  const detail = channelDetails[channelId]
  const health = channelHealthMap[channelId]
  const program = channelProgramMap?.[channelId] || null
  const favorited = favorites.has(channelId)
  const actionLoadingSet = actionLoadingByChannel[channelId]

  const videoRef = useRef(null)
  const hlsRef = useRef(null)
  const pcRef = useRef(null)
  const wsRef = useRef(null)

  const mainOnline = !!health?.main?.online
  const backupOnline = !!health?.backup?.online
  const mainAvailable = hasVariantUrl(detail, 'main')
  const backupAvailable = hasVariantUrl(detail, 'backup')

  const defaultVariant = useMemo(() => {
    if (mainOnline) return 'main'
    if (backupOnline) return 'backup'
    if (mainAvailable) return 'main'
    if (backupAvailable) return 'backup'
    return 'main'
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [variant, setVariant] = useState(defaultVariant)

  const url = buildStreamUrl(detail, variant)
  const sourceType = detail?.sourceType

  useEffect(() => {
    const video = videoRef.current
    const cleanup = () => {
      if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null }
      if (pcRef.current) { pcRef.current.close(); pcRef.current = null }
      if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
        wsRef.current.close()
      }
      wsRef.current = null
      try {
        if (video) {
          video.srcObject = null
          video.src = ''
          video.removeAttribute('src')
        }
      } catch { /* noop */ }
    }
    if (!video || !detail || !url || !previewEnabled) return cleanup

    if (sourceType === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: false, liveSyncDurationCount: 3, maxBufferLength: 6 })
        hls.loadSource(url)
        hls.attachMedia(video)
        hls.on(Hls.Events.MANIFEST_PARSED, () => { video.play().catch(() => {}) })
        hlsRef.current = hls
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url
        video.play().catch(() => {})
      }
    } else if (sourceType === 'whip') {
      try {
        const ws = new WebSocket(url)
        wsRef.current = ws
        ws.onmessage = async (event) => {
          let msg
          try { msg = JSON.parse(event.data) } catch { return }
          if (msg.type === 'offer') {
            const pc = new RTCPeerConnection({
              iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
            })
            pcRef.current = pc
            pc.ontrack = (e) => {
              video.srcObject = e.streams[0] || new MediaStream([e.track])
              video.play().catch(() => {})
            }
            pc.onicecandidate = (e) => {
              if (e.candidate && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                  type: 'candidate',
                  candidate: e.candidate.candidate,
                  mid: e.candidate.sdpMid,
                }))
              }
            }
            try {
              await pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp })
              const answer = await pc.createAnswer()
              await pc.setLocalDescription(answer)
              ws.send(JSON.stringify({ type: 'answer', sdp: answer.sdp }))
            } catch (err) {
              console.warn('[Row] WHIP negotiation failed', err)
            }
          } else if (msg.type === 'candidate' && pcRef.current) {
            try {
              await pcRef.current.addIceCandidate({
                candidate: msg.candidate,
                sdpMid: msg.mid || '0',
              })
            } catch { /* noop */ }
          }
        }
      } catch (e) {
        console.warn('[Row] WHIP WS error', e)
      }
    }
    return cleanup
  }, [sourceType, url, detail, previewEnabled])

  const hasPreview = !!url && (sourceType === 'hls' || sourceType === 'whip')

  const stopAndRun = (fn) => (e) => { e.stopPropagation(); fn() }

  const activeVariantAvailable = variant === 'backup' ? backupAvailable : mainAvailable
  const activeVariantHealth = variant === 'backup' ? health?.backup : health?.main

  // 알림 (카드와 동일 — 외곽 강조 + 채널명 옆 미니 배지)
  const sf = (v) => v?.faults?.subtitle_not_emitted
  const subtitleFault = sf(health?.main)?.active ? sf(health?.main)
                      : sf(health?.backup)?.active ? sf(health?.backup)
                      : null
  const subtitleAlert = !!subtitleFault?.active
  const breakingAlert = !!(health?.main?.breakingNewsConfirmed || health?.backup?.breakingNewsConfirmed)
  const alertClass = subtitleAlert ? ' alert-subtitle'
                   : breakingAlert ? ' alert-breaking'
                   : ''

  const isIssued = issuedSet ? issuedSet.has(channelId) : false

  return (
    <div
      style={style}
      className={`wrm-broadcast-row${alertClass}`}
      onClick={() => onSelectChannel?.(channelId)}
      {...(ariaAttributes || {})}
    >
      <div className="wrm-broadcast-row-variant" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`wrm-tile-variant-btn${variant === 'main' ? ' active' : ''}`}
          disabled={!mainAvailable}
          onClick={stopAndRun(() => setVariant('main'))}
          title={`Main${mainOnline ? ' (online)' : ''}`}
        >M</button>
        <button
          type="button"
          className={`wrm-tile-variant-btn${variant === 'backup' ? ' active' : ''}`}
          disabled={!backupAvailable}
          onClick={stopAndRun(() => setVariant('backup'))}
          title={`Backup${backupOnline ? ' (online)' : ''}`}
        >B</button>
      </div>
      <div className="wrm-broadcast-row-video">
        <video ref={videoRef} muted autoPlay playsInline />
        {!previewEnabled && <div className="wrm-dashboard-tile-video-ph">영상 꺼짐</div>}
        {previewEnabled && !detail && <div className="wrm-dashboard-tile-video-ph">로딩중...</div>}
        {previewEnabled && detail && !hasPreview && <div className="wrm-dashboard-tile-video-ph">프리뷰 없음</div>}
      </div>
      <FavoriteToggle favorited={favorited} onToggle={onToggleFavorite ? (next) => onToggleFavorite(channelId, next) : undefined} className="wrm-tile-fav" />
      <div className="wrm-broadcast-row-name">
        <span className="wrm-broadcast-row-name-text">{channelName}</span>
        {subtitleAlert && (
          <span className="wrm-tile-alert-item subtitle" title="자막 송출 두절">
            🚨 자막 미송출 {formatFaultDuration(subtitleFault.durationMs)}
          </span>
        )}
        {breakingAlert && (
          <span className="wrm-tile-alert-item breaking" title="속보/특보 탐지">
            📢 속보/특보
          </span>
        )}
      </div>
      <div className="wrm-broadcast-row-cells" onClick={(e) => e.stopPropagation()}>
        <BroadcastCells
          available={activeVariantAvailable}
          health={activeVariantHealth}
          onToggleAction={onToggleAction ? (action, next) => onToggleAction(channelId, variant, action, next) : null}
          actionLoadingSet={actionLoadingSet}
        />
      </div>
      <div className="wrm-broadcast-row-system" onClick={(e) => e.stopPropagation()}>
        <SystemCells
          available={activeVariantAvailable}
          health={activeVariantHealth}
          layout="row"
        />
      </div>
      <div className="wrm-broadcast-row-foot">
        <span className="wrm-broadcast-row-peers">👥 {r.participantCount || 0}</span>
        {isIssued && onDismissIssue && (
          <button
            type="button"
            className="wrm-tile-dismiss"
            onClick={stopAndRun(() => onDismissIssue(channelId))}
            title="이슈 표시 해제"
            aria-label="이슈 표시 해제"
          >✕</button>
        )}
      </div>
    </div>
  )
}

export default memo(DashboardRowVideo)
