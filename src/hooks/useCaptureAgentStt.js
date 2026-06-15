import { useState, useEffect, useRef, useCallback } from 'react'

export function useCaptureAgentStt(signalingWsUrl, accessCode) {
  const [sttPartialText, setSttPartialText] = useState('')
  const [confirmedItems, setConfirmedItems] = useState([])
  const [subtitleItems, setSubtitleItems] = useState([])
  const [convertedItems, setConvertedItems] = useState([])
  const [wsConnected, setWsConnected] = useState(false)

  const wsRef = useRef(null)
  const reconnectTimer = useRef(null)

  const clearAll = useCallback(() => {
    setSttPartialText('')
    setConfirmedItems([])
    setSubtitleItems([])
    setConvertedItems([])
  }, [])

  useEffect(() => {
    if (!signalingWsUrl || !accessCode) {
      setWsConnected(false)
      return
    }

    let active = true

    const connect = () => {
      if (!active) return

      const url = `${signalingWsUrl}${signalingWsUrl.includes('?') ? '&' : '?'}code=${encodeURIComponent(accessCode)}`
      const ws = new WebSocket(url)
      wsRef.current = ws

      ws.onopen = () => {
        if (!active) return
        console.log('[useCaptureAgentStt] WS opened')
      }

      ws.onmessage = (event) => {
        if (!active) return
        try {
          const msg = JSON.parse(event.data)

          switch (msg.type) {
            case 'id':
              // Connection confirmed
              setWsConnected(true)
              break

            case 'stt_result':
              setSttPartialText(prev => {
                const next = prev + msg.text
                return next.length > 200 ? next.slice(-200) : next
              })
              break

            case 'stt_final_batch':
              setConfirmedItems(prev => [...prev, {
                text: msg.text,
                wordCount: msg.word_count,
                score: null,
                timestamp: Date.now(),
              }])
              break

            case 'similarity_result':
              setConfirmedItems(prev => {
                if (prev.length === 0) return prev
                const updated = [...prev]
                updated[updated.length - 1] = { ...updated[updated.length - 1], score: msg.score }
                return updated
              })
              break

            case 'stt_converted':
              setConvertedItems(prev => [...prev, {
                text: msg.text ?? '',
                original: msg.original ?? '',
                wordCount: msg.word_count ?? null,
                emergencyBroadcast: !!msg.emergency_broadcast,
                receivedAt: Date.now(),
              }])
              break

            case 'subtitle_received':
              setSubtitleItems(prev => [...prev, {
                text: msg.text ?? '',
                clientId: msg.client_id ?? null,
                timestamp: msg.timestamp ?? null,
                receivedAt: Date.now(),
              }])
              break
          }
        } catch (e) {
          // ignore non-JSON or parse errors
        }
      }

      ws.onclose = () => {
        if (!active) return
        setWsConnected(false)
        wsRef.current = null
        reconnectTimer.current = setTimeout(connect, 3000)
      }

      ws.onerror = () => {
        // onclose will fire after this
      }
    }

    // Clear data on URL/code change
    clearAll()
    connect()

    return () => {
      active = false
      if (reconnectTimer.current) {
        clearTimeout(reconnectTimer.current)
        reconnectTimer.current = null
      }
      if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
        wsRef.current.close()
        wsRef.current = null
      }
      setWsConnected(false)
    }
  }, [signalingWsUrl, accessCode, clearAll])

  return { sttPartialText, confirmedItems, subtitleItems, convertedItems, wsConnected, clearAll }
}
