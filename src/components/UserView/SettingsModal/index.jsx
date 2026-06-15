import { useState, useEffect, useCallback } from 'react'
import Modal from '../Modal'
import './styles.css'

const ACTION_LABELS = {
  partialConfirm: '부분 확정',
  fullConfirmAndPass: '전체 확정 + 턴 넘기기',
  phraseSubstitute: '상용구 치환',
  phraseRegister: '상용구 등록',
  clearAll: '전체 삭제',
  deleteLastWord: '마지막 어절 삭제',
  deletePeerFirstWord: '상대 첫 어절 삭제',
}

function SettingsModal({
  open, onClose, keys, updateKey, resetKeys, DEFAULT_KEYS,
  highlightColor, setHighlightColor, resetHighlightColor, DEFAULT_HIGHLIGHT,
  autoSend, setAutoSend, resetAutoSend, DEFAULT_AUTOSEND,
  onResetLayout,
}) {
  const [listening, setListening] = useState(null)

  const hasDuplicate = useCallback(() => {
    const vals = Object.values(keys)
    return new Set(vals).size !== vals.length
  }, [keys])

  useEffect(() => {
    if (!listening) return
    const handler = (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        setListening(null)
        return
      }
      updateKey(listening, e.key)
      setListening(null)
    }
    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
  }, [listening, updateKey])

  useEffect(() => {
    if (!open) setListening(null)
  }, [open])

  const handleResetAll = useCallback(() => {
    resetKeys()
    resetHighlightColor()
    resetAutoSend()
  }, [resetKeys, resetHighlightColor, resetAutoSend])

  return (
    <Modal
      open={open}
      title="환경설정"
      confirmText="닫기"
      variant="alert"
      onConfirm={onClose}
      onCancel={onClose}
    >
      <div className="uv-settings-content">
        <div className="uv-settings-section">
          <h4 className="uv-settings-section-title">단축키 설정</h4>
          <div className="uv-settings-key-list">
            {Object.entries(ACTION_LABELS).map(([action, label]) => (
              <div key={action} className="uv-settings-key-row">
                <span className="uv-settings-key-label">{label}</span>
                {listening === action ? (
                  <span className="uv-settings-key-listening">키를 눌러주세요...</span>
                ) : (
                  <button
                    type="button"
                    className="uv-settings-key-btn"
                    onClick={() => setListening(action)}
                  >
                    {keys[action]}
                  </button>
                )}
                {keys[action] !== DEFAULT_KEYS[action] && (
                  <span className="uv-settings-key-default">기본: {DEFAULT_KEYS[action]}</span>
                )}
              </div>
            ))}
          </div>
          {hasDuplicate() && (
            <p className="uv-settings-warning">같은 키가 두 액션에 배정되어 있습니다.</p>
          )}
          <button type="button" className="uv-settings-reset-btn" onClick={resetKeys}>
            기본값 복원
          </button>
        </div>

        <hr className="uv-settings-divider" />

        <div className="uv-settings-section">
          <h4 className="uv-settings-section-title">하이라이트 색상</h4>
          <div className="uv-settings-highlight-row">
            <span className="uv-settings-key-label">다른 속기사 입력 하이라이트</span>
            <input
              type="color"
              className="uv-settings-color-input"
              value={highlightColor}
              onChange={(e) => setHighlightColor(e.target.value)}
            />
            <span className="uv-settings-color-hex">{highlightColor}</span>
            <span
              className="uv-settings-color-preview"
              style={{ background: highlightColor }}
            />
          </div>
          {highlightColor !== DEFAULT_HIGHLIGHT && (
            <button type="button" className="uv-settings-reset-btn" onClick={resetHighlightColor}>
              기본값 복원
            </button>
          )}
        </div>

        <hr className="uv-settings-divider" />

        <div className="uv-settings-section">
          <h4 className="uv-settings-section-title">자동송출</h4>
          <div className="uv-settings-autosend-row">
            <span className="uv-settings-key-label">단어 수 도달 시 자동 확정</span>
            <select className="uv-settings-autosend-select" value={autoSend}
              onChange={e => setAutoSend(e.target.value)}>
              <option value={0}>사용안함</option>
              {[2,3,4,5,6,7,8,9,10].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          {autoSend !== DEFAULT_AUTOSEND && (
            <button className="uv-settings-reset-btn" onClick={resetAutoSend}>기본값 복원</button>
          )}
        </div>

        <hr className="uv-settings-divider" />

        <div className="uv-settings-section">
          <h4 className="uv-settings-section-title">레이아웃</h4>
          <button
            type="button"
            className="uv-settings-layout-reset-btn"
            onClick={() => { onResetLayout(); onClose() }}
          >
            레이아웃 초기화
          </button>
        </div>

        <hr className="uv-settings-divider" />

        <button type="button" className="uv-settings-reset-all-btn" onClick={handleResetAll}>
          전체 기본값 복원
        </button>
      </div>
    </Modal>
  )
}

export default SettingsModal
