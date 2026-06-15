import { useState, useEffect } from 'react'
import { useCodes } from '../../hooks/useCodes'
import CodeFormModal from '../../components/CodeFormModal'
import ConfirmModal from '../../components/ConfirmModal'
import './styles.css'

function SettingsPage() {
  const { groups, codes, selectedGroup, loading, error, loadGroups, loadCodes, createCode, updateCode, deleteCode } = useCodes()
  const [formOpen, setFormOpen] = useState(false)
  const [editCode, setEditCode] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  useEffect(() => {
    loadGroups()
  }, [loadGroups])

  const handleGroupClick = (group) => {
    loadCodes(group)
  }

  const handleCreate = () => {
    setEditCode(null)
    setFormOpen(true)
  }

  const handleEdit = (code) => {
    setEditCode(code)
    setFormOpen(true)
  }

  const handleFormSubmit = async (data) => {
    if (editCode) {
      await updateCode(editCode.id, data)
    } else {
      await createCode(data)
    }
  }

  const handleDeleteClick = (code) => {
    setDeleteTarget(code)
    setConfirmOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (deleteTarget) {
      try {
        await deleteCode(deleteTarget.id)
      } catch { /* useCodes handles errors */ }
    }
    setConfirmOpen(false)
    setDeleteTarget(null)
  }

  const handleToggleActive = async (code) => {
    try {
      await updateCode(code.id, { is_active: !code.is_active })
    } catch { /* useCodes handles errors */ }
  }

  return (
    <div className="settings-page">
      <header className="settings-header">
        <div className="settings-title">
          <span className="settings-breadcrumb">설정</span>
          <h1>공통코드</h1>
        </div>
        <button className="btn btn-primary" onClick={handleCreate}>코드 추가</button>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="settings-body">
        <aside className="group-panel">
          <h3 className="group-panel-title">코드 그룹</h3>
          {groups.length === 0 && !loading && (
            <p className="group-empty">등록된 그룹이 없습니다.</p>
          )}
          <ul className="group-list">
            {groups.map((g) => (
              <li
                key={g}
                className={`group-item${selectedGroup === g ? ' active' : ''}`}
                onClick={() => handleGroupClick(g)}
              >
                {g}
              </li>
            ))}
          </ul>
        </aside>

        <section className="code-panel">
          {!selectedGroup ? (
            <div className="code-empty">좌측에서 그룹을 선택하세요.</div>
          ) : (
            <div className="code-table-wrapper">
              <table className="code-table">
                <thead>
                  <tr>
                    <th>코드 값</th>
                    <th>표시 라벨</th>
                    <th>정렬</th>
                    <th>상태</th>
                    <th>작업</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && codes.length === 0 ? (
                    <tr><td colSpan="5" className="table-empty">불러오는 중...</td></tr>
                  ) : codes.length === 0 ? (
                    <tr><td colSpan="5" className="table-empty">등록된 코드가 없습니다.</td></tr>
                  ) : codes.map((c) => (
                    <tr key={c.id}>
                      <td className="cell-code">{c.code_value}</td>
                      <td>{c.code_label}</td>
                      <td className="cell-order">{c.sort_order}</td>
                      <td>
                        <span
                          className={`status-badge ${c.is_active ? 'active' : 'inactive'}`}
                          onClick={() => handleToggleActive(c)}
                          title="클릭하여 상태 변경"
                        >
                          {c.is_active ? '활성' : '비활성'}
                        </span>
                      </td>
                      <td className="cell-actions">
                        <button className="btn-icon" title="수정" onClick={() => handleEdit(c)}>수정</button>
                        <button className="btn-icon btn-icon-danger" title="삭제" onClick={() => handleDeleteClick(c)}>삭제</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <CodeFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleFormSubmit}
        code={editCode}
        groups={groups}
      />

      <ConfirmModal
        isOpen={confirmOpen}
        title="코드 삭제"
        message={deleteTarget ? `"${deleteTarget.code_group}/${deleteTarget.code_value}" 코드를 삭제하시겠습니까?` : ''}
        onConfirm={handleDeleteConfirm}
        onCancel={() => { setConfirmOpen(false); setDeleteTarget(null) }}
      />
    </div>
  )
}

export default SettingsPage
