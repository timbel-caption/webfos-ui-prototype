import { useState, useEffect, useRef, useCallback } from 'react'
import {
  fetchCaptureAgentHealth,
  fetchCaptureAgentStatus,
  fetchCaptureAgentSTTStatus,
  toggleCaptureAgentSTT,
} from '../../services/adminApi'

const POLL_INTERVAL = 1500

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

export function useCaptureAgent(agentHttpBase, accessCode) {
  const [status, setStatus] = useState(null)
  const [health, setHealth] = useState(null)
  const [sttStatus, setSttStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [connected, setConnected] = useState(false)
  const intervalRef = useRef(null)

  const poll = useCallback(async () => {
    if (!agentHttpBase) return
    try {
      const [s, h, stt] = await Promise.all([
        fetchCaptureAgentStatus(agentHttpBase, accessCode),
        fetchCaptureAgentHealth(agentHttpBase, accessCode),
        fetchCaptureAgentSTTStatus(agentHttpBase, accessCode),
      ])
      setStatus(normalizeStatus(s))
      setHealth(normalizeHealth(h))
      setSttStatus(normalizeSttStatus(stt))
      setConnected(true)
      setError(null)
    } catch (err) {
      setError(err.message || '연결 실패')
      setStatus(null)
      setHealth(null)
      setSttStatus(null)
      setConnected(false)
    } finally {
      setLoading(false)
    }
  }, [agentHttpBase, accessCode])

  useEffect(() => {
    if (!agentHttpBase) {
      setStatus(null)
      setHealth(null)
      setSttStatus(null)
      setLoading(false)
      setError(null)
      setConnected(false)
      return
    }

    setLoading(true)
    setError(null)
    setConnected(false)

    poll()
    intervalRef.current = setInterval(poll, POLL_INTERVAL)
    return () => clearInterval(intervalRef.current)
  }, [agentHttpBase, accessCode, poll])

  const toggleSTT = useCallback(async (enabled) => {
    if (!agentHttpBase) return
    await toggleCaptureAgentSTT(agentHttpBase, accessCode, enabled)
    const stt = await fetchCaptureAgentSTTStatus(agentHttpBase, accessCode)
    setSttStatus(normalizeSttStatus(stt))
  }, [agentHttpBase, accessCode])

  return { status, health, sttStatus, loading, error, connected, toggleSTT }
}
