import { useEffect, useState, useMemo, useCallback } from 'react'
import { usePrograms } from '../../hooks/usePrograms'
import ProgramFormModal from '../../components/ProgramFormModal'
import DataTable from '../../components/DataTable'
import './styles.css'

function ProgramPage() {
  const {
    programs, total, error,
    loadPrograms, createProgram, updateProgram, deleteProgram,
  } = usePrograms()

  const [page, setPage] = useState(1)
  const [modal, setModal] = useState({ open: false, program: null })

  useEffect(() => {
    loadPrograms({ page, page_size: 20 })
  }, [loadPrograms, page])

  const handleCreate = () => setModal({ open: true, program: null })

  const handleEdit = (program) => setModal({ open: true, program })

  const handleDelete = useCallback(async (id, name) => {
    if (!confirm(`"${name}" 프로그램을 삭제하시겠습니까?`)) return
    try {
      await deleteProgram(id)
      loadPrograms({ page, page_size: 20 })
    } catch (err) {
      alert(err.message)
    }
  }, [deleteProgram, loadPrograms, page])

  const handleFormSubmit = async (data) => {
    if (modal.program) {
      await updateProgram(modal.program.id, data)
    } else {
      await createProgram(data)
    }
    loadPrograms({ page, page_size: 20 })
  }

  const columns = useMemo(() => [
    {
      accessorKey: 'name',
      header: '프로그램명',
    },
    {
      accessorKey: 'rating_label',
      header: '등급',
      cell: ({ getValue }) => getValue() || '-',
    },
    {
      accessorKey: 'sub_rating_label',
      header: '세부등급',
      cell: ({ getValue }) => getValue() || '-',
    },
    {
      id: 'is_rerun',
      header: '재방송',
      accessorKey: 'is_rerun',
      cell: ({ getValue }) => (
        <span className={`status-badge ${getValue() ? 'inactive' : 'active'}`}>
          {getValue() ? '재방송' : '본방송'}
        </span>
      ),
      enableSorting: false,
    },
    {
      id: 'status',
      header: '상태',
      accessorKey: 'is_active',
      cell: ({ getValue }) => (
        <span className={`status-badge ${getValue() ? 'active' : 'inactive'}`}>
          {getValue() ? '활성' : '비활성'}
        </span>
      ),
      enableSorting: false,
    },
    {
      accessorKey: 'description',
      header: '설명',
      cell: ({ getValue }) => <span className="cell-desc">{getValue() || '-'}</span>,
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
            <button className="btn btn-sm" onClick={() => handleEdit(p)}>수정</button>
            <button className="btn btn-sm btn-danger" onClick={() => handleDelete(p.id, p.name)}>삭제</button>
          </>
        )
      },
    },
  ], [handleDelete])

  const totalPages = Math.ceil(total / 20)

  return (
    <div className="program-page">
      <div className="program-header">
        <div className="program-title">
          <h1>프로그램 관리</h1>
        </div>
        <div className="program-header-actions">
          <button className="btn btn-primary" onClick={handleCreate}>프로그램 추가</button>
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}

      <DataTable
        columns={columns}
        data={programs}
        emptyMessage="등록된 프로그램이 없습니다."
        tableClassName="program-table"
      />

      {totalPages > 1 && (
        <div className="pagination">
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>이전</button>
          <span className="page-info">{page} / {totalPages}</span>
          <button className="btn btn-sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>다음</button>
        </div>
      )}

      <ProgramFormModal
        isOpen={modal.open}
        onClose={() => setModal({ open: false, program: null })}
        onSubmit={handleFormSubmit}
        program={modal.program}
      />
    </div>
  )
}

export default ProgramPage
