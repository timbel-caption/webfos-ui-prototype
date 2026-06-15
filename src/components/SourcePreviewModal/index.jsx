import { useState, useEffect, useRef, useCallback } from 'react'
import Hls from 'hls.js'
import { createAgentTestWsTicket, createAgentTestHttpTicket } from '../../services/adminApi'
import './styles.css'

function SourcePreviewModal({ isOpen, onClose, sourceType, url }) {
  const videoRef = useRef(null)
  const [status, setStatus] = useState('idle') // idle | connecting | streaming | error
  const [errorMsg, setErrorMsg] = useState('')

  const cleanup = useRef(null)

  // 미리보기는 항상 서버 프록시 경유 — 모니터링(rooms.controller.ts:buildProxiedUrls)이
  // sourceType=whip 채널을 모든 환경에서 wss://<server>/api/agent-proxy/ws/CODE/main 로
  // 치환하는 것과 동일한 이유. 에이전트가 사설망/NAT 뒤에 있거나 self-signed wss 라 브라우저
  // 가 직접 도달 못 하는 케이스를 동일하게 처리. 채널이 DB 저장 전이라 code 기반 lookup 이
  // 불가능하므로 단기 JWT 티켓으로 upstream 을 묶어 /test-ws 로 전송.
  async function resolvePreviewWsUrl(rawUrl) {
    // ?code= 등 쿼리는 업스트림에 그대로 전달되어야 하므로 분리
    const qIdx = rawUrl.indexOf('?')
    const upstreamBase = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl
    const tailQuery = qIdx >= 0 ? rawUrl.slice(qIdx) : ''
    const { url: proxyUrl } = await createAgentTestWsTicket(upstreamBase)
    // proxyUrl 는 이미 ?ticket=... 를 포함 → 추가 쿼리는 & 로 이어붙임
    if (!tailQuery) return proxyUrl
    return `${proxyUrl}&${tailQuery.slice(1)}`
  }

  // HLS 도 WS 와 동일한 사유 — HTTPS 페이지에서 http:// HLS 는 Mixed Content 로 차단.
  // 서버에 http(s) 프록시 티켓을 받아 그 URL 로 hls.loadSource. 페이지가 http: 거나
  // upstream 이 이미 https: 면 우회 불필요.
  async function resolvePreviewHlsUrl(rawUrl) {
    const isHttpsPage = typeof window !== 'undefined' && window.location?.protocol === 'https:'
    const isInsecureHttp = /^http:\/\//i.test(rawUrl)
    if (!isHttpsPage || !isInsecureHttp) return rawUrl
    // 전체 URL (쿼리 포함) 을 티켓에 인코딩 — 서버가 m3u8 root 요청 시 upstream 으로 전송.
    // 세그먼트(상대경로) 요청은 ticket prefix 뒤로 hls.js 가 알아서 이어붙임.
    const { url: proxyUrl } = await createAgentTestHttpTicket(rawUrl)
    return proxyUrl
  }

  const startPreview = useCallback(() => {
    if (!url) return

    setStatus('connecting')
    setErrorMsg('')

    if (sourceType === 'hls') {
      startHls()
    } else if (sourceType === 'whip') {
      startWhip()
    }
  }, [url, sourceType])

  async function startHls() {
    const video = videoRef.current
    if (!video) return

    let aborted = false
    // 티켓 발급 중 모달이 닫혀도 누수되지 않도록 cleanup 을 먼저 등록
    let hls = null
    cleanup.current = () => {
      console.log('[HLS] 정리')
      aborted = true
      if (hls) { try { hls.destroy() } catch {} ; hls = null }
      try {
        if (video) {
          video.removeAttribute('src')
          video.load()
        }
      } catch {}
    }

    let effectiveUrl
    try {
      effectiveUrl = await resolvePreviewHlsUrl(url)
    } catch (e) {
      console.error('[HLS] 미리보기 티켓 발급 실패:', e.message)
      if (!aborted) {
        setStatus('error')
        setErrorMsg(`미리보기 준비 실패: ${e.message}`)
      }
      return
    }
    if (aborted) return

    console.log(`[HLS] 로드 시작: ${effectiveUrl}`)

    if (Hls.isSupported()) {
      hls = new Hls()
      hls.loadSource(effectiveUrl)
      hls.attachMedia(video)

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        console.log('[HLS] manifest parsed, 재생 시작')
        video.play().catch(() => {})
        setStatus('streaming')
      })

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          console.error(`[HLS] 오류: ${data.details}`)
          setStatus('error')
          setErrorMsg(`HLS 오류: ${data.details || '스트림을 로드할 수 없습니다'}`)
        }
      })
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      // Safari native HLS
      video.src = effectiveUrl
      video.addEventListener('loadedmetadata', () => {
        video.play().catch(() => {})
        setStatus('streaming')
      })
      video.addEventListener('error', () => {
        console.error('[HLS] 네이티브 재생 오류')
        setStatus('error')
        setErrorMsg('스트림을 로드할 수 없습니다')
      })
    } else {
      setStatus('error')
      setErrorMsg('이 브라우저는 HLS를 지원하지 않습니다')
    }
  }

  async function startWhip() {
    const video = videoRef.current
    if (!video) return

    let pc = null
    let ws = null
    let aborted = false

    // 티켓 발급 중 모달이 닫혀도 누수되지 않도록 cleanup 을 먼저 등록
    cleanup.current = () => {
      console.log('[WHIP] 정리')
      aborted = true
      if (pc) { try { pc.close() } catch {} ; pc = null }
      if (ws && ws.readyState <= WebSocket.OPEN) { try { ws.close() } catch {} }
    }

    let effectiveUrl
    try {
      effectiveUrl = await resolvePreviewWsUrl(url)
    } catch (e) {
      console.error(`[WHIP] 미리보기 티켓 발급 실패:`, e.message)
      if (!aborted) {
        setStatus('error')
        setErrorMsg(`미리보기 준비 실패: ${e.message}`)
      }
      return
    }
    if (aborted) return

    console.log(`[WHIP] WebSocket 연결 시작: ${effectiveUrl}`)

    try {
      ws = new WebSocket(effectiveUrl)
    } catch (e) {
      console.error(`[WHIP] WebSocket 생성 실패:`, e.message)
      setStatus('error')
      setErrorMsg(`WebSocket 연결 실패: ${e.message}`)
      return
    }

    ws.onopen = () => {
      console.log('[WHIP] WebSocket 연결됨')
    }

    ws.onerror = () => {
      console.error('[WHIP] WebSocket 오류')
      setStatus('error')
      setErrorMsg('WebSocket 연결에 실패했습니다')
    }

    ws.onclose = (e) => {
      console.log(`[WHIP] WebSocket 종료 (code: ${e.code}, reason: ${e.reason})`)
      if (status === 'connecting') {
        setStatus('error')
        setErrorMsg('WebSocket 연결이 종료되었습니다')
      }
    }

    ws.onmessage = async (event) => {
      const msg = JSON.parse(event.data)
      console.log(`[WHIP] ◀ 수신: ${msg.type}`)

      if (msg.type === 'offer') {
        pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
        })

        pc.ontrack = (e) => {
          console.log(`[WHIP] 트랙 수신: ${e.track.kind}`)
          video.srcObject = e.streams[0] || new MediaStream([e.track])
          video.play().catch(() => {})
          setStatus('streaming')
        }

        pc.onicecandidate = (e) => {
          if (e.candidate && ws.readyState === WebSocket.OPEN) {
            console.log(`[WHIP] ▶ ICE candidate 전송`)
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
        console.log('[WHIP] ▶ answer 전송')
        ws.send(JSON.stringify({ type: 'answer', sdp: answer.sdp }))

      } else if (msg.type === 'candidate' && pc) {
        await pc.addIceCandidate({
          candidate: msg.candidate,
          sdpMid: msg.mid || '0'
        })
      }
    }

    // cleanup 은 startWhip 진입 직후 등록 — 여기서는 재등록 불필요
  }

  useEffect(() => {
    if (isOpen && url) {
      startPreview()
    }
    return () => {
      if (cleanup.current) {
        cleanup.current()
        cleanup.current = null
      }
      setStatus('idle')
      setErrorMsg('')
      if (videoRef.current) {
        videoRef.current.srcObject = null
        videoRef.current.src = ''
      }
    }
  }, [isOpen, url, sourceType])

  if (!isOpen) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card source-preview-modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">소스 미리보기</h3>
        <p className="preview-url-label">{url || '(URL 없음)'}</p>

        {!url ? (
          <div className="preview-placeholder">URL이 입력되지 않았습니다</div>
        ) : (
          <div className="preview-video-container">
            <video ref={videoRef} autoPlay playsInline muted />
            {status === 'connecting' && (
              <div className="preview-status-overlay">
                <div className="preview-spinner" />
                <span>연결 중...</span>
              </div>
            )}
            {status === 'error' && (
              <div className="preview-status-overlay error">
                <span>{errorMsg}</span>
              </div>
            )}
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>닫기</button>
        </div>
      </div>
    </div>
  )
}

export default SourcePreviewModal
