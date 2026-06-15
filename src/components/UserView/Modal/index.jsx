import { useEffect, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import './styles.css'

function Modal({
  open,
  title,
  children,
  confirmText = '확인',
  cancelText = '취소',
  onConfirm,
  onCancel,
  loading = false,
  variant = 'confirm',
  className = '',
}) {
  const [closing, setClosing] = useState(false)

  const handleClose = useCallback(() => {
    if (loading) return
    setClosing(true)
    setTimeout(() => {
      setClosing(false)
      onCancel?.()
    }, 120)
  }, [loading, onCancel])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') handleClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, handleClose])

  if (!open && !closing) return null

  const portalRoot = document.getElementById('portal-root')
  if (!portalRoot) return null

  return createPortal(
    <div
      className={`uv-modal-overlay${closing ? ' closing' : ''}`}
      onClick={(e) => { if (e.target === e.currentTarget) handleClose() }}
    >
      <div className={`uv-modal-container ${className}`.trim()}>
        {title && (
          <div className="uv-modal-header">
            <h3 className="uv-modal-title">{title}</h3>
          </div>
        )}
        <div className="uv-modal-body">{children}</div>
        <div className="uv-modal-footer">
          {variant === 'confirm' && (
            <button className="uv-modal-btn uv-modal-btn-cancel" onClick={handleClose}>
              {cancelText}
            </button>
          )}
          <button
            className="uv-modal-btn uv-modal-btn-confirm"
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? '처리중...' : confirmText}
          </button>
        </div>
      </div>
    </div>,
    portalRoot,
  )
}

export default Modal
