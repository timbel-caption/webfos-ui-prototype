import { useEffect, useRef, useCallback } from 'react'
import { useLocalStorageState } from './useLocalStorageState'

// 채널 헬스(channelHealthMap) 의 변화를 추적해 sticky 한 "이슈 발생 채널" 목록을 관리.
//
// 트리거 조건 (false→true edge 만 추가):
//   - 자막미송출 active: health.{main|backup}.faults.subtitle_not_emitted.active === true
//   - 속보 탐지 확정:    health.{main|backup}.breakingNewsConfirmed === true
//   - main/backup 둘 중 하나라도 위 조건이면 그 채널은 "이슈 active".
//
// Sticky:
//   - 한 번 add 된 채널은 사용자가 dismiss 하기 전엔 list 에 계속 존재.
//   - active 가 다시 false 로 떨어지더라도 list 에서 자동으로 제거되지 않음.
//
// 자동 재등장:
//   - dismiss 후, prev 가 true 인 동안엔 add 안 됨 (지속 active 면 그대로 무시).
//   - prev 가 false 로 떨어졌다가 다시 true 가 되는 edge 가 발생하면 다시 add.
//
// 영구화: localStorage 'wrm.dashboard.issuedChannels' = JSON 배열.
// prev 상태는 메모리(useRef) 만 — 새로고침 직후 첫 tick 은 baseline 으로만 사용해 edge 미감지.
export function useChannelIssues(channelHealthMap) {
  const [issuedList, setIssuedList] = useLocalStorageState('wrm.dashboard.issuedChannels', [])

  // channelId → 이전 polling 에서의 anyActive 여부
  const prevActiveRef = useRef({})
  // 새로고침 직후 첫 healthMap 인지 여부
  const initializedRef = useRef(false)

  useEffect(() => {
    if (!channelHealthMap) return
    const entries = Object.entries(channelHealthMap)
    if (entries.length === 0) return

    // 현재 tick 에서의 anyActive 계산
    const nowActive = {}
    for (const [cid, h] of entries) {
      const variantActive = (v) => {
        if (!v) return false
        if (v?.faults?.subtitle_not_emitted?.active === true) return true
        if (v?.breakingNewsConfirmed === true) return true
        return false
      }
      nowActive[cid] = variantActive(h?.main) || variantActive(h?.backup)
    }

    if (!initializedRef.current) {
      // 첫 tick: prev 만 채우고 add/remove 판단 안 함 (이전 dismiss 상태 보호)
      prevActiveRef.current = nowActive
      initializedRef.current = true
      return
    }

    // false→true edge 감지
    const toAdd = []
    for (const cid of Object.keys(nowActive)) {
      const prev = !!prevActiveRef.current[cid]
      const now = nowActive[cid]
      if (now && !prev) toAdd.push(cid)
    }

    // prev 갱신은 항상 (edge 추적용)
    prevActiveRef.current = nowActive

    if (toAdd.length === 0) return

    setIssuedList(prev => {
      const arr = Array.isArray(prev) ? prev : []
      const set = new Set(arr)
      let changed = false
      for (const cid of toAdd) {
        if (!set.has(cid)) { set.add(cid); changed = true }
      }
      if (!changed) return prev
      // 순서 유지: 기존 + 새로 추가 (등장 순)
      return [...arr, ...toAdd.filter(cid => !arr.includes(cid))]
    })
  }, [channelHealthMap, setIssuedList])

  const dismissIssue = useCallback((channelId) => {
    setIssuedList(prev => {
      const arr = Array.isArray(prev) ? prev : []
      if (!arr.includes(channelId)) return prev
      return arr.filter(id => id !== channelId)
    })
    // prev 는 그대로 유지 — 현재 active 면 즉시 재추가되지 않게.
    // (다음 false→true edge 가 일어나야 다시 등장)
  }, [setIssuedList])

  const issuedChannelIds = Array.isArray(issuedList) ? issuedList : []
  return { issuedChannelIds, dismissIssue }
}
