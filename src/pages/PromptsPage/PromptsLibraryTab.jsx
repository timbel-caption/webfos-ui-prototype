import { useEffect, useMemo, useState, useCallback } from 'react'
import DataTable from '../../components/DataTable'
import PromptFormModal from '../../components/PromptFormModal'
import PromptRevisionsModal from '../../components/PromptRevisionsModal'
import { PROMPT_ROLES, PROMPT_ROLE_LABEL } from '../../constants/promptRoles'
import {
  fetchPrompts,
  createPrompt,
  updatePrompt,
  deletePrompt,
  notifySettingsChange,
} from '../../services/adminApi'

function truncate(s, max = 40) {
  if (!s) return ''
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

function PromptsLibraryTab() {
  const [prompts, setPrompts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [formModal, setFormModal] = useState({ open: false, initial: null, editingId: null })
  const [revisionsModal, setRevisionsModal] = useState({ open: false, promptId: null, promptName: '' })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchPrompts(roleFilter ? { role: roleFilter } : {})
      setPrompts(Array.isArray(res?.prompts) ? res.prompts : [])
    } catch (e) {
      setError(e?.message || '목록 조회 실패')
    } finally {
      setLoading(false)
    }
  }, [roleFilter])

  useEffect(() => { load() }, [load])

  const handleDelete = useCallback(async (id, name) => {
    if (!confirm(`'${name}' prompt 를 삭제하시겠습니까? 변경 이력도 함께 삭제됩니다.`)) return
    try {
      await deletePrompt(id)
      await load()
    } catch (e) {
      alert(e?.message || '삭제 실패')
    }
  }, [load])

  const handleShowRevisions = useCallback((row) => {
    setRevisionsModal({ open: true, promptId: row.id, promptName: row.name })
  }, [])

  const handleRestoreRevision = useCallback((rev) => {
    setRevisionsModal({ open: false, promptId: null, promptName: '' })
    setFormModal({
      open: true,
      initial: {
        id: rev.prompt_id,
        role: rev.role,
        name: rev.name,
        system_prompt: rev.system_prompt,
        user_prompt: rev.user_prompt,
        params: rev.params,
        memo: rev.memo,
      },
      editingId: rev.prompt_id,
    })
  }, [])

  // 복사: 같은 필드로 새 prompt 등록. name 은 "원본 (복사)" 또는 "(복사 N)" 으로 자동 부여.
  // id 를 비워서 PromptFormModal 이 '추가' 모드로 동작하게 함 — 저장 시 server 가 새 row + revision 1 생성.
  const handleCopy = useCallback((p) => {
    const existingNames = new Set(prompts.map((it) => it.name))
    const base = `${p.name} (복사)`
    let name = base
    if (existingNames.has(name)) {
      let i = 2
      while (existingNames.has(`${p.name} (복사 ${i})`) && i < 100) i++
      name = `${p.name} (복사 ${i})`
    }
    setFormModal({
      open: true,
      initial: {
        // id 없음 → isEdit=false 로 추가 모드
        role: p.role,
        name,
        system_prompt: p.system_prompt,
        user_prompt: p.user_prompt,
        params: p.params,
        memo: p.memo,
      },
      editingId: null,
    })
  }, [prompts])

  const columns = useMemo(() => [
    {
      accessorKey: 'role',
      header: '역할',
      cell: ({ row, getValue }) => {
        const label = PROMPT_ROLE_LABEL[getValue()] || getValue()
        return (
          <span>
            {label}
            {row.original?.is_default && (
              <span
                className="prompt-default-badge"
                title="이 역할의 기본 prompt — 새 set 생성 시 자동으로 멤버가 됨"
              >기본</span>
            )}
          </span>
        )
      },
    },
    { accessorKey: 'name', header: '이름' },
    {
      accessorKey: 'memo',
      header: '메모',
      cell: ({ getValue }) => (
        <span title={getValue() || ''}>{truncate(getValue(), 40) || '-'}</span>
      ),
      enableSorting: false,
    },
    {
      accessorKey: 'updated_at',
      header: '갱신일시',
      cell: ({ getValue }) => {
        const v = getValue()
        return v ? new Date(v).toLocaleString('ko-KR') : '-'
      },
    },
    {
      id: 'actions',
      header: '작업',
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const p = row.original
        return (
          <>
            <button className="btn btn-sm" onClick={() => setFormModal({ open: true, initial: p, editingId: p.id })}>수정</button>
            <button className="btn btn-sm" onClick={() => handleCopy(p)}>복사</button>
            <button className="btn btn-sm" onClick={() => handleShowRevisions(p)}>변경이력</button>
            <button
              className="btn btn-sm btn-danger"
              onClick={() => handleDelete(p.id, p.name)}
              disabled={!!p.is_default}
              title={p.is_default ? '기본 prompt 는 삭제할 수 없습니다. 다른 prompt 를 기본으로 지정한 뒤 다시 시도하세요.' : ''}
            >삭제</button>
          </>
        )
      },
    },
  ], [handleDelete, handleShowRevisions, handleCopy])

  const [notifying, setNotifying] = useState(false)

  const handleNotify = useCallback(async () => {
    if (!confirm('모든 활성 채널 windows-agent 에 설정 변경 알림을 보냅니다.\n(편성 + 프롬프트 동시 갱신)\n진행할까요?')) return
    setNotifying(true)
    try {
      const r = await notifySettingsChange()
      const failedTxt = (r.failed ?? 0) > 0
        ? `\n실패: ${r.failed} 채널 (${(r.failures || []).map((f) => f.code).join(', ')})`
        : ''
      alert(`알림 전송 완료\n대상: ${r.total ?? 0} · 성공: ${r.sent ?? 0}${failedTxt}`)
    } catch (e) {
      alert(e?.message || '알림 실패')
    } finally {
      setNotifying(false)
    }
  }, [])

  return (
    <div className="prompts-tab">
      <div className="prompts-tab-toolbar">
        <select
          className="prompts-role-filter"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          title="역할로 필터"
        >
          <option value="">전체 역할</option>
          {PROMPT_ROLES.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
        <button
          className="btn btn-secondary"
          onClick={handleNotify}
          disabled={notifying}
          title="모든 활성 채널 windows-agent 에 설정 변경 알림 (편성 + 프롬프트 갱신) 전송"
        >{notifying ? '알림 중...' : '설정 변경 알림'}</button>
        <button
          className="btn btn-primary"
          onClick={() => setFormModal({ open: true, initial: null, editingId: null })}
        >추가</button>
      </div>

      {error && <div className="form-error">{error}</div>}

      <DataTable
        columns={columns}
        data={prompts}
        emptyMessage={loading ? '불러오는 중...' : '등록된 prompt 가 없습니다.'}
        tableClassName="prompts-table"
      />

      <PromptFormModal
        isOpen={formModal.open}
        onClose={() => setFormModal({ open: false, initial: null, editingId: null })}
        initial={formModal.initial}
        onSubmit={async (data) => {
          if (formModal.editingId) {
            await updatePrompt(formModal.editingId, data)
          } else {
            await createPrompt(data)
          }
          await load()
        }}
      />

      {revisionsModal.open && (
        <PromptRevisionsModal
          promptId={revisionsModal.promptId}
          promptName={revisionsModal.promptName}
          onClose={() => setRevisionsModal({ open: false, promptId: null, promptName: '' })}
          onRestore={handleRestoreRevision}
        />
      )}
    </div>
  )
}

export default PromptsLibraryTab
