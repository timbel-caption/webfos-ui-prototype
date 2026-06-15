import { useEffect, useRef, useState, useMemo, memo } from 'react'
import Hls from 'hls.js'
import { StatusCells } from './StatusCells'
import FavoriteToggle from './FavoriteToggle'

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

// 영상이 있는 대시보드 카드. 기존 MonitoringDashboardTile 의 비디오/variant 토글/프로그램 영역을 유지하고
// 하단 헬스 영역만 모드(StatusCells)로 교체. 헤더에 즐겨찾기 별 버튼 추가.
//
// 성능 최적화:
//   - React.memo: health / detail / program 등 props 가 동일 참조면 리렌더 skip
//   - IntersectionObserver: viewport 밖이면 HLS/WHIP 연결 cleanup → 가로 스크롤·접힌
//     사이드바에서 영상 자원 절감 (트래픽·CPU·메모리 모두)
function DashboardTileVideo({
  channelName, participantCount, detail, health, program, previewEnabled = true,
  mode = 'system', favorited = false, onToggleFavorite,
  onToggleAction, actionLoadingSet,
  onClick,
  onDismiss,                                            // 있으면 헤더 우측에 ✕ 노출 (이슈 카드 해제용)
  dismissTitle = '이슈 카드 해제',
}) {
  const rootRef = useRef(null)
  const videoRef = useRef(null)
  const hlsRef = useRef(null)
  const pcRef = useRef(null)
  const wsRef = useRef(null)
  // 화면에 보이는지 — 한 번 visible 이 되면 영상 시작, hidden 되면 즉시 cleanup
  const [isVisible, setIsVisible] = useState(false)

  const mainOnline = !!health?.main?.online
  const backupOnline = !!health?.backup?.online
  const mainAvailable = hasVariantUrl(detail, 'main')
  const backupAvailable = hasVariantUrl(detail, 'backup')

  // 기본값: main 헬스가 OK이거나 main만 존재하면 main, 아니면 backup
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

    if (!video || !detail || !url || !previewEnabled || !isVisible) return cleanup

    if (sourceType === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: false,
          liveSyncDurationCount: 3,
          maxBufferLength: 6,
        })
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
              console.warn('[Tile] WHIP negotiation failed', err)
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
        console.warn('[Tile] WHIP WS error', e)
      }
    }

    return cleanup
  }, [sourceType, url, detail, previewEnabled, isVisible])

  // IntersectionObserver — viewport 안일 때만 영상 시작. 밖으로 나가면 즉시 정지.
  // rootMargin 100px: 스크롤 가까이 다가오면 미리 시작해 첫 프레임 지연 완화.
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true)  // 구형 브라우저: 항상 활성
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) setIsVisible(e.isIntersecting)
      },
      { root: null, rootMargin: '100px', threshold: 0.01 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const hasPreview = !!url && (sourceType === 'hls' || sourceType === 'whip')

  const stopAndRun = (fn) => (e) => {
    e.stopPropagation()
    fn()
  }

  const activeVariantAvailable = variant === 'backup' ? backupAvailable : mainAvailable
  const activeVariantHealth = variant === 'backup' ? health?.backup : health?.main

  // ── 알림 상태: variant 무관, main/backup 중 어느 쪽이든 active 면 강조 ──
  const sf = (v) => v?.faults?.subtitle_not_emitted
  const subtitleFault = sf(health?.main)?.active ? sf(health?.main)
                      : sf(health?.backup)?.active ? sf(health?.backup)
                      : null
  const subtitleAlert = !!subtitleFault?.active
  const breakingAlert = !!(health?.main?.breakingNewsConfirmed || health?.backup?.breakingNewsConfirmed)
  // 외곽 강조: 빨강 우선 (자막미송출 ▸ 속보)
  const alertClass = subtitleAlert ? ' alert-subtitle'
                   : breakingAlert ? ' alert-breaking'
                   : ''

  return (
    <div ref={rootRef} className={`wrm-dashboard-tile${alertClass}`} onClick={onClick}>
      <div className="wrm-dashboard-tile-head">
        <div className="wrm-tile-head-main">
          <FavoriteToggle favorited={favorited} onToggle={onToggleFavorite} className="wrm-tile-fav" />
          <span className="wrm-dashboard-tile-name">{channelName}</span>
          <div className="wrm-tile-variant-toggle" onClick={(e) => e.stopPropagation()}>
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
          {onDismiss && (
            <button
              type="button"
              className="wrm-tile-dismiss"
              onClick={stopAndRun(() => onDismiss())}
              title={dismissTitle}
              aria-label={dismissTitle}
            >✕</button>
          )}
        </div>
        <div className={`wrm-tile-program${program?.current?.name ? '' : ' empty'}`}>
          <div className="wrm-tile-program-row">
            <span className="wrm-tile-program-icon">▶</span>
            <span className="wrm-tile-program-name">
              {program?.current?.name || '방송 없음'}
            </span>
            {program?.current?.startTime && (
              <span className="wrm-tile-program-time">
                {program.current.startTime} ~ {program.current.endTime || ''}
              </span>
            )}
          </div>
          {program?.next?.name && (
            <div className="wrm-tile-program-row next">
              <span className="wrm-tile-program-icon">⏭</span>
              <span className="wrm-tile-program-name">{program.next.name}</span>
              {program.next.startTime && (
                <span className="wrm-tile-program-time">{program.next.startTime}</span>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="wrm-dashboard-tile-video">
        <video ref={videoRef} muted autoPlay playsInline />
        {!previewEnabled && <div className="wrm-dashboard-tile-video-ph">영상 꺼짐</div>}
        {previewEnabled && !detail && <div className="wrm-dashboard-tile-video-ph">로딩중...</div>}
        {previewEnabled && detail && !hasPreview && <div className="wrm-dashboard-tile-video-ph">프리뷰 없음</div>}
        {(subtitleAlert || breakingAlert) && (
          <div className="wrm-tile-alert-banner">
            {subtitleAlert && (
              <span className="wrm-tile-alert-item subtitle">
                🚨 자막 미송출 {formatFaultDuration(subtitleFault.durationMs)}
              </span>
            )}
            {breakingAlert && (
              <span className="wrm-tile-alert-item breaking">
                📢 속보/특보 탐지
              </span>
            )}
          </div>
        )}
      </div>
      <div className="wrm-dashboard-tile-foot">
        <div className="wrm-tile-foot-top">
          <span>👥 {participantCount || 0}명</span>
          <span className="wrm-tile-variant-label">{variant === 'backup' ? 'B' : 'M'}</span>
        </div>
        <StatusCells
          mode={mode}
          available={activeVariantAvailable}
          health={activeVariantHealth}
          onToggleAction={onToggleAction ? (action, next) => onToggleAction(variant, action, next) : null}
          actionLoadingSet={actionLoadingSet}
          layout="grid"
        />
      </div>
    </div>
  )
}

// React.memo — props 가 동일 참조면 리렌더 skip.
// 부모(MonitoringDashboardGrid/BroadcastMonitoringTab/FavoritesSidebar)에서
// 인라인 람다로 onToggle* 을 매번 새로 만들기 때문에, 그 함수들은 비교에서 제외하고
// 데이터 props (health/detail/program/favorited 등) 동일 참조만 비교한다.
// → channelHealthMap entry 가 동일 참조 유지(FavoritesContext mergePrevVariant)되면 skip.
function areTileEqual(prev, next) {
  return (
    prev.channelName === next.channelName &&
    prev.participantCount === next.participantCount &&
    prev.detail === next.detail &&
    prev.health === next.health &&
    prev.program === next.program &&
    prev.previewEnabled === next.previewEnabled &&
    prev.mode === next.mode &&
    prev.favorited === next.favorited &&
    prev.actionLoadingSet === next.actionLoadingSet &&
    prev.dismissTitle === next.dismissTitle &&
    Boolean(prev.onDismiss) === Boolean(next.onDismiss)
  )
}
export default memo(DashboardTileVideo, areTileEqual)
