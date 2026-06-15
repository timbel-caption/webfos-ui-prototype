import { useState, useEffect, useMemo } from 'react'
import { useNotices } from '../../hooks/useNotices'
import MarkdownDocFormModal from '../../components/MarkdownDocFormModal'
import ConfirmModal from '../../components/ConfirmModal'
import DataTable from '../../components/DataTable'

function NoticesTab() {
  const { notices, total, page, pageSize, loading, error, loadNotices, createNotice, updateNotice, deleteNotice } = useNotices()
  const [formOpen, setFormOpen] = useState(false)
  const [editDoc, setEditDoc] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  useEffect(() => {
    loadNotices(1)
  }, [loadNotices])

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
      await updateNotice(editDoc.id, data)
    } else {
      await createNotice(data)
    }
  }

  const handleDeleteClick = (d) => {
    setDeleteTarget(d)
    setConfirmOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (deleteTarget) {
      try { await deleteNotice(deleteTarget.id) } catch { /* hook handles */ }
    }
    setConfirmOpen(false)
    setDeleteTarget(null)
  }

  const columns = useMemo(() => [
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
        <button className="btn btn-primary" onClick={handleCreate}>공지사항 추가</button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <DataTable
        columns={columns}
        data={notices}
        page={page}
        pageSize={pageSize}
        total={total}
        loading={loading}
        emptyMessage="등록된 공지사항이 없습니다."
        onPageChange={(p) => loadNotices(p)}
        onRowClick={(d) => handleEdit(d)}
      />

      <MarkdownDocFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleFormSubmit}
        doc={editDoc}
        addLabel="공지사항 추가"
        editLabel="공지사항 수정"
      />

      <ConfirmModal
        isOpen={confirmOpen}
        title="공지사항 삭제"
        message={deleteTarget ? `"${deleteTarget.title}" 공지사항을 삭제하시겠습니까?` : ''}
        onConfirm={handleDeleteConfirm}
        onCancel={() => { setConfirmOpen(false); setDeleteTarget(null) }}
      />
    </div>
  )
}

export default NoticesTab
