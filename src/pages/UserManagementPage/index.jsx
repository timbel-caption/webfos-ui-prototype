import { useState, useEffect, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useUsers } from '../../hooks/useUsers'
import { fetchCodesByGroup } from '../../services/adminApi'
import UserFormModal from '../../components/UserFormModal'
import ConfirmModal from '../../components/ConfirmModal'
import DataTable from '../../components/DataTable'
import './styles.css'

const ROLE_LABELS = { admin: '관리자', worker: '속기사', reviewer: '감수자', student: '학생' }
const ROLE_COLORS = { admin: 'role-admin', worker: 'role-worker', reviewer: 'role-reviewer', student: 'role-student' }

function formatDate(dateStr) {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

function UserManagementPage() {
  const navigate = useNavigate()
  const { users, total, page, pageSize, loading, error, loadUsers, createUser, updateUser, deleteUser } = useUsers()
  const [formOpen, setFormOpen] = useState(false)
  const [editUser, setEditUser] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [gradeLabels, setGradeLabels] = useState({})

  useEffect(() => {
    loadUsers(1)
    fetchCodesByGroup('APPLICATION_GRADE')
      .then((data) => {
        const map = {}
        ;(data.codes || []).forEach((c) => { map[c.code_value] = c.code_label })
        setGradeLabels(map)
      })
      .catch(() => {})
  }, [loadUsers])

  const handleCreate = () => {
    setEditUser(null)
    setFormOpen(true)
  }

  const handleEdit = (user) => {
    setEditUser(user)
    setFormOpen(true)
  }

  const handleFormSubmit = async (data) => {
    if (editUser) {
      await updateUser(editUser.id, data)
    } else {
      await createUser(data)
    }
  }

  const handleDeleteClick = (user) => {
    setDeleteTarget(user)
    setConfirmOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (deleteTarget) {
      try {
        await deleteUser(deleteTarget.id)
      } catch { /* useUsers handles errors */ }
    }
    setConfirmOpen(false)
    setDeleteTarget(null)
  }

  const handleToggleActive = useCallback(async (user) => {
    try {
      await updateUser(user.id, { is_active: !user.is_active })
    } catch { /* useUsers handles errors */ }
  }, [updateUser])

  const columns = useMemo(() => [
    {
      accessorKey: 'login_id',
      header: '아이디',
      meta: { className: 'cell-id' },
    },
    {
      accessorKey: 'name',
      header: '이름',
    },
    {
      accessorKey: 'role_code',
      header: '역할',
      cell: ({ getValue }) => {
        const role = getValue()
        return (
          <span className={`role-badge ${ROLE_COLORS[role] || ''}`}>
            {ROLE_LABELS[role] || role}
          </span>
        )
      },
    },
    {
      accessorKey: 'application_grade',
      header: '신청등급',
      cell: ({ getValue }) => {
        const grade = getValue()
        return grade ? (gradeLabels[grade] || grade) : '-'
      },
    },
    {
      accessorKey: 'email',
      header: '이메일',
      meta: { className: 'cell-email' },
      cell: ({ getValue }) => getValue() || '-',
    },
    {
      id: 'status',
      header: '상태',
      accessorKey: 'is_active',
      cell: ({ row }) => {
        const u = row.original
        return (
          <span
            className={`status-badge ${u.is_active ? 'active' : 'inactive'}`}
            onClick={(e) => { e.stopPropagation(); handleToggleActive(u) }}
            title="클릭하여 상태 변경"
          >
            {u.is_active ? '활성' : '비활성'}
          </span>
        )
      },
      enableSorting: false,
    },
    {
      accessorKey: 'last_login_at',
      header: '마지막 로그인',
      meta: { className: 'cell-date' },
      cell: ({ getValue }) => formatDate(getValue()),
    },
    {
      id: 'actions',
      header: '작업',
      meta: { className: 'cell-actions' },
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const u = row.original
        return (
          <>
            <button className="btn-icon" title="수정" onClick={(e) => { e.stopPropagation(); handleEdit(u) }}>수정</button>
            <button className="btn-icon btn-icon-danger" title="삭제" onClick={(e) => { e.stopPropagation(); handleDeleteClick(u) }}>삭제</button>
          </>
        )
      },
    },
  ], [gradeLabels, handleToggleActive])

  return (
    <div className="user-mgmt">
      <header className="user-mgmt-header">
        <h1>사용자 관리</h1>
        <button className="btn btn-primary" onClick={handleCreate}>사용자 추가</button>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <DataTable
        columns={columns}
        data={users}
        page={page}
        pageSize={pageSize}
        total={total}
        loading={loading}
        emptyMessage="등록된 사용자가 없습니다."
        onPageChange={(p) => loadUsers(p)}
        tableClassName="user-table"
        onRowClick={(user) => navigate(`/users/${user.id}`)}
      />

      <UserFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleFormSubmit}
        user={editUser}
      />

      <ConfirmModal
        isOpen={confirmOpen}
        title="사용자 삭제"
        message={deleteTarget ? `"${deleteTarget.name}" 사용자를 삭제하시겠습니까?` : ''}
        onConfirm={handleDeleteConfirm}
        onCancel={() => { setConfirmOpen(false); setDeleteTarget(null) }}
      />
    </div>
  )
}

export default UserManagementPage
