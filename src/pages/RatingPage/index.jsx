import { useEffect, useState } from 'react'
import { useRatings } from '../../hooks/useRatings'
import RatingFormModal from '../../components/RatingFormModal'
import './styles.css'

function RatingPage() {
  const {
    ratingsTree, loading, error,
    loadRatingsTree, createRating, updateRating, deleteRating,
  } = useRatings()

  const [expandedIds, setExpandedIds] = useState(new Set())
  const [modal, setModal] = useState({ open: false, rating: null, parentRating: null })

  useEffect(() => {
    loadRatingsTree()
  }, [loadRatingsTree])

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleCreateRoot = () => {
    setModal({ open: true, rating: null, parentRating: null })
  }

  const handleCreateSub = (parentRating) => {
    setModal({ open: true, rating: null, parentRating })
  }

  const handleEdit = (rating, parentRating = null) => {
    setModal({ open: true, rating, parentRating })
  }

  const handleDelete = async (id, label) => {
    if (!confirm(`"${label}" 등급을 삭제하시겠습니까? 하위 등급도 함께 삭제됩니다.`)) return
    try {
      await deleteRating(id)
    } catch (err) {
      alert(err.message)
    }
  }

  const handleFormSubmit = async (data) => {
    if (modal.rating) {
      await updateRating(modal.rating.id, data)
    } else {
      await createRating(data)
    }
  }

  return (
    <div className="rating-page">
      <div className="rating-header">
        <div className="rating-title">
          <span className="rating-breadcrumb">설정</span>
          <h1>방송 등급</h1>
        </div>
        <button className="btn btn-primary" onClick={handleCreateRoot}>등급 추가</button>
      </div>

      {error && <div className="form-error">{error}</div>}

      {loading && ratingsTree.length === 0 && <p className="loading-text">불러오는 중...</p>}

      <div className="rating-tree">
        {ratingsTree.map((root) => {
          const isExpanded = expandedIds.has(root.id)
          return (
            <div key={root.id} className="rating-card">
              <div className="rating-card-header" onClick={() => toggleExpand(root.id)}>
                <div className="rating-card-left">
                  <span className={`expand-icon${isExpanded ? ' expanded' : ''}`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </span>
                  <span className="rating-code">{root.code}</span>
                  <span className="rating-label">{root.label}</span>
                  {!root.is_active && <span className="badge-inactive">비활성</span>}
                  <span className="children-count">{root.children?.length || 0}개 세부등급</span>
                </div>
                <div className="rating-card-actions" onClick={(e) => e.stopPropagation()}>
                  <button className="btn btn-sm" onClick={() => handleCreateSub(root)}>세부등급 추가</button>
                  <button className="btn btn-sm" onClick={() => handleEdit(root)}>수정</button>
                  <button className="btn btn-sm btn-danger" onClick={() => handleDelete(root.id, root.label)}>삭제</button>
                </div>
              </div>

              {isExpanded && (
                <div className="rating-children">
                  {(!root.children || root.children.length === 0) ? (
                    <div className="empty-children">세부등급이 없습니다</div>
                  ) : (
                    <table className="sub-rating-table">
                      <thead>
                        <tr>
                          <th>코드</th>
                          <th>라벨</th>
                          <th>분당 단가</th>
                          <th>정렬</th>
                          <th>상태</th>
                          <th>설명</th>
                          <th>작업</th>
                        </tr>
                      </thead>
                      <tbody>
                        {root.children.map((sub) => (
                          <tr key={sub.id}>
                            <td>{sub.code}</td>
                            <td>{sub.label}</td>
                            <td>{sub.per_minute_rate != null ? sub.per_minute_rate.toLocaleString() + '원' : '-'}</td>
                            <td>{sub.sort_order}</td>
                            <td>
                              <span className={`status-badge ${sub.is_active ? 'active' : 'inactive'}`}>
                                {sub.is_active ? '활성' : '비활성'}
                              </span>
                            </td>
                            <td className="cell-desc">{sub.description || '-'}</td>
                            <td>
                              <button className="btn btn-sm" onClick={() => handleEdit(sub, root)}>수정</button>
                              <button className="btn btn-sm btn-danger" onClick={() => handleDelete(sub.id, sub.label)}>삭제</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {!loading && ratingsTree.length === 0 && (
          <div className="empty-tree">등록된 방송 등급이 없습니다</div>
        )}
      </div>

      <RatingFormModal
        isOpen={modal.open}
        onClose={() => setModal({ open: false, rating: null, parentRating: null })}
        onSubmit={handleFormSubmit}
        rating={modal.rating}
        parentRating={modal.parentRating}
      />
    </div>
  )
}

export default RatingPage
