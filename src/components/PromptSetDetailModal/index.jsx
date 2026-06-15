import { useEffect, useState, useCallback } from 'react'
import {
  fetchPromptSet,
  fetchPrompts,
  addPromptSetMember,
  removePromptSetMember,
} from '../../services/adminApi'
import { PROMPT_ROLES, PROMPT_ROLE_LABEL } from '../../constants/promptRoles'
import './styles.css'

// set 의 멤버 관리 화면에서는 제외할 role 들.
// 긴급 속보/특보 모니터는 set 단위로 관리하지 않고 항상 prompt 자체만 사용.
const HIDDEN_ROLES_IN_SET = new Set(['breaking_news_monitor'])
const MANAGEABLE_ROLES = PROMPT_ROLES.filter((r) => !HIDDEN_ROLES_IN_SET.has(r.value))

// 한 set 안의 5개 role 슬롯을 관리. 각 role 별로
//   - 현재 멤버 prompt 표시 (없으면 "비어있음")
//   - [변경] 버튼 → inline picker (select) → 선택 시 기존 멤버 제거 + 새로 추가
//   - [제거] 버튼 → 멤버 제거
//
// M2M 이므로 한 prompt 가 다른 set 의 멤버여도 picker 에 노출.
function PromptSetDetailModal({ setId, setName, onClose, onChanged }) {
  const [members, setMembers] = useState([])           // 서버가 반환한 members (joined)
  const [allPrompts, setAllPrompts] = useState([])     // role 별 picker 옵션 풀
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // 현재 picker 가 열려있는 role (한 번에 하나만)
  const [pickerRole, setPickerRole] = useState(null)
  const [pickerValue, setPickerValue] = useState('')
  const [working, setWorking] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [setRes, promptsRes] = await Promise.all([
        fetchPromptSet(setId),
        fetchPrompts(),
      ])
      setMembers(Array.isArray(setRes?.members) ? setRes.members : [])
      setAllPrompts(Array.isArray(promptsRes?.prompts) ? promptsRes.prompts : [])
    } catch (e) {
      setError(e?.message || '로드 실패')
    } finally {
      setLoading(false)
    }
  }, [setId])

  useEffect(() => { load() }, [load])

  // role → 현재 멤버 (없으면 null)
  const memberByRole = Object.fromEntries(members.map((m) => [m.role, m]))

  const openPicker = (role) => {
    setPickerRole(role)
    setPickerValue(memberByRole[role]?.prompt_id || '')
  }
  const closePicker = () => {
    setPickerRole(null)
    setPickerValue('')
  }

  const handleApplyPicker = async (role) => {
    if (!pickerValue) { closePicker(); return }
    if (memberByRole[role]?.prompt_id === pickerValue) { closePicker(); return }
    setWorking(true)
    setError('')
    try {
      // 1) 기존 멤버가 있으면 제거 (다른 prompt_id 였을 수 있음).
      if (memberByRole[role]) {
        await removePromptSetMember(setId, memberByRole[role].prompt_id)
      }
      // 2) 새 prompt 추가.
      await addPromptSetMember(setId, pickerValue)
      await load()
      onChanged && onChanged()
      closePicker()
    } catch (e) {
      setError(e?.message || '변경 실패')
    } finally {
      setWorking(false)
    }
  }

  const handleRemove = async (role) => {
    const m = memberByRole[role]
    if (!m) return
    if (!confirm(`'${PROMPT_ROLE_LABEL[role]}' 슬롯의 prompt 를 제거하시겠습니까?`)) return
    setWorking(true)
    setError('')
    try {
      await removePromptSetMember(setId, m.prompt_id)
      await load()
      onChanged && onChanged()
    } catch (e) {
      setError(e?.message || '제거 실패')
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card prompt-set-detail-modal" onClick={(e) => e.stopPropagation()}>
        <header className="prompt-set-detail-header">
          <h3 className="modal-title">멤버 관리 — {setName}</h3>
          <button type="button" className="prompt-set-detail-close" onClick={onClose} aria-label="닫기">×</button>
        </header>

        {error && <div className="form-error">{error}</div>}

        {loading ? (
          <div className="prompt-set-detail-loading">불러오는 중...</div>
        ) : (
          <ul className="prompt-set-slots">
            {MANAGEABLE_ROLES.map((r) => {
              const m = memberByRole[r.value]
              const picking = pickerRole === r.value
              const options = allPrompts.filter((p) => p.role === r.value)
              return (
                <li key={r.value} className="prompt-set-slot">
                  <div className="prompt-set-slot-role">{r.label}</div>
                  <div className="prompt-set-slot-body">
                    {picking ? (
                      <div className="prompt-set-slot-picker">
                        <select
                          value={pickerValue}
                          onChange={(e) => setPickerValue(e.target.value)}
                          disabled={working}
                        >
                          <option value="">선택…</option>
                          {options.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => handleApplyPicker(r.value)}
                          disabled={working || !pickerValue}
                        >적용</button>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={closePicker}
                          disabled={working}
                        >취소</button>
                      </div>
                    ) : (
                      <>
                        <span
                          className={m ? 'prompt-set-slot-name' : 'prompt-set-slot-empty'}
                          title={m ? m.prompt?.name : ''}
                        >
                          {m ? m.prompt?.name : '비어있음'}
                        </span>
                        <div className="prompt-set-slot-actions">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openPicker(r.value)}
                            disabled={working}
                          >변경</button>
                          {m && (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => handleRemove(r.value)}
                              disabled={working}
                            >제거</button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>닫기</button>
        </div>
      </div>
    </div>
  )
}

export default PromptSetDetailModal
