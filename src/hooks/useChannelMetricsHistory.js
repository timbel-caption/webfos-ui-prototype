import { useEffect, useRef, useState } from 'react'

const MAX_SAMPLES = 60

// 채널별 cpu/ram 시계열을 클라이언트에서 축적.
// channelHealthMap 이 10초마다 갱신되므로 (WaitingRoomPage 의 collectVariant),
// 그 변경을 감지해 channelId → [{ts, cpu, ram, peers}] 최근 60샘플 (=10분치) 보존.
// 별도 폴링/네트워크 호출 없음 — 서버 부하 증가 없음.
//
// page reload 시 history 는 초기화 (메모리 only). 이는 시스템 탭의 sparkline 추세용으로 충분.
export function useChannelMetricsHistory(channelHealthMap) {
  const [byChannel, setByChannel] = useState({})
  const lastTickRef = useRef(0)

  // 외부 폴링 결과(channelHealthMap) 의 매 변화를 시계열로 누적하는 것이 본질 —
  // derived state 패턴이 아니므로 set-state-in-effect 규칙 의도를 벗어남.
  useEffect(() => {
    const now = Date.now()
    // 같은 폴링 사이클 (10초) 안에 여러 번 render 가 일어나도 단일 샘플만 추가.
    if (now - lastTickRef.current < 4000) return
    lastTickRef.current = now

    if (!channelHealthMap || Object.keys(channelHealthMap).length === 0) return

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setByChannel(prev => {
      const next = { ...prev }
      for (const [cid, h] of Object.entries(channelHealthMap)) {
        // main variant 우선, 없으면 backup
        const m = h?.main?.online ? h.main : (h?.backup?.online ? h.backup : null)
        if (!m) continue
        const sample = {
          ts: now,
          cpu: typeof m.cpuPercent === 'number' ? m.cpuPercent : null,
          ram: typeof m.memoryPercent === 'number' ? m.memoryPercent : null,
          peers: typeof m.peers === 'number' ? m.peers : 0,
        }
        const arr = next[cid] ? [...next[cid], sample] : [sample]
        if (arr.length > MAX_SAMPLES) arr.shift()
        next[cid] = arr
      }
      return next
    })
  }, [channelHealthMap])

  return byChannel
}
