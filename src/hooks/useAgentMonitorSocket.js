import { useEffect, useRef, useState, useCallback } from 'react'
import { fetchCaptureAgentConfig, fetchCaptureAgentStatus } from '../services/adminApi'

// llm_monitor_consensus WS payload / /api/status 의 llm_consensus snapshot 모두 공용으로 받는 normalizer.
// 입력이 falsy 면 null.
function normalizeConsensus(raw) {
  if (!raw) return null
  return {
    confirmedState: typeof raw.confirmed_state === 'number' ? raw.confirmed_state : 0,
    confirmedStreak: typeof raw.confirmed_streak === 'number' ? raw.confirmed_streak : 0,
    confirmedSinceMs: typeof raw.confirmed_since_ms === 'number' ? raw.confirmed_since_ms : 0,
    currentStreak: typeof raw.current_streak === 'number' ? raw.current_streak : 0,
    lastState: typeof raw.last_state === 'number' ? raw.last_state : 0,
    threshold: typeof raw.threshold === 'number' ? raw.threshold : 0,
  }
}

// 메모리 보호용 cap. monitoring-spec.md §7.7 참고.
// 이벤트 로그는 partial stt_result 가 매 키스트로크마다 들어와 노이즈가 많으므로
// 100 으로 제한 + 아래 stt_result 핸들러에서 partial(is_final=false) 필터링.
const CAP_STT_EVENTS = 100
const CAP_STT_CHUNKS = 200
const CAP_CORRECTIONS = 200
const CAP_FAULT_EVENTS = 100
const CAP_LLM_RESULTS = 100

// monitor.html 의 자막 Preview / Overlay 동작 상수 (1:1 동일)
const MAX_PREVIEW_CHARS = 50000          // textarea 누적 cap
const SUBTITLE_OVERLAY_QUEUE_CAP = 200   // 오버레이 큐 보관 한도 (실제 표시는 maxLines 만)

const INITIAL_BACKOFF = 1000
const MAX_BACKOFF = 30000

function prepend(prev, item, cap) {
  const next = [item, ...prev]
  if (next.length > cap) next.length = cap
  return next
}

// WebSocket 연결 + 10종 메시지 디스패치 + WebRTC 시그널링 패스스루.
// monitor.html 의 onmessage 핸들러를 React state 로 옮긴 형태.
//
// httpBase:  서버 프록시 HTTP 베이스 (예: https://server/api/agent-proxy/remote/<code>/<variant>).
//            /api/config 등 에이전트 REST 호출에 사용.
// wsUrl:     서버 프록시 WS URL (예: wss://server/api/agent-proxy/ws/<code>/<variant>).
//            ?code= 쿼리는 hook 에서 accessCode 로 자동 부착.
// accessCode: 채널 access_code (X-Access-Code 헤더 + WS ?code= 쿼리).
//
// 과거에는 httpBase 의 hostname + /api/config 응답의 ws_port 로 ws:// URL 을 직접 구성했지만,
// 서버 프록시 도입 이후 ws 포트가 클라이언트 입장에서 의미가 없으므로 wsUrl 을 명시로 받는다.
export function useAgentMonitorSocket({ httpBase, wsUrl, accessCode }) {
  const [status, setStatus] = useState('idle')  // 'idle'|'connecting'|'open'|'closed'|'error'
  const [reconnectAttempt, setReconnectAttempt] = useState(0)

  const [sttEvents, setSttEvents] = useState([])
  const [sttChunks, setSttChunks] = useState([])
  // STT 엔진 원본 partial/final (모니터링 옵저버 — stt_partial / stt_final).
  // partial 은 같은 구간을 계속 갱신하므로 "최신 1건"만 보관, final 은 확정 목록으로 누적.
  const [sttPartial, setSttPartial] = useState(null)   // { text, speaker, ts } | null
  const [sttFinals, setSttFinals] = useState([])
  const [corrections, setCorrections] = useState([])
  const [faultEvents, setFaultEvents] = useState([])
  const [llmResults, setLlmResults] = useState([])

  // subtitle_received 텍스트가 누적되는 단일 문자열. '\r\n' 정규화,
  // MAX_PREVIEW_CHARS 초과 시 절반 cut. 띄어쓰기는 STT 결과에 이미 포함되어 있으므로
  // 청크 사이에 임의의 공백/개행을 prepend 하지 않는다 — chunk 자체에 들어있는
  // '\n' 만 개행으로 노출된다.
  const [subtitlePreviewText, setSubtitlePreviewText] = useState('')
  const [subtitlePreviewCount, setSubtitlePreviewCount] = useState(0)

  // monitor.html 의 영상 위 자막 오버레이 큐 — stt_correction_result 성공 시 corrected_text 가 push.
  // 표시 시 maxChars 로 wrap → 마지막 maxLines 만 노출 (실제 wrap/slice 는 WebRTC 컴포넌트에서).
  const [subtitleOverlayQueue, setSubtitleOverlayQueue] = useState([])

  const [latestCategoryResult, setLatestCategoryResult] = useState(null)
  const [latestSubtitleResult, setLatestSubtitleResult] = useState(null)
  const [latestCaptionBroadcastResult, setLatestCaptionBroadcastResult] = useState(null)
  const [latestBreakingNewsResult, setLatestBreakingNewsResult] = useState(null)
  const [latestCorrection, setLatestCorrection] = useState(null)

  // 4 LLM 서비스의 "확정 상태(consensus)" — windows-agent 가 같은 결과 N 회 연속이면 갱신.
  // 단발 응답의 노이즈를 흡수해 다운스트림 게이트가 사용하는 안정 상태.
  // 각각 { confirmedState, confirmedStreak, confirmedSinceMs, currentStreak, lastState, threshold }
  // (windows-agent 의 llm_monitor_consensus WS 메시지 + /api/status 의 llm_consensus 양쪽에서 갱신).
  const [categoryConsensus, setCategoryConsensus] = useState(null)
  const [subtitleConsensus, setSubtitleConsensus] = useState(null)
  const [captionBroadcastConsensus, setCaptionBroadcastConsensus] = useState(null)
  const [breakingNewsConsensus, setBreakingNewsConsensus] = useState(null)
  const [activeFaults, setActiveFaults] = useState({})
  // /api/config 응답으로 한 번 초기화, 이후 llm_monitor_state 로 갱신
  const [sttEnabled, setSttEnabled] = useState(null)
  const [llmMonitorEnabled, setLlmMonitorEnabled] = useState(null)
  // 긴급 속보/특보 모니터링 단독 토글 (monitor.breaking_news_enabled). agent default = true.
  const [breakingNewsEnabled, setBreakingNewsEnabled] = useState(null)
  // 자동송출 (emergency_broadcast.enabled) — 영구 저장됨. 4 LLM 서비스 게이트의 일부.
  const [emergencyBroadcastEnabled, setEmergencyBroadcastEnabled] = useState(null)
  // 폐쇄자막 송출 감지 (monitor.caption_broadcast_enabled). agent default = true.
  const [captionBroadcastEnabled, setCaptionBroadcastEnabled] = useState(null)
  // 파이프라인 단계별 토글. agent default = true. OFF 면 해당 단계 판정을 항상 통과(true)로 간주.
  const [categoryDetectionEnabled, setCategoryDetectionEnabled] = useState(null)
  const [subtitleDetectionEnabled, setSubtitleDetectionEnabled] = useState(null)
  const [correctionEnabled, setCorrectionEnabled] = useState(null)

  // WebRTC 시그널링 구독자 (AgentMonitorWebRTC 가 등록)
  const signalingSubsRef = useRef(new Set())
  const wsRef = useRef(null)
  const reconnectTimerRef = useRef(null)
  const backoffRef = useRef(INITIAL_BACKOFF)
  // useEffect 가 strictMode 또는 dependency 변경으로 재실행될 때 이전 연결을 확실히 닫기 위한 플래그
  const disposedRef = useRef(false)

  const onSignaling = useCallback((handler) => {
    signalingSubsRef.current.add(handler)
    return () => signalingSubsRef.current.delete(handler)
  }, [])

  const sendSignaling = useCallback((msg) => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg))
    }
  }, [])

  useEffect(() => {
    if (!httpBase || !wsUrl) {
      setStatus('idle')
      return
    }

    disposedRef.current = false

    function scheduleReconnect() {
      if (disposedRef.current) return
      if (reconnectTimerRef.current) return
      const delay = backoffRef.current
      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = null
        setReconnectAttempt((n) => n + 1)
        connect()
      }, delay)
      backoffRef.current = Math.min(backoffRef.current * 2, MAX_BACKOFF)
    }

    async function connect() {
      if (disposedRef.current) return
      setStatus('connecting')
      let initialCfg
      try {
        initialCfg = await fetchCaptureAgentConfig(httpBase, accessCode)
      } catch (err) {
        setStatus('error')
        scheduleReconnect()
        return
      }
      if (disposedRef.current) return

      // 초기 STT/LLM 토글 상태 동기화
      setSttEnabled(!!initialCfg?.stt?.enabled)
      setLlmMonitorEnabled(!!initialCfg?.monitor?.enabled)
      // breaking_news_enabled / caption_broadcast_enabled 는 명시적 false 일 때만 OFF
      // (필드 누락된 구 agent 는 default ON).
      setBreakingNewsEnabled(initialCfg?.monitor?.breaking_news_enabled !== false)
      setCaptionBroadcastEnabled(initialCfg?.monitor?.caption_broadcast_enabled !== false)
      // 파이프라인 단계별 토글도 명시적 false 일 때만 OFF (구 agent 는 default ON).
      setCategoryDetectionEnabled(initialCfg?.monitor?.category_detection_enabled !== false)
      setSubtitleDetectionEnabled(initialCfg?.monitor?.subtitle_detection_enabled !== false)
      setCorrectionEnabled(initialCfg?.monitor?.correction_enabled !== false)
      // emergency_broadcast 는 명시적 true 일 때만 ON (영구 저장).
      setEmergencyBroadcastEnabled(!!initialCfg?.emergency_broadcast?.enabled)

      // /api/status 의 llm_consensus 스냅샷 — WS 메시지를 놓친 새 접속을 위한 초기 seed.
      // 실패해도 fatal 아님 (WS 이후 broadcast 로도 갱신).
      try {
        const initialStatus = await fetchCaptureAgentStatus(httpBase, accessCode)
        const lc = initialStatus?.llm_consensus
        if (lc) {
          setCategoryConsensus(normalizeConsensus(lc.category))
          setSubtitleConsensus(normalizeConsensus(lc.subtitle))
          setCaptionBroadcastConsensus(normalizeConsensus(lc.caption_broadcast))
          setBreakingNewsConsensus(normalizeConsensus(lc.breaking_news))
        }
      } catch { /* noop */ }

      const fullWsUrl = `${wsUrl}${wsUrl.includes('?') ? '&' : '?'}code=${encodeURIComponent(accessCode || '')}`

      let ws
      try {
        ws = new WebSocket(fullWsUrl)
      } catch (err) {
        setStatus('error')
        scheduleReconnect()
        return
      }
      wsRef.current = ws

      ws.onopen = () => {
        if (disposedRef.current) { try { ws.close() } catch {} ; return }
        setStatus('open')
        backoffRef.current = INITIAL_BACKOFF
      }

      ws.onmessage = (ev) => {
        if (disposedRef.current) return
        let msg
        try { msg = JSON.parse(ev.data) } catch { return }
        if (!msg || !msg.type) return

        // WebRTC 시그널링 → 구독자에게 전달
        if (msg.type === 'offer' || msg.type === 'candidate' || msg.type === 'answer') {
          signalingSubsRef.current.forEach((h) => { try { h(msg) } catch {} })
          return
        }

        switch (msg.type) {
          case 'stt_result': {
            // partial (is_final=false) 은 키스트로크마다 들어오는 누적 텍스트라 이벤트 로그에는 노이즈.
            // final 만 기록. (partial 이 필요한 곳은 별도 stream / convertedItems 에 이미 있음)
            if (!msg.is_final) break
            const sp = (msg.speaker !== undefined && msg.speaker !== null) ? msg.speaker : -1
            setSttEvents((prev) => prepend(prev, {
              kind: 'R',
              ts: msg.timestamp_us,
              meta: `s=${sp} F`,
              text: msg.text || '',
            }, CAP_STT_EVENTS))
            break
          }
          case 'stt_final_batch': {
            const sp = (msg.speaker !== undefined && msg.speaker !== null) ? msg.speaker : -1
            const wc = (msg.word_count !== undefined && msg.word_count !== null) ? msg.word_count : '?'
            setSttEvents((prev) => prepend(prev, {
              kind: 'B',
              ts: Date.now() * 1000,
              meta: `s=${sp} wc=${wc}`,
              text: msg.text || '',
            }, CAP_STT_EVENTS))
            break
          }
          case 'stt_speaker_change': {
            setSttEvents((prev) => prepend(prev, {
              kind: 'DIA',
              ts: msg.timestamp_us,
              meta: `→${msg.speaker}`,
              text: '/diarize speaker change',
            }, CAP_STT_EVENTS))
            break
          }
          case 'stt_converted': {
            const eb = msg.emergency_broadcast ? 'Y' : 'N'
            const wc = (msg.word_count !== undefined && msg.word_count !== null) ? msg.word_count : '?'
            setSttEvents((prev) => prepend(prev, {
              kind: 'C',
              ts: Date.now() * 1000,
              meta: `wc=${wc} eb=${eb}`,
              text: msg.text || '',
            }, CAP_STT_EVENTS))
            break
          }
          case 'stt_chunk': {
            const sp = (typeof msg.speaker === 'number' && msg.speaker >= 0) ? msg.speaker : -1
            const speakerLabel = (sp >= 0) ? `화자${sp + 1}` : ''
            setSttChunks((prev) => prepend(prev, {
              firstUs: typeof msg.first_byte_us === 'number' ? msg.first_byte_us : msg.timestamp_us,
              gradUs: msg.timestamp_us,
              deltaMs: typeof msg.delta_ms === 'number' ? msg.delta_ms : 0,
              speakerLabel,
              text: msg.text || '',
            }, CAP_STT_CHUNKS))
            break
          }
          case 'stt_correction_result': {
            const correction = {
              ts: msg.timestamp_us,
              speaker: msg.speaker,
              elapsedMs: msg.elapsed_ms,
              original: msg.original_text,
              corrected: msg.corrected_text,
              reason: msg.reason,
              error: !!msg.error,
            }
            setCorrections((prev) => prepend(prev, correction, CAP_CORRECTIONS))
            setLatestCorrection(correction)
            // 영상 위 자막 오버레이 — monitor.html 의 pushSubtitle 과 동일.
            // 성공 + corrected_text 가 있는 경우만 큐에 push. LLM 응답이 줄바꿈을 literal "\n"
            // (2-char escape) 로 내려주는 케이스를 실제 newline 으로 정규화.
            if (!msg.error && typeof msg.corrected_text === 'string' && msg.corrected_text.trim()) {
              const normalized = msg.corrected_text.trim()
                .replace(/\\r\\n/g, '\n')
                .replace(/\\n/g, '\n')
                .replace(/\\r/g, '\n')
              setSubtitleOverlayQueue((prev) => {
                const next = [...prev, { text: normalized, ts: Date.now() }]
                while (next.length > SUBTITLE_OVERLAY_QUEUE_CAP) next.shift()
                return next
              })
            }
            break
          }
          case 'llm_monitor_result': {
            const item = {
              service: msg.service,
              ts: msg.timestamp_us,
              isMatch: msg.isMatch,
              reason: msg.reason,
              skipped: !!msg.skipped,
              skipReason: msg.skip_reason || '',
              image: msg.image,
              elapsedMs: msg.elapsed_ms,
              resolution: msg.resolution,
              resized: msg.resized,
              jpegSize: msg.jpeg_size,
              error: !!msg.error,
            }
            setLlmResults((prev) => prepend(prev, item, CAP_LLM_RESULTS))
            if (msg.service === 'category') setLatestCategoryResult(item)
            else if (msg.service === 'subtitle') setLatestSubtitleResult(item)
            else if (msg.service === 'caption_broadcast') setLatestCaptionBroadcastResult(item)
            else if (msg.service === 'breaking_news') setLatestBreakingNewsResult(item)
            break
          }
          case 'llm_monitor_state': {
            setLlmMonitorEnabled(!!msg.enabled)
            // 옵셔널 필드들 — 메시지에 있으면 갱신, 없으면 유지.
            if (typeof msg.breaking_news_enabled === 'boolean') {
              setBreakingNewsEnabled(msg.breaking_news_enabled)
            }
            if (typeof msg.caption_broadcast_enabled === 'boolean') {
              setCaptionBroadcastEnabled(msg.caption_broadcast_enabled)
            }
            if (typeof msg.category_detection_enabled === 'boolean') {
              setCategoryDetectionEnabled(msg.category_detection_enabled)
            }
            if (typeof msg.subtitle_detection_enabled === 'boolean') {
              setSubtitleDetectionEnabled(msg.subtitle_detection_enabled)
            }
            if (typeof msg.correction_enabled === 'boolean') {
              setCorrectionEnabled(msg.correction_enabled)
            }
            if (typeof msg.emergency_broadcast === 'boolean') {
              setEmergencyBroadcastEnabled(msg.emergency_broadcast)
            }
            if (typeof msg.stt_enabled === 'boolean') {
              setSttEnabled(msg.stt_enabled)
            }
            break
          }
          case 'llm_monitor_consensus': {
            // windows-agent 가 같은 결과 N 회 연속 시 confirmed 가 전환되는 순간 1회 발송.
            const next = normalizeConsensus(msg)
            if (msg.service === 'category') setCategoryConsensus(next)
            else if (msg.service === 'subtitle') setSubtitleConsensus(next)
            else if (msg.service === 'caption_broadcast') setCaptionBroadcastConsensus(next)
            else if (msg.service === 'breaking_news') setBreakingNewsConsensus(next)
            break
          }
          case 'fault_state': {
            setFaultEvents((prev) => prepend(prev, {
              ts: msg.since_ms,
              fault: msg.fault,
              name: msg.name,
              active: !!msg.active,
              durationMs: msg.duration_ms,
              level: msg.level,
              message: msg.message,
            }, CAP_FAULT_EVENTS))
            setActiveFaults((prev) => ({
              ...prev,
              [msg.fault]: {
                name: msg.name,
                active: !!msg.active,
                durationMs: msg.duration_ms,
                since: msg.since_ms,
                level: msg.level,
              },
            }))
            break
          }
          case 'subtitle_received': {
            // 띄어쓰기는 STT 결과 텍스트에 이미 포함되어 있으므로 그대로 이어붙인다.
            // 개행은 chunk 안의 '\n' 을 만났을 때만 일어난다.
            const text = msg.text
            if (text === undefined || text === null) break
            setSubtitlePreviewText((prev) => {
              const chunk = String(text).replace(/\r\n/g, '\n')
              let next = prev + chunk
              if (next.length > MAX_PREVIEW_CHARS) {
                const half = (next.length / 2) | 0
                next = '...\n' + next.slice(half)
              }
              return next
            })
            setSubtitlePreviewCount((n) => n + 1)
            break
          }
          case 'stt_partial': {
            // 인식 중 중간 결과 — 같은 구간이 계속 갱신되므로 최신 1건만 덮어쓴다.
            const sp = (msg.speaker !== undefined && msg.speaker !== null) ? msg.speaker : -1
            setSttPartial({ text: msg.text || '', speaker: sp, ts: msg.timestamp_us })
            break
          }
          case 'stt_final': {
            // 확정 결과 — 목록에 누적하고 partial 줄을 비운다.
            const sp = (msg.speaker !== undefined && msg.speaker !== null) ? msg.speaker : -1
            setSttFinals((prev) => prepend(prev, {
              ts: msg.timestamp_us,
              speaker: sp,
              text: msg.text || '',
            }, CAP_STT_EVENTS))
            setSttPartial(null)
            break
          }
          default:
            // similarity_result, id 등 무시 (monitor.html 과 동일)
            break
        }
      }

      ws.onerror = () => {
        if (disposedRef.current) return
        setStatus('error')
      }

      ws.onclose = () => {
        if (disposedRef.current) return
        setStatus('closed')
        wsRef.current = null
        scheduleReconnect()
      }
    }

    connect()

    return () => {
      disposedRef.current = true
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current)
        reconnectTimerRef.current = null
      }
      const ws = wsRef.current
      if (ws) {
        try { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null } catch {}
        try { ws.close() } catch {}
        wsRef.current = null
      }
      backoffRef.current = INITIAL_BACKOFF
    }
  }, [httpBase, wsUrl, accessCode])

  return {
    status,
    reconnectAttempt,
    sttEvents,
    sttChunks,
    sttPartial,
    sttFinals,
    corrections,
    faultEvents,
    subtitlePreviewText,
    subtitlePreviewCount,
    subtitleOverlayQueue,
    llmResults,
    latestCategoryResult,
    latestSubtitleResult,
    latestCaptionBroadcastResult,
    latestBreakingNewsResult,
    latestCorrection,
    categoryConsensus,
    subtitleConsensus,
    captionBroadcastConsensus,
    breakingNewsConsensus,
    activeFaults,
    sttEnabled,
    setSttEnabled,
    llmMonitorEnabled,
    setLlmMonitorEnabled,
    breakingNewsEnabled,
    setBreakingNewsEnabled,
    captionBroadcastEnabled,
    setCaptionBroadcastEnabled,
    categoryDetectionEnabled,
    setCategoryDetectionEnabled,
    subtitleDetectionEnabled,
    setSubtitleDetectionEnabled,
    correctionEnabled,
    setCorrectionEnabled,
    emergencyBroadcastEnabled,
    setEmergencyBroadcastEnabled,
    onSignaling,
    sendSignaling,
  }
}
