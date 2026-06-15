import { useState, useEffect, useCallback } from 'react'
import { fetchAssignments, searchWorkers, assignWorker, unassignWorker } from '../../services/adminApi'
import './styles.css'

function WorkerAssignModal({ isOpen, onClose, schedule }) {
  const [assignments, setAssignments] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)
  const [searched, setSearched] = useState(false)

  const loadAssignments = useCallback(async () => {
    if (!schedule?.id) return
    try {
      const data = await fetchAssignments(schedule.id)
      setAssignments(data)
    } catch {
      setError('배정 목록을 불러올 수 없습니다')
    }
  }, [schedule?.id])

  useEffect(() => {
    if (isOpen && schedule) {
      setError('')
      setSearchQuery('')
      setSearchResults([])
      setChanged(false)
      setSearched(false)
      loadAssignments()
    }
  }, [isOpen, schedule, loadAssignments])

  const handleSearch = useCallback(async () => {
    const query = searchQuery.trim()
    if (!query) {
      setSearchResults([])
      setSearched(false)
      return
    }
    setSearching(true)
    try {
      const results = await searchWorkers(query)
      setSearchResults(results)
      setSearched(true)
    } catch {
      setSearchResults([])
    } finally {
      setSearching(false)
    }
  }, [searchQuery])

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSearch()
    }
  }

  const handleAssign = async (userId) => {
    setLoading(true)
    setError('')
    try {
      const data = await assignWorker(schedule.id, userId)
      setAssignments(data)
      setChanged(true)
    } catch (e) {
      setError(e.message || '배정에 실패했습니다')
    } finally {
      setLoading(false)
    }
  }

  const handleUnassign = async (userId) => {
    setLoading(true)
    setError('')
    try {
      await unassignWorker(schedule.id, userId)
      setAssignments((prev) => prev.filter((a) => a.user_id !== userId))
      setChanged(true)
    } catch (e) {
      setError(e.message || '배정 취소에 실패했습니다')
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    onClose(changed)
  }

  if (!isOpen || !schedule) return null

  const assignedUserIds = new Set(assignments.map((a) => a.user_id))
  const isFull = assignments.length >= schedule.worker_count

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="modal-card worker-assign-modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">작업자 배정</h3>

        <div className="assign-schedule-info">
          <span className="assign-info-label">{schedule.program_name}</span>
          <span className="assign-info-detail">
            {schedule.broadcast_date} {schedule.start_time}~{schedule.end_time || '미정'}
          </span>
          <span className={`assign-count-badge ${isFull ? 'full' : 'partial'}`}>
            {assignments.length}/{schedule.worker_count}명
          </span>
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="assign-section">
          <h4 className="assign-section-title">배정된 작업자</h4>
          {assignments.length === 0 ? (
            <p className="assign-empty">배정된 작업자가 없습니다</p>
          ) : (
            <ul className="assign-list">
              {assignments.map((a) => (
                <li key={a.user_id} className="assign-item">
                  <div className="assign-item-info">
                    <span className="assign-item-name">{a.name || a.login_id}</span>
                    <span className="assign-item-email">{a.email || ''}</span>
                  </div>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => handleUnassign(a.user_id)}
                    disabled={loading}
                  >
                    취소
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!isFull && (
          <div className="assign-section">
            <h4 className="assign-section-title">작업자 검색</h4>
            <input
              type="text"
              className="assign-search-input"
              placeholder="이름, 이메일, 로그인ID로 검색 (Enter)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
            />
            {searching && <p className="assign-searching">검색 중...</p>}
            {searchResults.length > 0 && (
              <ul className="assign-list search-results">
                {searchResults.map((u) => {
                  const alreadyAssigned = assignedUserIds.has(u.id)
                  return (
                    <li key={u.id} className={`assign-item ${alreadyAssigned ? 'disabled' : ''}`}>
                      <div className="assign-item-info">
                        <span className="assign-item-name">{u.name || u.login_id}</span>
                        <span className="assign-item-email">
                          {u.email ? u.email : ''}{u.login_id ? ` (${u.login_id})` : ''}
                        </span>
                      </div>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => handleAssign(u.id)}
                        disabled={loading || alreadyAssigned}
                      >
                        {alreadyAssigned ? '배정됨' : '배정'}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {!searching && searched && searchResults.length === 0 && (
              <p className="assign-empty">검색 결과가 없습니다</p>
            )}
          </div>
        )}

        <div className="modal-actions">
          <button className="btn" onClick={handleClose}>닫기</button>
        </div>
      </div>
    </div>
  )
}

export default WorkerAssignModal
