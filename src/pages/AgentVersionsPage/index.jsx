import { useState, useEffect, useMemo, useCallback } from 'react'
import { useAgentVersions } from '../../hooks/useAgentVersions'
import { useToast } from '../../contexts/ToastContext'
import AgentVersionUploadModal from '../../components/AgentVersionUploadModal'
import ConfirmModal from '../../components/ConfirmModal'
import DataTable from '../../components/DataTable'
import './styles.css'

function formatDate(dateStr) {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

function formatBytes(n) {
  if (n == null) return '-'
  const num = Number(n)
  if (num < 1024) return `${num} B`
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`
  return `${(num / 1024 / 1024).toFixed(1)} MB`
}

const CONFIRM_CFG = {
  release: { title: '버전 릴리즈', confirmLabel: '릴리즈', confirmVariant: 'primary' },
  unrelease: { title: '릴리즈 해제', confirmLabel: '해제', confirmVariant: 'primary' },
  delete: { title: '버전 삭제', confirmLabel: '삭제', confirmVariant: 'danger' },
}

function AgentVersionsPage() {
  const {
    agentVersions, total, page, pageSize, loading, error,
    loadAgentVersions, uploadAgentVersion, releaseVersion, unreleaseVersion, removeVersion,
  } = useAgentVersions()
  const { showToast } = useToast()
  const [uploadOpen, setUploadOpen] = useState(false)
  const [pending, setPending] = useState(null) // { type: 'release'|'unrelease'|'delete', row }

  useEffect(() => { loadAgentVersions(1) }, [loadAgentVersions])

  const handleUpload = async (payload) => {
    await uploadAgentVersion(payload)
    showToast('업로드 완료', 'success')
  }

  const askConfirm = useCallback((type, row) => setPending({ type, row }), [])

  const handleConfirm = async () => {
    if (!pending) return
    const { type, row } = pending
    try {
      if (type === 'release') { await releaseVersion(row.id); showToast('릴리즈되었습니다', 'success') }
      else if (type === 'unrelease') { await unreleaseVersion(row.id); showToast('릴리즈를 해제했습니다', 'success') }
      else if (type === 'delete') { await removeVersion(row.id); showToast('삭제되었습니다', 'success') }
    } catch (err) {
      showToast(err.message || '작업에 실패했습니다', 'error')
    } finally {
      setPending(null)
    }
  }

  const columns = useMemo(() => [
    { accessorKey: 'agent_name', header: '에이전트' },
    { accessorKey: 'version', header: '버전' },
    {
      id: 'status', header: '상태', accessorKey: 'is_released', enableSorting: false,
      cell: ({ row }) => row.original.is_released
        ? <span className="status-badge active">릴리즈됨</span>
        : <span className="status-badge inactive">—</span>,
    },
    { accessorKey: 'size_bytes', header: '크기', cell: ({ getValue }) => formatBytes(getValue()) },
    {
      accessorKey: 'sha256', header: 'sha256',
      cell: ({ getValue }) => { const v = getValue() || ''; return v ? `${v.slice(0, 12)}…` : '-' },
    },
    { accessorKey: 'released_at', header: '릴리즈일시', meta: { className: 'cell-date' }, cell: ({ getValue }) => formatDate(getValue()) },
    { accessorKey: 'created_at', header: '업로드일시', meta: { className: 'cell-date' }, cell: ({ getValue }) => formatDate(getValue()) },
    {
      id: 'actions', header: '작업', meta: { className: 'cell-actions' }, enableSorting: false, enableHiding: false,
      cell: ({ row }) => {
        const v = row.original
        return (
          <>
            {v.is_released
              ? <button className="btn-icon" title="릴리즈 해제" onClick={(e) => { e.stopPropagation(); askConfirm('unrelease', v) }}>해제</button>
              : <button className="btn-icon" title="릴리즈" onClick={(e) => { e.stopPropagation(); askConfirm('release', v) }}>릴리즈</button>}
            <button className="btn-icon btn-icon-danger" title="삭제" onClick={(e) => { e.stopPropagation(); askConfirm('delete', v) }}>삭제</button>
          </>
        )
      },
    },
  ], [askConfirm])

  const cfg = pending ? CONFIRM_CFG[pending.type] : null
  const confirmMessage = pending
    ? (pending.type === 'release'
        ? `"${pending.row.version}" 을(를) 릴리즈하시겠습니까? 같은 에이전트의 기존 릴리즈는 자동 해제됩니다.`
        : pending.type === 'unrelease'
          ? `"${pending.row.version}" 의 릴리즈를 해제하시겠습니까?`
          : `"${pending.row.version}" 버전을 삭제하시겠습니까?`)
    : ''

  return (
    <div className="agent-versions-page">
      <header className="agent-versions-header">
        <div className="agent-versions-title">
          <span className="agent-versions-breadcrumb">설정</span>
          <h1>에이전트 버전</h1>
        </div>
        <button className="btn btn-primary" onClick={() => setUploadOpen(true)}>버전 업로드</button>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <DataTable
        columns={columns}
        data={agentVersions}
        page={page}
        pageSize={pageSize}
        total={total}
        loading={loading}
        emptyMessage="등록된 에이전트 버전이 없습니다."
        onPageChange={(p) => loadAgentVersions(p)}
        tableClassName="agent-versions-table"
      />

      <AgentVersionUploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSubmit={handleUpload}
      />

      <ConfirmModal
        isOpen={!!pending}
        title={cfg?.title || ''}
        message={confirmMessage}
        confirmLabel={cfg?.confirmLabel}
        confirmVariant={cfg?.confirmVariant}
        onConfirm={handleConfirm}
        onCancel={() => setPending(null)}
      />
    </div>
  )
}

export default AgentVersionsPage
