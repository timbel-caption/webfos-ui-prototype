import { useEffect, useMemo, useState, useCallback } from 'react'
import DataTable from '../../components/DataTable'
import PromptSetFormModal from '../../components/PromptSetFormModal'
import PromptSetDetailModal from '../../components/PromptSetDetailModal'
import { PROMPT_ROLES, PROMPT_ROLE_LABEL } from '../../constants/promptRoles'
import {
  fetchPromptSets,
  fetchPromptDefaults,
  createPromptSet,
  updatePromptSet,
  deletePromptSet,
} from '../../services/adminApi'

function truncate(s, max = 40) {
  if (!s) return ''
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

// 멤버 관리 UI 에서 제외하는 role(breaking_news_monitor) 은 분모에서도 제외.
// PromptSetDetailModal 의 HIDDEN_ROLES_IN_SET 와 보조를 맞춤.
const HIDDEN_ROLES_IN_SET = new Set(['breaking_news_monitor'])
const REQUIRED_ROLES_FOR_SET = PROMPT_ROLES.filter((r) => !HIDDEN_ROLES_IN_SET.has(r.value))
const TOTAL_ROLES = REQUIRED_ROLES_FOR_SET.length

function PromptSetsTab() {
  const [sets, setSets] = useState([])
  const [defaults, setDefaults] = useState({})        // { role: prompt } — 서버 응답 그대로
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formModal, setFormModal] = useState({ open: false, initial: null, editingId: null })
  const [detailModal, setDetailModal] = useState({ open: false, setId: null, setName: '' })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [setsRes, defaultsRes] = await Promise.all([
        fetchPromptSets(),
        fetchPromptDefaults(),
      ])
      setSets(Array.isArray(setsRes?.sets) ? setsRes.sets : [])
      setDefaults((defaultsRes && defaultsRes.defaults) || {})
    } catch (e) {
      setError(e?.message || '목록 조회 실패')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // 새 set 을 만들기 위해 채워져 있어야 하는 기본 prompt 들 중 비어있는 role.
  const missingDefaultRoles = useMemo(
    () => REQUIRED_ROLES_FOR_SET.filter((r) => !defaults[r.value]),
    [defaults],
  )
  const canCreateSet = missingDefaultRoles.length === 0

  const handleDelete = useCallback(async (id, name) => {
    if (!confirm(`'${name}' set 을 삭제하시겠습니까? 멤버 연결도 모두 제거됩니다 (prompt 자체는 유지).`)) return
    try {
      await deletePromptSet(id)
      await load()
    } catch (e) {
      alert(e?.message || '삭제 실패')
    }
  }, [load])

  const columns = useMemo(() => [
    {
      accessorKey: 'name',
      header: '이름',
      cell: ({ row, getValue }) => (
        <span>
          {getValue()}
          {row.original?.is_default && (
            <span
              className="prompt-default-badge"
              title="전역 기본 셋 — windows-agent / 후속 통합에서 기본으로 사용"
            >기본</span>
          )}
        </span>
      ),
    },
    {
      accessorKey: 'memo',
      header: '메모',
      cell: ({ getValue }) => (
        <span title={getValue() || ''}>{truncate(getValue(), 40) || '-'}</span>
      ),
      enableSorting: false,
    },
    {
      accessorKey: 'member_count',
      header: '멤버수',
      cell: ({ getValue }) => `${getValue() ?? 0} / ${TOTAL_ROLES}`,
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
        const s = row.original
        return (
          <>
            <button className="btn btn-sm" onClick={() => setDetailModal({ open: true, setId: s.id, setName: s.name })}>멤버 관리</button>
            <button className="btn btn-sm" onClick={() => setFormModal({ open: true, initial: s, editingId: s.id })}>수정</button>
            <button className="btn btn-sm btn-danger" onClick={() => handleDelete(s.id, s.name)}>삭제</button>
          </>
        )
      },
    },
  ], [handleDelete])

  return (
    <div className="prompts-tab">
      <div className="prompts-tab-toolbar">
        <button
          className="btn btn-primary"
          onClick={() => setFormModal({ open: true, initial: null, editingId: null })}
          disabled={!canCreateSet}
          title={canCreateSet ? '' : '먼저 [라이브러리] 탭에서 누락된 역할의 기본 prompt 를 등록하세요'}
        >추가</button>
      </div>

      {!loading && !canCreateSet && (
        <div className="prompt-sets-missing-defaults">
          <strong>새 set 을 만들려면 다음 역할의 기본(default) prompt 가 먼저 필요합니다.</strong>
          <br />
          {missingDefaultRoles.map((r) => (
            <code key={r.value}>{r.label}</code>
          ))}
          <br />
          <span style={{ fontSize: 12 }}>
            [라이브러리] 탭에서 해당 역할의 prompt 를 만들고 <strong>"이 역할의 기본 프롬프트로 설정"</strong> 을 체크해 저장하세요.
          </span>
        </div>
      )}

      {error && <div className="form-error">{error}</div>}

      <DataTable
        columns={columns}
        data={sets}
        emptyMessage={loading ? '불러오는 중...' : '등록된 set 이 없습니다.'}
        tableClassName="prompt-sets-table"
      />

      <PromptSetFormModal
        isOpen={formModal.open}
        onClose={() => setFormModal({ open: false, initial: null, editingId: null })}
        initial={formModal.initial}
        onSubmit={async (data) => {
          if (formModal.editingId) {
            await updatePromptSet(formModal.editingId, data)
          } else {
            await createPromptSet(data)
          }
          await load()
        }}
      />

      {detailModal.open && (
        <PromptSetDetailModal
          setId={detailModal.setId}
          setName={detailModal.setName}
          onClose={() => setDetailModal({ open: false, setId: null, setName: '' })}
          onChanged={load}
        />
      )}
    </div>
  )
}

export default PromptSetsTab
