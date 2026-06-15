import { useState, useEffect, useRef } from 'react'
import Modal from '../Modal'
import './styles.css'

export function ChatPreview({ messages = [], unreadCount = 0, onSend, currentUserId, onMarkRead }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const messagesEndRef = useRef(null)
  const last = messages.length > 0 ? messages[messages.length - 1] : null

  const handleOpen = () => {
    setOpen(true)
    onMarkRead?.()
  }

  useEffect(() => {
    if (open) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open])

  const handleSend = (e) => {
    e.preventDefault()
    if (!input.trim()) return
    onSend?.(input.trim())
    setInput('')
  }

  const badgeText = unreadCount > 99 ? '99+' : unreadCount

  return (
    <>
      <div className="wp-chat-inline">
        <div className="wp-chat-icon-wrap">
          <button
            type="button"
            className="wp-chat-icon-btn"
            onClick={handleOpen}
            title="대기실 채팅"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </button>
          {unreadCount > 0 && (
            <span className="wp-chat-badge">{badgeText}</span>
          )}
        </div>
        {last && (
          <span className="wp-chat-preview" title={`${last.userName}: ${last.message}`}>
            <span className="wp-chat-preview-name">{last.userName}</span>
            <span className="wp-chat-preview-text">{last.message}</span>
          </span>
        )}
      </div>

      <Modal
        open={open}
        title={`대기실 채팅 (${messages.length})`}
        variant="info"
        confirmText="닫기"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      >
        <div className="wp-chat-modal-list">
          {messages.length === 0 && <div className="wp-chat-empty">채팅 메시지가 없습니다</div>}
          {messages.map((m, i) => (
            <div key={i} className={`wp-chat-modal-msg${m.userId === currentUserId ? ' mine' : ''}`}>
              <span className="wp-chat-modal-sender">{m.userName}</span>
              <span className="wp-chat-modal-text">{m.message}</span>
              <span className="wp-chat-modal-time">
                {m.timestamp
                  ? new Date(m.timestamp).toLocaleTimeString('ko-KR',
                      { hour: '2-digit', minute: '2-digit' })
                  : ''}
              </span>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
        {onSend && (
          <form className="wp-chat-modal-input-row" onSubmit={handleSend}>
            <input
              className="wp-chat-modal-input"
              type="text"
              placeholder="메시지를 입력하세요..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoFocus
            />
            <button type="submit" className="wp-chat-modal-send-btn" disabled={!input.trim()}>
              전송
            </button>
          </form>
        )}
      </Modal>
    </>
  )
}

export default ChatPreview
