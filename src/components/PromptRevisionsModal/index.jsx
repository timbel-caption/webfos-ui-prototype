import { useEffect, useState } from 'react'
import { fetchPromptRevisions } from '../../services/adminApi'
import { PROMPT_ROLE_LABEL } from '../../constants/promptRoles'
import './styles.css'

// prompt 의 모든 revision 을 최신순으로 표시하고, 행마다 [이 시점으로 복원] 으로
// 부모(PromptsPage)가 PromptFormModal 을 그 값으로 prefill 해서 열도록 한다.
function PromptRevisionsModal({ promptId, promptName, onClose, onRestore }) {
  const [revisions, setRevisions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    fetchPromptRevisions(promptId)
      .then((res) => {
        if (!active) return
        setRevisions(Array.isArray(res?.revisions) ? res.revisions : [])
      })
      .catch((e) => { if (active) setError(e?.message || '이력 조회 실패') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [promptId])

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card prompt-revisions-modal" onClick={(e) => e.stopPropagation()}>
        <header className="prompt-revisions-header">
          <h3 className="modal-title">변경 이력 — {promptName}</h3>
          <button type="button" className="prompt-revisions-close" onClick={onClose} aria-label="닫기">×</button>
        </header>

        {error && <div className="form-error">{error}</div>}

        <div className="prompt-revisions-body">
          {loading ? (
            <div className="prompt-revisions-loading">불러오는 중...</div>
          ) : revisions.length === 0 ? (
            <div className="prompt-revisions-empty">변경 이력 없음</div>
          ) : (
            <ul className="prompt-revisions-list">
              {revisions.map((r) => (
                <li key={r.id} className="prompt-revisions-row">
                  <div className="prompt-revisions-meta">
                    <span className="prompt-revisions-rev">#{r.revision_no}</span>
                    <span className="prompt-revisions-ts">
                      {r.changed_at ? new Date(r.changed_at).toLocaleString('ko-KR') : '-'}
                    </span>
                    <span className="prompt-revisions-by" title={r.changed_by || ''}>
                      {/* 우선순위: 사용자 이름 → UUID (이름 매칭 실패) → '-' */}
                      {r.changed_by_name || (r.changed_by ? r.changed_by.slice(0, 8) + '…' : '-')}
                    </span>
                  </div>
                  <div className="prompt-revisions-summary">
                    <span className="prompt-revisions-role">
                      {PROMPT_ROLE_LABEL[r.role] || r.role}
                    </span>
                    <span className="prompt-revisions-name">{r.name}</span>
                  </div>
                  <details className="prompt-revisions-diff">
                    <summary>system / user / params 보기</summary>
                    <div className="prompt-revisions-block">
                      <div className="prompt-revisions-label">system_prompt</div>
                      <pre>{r.system_prompt || '(빈 값)'}</pre>
                    </div>
                    <div className="prompt-revisions-block">
                      <div className="prompt-revisions-label">user_prompt</div>
                      <pre>{r.user_prompt || '(빈 값)'}</pre>
                    </div>
                    <div className="prompt-revisions-block">
                      <div className="prompt-revisions-label">params</div>
                      <pre>{JSON.stringify(r.params ?? {}, null, 2)}</pre>
                    </div>
                    {r.memo && (
                      <div className="prompt-revisions-block">
                        <div className="prompt-revisions-label">memo</div>
                        <pre>{r.memo}</pre>
                      </div>
                    )}
                  </details>
                  <div className="prompt-revisions-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onRestore(r)}
                      title="이 revision 의 값으로 수정 모달을 채워서 엽니다. 실제 저장은 그 모달의 [수정] 버튼."
                    >이 시점으로 복원</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>닫기</button>
        </div>
      </div>
    </div>
  )
}

export default PromptRevisionsModal
