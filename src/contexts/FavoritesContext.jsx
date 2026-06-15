// 글로벌 즐겨찾기 사이드바를 위한 데이터 + UI state context.
//
// 책임:
//   1) 모든 채널의 목록 + 캡처에이전트 detail / health / 현재 방송 polling (단일 소스)
//   2) 즐겨찾기 채널 IDs (localStorage 영구화)
//   3) 사이드바 UI state (open / pinned / width / columns)
//   4) 글로벌 영상 ON/OFF (previewEnabled)
//   5) sticky 이슈 채널 (useChannelIssues 위임)
//   6) 액션: toggleFavorite, toggleChannelAction (with optimistic patch), updateChannelDescription
//
// 마운트 위치: App.jsx 의 Layout 으로 감싸는 라우트 블록 안. ChannelRoomLayout / LoginPage 는 wrap 밖.
//
// 폴링 주기는 WaitingRoomPage 원본 로직과 동일 (10s channels/statuses/health, 30s programs).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  fetchChannels,
  fetchWaitingRoomStatuses,
  fetchWaitingRoomChannelDetail,
  fetchSchedules,
  fetchCaptureAgentStatus,
  fetchCaptureAgentSTTStatus,
  fetchCaptureAgentHealth,
  fetchCaptureAgentConfig,
  fetchCaptureAgentRecordingStatus,
  updateChannel,
} from '../services/adminApi'
import { useLocalStorageState } from '../hooks/useLocalStorageState'
import { useChannelIssues } from '../hooks/useChannelIssues'
import {
  toggleChannelAction as toggleChannelActionApi,
  patchHealthOptimistic,
} from '../pages/WaitingRoomPage/dashboard/dashboardActions'

const FavoritesContext = createContext(null)

const OFFLINE = {
  online: false, running: false, videoHealthy: false, audioHealthy: false, sttHealthy: false,
  sttEnabled: false, llmMonitorEnabled: false,
  peers: 0, emergencyBroadcast: false,
  cpuPercent: null, memoryPercent: null, diskPercent: null,
  faults: {},
  breakingNewsEnabled: null, captionBroadcastEnabled: null, recording: false,
  breakingNewsConfirmed: false,
}

function parseFaults(arr) {
  if (!Array.isArray(arr)) return {}
  const out = {}
  for (const f of arr) {
    if (!f || typeof f.fault !== 'string') continue
    out[f.fault] = {
      active: !!f.active,
      durationMs: typeof f.duration_ms === 'number' ? f.duration_ms : 0,
      sinceMs: typeof f.since_ms === 'number' ? f.since_ms : 0,
      level: f.level || 'info',
      name: f.name || f.fault,
    }
  }
  return out
}

// ── 부하 분리: fast (매 tick) vs slow (가끔) ───────────────────────────
// fast: status / health / stt / recording (4 endpoints)  — 자주 변하는 운영 상태
// slow: config (1 endpoint)                              — 거의 변하지 않는 토글 설정
// includeConfig=true 시 5개 endpoint 모두 호출, false 시 4개만 호출.
async function collectVariant(url, code, includeConfig = true) {
  if (!url) return null
  const promises = [
    fetchCaptureAgentStatus(url, code),
    fetchCaptureAgentSTTStatus(url, code),
    fetchCaptureAgentHealth(url, code),
    fetchCaptureAgentRecordingStatus(url, code),
  ]
  if (includeConfig) promises.push(fetchCaptureAgentConfig(url, code))
  const results = await Promise.allSettled(promises)
  const [statusRes, sttRes, healthRes, recRes, configRes] = results
  if (statusRes.status !== 'fulfilled') return { ...OFFLINE }
  const s = statusRes.value || {}
  const stt = sttRes.status === 'fulfilled' ? (sttRes.value || {}) : {}
  const h = healthRes.status === 'fulfilled' ? (healthRes.value || {}) : null
  const rec = recRes.status === 'fulfilled' ? (recRes.value || {}) : null
  const cfg = (includeConfig && configRes?.status === 'fulfilled') ? (configRes.value || null) : null
  const perf = h?.performance || {}
  const disk0 = perf?.disk?.[0] || null
  const out = {
    online: true,
    running: !!s.running,
    videoHealthy: !!s.video_healthy,
    audioHealthy: !!s.audio_healthy,
    peers: typeof s.peers === 'number' ? s.peers : 0,
    sttEnabled: !!stt.enabled,
    sttHealthy: stt.enabled ? !!(stt.healthy && stt.engine_connected) : null,
    emergencyBroadcast: !!s.emergency_broadcast,
    recording: !!rec?.recording,
    breakingNewsConfirmed: s?.llm_consensus?.breaking_news?.confirmed_state === 1,
    cpuPercent: typeof perf?.cpu?.usage_percent === 'number' ? perf.cpu.usage_percent : null,
    memoryPercent: typeof perf?.ram?.usage_percent === 'number' ? perf.ram.usage_percent : null,
    diskPercent: disk0 && typeof disk0.usage_percent === 'number' ? disk0.usage_percent : null,
    faults: parseFaults(s.faults),
  }
  if (includeConfig) {
    out.llmMonitorEnabled = !!cfg?.monitor?.enabled
    out.breakingNewsEnabled = cfg?.monitor ? cfg.monitor.breaking_news_enabled !== false : null
    out.captionBroadcastEnabled = cfg?.monitor ? cfg.monitor.caption_broadcast_enabled !== false : null
  }
  return out
}

// fast tick 결과를 이전 entry 와 병합 — config 필드는 prev 에서 유지.
// 그리고 결과가 prev 와 의미상 동일(JSON-equal) 이면 prev 참조를 그대로 반환 —
// React.memo / 자식 컴포넌트의 props 비교가 reference equality 로 skip 되도록.
function mergePrevVariant(prev, fresh, hadConfig) {
  if (!fresh) return null
  const merged = hadConfig
    ? fresh
    : {
        ...fresh,
        llmMonitorEnabled: prev?.llmMonitorEnabled ?? null,
        breakingNewsEnabled: prev?.breakingNewsEnabled ?? null,
        captionBroadcastEnabled: prev?.captionBroadcastEnabled ?? null,
      }
  if (prev) {
    try {
      if (JSON.stringify(prev) === JSON.stringify(merged)) return prev
    } catch { /* circular 등 무시 */ }
  }
  return merged
}

export function FavoritesProvider({ children }) {
  // ── 채널 + 상태 ──────────────────────────────────────────────────
  const [channels, setChannels] = useState([])
  const [waitingRoomStatuses, setWaitingRoomStatuses] = useState([])
  const [roomsLoading, setRoomsLoading] = useState(true)
  const [channelDetails, setChannelDetails] = useState({})
  const [channelHealthMap, setChannelHealthMap] = useState({})
  const [channelProgramMap, setChannelProgramMap] = useState({})

  // ── 즐겨찾기 + 사이드바 UI 영구화 ────────────────────────────────
  const [favoritesList, setFavoritesList] = useLocalStorageState('wrm.dashboard.favorites', [])
  const [open, setOpen] = useLocalStorageState('wrm.favorites.sidebar.open', false)
  const [pinned, setPinned] = useLocalStorageState('wrm.favorites.sidebar.pinned', true)
  const [width, setWidth] = useLocalStorageState('wrm.favorites.sidebar.width', 360)
  const [columns, setColumns] = useLocalStorageState('wrm.favorites.sidebar.columns', '1')
  const [previewEnabled, setPreviewEnabled] = useLocalStorageState('wrm.dashboard.previewEnabled', true)
  // 대시보드 폴링 주기 (ms) — 채널 목록/대기실 + Agent 헬스 두 폴링이 공유.
  const [pollMs, setPollMs] = useLocalStorageState('wrm.dashboard.pollMs', 10000)

  const favorites = useMemo(
    () => new Set(Array.isArray(favoritesList) ? favoritesList : []),
    [favoritesList],
  )

  const toggleFavorite = useCallback((channelId, next) => {
    setFavoritesList(prev => {
      const arr = Array.isArray(prev) ? prev : []
      if (next) {
        if (arr.includes(channelId)) return arr
        return [...arr, channelId]
      }
      return arr.filter(id => id !== channelId)
    })
  }, [setFavoritesList])

  const togglePreview = useCallback(() => setPreviewEnabled(v => !v), [setPreviewEnabled])

  // ── rooms (derived) ──────────────────────────────────────────────
  const rooms = useMemo(() => channels.map(ch => {
    const wr = waitingRoomStatuses.find(r => r.channelId === ch.id)
    return { channelId: ch.id, channelName: ch.name, participantCount: wr?.participantCount || 0 }
  }), [channels, waitingRoomStatuses])

  // ── 액션 로딩 추적 ──────────────────────────────────────────────
  const [actionLoadingByChannel, setActionLoadingByChannel] = useState({})
  const setLoading = useCallback((channelId, action, on) => {
    setActionLoadingByChannel(prev => {
      const setCur = new Set(prev[channelId] || [])
      if (on) setCur.add(action); else setCur.delete(action)
      return { ...prev, [channelId]: setCur }
    })
  }, [])

  const toggleChannelActionFn = useCallback(async (channelId, variant, action, next) => {
    const detail = channelDetails[channelId]
    if (!detail) return
    setLoading(channelId, action, true)
    try {
      await toggleChannelActionApi(detail, variant, action, next)
      const patch = (() => {
        switch (action) {
          case 'emergency':        return { emergencyBroadcast: next }
          case 'breakingNews':     return { breakingNewsEnabled: next }
          case 'captionBroadcast': return { captionBroadcastEnabled: next }
          case 'recording':        return { recording: next }
          default: return null
        }
      })()
      if (patch) patchHealthOptimistic(setChannelHealthMap, channelId, variant, patch)
    } finally {
      setLoading(channelId, action, false)
    }
  }, [channelDetails, setLoading])

  const updateChannelDescription = useCallback(async (channelId, description) => {
    await updateChannel(channelId, { description })
    setChannels(prev => prev.map(ch => ch.id === channelId ? { ...ch, description } : ch))
  }, [])

  // ── Polling 1: channels + waiting room statuses (10s) ─────────────
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const [channelsRes, statusesRes] = await Promise.all([
          fetchChannels(1, 100),
          fetchWaitingRoomStatuses(),
        ])
        if (!active) return
        setChannels(Array.isArray(channelsRes?.channels) ? channelsRes.channels : [])
        setWaitingRoomStatuses(Array.isArray(statusesRes) ? statusesRes : [])
      } catch {} finally {
        if (active) setRoomsLoading(false)
      }
    }
    load()
    const interval = setInterval(load, pollMs)
    return () => { active = false; clearInterval(interval) }
  }, [pollMs])

  // ── Polling 2: channelDetails lazy load (rooms 추가 시) ──────────
  useEffect(() => {
    let active = true
    const missing = rooms.filter(r => !channelDetails[r.channelId])
    if (missing.length === 0) return

    Promise.allSettled(
      missing.map(r =>
        fetchWaitingRoomChannelDetail(r.channelId).then(detail => ({ channelId: r.channelId, detail }))
      )
    ).then(results => {
      if (!active) return
      const newDetails = {}
      for (const r of results) {
        if (r.status === 'fulfilled') newDetails[r.value.channelId] = r.value.detail
      }
      if (Object.keys(newDetails).length > 0) {
        setChannelDetails(prev => ({ ...prev, ...newDetails }))
      }
    })

    return () => { active = false }
  }, [rooms, channelDetails])

  // ── Polling 3: CaptureAgent health — 부하 최적화 ──
  //   매 tick: main fast (status/health/stt/recording, 4 endpoint)
  //   매 SLOW_DIVISOR tick: config 도 함께 (5 endpoint) — 토글 갱신용
  //   매 BACKUP_DIVISOR tick: backup variant 도 fetch (그 외 tick 은 이전값 유지)
  //   기본 10s pollMs 기준: main fast 10s, config 60s, backup 30s
  // 채널당 평균 endpoint 호출 수: 4 + (5/6) + (4 + 5/6)/3 ≈ 6.4 → 기존 10 의 약 64%
  useEffect(() => {
    const entries = Object.entries(channelDetails)
    if (entries.length === 0) return

    const SLOW_DIVISOR = 6   // config: 매 6 tick
    const BACKUP_DIVISOR = 3 // backup: 매 3 tick

    let active = true
    let tickCount = 0

    const tick = async () => {
      tickCount += 1
      const wantConfig = tickCount === 1 || tickCount % SLOW_DIVISOR === 0
      const wantBackup = tickCount === 1 || tickCount % BACKUP_DIVISOR === 0

      const results = await Promise.allSettled(
        entries.map(async ([id, d]) => {
          const [main, backup] = await Promise.all([
            collectVariant(d.signalingHttpUrlMain, d.accessCodeMain, wantConfig),
            wantBackup
              ? collectVariant(d.signalingHttpUrlBackup, d.accessCodeBackup, wantConfig)
              : Promise.resolve(undefined), // skip — prev 유지
          ])
          return { id, main, backup, wantConfig, wantBackup }
        })
      )
      if (!active) return
      setChannelHealthMap(prev => {
        const next = { ...prev }
        for (const r of results) {
          if (r.status !== 'fulfilled') continue
          const { id, main, backup } = r.value
          const prevEntry = next[id] || {}
          const nextMain = mergePrevVariant(prevEntry.main, main, wantConfig)
          const nextBackup = backup === undefined
            ? prevEntry.backup                                    // skip — 그대로
            : mergePrevVariant(prevEntry.backup, backup, wantConfig)
          // entry 의 두 자식 참조가 모두 동일하면 entry 자체도 prev 참조 유지 —
          // 자식 카드의 React.memo 가 health === 비교로 skip 가능
          if (nextMain === prevEntry.main && nextBackup === prevEntry.backup && next[id]) {
            continue
          }
          next[id] = { main: nextMain, backup: nextBackup }
        }
        return next
      })
    }
    tick()
    const interval = setInterval(tick, pollMs)
    return () => { active = false; clearInterval(interval) }
  }, [channelDetails, pollMs])

  // ── Polling 4: 채널별 현재/다음 방송 (30s) ────────────────────────
  const channelIdsKey = rooms.map(r => r.channelId).join(',')
  useEffect(() => {
    if (rooms.length === 0) return
    let active = true
    const channelIds = rooms.map(r => r.channelId)

    const loadAll = async () => {
      const today = new Date().toISOString().slice(0, 10)
      const results = await Promise.allSettled(
        channelIds.map(async (cid) => {
          const res = await fetchSchedules({
            channel_id: cid,
            broadcast_date_from: today,
            broadcast_date_to: today,
            page_size: 100,
            top_level_only: true,
          })
          const schedules = res?.schedules || res?.data || []
          const now = new Date()
          const onAir = schedules.find(s => {
            if (s.status_code === 'on_air') return true
            const start = new Date(s.scheduled_start_at)
            const end = s.scheduled_end_at ? new Date(s.scheduled_end_at) : null
            return start <= now && (!end || now <= end)
          }) || null
          const future = schedules
            .filter(s => s !== onAir && new Date(s.scheduled_start_at) > now)
            .sort((a, b) => new Date(a.scheduled_start_at) - new Date(b.scheduled_start_at))
          const next = future[0] || null
          return { cid, program: {
            current: onAir ? {
              name: onAir.program_name,
              startTime: onAir.start_time,
              endTime: onAir.end_time,
            } : null,
            next: next ? {
              name: next.program_name,
              startTime: next.start_time,
              endTime: next.end_time,
            } : null,
          } }
        })
      )
      if (!active) return
      const map = {}
      for (const r of results) {
        if (r.status === 'fulfilled') map[r.value.cid] = r.value.program
      }
      setChannelProgramMap(map)
    }

    loadAll()
    const interval = setInterval(loadAll, 30000)
    return () => { active = false; clearInterval(interval) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelIdsKey])

  // ── 이슈 감지 (sticky) ──────────────────────────────────────────
  const { issuedChannelIds, dismissIssue } = useChannelIssues(channelHealthMap)

  // ── 채널 이름 lookup helper ─────────────────────────────────────
  const getChannelName = useCallback((channelId) => {
    const room = rooms.find(r => r.channelId === channelId)
    return room?.channelName || channelDetails[channelId]?.name || channelId
  }, [rooms, channelDetails])

  const value = useMemo(() => ({
    // 데이터
    channels, rooms, channelDetails, channelHealthMap, channelProgramMap,
    roomsLoading,
    // 즐겨찾기
    favoritesList, favorites, toggleFavorite,
    // 사이드바 UI
    open, setOpen, pinned, setPinned, width, setWidth, columns, setColumns,
    // 글로벌 영상
    previewEnabled, togglePreview,
    // 폴링 주기
    pollMs, setPollMs,
    // 이슈
    issuedChannelIds, dismissIssue,
    // 액션
    actionLoadingByChannel, toggleChannelAction: toggleChannelActionFn,
    updateChannelDescription, setChannels, setChannelHealthMap,
    // 헬퍼
    getChannelName,
  }), [
    channels, rooms, channelDetails, channelHealthMap, channelProgramMap, roomsLoading,
    favoritesList, favorites, toggleFavorite,
    open, setOpen, pinned, setPinned, width, setWidth, columns, setColumns,
    previewEnabled, togglePreview,
    pollMs, setPollMs,
    issuedChannelIds, dismissIssue,
    actionLoadingByChannel, toggleChannelActionFn, updateChannelDescription,
    getChannelName,
  ])

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}

export function useFavorites() {
  const ctx = useContext(FavoritesContext)
  if (!ctx) {
    throw new Error('useFavorites must be used inside <FavoritesProvider>')
  }
  return ctx
}
