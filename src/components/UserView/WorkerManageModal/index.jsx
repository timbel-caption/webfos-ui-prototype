import { useEffect, useState, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import './styles.css'

const SLOT_COUNT = 2

function WorkerManageModal({
  open,
  onClose,
  participants = [],
  activeWorkerUserIds = [],
  currentUserId,
  onPromote,
  onDemote,
}) {
  const [closing, setClosing] = useState(false)

  const handleClose = useCallback(() => {
    setClosing(true)
    setTimeout(() => {
      setClosing(false)
      onClose?.()
    }, 120)
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') handleClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, handleClose])

  const slots = useMemo(() => {
    const filled = activeWorkerUserIds
      .map(uid => participants.find(p => p.userId === uid))
      .filter(Boolean)
    const padded = [...filled]
    while (padded.length < SLOT_COUNT) padded.push(null)
    return padded.slice(0, SLOT_COUNT)
  }, [activeWorkerUserIds, participants])

  const waitingParticipants = useMemo(() => {
    return participants.filter(p => !activeWorkerUserIds.includes(p.userId))
  }, [participants, activeWorkerUserIds])

  const slotsFull = activeWorkerUserIds.length >= SLOT_COUNT

  if (!open && !closing) return null

  const portalRoot = document.getElementById('portal-root')
  if (!portalRoot) return null

  const handlePromote = (userId) => {
    if (slotsFull) return
    onPromote?.(userId)
  }

  const handleDemote = (userId) => {
    onDemote?.(userId)
  }

  return createPortal(
    <div
      className={`uv-modal-overlay${closing ? ' closing' : ''}`}
      onClick={(e) => { if (e.target === e.currentTarget) handleClose() }}
    >
      <div className="uv-modal-container wm-modal">
        <div className="uv-modal-header">
          <h3 className="uv-modal-title">작업자 관리</h3>
        </div>
        <div className="uv-modal-body wm-body">
          <section className="wm-section">
            <div className="wm-section-title">
              현재 작업자 <span className="wm-count">{activeWorkerUserIds.length}/{SLOT_COUNT}</span>
            </div>
            <ul className="wm-slot-list">
              {slots.map((p, idx) => (
                <li key={p?.userId || `empty-${idx}`} className={`wm-slot${p ? '' : ' wm-slot-empty'}`}>
                  {p ? (
                    <>
                      <span className="wm-name">{p.name}</span>
                      <span className={`wm-role wm-role-${p.roleCode === 'admin' ? 'admin' : 'worker'}`}>
                        {p.roleCode === 'admin' ? '관리' : '작업'}
                      </span>
                      {p.userId === currentUserId && <span className="wm-me">(나)</span>}
                      <button
                        type="button"
                        className="wm-demote-btn"
                        title="관전으로 돌리기"
                        onClick={() => handleDemote(p.userId)}
                      >
                        관전으로
                      </button>
                    </>
                  ) : (
                    <span className="wm-placeholder">— 빈 자리 —</span>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="wm-section">
            <div className="wm-section-title">
              관전 중 <span className="wm-count">{waitingParticipants.length}</span>
            </div>
            {waitingParticipants.length === 0 ? (
              <div className="wm-empty">관전 중인 사용자가 없습니다.</div>
            ) : (
              <ul className="wm-waiting-list">
                {waitingParticipants.map(p => {
                  const isMe = p.userId === currentUserId
                  const isAdmin = p.roleCode === 'admin'
                  return (
                    <li key={p.userId} className="wm-waiting-item">
                      <span className="wm-name">{p.name}</span>
                      <span className={`wm-role wm-role-${isAdmin ? 'admin' : 'worker'}`}>
                        {isAdmin ? '관리' : '작업'}
                      </span>
                      {isMe && <span className="wm-me">(나)</span>}
                      <button
                        type="button"
                        className="wm-promote-btn"
                        disabled={slotsFull}
                        title={slotsFull ? '작업자 슬롯이 가득 찼습니다' : '작업자로 편입'}
                        onClick={() => handlePromote(p.userId)}
                      >
                        작업자로 편입
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {slotsFull && waitingParticipants.length > 0 && (
              <div className="wm-hint">작업자 슬롯이 가득 차 있어 추가 편입이 불가합니다.</div>
            )}
          </section>
        </div>
        <div className="uv-modal-footer">
          <button className="uv-modal-btn uv-modal-btn-cancel" onClick={handleClose}>
            닫기
          </button>
        </div>
      </div>
    </div>,
    portalRoot,
  )
}

export default WorkerManageModal
