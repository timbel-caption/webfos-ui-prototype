import { useState, useEffect, useRef, useCallback } from 'react'
import Hls from 'hls.js'
import './styles.css'

export function DirectPlayer({ sourceType, url }) {
  const videoRef = useRef(null)
  const [status, setStatus] = useState('idle') // idle | connecting | streaming | error | reconnecting
  const [errorMsg, setErrorMsg] = useState('')
  const [retryTick, setRetryTick] = useState(0)
  const [pipActive, setPipActive] = useState(false)
  const pipSupported = typeof document !== 'undefined' && !!document.pictureInPictureEnabled
  const cleanupRef = useRef(null)

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    const onEnter = () => setPipActive(true)
    const onLeave = () => setPipActive(false)
    v.addEventListener('enterpictureinpicture', onEnter)
    v.addEventListener('leavepictureinpicture', onLeave)
    return () => {
      v.removeEventListener('enterpictureinpicture', onEnter)
      v.removeEventListener('leavepictureinpicture', onLeave)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined' && document.pictureInPictureElement === videoRef.current) {
        document.exitPictureInPicture().catch(() => {})
      }
    }
  }, [])

  const handleTogglePip = useCallback(async () => {
    const v = videoRef.current
    if (!v || !pipSupported) return
    try {
      if (document.pictureInPictureElement === v) {
        await document.exitPictureInPicture()
      } else {
        await v.requestPictureInPicture()
      }
    } catch (e) {
      console.error('PiP toggle failed', e)
    }
  }, [pipSupported])

  // Reset retry counter when source changes
  useEffect(() => {
    setRetryTick(0)
  }, [url, sourceType])

  const doCleanup = useCallback(() => {
    if (cleanupRef.current) {
      cleanupRef.current()
      cleanupRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
      videoRef.current.src = ''
    }
  }, [])

  useEffect(() => {
    if (!url || !sourceType) {
      setStatus('idle')
      return
    }

    doCleanup()
    setStatus(retryTick > 0 ? 'reconnecting' : 'connecting')
    setErrorMsg('')

    const video = videoRef.current
    if (!video) return

    let retryTimer = null
    const scheduleRetry = (msg) => {
      if (retryTimer) return
      setStatus('reconnecting')
      if (msg) setErrorMsg(msg)
      retryTimer = setTimeout(() => {
        retryTimer = null
        setRetryTick(t => t + 1)
      }, 3000)
    }

    if (sourceType === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls()
        hls.loadSource(url)
        hls.attachMedia(video)

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          video.play().catch(() => {})
          setStatus('streaming')
        })

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            scheduleRetry(`HLS 오류: ${data.details || '스트림을 로드할 수 없습니다'}`)
          }
        })

        cleanupRef.current = () => {
          if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
          hls.destroy()
        }
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url
        const onLoaded = () => {
          video.play().catch(() => {})
          setStatus('streaming')
        }
        const onError = () => {
          setStatus('error')
          setErrorMsg('스트림을 로드할 수 없습니다')
        }
        video.addEventListener('loadedmetadata', onLoaded)
        video.addEventListener('error', onError)
        cleanupRef.current = () => {
          video.removeEventListener('loadedmetadata', onLoaded)
          video.removeEventListener('error', onError)
          video.src = ''
        }
      } else {
        setStatus('error')
        setErrorMsg('이 브라우저는 HLS를 지원하지 않습니다')
      }
    } else if (sourceType === 'whip') {
      let pc = null
      let ws = null
      let intentionalClose = false
      let handshakeDone = false

      try {
        ws = new WebSocket(url)
      } catch (e) {
        setStatus('error')
        setErrorMsg(`WebSocket 연결 실패: ${e.message}`)
        return
      }

      ws.onerror = () => {
        if (intentionalClose) return
        scheduleRetry('WebSocket 연결에 실패했습니다')
      }

      ws.onclose = () => {
        if (intentionalClose) return
        if (handshakeDone) return
        scheduleRetry('WebSocket 연결이 종료되었습니다')
      }

      ws.onmessage = async (event) => {
        const msg = JSON.parse(event.data)

        if (msg.type === 'offer') {
          pc = new RTCPeerConnection({
            iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
          })

          pc.ontrack = (e) => {
            video.srcObject = e.streams[0] || new MediaStream([e.track])
            video.play().catch(() => {})
            setStatus('streaming')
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
              if (!intentionalClose) scheduleRetry('미디어 연결이 끊어졌습니다')
            }
          }

          await pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp })
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          ws.send(JSON.stringify({ type: 'answer', sdp: answer.sdp }))
          handshakeDone = true

        } else if (msg.type === 'candidate' && pc) {
          await pc.addIceCandidate({
            candidate: msg.candidate,
            sdpMid: msg.mid || '0'
          })
        }
      }

      cleanupRef.current = () => {
        intentionalClose = true
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
        if (pc) { pc.close(); pc = null }
        if (ws && ws.readyState <= WebSocket.OPEN) { ws.close() }
      }
    } else {
      setStatus('error')
      setErrorMsg(`지원하지 않는 소스 타입: ${sourceType}`)
    }

    return doCleanup
  }, [url, sourceType, retryTick, doCleanup])

  return (
    <div className="direct-player">
      <video ref={videoRef} autoPlay playsInline muted />
      {pipSupported && status === 'streaming' && (
        <button
          type="button"
          className={`direct-player-pip-btn ${pipActive ? 'on' : ''}`}
          onClick={handleTogglePip}
          title={pipActive ? 'PiP 해제' : 'PiP 모드'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" strokeWidth="2"
               strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor" />
          </svg>
        </button>
      )}
      {status === 'connecting' && (
        <div className="direct-player-overlay">
          <div className="direct-player-spinner" />
          <span>연결 중...</span>
        </div>
      )}
      {status === 'reconnecting' && (
        <div className="direct-player-overlay">
          <div className="direct-player-spinner" />
          <span>재연결 중...</span>
        </div>
      )}
      {status === 'error' && (
        <div className="direct-player-overlay error">
          <span>{errorMsg}</span>
        </div>
      )}
      {status === 'idle' && (
        <div className="direct-player-overlay">
          <span>소스 URL이 없습니다</span>
        </div>
      )}
    </div>
  )
}
