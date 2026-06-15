import { useState, useEffect, useMemo } from 'react'
import { useBulletins } from '../../hooks/useBulletins'
import BulletinFormModal from '../../components/BulletinFormModal'
import ConfirmModal from '../../components/ConfirmModal'
import DataTable from '../../components/DataTable'

const TYPE_LABEL = { urgent: '긴급', info: '안내', request: '요청' }

function BulletinsTab() {
  const { bulletins, total, page, pageSize, loading, error, loadBulletins, createBulletin, updateBulletin, deleteBulletin } = useBulletins()
  const [formOpen, setFormOpen] = useState(false)
  const [editDoc, setEditDoc] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  useEffect(() => {
    loadBulletins(1)
  }, [loadBulletins])

  const handleCreate = () => {
    setEditDoc(null)
    setFormOpen(true)
  }

  const handleEdit = (d) => {
    setEditDoc(d)
    setFormOpen(true)
  }

  const handleFormSubmit = async (data) => {
    if (editDoc) {
      await updateBulletin(editDoc.id, data)
    } else {
      await createBulletin(data)
    }
  }

  const handleDeleteClick = (d) => {
    setDeleteTarget(d)
    setConfirmOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (deleteTarget) {
      try { await deleteBulletin(deleteTarget.id) } catch { /* hook handles */ }
    }
    setConfirmOpen(false)
    setDeleteTarget(null)
  }

  const columns = useMemo(() => [
    {
      accessorKey: 'type',
      header: '타입',
      meta: { className: 'cell-type' },
      cell: ({ getValue }) => {
        const v = getValue()
        const label = TYPE_LABEL[v] || v
        const style = v === 'urgent' ? { color: 'var(--status-red, #dc2626)', fontWeight: 600 } : undefined
        return <span style={style}>{label}</span>
      },
    },
    {
      accessorKey: 'title',
      header: '제목',
    },
    {
      accessorKey: 'updated_at',
      header: '수정일',
      cell: ({ getValue }) => {
        const v = getValue()
        return v ? new Date(v).toLocaleString('ko-KR') : '-'
      },
    },
    {
      id: 'actions',
      header: '작업',
      meta: { className: 'cell-actions' },
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const d = row.original
        return (
          <>
            <button className="btn-icon" title="수정" onClick={(e) => { e.stopPropagation(); handleEdit(d) }}>수정</button>
            <button className="btn-icon btn-icon-danger" title="삭제" onClick={(e) => { e.stopPropagation(); handleDeleteClick(d) }}>삭제</button>
          </>
        )
      },
    },
  ], [])

  return (
    <div className="notice-tab">
      <div className="notice-tab-toolbar">
        <button className="btn btn-primary" onClick={handleCreate}>전달 사항 추가</button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <DataTable
        columns={columns}
        data={bulletins}
        page={page}
        pageSize={pageSize}
        total={total}
        loading={loading}
        emptyMessage="등록된 전달 사항이 없습니다."
        onPageChange={(p) => loadBulletins(p)}
        onRowClick={(d) => handleEdit(d)}
      />

      <BulletinFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleFormSubmit}
        doc={editDoc}
        addLabel="전달 사항 추가"
        editLabel="전달 사항 수정"
      />

      <ConfirmModal
        isOpen={confirmOpen}
        title="전달 사항 삭제"
        message={deleteTarget ? `"${deleteTarget.title}" 전달 사항을 삭제하시겠습니까?` : ''}
        onConfirm={handleDeleteConfirm}
        onCancel={() => { setConfirmOpen(false); setDeleteTarget(null) }}
      />
    </div>
  )
}

export default BulletinsTab
