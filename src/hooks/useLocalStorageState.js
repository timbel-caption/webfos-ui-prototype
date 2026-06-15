import { useState, useCallback, useEffect } from 'react'

// JSON 직렬화/역직렬화 + localStorage 영구화 state.
// Setter 는 functional update 도 지원. storage event 로 같은 키를 쓰는 다른 탭 변경도 반영.
// SSR-safe: window 없을 때 default 반환.
export function useLocalStorageState(key, defaultValue) {
  const [state, setState] = useState(() => {
    if (typeof window === 'undefined') return defaultValue
    try {
      const raw = window.localStorage.getItem(key)
      if (raw === null) return defaultValue
      return JSON.parse(raw)
    } catch {
      return defaultValue
    }
  })

  const set = useCallback((next) => {
    setState(prev => {
      const value = typeof next === 'function' ? next(prev) : next
      try {
        if (value === undefined) window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, JSON.stringify(value))
      } catch { /* quota / private mode 등 — UI state 는 계속 유지 */ }
      return value
    })
  }, [key])

  // 다른 탭에서 같은 키가 바뀌면 동기화. functional setState 로 비교하여 동일 값이면 no-op.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onStorage = (e) => {
      if (e.key !== key || e.storageArea !== window.localStorage) return
      let next
      try {
        next = e.newValue === null ? defaultValue : JSON.parse(e.newValue)
      } catch {
        return
      }
      setState(prev => {
        if (JSON.stringify(next) === JSON.stringify(prev)) return prev
        return next
      })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [key, defaultValue])

  return [state, set]
}
