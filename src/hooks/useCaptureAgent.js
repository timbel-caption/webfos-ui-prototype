import { useState, useEffect, useRef, useCallback } from 'react'
import {
  fetchCaptureAgentHealth,
  fetchCaptureAgentStatus,
  fetchCaptureAgentConfig,
  updateCaptureAgentConfig,
  toggleCaptureAgentSTT,
  fetchCaptureAgentSTTStatus,
  toggleCaptureAgentEmergency,
  toggleCaptureAgentLlmMonitor,
  toggleCaptureAgentBreakingNews,
  toggleCaptureAgentCaptionBroadcast,
  toggleCaptureAgentRecording,
  fetchCaptureAgentRecordingStatus,
} from '../services/adminApi'

const DEFAULT_POLL_INTERVAL = 5000

function normalizeStatus(raw) {
  return {
    running: raw?.running ?? false,
    profile: raw?.profile || '',
    videoHealthy: raw?.video_healthy ?? false,
    audioHealthy: raw?.audio_healthy ?? false,
    peers: raw?.peers ?? 0,
    emergencyBroadcast: raw?.emergency_broadcast ?? false,
  }
}

function normalizeHealth(raw) {
  const perf = raw?.performance || {}
  const disk = perf?.disk?.[0] || {}
  return {
    cpuPercent: perf?.cpu?.usage_percent ?? 0,
    memoryPercent: perf?.ram?.usage_percent ?? 0,
    diskPercent: disk?.usage_percent ?? 0,
  }
}

function normalizeSttStatus(raw) {
  return {
    enabled: raw?.enabled ?? false,
    healthy: raw?.healthy ?? false,
    connected: raw?.engine_connected ?? false,
  }
}

function normalizeRecordingStatus(raw) {
  return {
    recording: raw?.recording ?? false,
    currentFile: raw?.current_file || '',
    finalFile: raw?.final_file || '',
    startedAt: raw?.started_at || '',
    durationSec: raw?.duration_sec ?? 0,
  }
}

export function useCaptureAgent(agentHttpBase, accessCode, signalingWsUrl, options = {}) {
  const pollInterval = typeof options.pollMs === 'number' && options.pollMs > 0
    ? options.pollMs
    : DEFAULT_POLL_INTERVAL
  const [status, setStatus] = useState(null)
  const [health, setHealth] = useState(null)
  const [config, setConfig] = useState(null)
  const [sttStatus, setSttStatus] = useState(null)
  const [recordingStatus, setRecordingStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [connected, setConnected] = useState(false)
  const intervalRef = useRef(null)
  const failCountRef = useRef(0)
  const wsRef = useRef(null)

  const poll = useCallback(async () => {
    if (!agentHttpBase) return
    try {
      // /api/config 도 같이 polling — native GUI / monitor.html / 다른 브라우저에서 sub-toggle
      // (속보/특보, 폐쇄자막, 자동송출) 을 바꿔도 WaitingRoomPage 헤더가 ≤5s 내 동기화되도록.
      const [s, h, stt, rec, cfg] = await Promise.all([
        fetchCaptureAgentStatus(agentHttpBase, accessCode),
        fetchCaptureAgentHealth(agentHttpBase, accessCode),
        fetchCaptureAgentSTTStatus(agentHttpBase, accessCode),
        fetchCaptureAgentRecordingStatus(agentHttpBase, accessCode),
        fetchCaptureAgentConfig(agentHttpBase, accessCode),
      ])
      failCountRef.current = 0
      setStatus(normalizeStatus(s))
      setHealth(normalizeHealth(h))
      setSttStatus(normalizeSttStatus(stt))
      setRecordingStatus(normalizeRecordingStatus(rec))
      setConfig(cfg)
      setConnected(true)
      setError(null)
    } catch (err) {
      failCountRef.current += 1
      setError(err.message || '연결 실패')
      if (failCountRef.current >= 2) {
        setStatus(null)
        setHealth(null)
        setSttStatus(null)
        setRecordingStatus(null)
        setConnected(false)
      }
    } finally {
      setLoading(false)
    }
  }, [agentHttpBase, accessCode])

  // Initial load + config fetch
  useEffect(() => {
    if (!agentHttpBase) {
      setStatus(null)
      setHealth(null)
      setConfig(null)
      setSttStatus(null)
      setRecordingStatus(null)
      setLoading(false)
      setError(null)
      return
    }

    setLoading(true)
    setError(null)
    setConnected(false)
    failCountRef.current = 0

    // Fetch config once
    fetchCaptureAgentConfig(agentHttpBase, accessCode)
      .then(setConfig)
      .catch(() => {})

    poll()
    intervalRef.current = setInterval(poll, pollInterval)
    return () => clearInterval(intervalRef.current)
  }, [agentHttpBase, accessCode, poll, pollInterval])

  // WS 구독 — agent 가 broadcast 하는 llm_monitor_state 메시지로 토글 상태를 즉시 동기화.
  // (5초 polling 의 보완 — 외부 UI (native GUI, monitor.html, 다른 브라우저) 토글이 즉시 반영.)
  useEffect(() => {
    if (!signalingWsUrl || !accessCode) return
    const url = `${signalingWsUrl}${signalingWsUrl.includes('?') ? '&' : '?'}code=${encodeURIComponent(accessCode)}`
    let cancelled = false
    let reconnectTimer = null
    const connect = () => {
      if (cancelled) return
      try {
        const ws = new WebSocket(url)
        wsRef.current = ws
        ws.onmessage = (ev) => {
          let msg
          try { msg = JSON.parse(ev.data) } catch { return }
          if (msg?.type !== 'llm_monitor_state') return
          // 토글 상태 직접 갱신 — 5s poll 보다 빠르게.
          if (typeof msg.stt_enabled === 'boolean') {
            setSttStatus(prev => ({ ...(prev || {}), enabled: msg.stt_enabled }))
          }
          if (typeof msg.emergency_broadcast === 'boolean') {
            setStatus(prev => prev ? { ...prev, emergencyBroadcast: msg.emergency_broadcast } : prev)
          }
          if (typeof msg.breaking_news_enabled === 'boolean'
              || typeof msg.caption_broadcast_enabled === 'boolean'
              || typeof msg.enabled === 'boolean') {
            setConfig(prev => {
              if (!prev) return prev
              const monitor = { ...(prev.monitor || {}) }
              if (typeof msg.breaking_news_enabled === 'boolean') monitor.breaking_news_enabled = msg.breaking_news_enabled
              if (typeof msg.caption_broadcast_enabled === 'boolean') monitor.caption_broadcast_enabled = msg.caption_broadcast_enabled
              if (typeof msg.enabled === 'boolean') monitor.enabled = msg.enabled
              const next = { ...prev, monitor }
              if (typeof msg.emergency_broadcast === 'boolean') {
                next.emergency_broadcast = { ...(prev.emergency_broadcast || {}), enabled: msg.emergency_broadcast }
              }
              if (typeof msg.stt_enabled === 'boolean') {
                next.stt = { ...(prev.stt || {}), enabled: msg.stt_enabled }
              }
              return next
            })
          }
        }
        ws.onclose = () => {
          if (cancelled) return
          // 가벼운 재연결 (3초). 폴링이 fallback 으로 동작 중이라 공격적 백오프 불필요.
          reconnectTimer = setTimeout(connect, 3000)
        }
        ws.onerror = () => { try { ws.close() } catch {} }
      } catch {
        reconnectTimer = setTimeout(connect, 3000)
      }
    }
    connect()
    return () => {
      cancelled = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (wsRef.current) { try { wsRef.current.close() } catch {} wsRef.current = null }
    }
  }, [signalingWsUrl, accessCode])

  const toggleSTT = useCallback(async (enabled) => {
    if (!agentHttpBase) return
    try {
      await toggleCaptureAgentSTT(agentHttpBase, accessCode, enabled)
      const stt = await fetchCaptureAgentSTTStatus(agentHttpBase, accessCode)
      setSttStatus(normalizeSttStatus(stt))
    } catch (err) {
      throw err
    }
  }, [agentHttpBase, accessCode])

  const toggleEmergency = useCallback(async (enabled) => {
    if (!agentHttpBase) return
    try {
      const result = await toggleCaptureAgentEmergency(agentHttpBase, accessCode, enabled)
      // toggle 응답에서 직접 emergency_broadcast 반영
      setStatus(prev => prev ? { ...prev, emergencyBroadcast: result.emergency_broadcast ?? enabled } : prev)
      // STT 상태는 변경될 수 있으므로 refetch
      const stt = await fetchCaptureAgentSTTStatus(agentHttpBase, accessCode)
      setSttStatus(normalizeSttStatus(stt))
    } catch (err) {
      throw err
    }
  }, [agentHttpBase, accessCode])

  // LLM 화면 모니터링 (config.monitor.enabled) 토글. 응답의 llm_monitor_enabled 로 config 동기화.
  const toggleLlmMonitor = useCallback(async (enabled) => {
    if (!agentHttpBase) return
    try {
      const result = await toggleCaptureAgentLlmMonitor(agentHttpBase, accessCode, enabled)
      const next = !!result.llm_monitor_enabled
      setConfig(prev => prev ? { ...prev, monitor: { ...(prev.monitor || {}), enabled: next } } : prev)
    } catch (err) {
      throw err
    }
  }, [agentHttpBase, accessCode])

  // 긴급 속보/특보 모니터링 (config.monitor.breaking_news_enabled) 단독 토글.
  // monitor.enabled 전체와 독립 — 다른 LLM 서비스는 그대로 두고 breaking_news 만 ON/OFF.
  const toggleBreakingNews = useCallback(async (enabled) => {
    if (!agentHttpBase) return
    try {
      const result = await toggleCaptureAgentBreakingNews(agentHttpBase, accessCode, enabled)
      const next = !!result.breaking_news_enabled
      setConfig(prev => prev ? { ...prev, monitor: { ...(prev.monitor || {}), breaking_news_enabled: next } } : prev)
    } catch (err) {
      throw err
    }
  }, [agentHttpBase, accessCode])

  // 폐쇄자막 송출 감지 (config.monitor.caption_broadcast_enabled) 단독 토글.
  // ON 시 category/subtitle 도 함께 동작 + STT 자동 ON (agent applySttAutoLifecycle).
  const toggleCaptionBroadcast = useCallback(async (enabled) => {
    if (!agentHttpBase) return
    try {
      const result = await toggleCaptureAgentCaptionBroadcast(agentHttpBase, accessCode, enabled)
      const next = !!result.caption_broadcast_enabled
      setConfig(prev => prev ? { ...prev, monitor: { ...(prev.monitor || {}), caption_broadcast_enabled: next }, stt: { ...(prev.stt || {}), enabled: !!result.stt_enabled } } : prev)
      // STT 자동 lifecycle 결과를 sttStatus 에도 즉시 반영 (헤더 상단의 STT 인디케이터 동기화)
      const stt = await fetchCaptureAgentSTTStatus(agentHttpBase, accessCode)
      setSttStatus(normalizeSttStatus(stt))
    } catch (err) {
      throw err
    }
  }, [agentHttpBase, accessCode])

  // 녹화 토글. 응답의 recording 필드로 즉시 동기화 (다음 5s 폴링 전에 UI 업데이트).
  const toggleRecording = useCallback(async (enabled) => {
    if (!agentHttpBase) return
    try {
      const result = await toggleCaptureAgentRecording(agentHttpBase, accessCode, enabled)
      setRecordingStatus(prev => ({
        recording: result?.recording ?? enabled,
        currentFile: result?.current_file || '',
        finalFile: result?.final_file || (prev?.finalFile || ''),
        startedAt: prev?.startedAt || '',
        durationSec: prev?.durationSec || 0,
      }))
    } catch (err) {
      throw err
    }
  }, [agentHttpBase, accessCode])

  const updateConfig = useCallback(async (newConfig) => {
    if (!agentHttpBase) return
    try {
      const updated = await updateCaptureAgentConfig(agentHttpBase, accessCode, newConfig)
      setConfig(updated)
      return updated
    } catch (err) {
      throw err
    }
  }, [agentHttpBase, accessCode])

  const refetchConfig = useCallback(async () => {
    if (!agentHttpBase) return
    try {
      const c = await fetchCaptureAgentConfig(agentHttpBase, accessCode)
      setConfig(c)
    } catch (err) {
      throw err
    }
  }, [agentHttpBase, accessCode])

  return {
    status, health, config, sttStatus, recordingStatus,
    loading, error, connected,
    toggleSTT, toggleEmergency, toggleLlmMonitor, toggleBreakingNews, toggleCaptionBroadcast, toggleRecording,
    updateConfig, refetchConfig,
  }
}
