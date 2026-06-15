import { createContext, useContext, useState, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import './styles.css'

const ToastContext = createContext(null)

const ICONS = {
  success: '✓',
  error: '✗',
  info: 'ⓘ',
}

let toastId = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timersRef = useRef({})

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, removing: true } : t)))
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 200)
  }, [])

  const showToast = useCallback(({ message, type = 'info', duration = 3000, onClick = null }) => {
    const id = ++toastId
    setToasts((prev) => [...prev, { id, message, type, onClick, removing: false }])
    timersRef.current[id] = setTimeout(() => {
      removeToast(id)
      delete timersRef.current[id]
    }, duration)
    return id
  }, [removeToast])

  const handleToastClick = useCallback((t) => {
    if (!t.onClick) return
    try { t.onClick() } catch { /* ignore */ }
    if (timersRef.current[t.id]) {
      clearTimeout(timersRef.current[t.id])
      delete timersRef.current[t.id]
    }
    removeToast(t.id)
  }, [removeToast])

  const portalRoot = document.getElementById('portal-root')

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {portalRoot && createPortal(
        <div className="uv-toast-container">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`uv-toast-item uv-toast-${t.type}${t.removing ? ' removing' : ''}${t.onClick ? ' uv-toast-clickable' : ''}`}
              role={t.onClick ? 'button' : undefined}
              tabIndex={t.onClick ? 0 : undefined}
              onClick={t.onClick ? () => handleToastClick(t) : undefined}
              onKeyDown={t.onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleToastClick(t) } } : undefined}
            >
              <span className="uv-toast-icon">{ICONS[t.type]}</span>
              <span className="uv-toast-message">{t.message}</span>
            </div>
          ))}
        </div>,
        portalRoot,
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
