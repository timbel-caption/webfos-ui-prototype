import { useState, useCallback } from 'react'

const STORAGE_KEY = 'user-client-keyboard-settings'
const HIGHLIGHT_STORAGE_KEY = 'user-client-highlight-settings'
const AUTOSEND_STORAGE_KEY = 'user-client-autosend-settings'
const DEFAULT_AUTOSEND = 0  // 0 = 사용안함
const DEFAULT_KEYS = {
  partialConfirm: 'F1',
  fullConfirmAndPass: 'Insert',
  phraseSubstitute: 'F3',
  phraseRegister: 'F10',
  clearAll: 'F12',
  deleteLastWord: 'F4',
  deletePeerFirstWord: 'F8',
}
const DEFAULT_HIGHLIGHT = '#3b82f6'

export function useKeyboardSettings() {
  const [keys, setKeys] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? { ...DEFAULT_KEYS, ...JSON.parse(saved) } : DEFAULT_KEYS
    } catch {
      return DEFAULT_KEYS
    }
  })

  const [autoSend, setAutoSendState] = useState(() => {
    try {
      const v = parseInt(localStorage.getItem(AUTOSEND_STORAGE_KEY), 10)
      return isNaN(v) ? DEFAULT_AUTOSEND : v
    } catch { return DEFAULT_AUTOSEND }
  })

  const [highlightColor, setHighlightColorState] = useState(() => {
    try {
      return localStorage.getItem(HIGHLIGHT_STORAGE_KEY) || DEFAULT_HIGHLIGHT
    } catch {
      return DEFAULT_HIGHLIGHT
    }
  })

  const updateKey = useCallback((action, newKey) => {
    setKeys(prev => {
      const next = { ...prev, [action]: newKey }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const resetKeys = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setKeys(DEFAULT_KEYS)
  }, [])

  const setHighlightColor = useCallback((color) => {
    localStorage.setItem(HIGHLIGHT_STORAGE_KEY, color)
    setHighlightColorState(color)
  }, [])

  const resetHighlightColor = useCallback(() => {
    localStorage.removeItem(HIGHLIGHT_STORAGE_KEY)
    setHighlightColorState(DEFAULT_HIGHLIGHT)
  }, [])

  const setAutoSend = useCallback((value) => {
    const v = parseInt(value, 10) || 0
    localStorage.setItem(AUTOSEND_STORAGE_KEY, String(v))
    setAutoSendState(v)
  }, [])

  const resetAutoSend = useCallback(() => {
    localStorage.removeItem(AUTOSEND_STORAGE_KEY)
    setAutoSendState(DEFAULT_AUTOSEND)
  }, [])

  return { keys, updateKey, resetKeys, DEFAULT_KEYS, highlightColor, setHighlightColor, resetHighlightColor, DEFAULT_HIGHLIGHT, autoSend, setAutoSend, resetAutoSend, DEFAULT_AUTOSEND }
}
