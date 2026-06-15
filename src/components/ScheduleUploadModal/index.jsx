import { useState, useRef } from 'react'
import { parseScheduleFile, detectParser } from '../../utils/scheduleParsers'
import { createSchedule, updateSchedule, deleteSchedule, fetchSchedules, assignWorker, unassignWorker } from '../../services/adminApi'
import DataTable from '../DataTable'
import './styles.css'

function buildComparison(existing, uploaded) {
  const groupBy = (arr, keyFn) => {
    const map = new Map()
    for (const item of arr) {
      const key = keyFn(item)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(item)
    }
    return map
  }
  const existGroup = groupBy(existing, e => e.program_name)
  const uploadGroup = groupBy(uploaded, u => u.programName)
  const allNames = [...new Set([...existGroup.keys(), ...uploadGroup.keys()])]

  const rows = []
  for (const name of allNames) {
    const exArr = existGroup.get(name) || []
    const upArr = uploadGroup.get(name) || []
    const maxLen = Math.max(exArr.length, upArr.length)
    for (let i = 0; i < maxLen; i++) {
      const e = exArr[i] || null
      const u = upArr[i] || null
      let status = 'match'
      if (!e) status = 'new'
      else if (!u) status = 'removed'
      else if (e.start_time !== u.startTime
            || e.end_time !== u.endTime
            || (e.broadcast_type === 'RERUN') !== u.isRerun)
        status = 'changed'
      rows.push({ existing: e, uploaded: u, status })
    }
  }
  return rows
}

function computeDateSummary(rows) {
  let added = 0, changed = 0, removed = 0
  for (const r of rows) {
    if (r.status === 'new') added++
    else if (r.status === 'changed') changed++
    else if (r.status === 'removed') removed++
  }
  return { added, changed, removed }
}

function ScheduleUploadModal({ isOpen, channels, onClose }) {
  const [channelId, setChannelId] = useState('')
  const [year, setYear] = useState(new Date().getFullYear())
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [programs, setPrograms] = useState([])
  const [activeDate, setActiveDate] = useState(null)
  const [saving, setSaving] = useState(false)
  const [existingMap, setExistingMap] = useState({})
  const [comparisonMap, setComparisonMap] = useState({})
  const [showReassign, setShowReassign] = useState(false)
  const [reassignMap, setReassignMap] = useState({})
  const [pendingApply, setPendingApply] = useState(null)
  const fileRef = useRef(null)

  if (!isOpen) return null

  const handleParse = async () => {
    if (!channelId) { setError('채널을 선택해주세요.'); return }
    if (!year) { setError('연도를 입력해주세요.'); return }
    if (!file) { setError('파일을 선택해주세요.'); return }
    setError('')
    setLoading(true)
    try {
      const detectedKey = detectParser(file.name)
      const result = await parseScheduleFile(file, detectedKey, year)
      setPrograms(result)
      const dates = [...new Set(result.map((p) => p.date))].sort()
      setActiveDate(dates[0] || null)

      let grouped = {}
      try {
        const res = await fetchSchedules({
          channel_id: channelId,
          broadcast_date_from: dates[0],
          broadcast_date_to: dates[dates.length - 1],
          page_size: 0,
        })
        for (const s of res.schedules) {
          const d = s.broadcast_date
          if (!grouped[d]) grouped[d] = []
          grouped[d].push(s)
        }
      } catch {
        grouped = {}
      }
      setExistingMap(grouped)

      // Build comparison for all dates
      const cmpMap = {}
      const uploadByDate = {}
      for (const p of result) {
        if (!uploadByDate[p.date]) uploadByDate[p.date] = []
        uploadByDate[p.date].push(p)
      }
      for (const d of dates) {
        const ex = grouped[d] || []
        const up = uploadByDate[d] || []
        const rows = buildComparison(ex, up)
        cmpMap[d] = rows.map(r => ({
          ...r,
          checked: r.status !== 'match',
        }))
      }
      // Also handle dates that exist in DB but not in uploaded
      for (const d of Object.keys(grouped)) {
        if (!cmpMap[d]) {
          const rows = buildComparison(grouped[d], [])
          cmpMap[d] = rows.map(r => ({
            ...r,
            checked: r.status !== 'match',
          }))
        }
      }
      setComparisonMap(cmpMap)
    } catch (e) {
      setError(`가져오기 실패: ${e.message}`)
    } finally {
      setLoading(false)
    }
  }

  const toggleCheck = (date, index) => {
    setComparisonMap(prev => {
      const rows = [...prev[date]]
      rows[index] = { ...rows[index], checked: !rows[index].checked }
      return { ...prev, [date]: rows }
    })
  }

  const toggleAllChecks = (date, value) => {
    setComparisonMap(prev => {
      const rows = prev[date].map(r =>
        r.status !== 'match' ? { ...r, checked: value } : r
      )
      return { ...prev, [date]: rows }
    })
  }

  const getCheckedItems = () => {
    const items = { new: [], changed: [], removed: [] }
    for (const rows of Object.values(comparisonMap)) {
      for (const r of rows) {
        if (!r.checked || r.status === 'match') continue
        if (r.status === 'new') items.new.push(r)
        else if (r.status === 'changed') items.changed.push(r)
        else if (r.status === 'removed') items.removed.push(r)
      }
    }
    return items
  }

  const handleApply = async () => {
    const items = getCheckedItems()
    const total = items.new.length + items.changed.length + items.removed.length
    if (total === 0) { setError('적용할 변경사항이 없습니다.'); return }

    // Check if any removed items have assigned workers
    const removedWithWorkers = items.removed.filter(
      r => r.existing && (r.existing.assigned_count > 0 || r.existing.assigned_workers?.length > 0)
    )

    if (removedWithWorkers.length > 0) {
      // Build initial reassign map
      const rMap = {}
      for (const r of removedWithWorkers) {
        const workers = r.existing.assigned_workers || []
        rMap[r.existing.id] = {
          schedule: r.existing,
          workers: workers.map(w => ({ ...w, targetRef: null })),
        }
      }
      setReassignMap(rMap)
      setPendingApply(items)
      setShowReassign(true)
      return
    }

    await executeApply(items, {})
  }

  const executeApply = async (items, rMap) => {
    setError('')
    setSaving(true)
    try {
      let created = 0, updated = 0, deleted = 0

      // 1. Create new schedules first (need IDs for reassignment)
      const newIdMap = new Map() // uploadRef index -> created schedule id
      for (let i = 0; i < items.new.length; i++) {
        const u = items.new[i].uploaded
        const res = await createSchedule({
          channel_id: channelId,
          program_name: u.programName,
          broadcast_date: u.date,
          start_time: u.startTime,
          end_time: u.endTime || null,
          broadcast_type: u.isRerun ? 'RERUN' : null,
        })
        newIdMap.set(i, res.id)
        created++
      }

      // 2. Handle reassignments
      for (const [schedId, entry] of Object.entries(rMap)) {
        for (const w of entry.workers) {
          if (w.targetRef === null) continue // skip unassigned (will be cleaned up on delete)
          if (w.targetRef === 'unassign') {
            await unassignWorker(parseInt(schedId), w.id)
          } else {
            // targetRef is the index into items.new
            const newId = newIdMap.get(w.targetRef)
            if (newId) {
              await unassignWorker(parseInt(schedId), w.id)
              await assignWorker(newId, w.id)
            }
          }
        }
      }

      // 3. Update changed
      for (const r of items.changed) {
        const u = r.uploaded
        await updateSchedule(r.existing.id, {
          program_name: u.programName,
          start_time: u.startTime,
          end_time: u.endTime || null,
          broadcast_type: u.isRerun ? 'RERUN' : null,
        })
        updated++
      }

      // 4. Delete removed
      for (const r of items.removed) {
        await deleteSchedule(r.existing.id)
        deleted++
      }

      const parts = []
      if (created) parts.push(`추가 ${created}개`)
      if (updated) parts.push(`수정 ${updated}개`)
      if (deleted) parts.push(`삭제 ${deleted}개`)
      alert(`적용 완료: ${parts.join(', ')}`)
      handleClose()
    } catch (e) {
      setError(`적용 실패: ${e.message}`)
    } finally {
      setSaving(false)
      setShowReassign(false)
      setPendingApply(null)
    }
  }

  const handleReassignConfirm = () => {
    executeApply(pendingApply, reassignMap)
  }

  const handleReassignCancel = () => {
    setShowReassign(false)
    setPendingApply(null)
    setReassignMap({})
  }

  const updateReassignTarget = (schedId, workerIdx, targetRef) => {
    setReassignMap(prev => {
      const entry = { ...prev[schedId] }
      const workers = [...entry.workers]
      workers[workerIdx] = { ...workers[workerIdx], targetRef }
      return { ...prev, [schedId]: { ...entry, workers } }
    })
  }

  const handleClose = () => {
    setPrograms([])
    setActiveDate(null)
    setFile(null)
    setError('')
    setExistingMap({})
    setComparisonMap({})
    setShowReassign(false)
    setReassignMap({})
    setPendingApply(null)
    if (fileRef.current) fileRef.current.value = ''
    onClose()
  }

  const columns = [
    { accessorKey: 'startTime', header: '시작', size: 70 },
    { accessorKey: 'endTime', header: '종료', size: 70 },
    { accessorKey: 'programName', header: '프로그램명' },
    {
      accessorKey: 'isRerun',
      header: '재방송',
      size: 70,
      cell: ({ row }) => row.original.isRerun ? 'O' : '',
    },
  ]

  const dates = programs.length > 0
    ? [...new Set(programs.map((p) => p.date))].sort()
    : []

  const activeRows = comparisonMap[activeDate] || []
  const filtered = programs.filter((p) => p.date === activeDate)
  const existing = existingMap[activeDate] || []
  const hasComparison = activeRows.length > 0 && existing.length > 0

  // For reassign modal: list of new items as targets
  const newItems = pendingApply?.new || []

  // Compute total checked
  const checkedItems = programs.length > 0 ? getCheckedItems() : { new: [], changed: [], removed: [] }
  const totalChecked = checkedItems.new.length + checkedItems.changed.length + checkedItems.removed.length

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="modal-card upload-modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">편성표 업로드</h3>

        <div className="upload-controls">
          <div className="upload-field">
            <label>채널</label>
            <select value={channelId} onChange={(e) => setChannelId(e.target.value)}>
              <option value="">선택</option>
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>{ch.name}</option>
              ))}
            </select>
          </div>

          <div className="upload-field">
            <label>연도</label>
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(parseInt(e.target.value) || new Date().getFullYear())}
              min={2020}
              max={2040}
            />
          </div>

          <div className="upload-field">
            <label>파일</label>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => setFile(e.target.files[0] || null)}
            />
          </div>

          <button className="btn btn-primary" onClick={handleParse} disabled={loading || saving}>
            {loading ? '가져오는 중...' : '가져오기'}
          </button>
          {programs.length > 0 && (
            <button className="btn btn-primary" onClick={handleApply} disabled={saving}>
              {saving ? '적용 중...' : `적용 (${totalChecked})`}
            </button>
          )}
        </div>

        {error && <div className="upload-error">{error}</div>}

        {programs.length > 0 && (
          <div className="upload-result">
            <div className="upload-result-header">
              <span>총 {programs.length}개 프로그램</span>
              {hasComparison && (
                <span className="existing-badge">기존 {existing.length}개</span>
              )}
            </div>
            <div className="upload-date-tabs">
              {dates.map((d) => {
                const cmpRows = comparisonMap[d] || []
                const summary = computeDateSummary(cmpRows)
                const hasChanges = summary.added + summary.changed + summary.removed > 0
                return (
                  <button
                    key={d}
                    className={`date-tab ${d === activeDate ? 'active' : ''} ${existingMap[d]?.length ? 'has-existing' : ''}`}
                    onClick={() => setActiveDate(d)}
                  >
                    {d.slice(5)}
                    {hasChanges && (
                      <span className="date-tab-summary">
                        {summary.added > 0 && <span className="badge-new">+{summary.added}</span>}
                        {summary.changed > 0 && <span className="badge-changed">~{summary.changed}</span>}
                        {summary.removed > 0 && <span className="badge-removed">-{summary.removed}</span>}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            {hasComparison ? (
              <div className="compare-container">
                <div className="compare-side">
                  <h4>기존 (DB)</h4>
                  <table className="compare-table">
                    <thead>
                      <tr><th>시작</th><th>종료</th><th>프로그램명</th><th>재방송</th><th>작업자</th></tr>
                    </thead>
                    <tbody>
                      {activeRows.map((r, i) => (
                        <tr key={i} className={`compare-row-${r.status}`}>
                          {r.existing ? (<>
                            <td>{r.existing.start_time}</td>
                            <td>{r.existing.end_time}</td>
                            <td>{r.existing.program_name}</td>
                            <td>{r.existing.broadcast_type === 'RERUN' ? 'O' : ''}</td>
                            <td>
                              {(r.existing.assigned_count > 0 || r.existing.assigned_workers?.length > 0) ? (
                                <span className={r.status === 'removed' ? 'worker-warning' : ''}>
                                  {r.existing.assigned_count ?? r.existing.assigned_workers?.length ?? 0}
                                  /{r.existing.worker_count ?? r.existing.assigned_count ?? '?'}
                                  {r.status === 'removed' && ' ⚠'}
                                </span>
                              ) : ''}
                            </td>
                          </>) : (<>
                            <td colSpan={5}></td>
                          </>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="compare-side">
                  <h4>
                    신규 (엑셀)
                    <span className="compare-select-all">
                      <button className="btn-link" onClick={() => toggleAllChecks(activeDate, true)}>전체선택</button>
                      <button className="btn-link" onClick={() => toggleAllChecks(activeDate, false)}>전체해제</button>
                    </span>
                  </h4>
                  <table className="compare-table">
                    <thead>
                      <tr><th className="compare-checkbox"></th><th>시작</th><th>종료</th><th>프로그램명</th><th>재방송</th></tr>
                    </thead>
                    <tbody>
                      {activeRows.map((r, i) => (
                        <tr key={i} className={`compare-row-${r.status}`}>
                          <td className="compare-checkbox">
                            {r.status !== 'match' && (
                              <input
                                type="checkbox"
                                checked={r.checked}
                                onChange={() => toggleCheck(activeDate, i)}
                              />
                            )}
                          </td>
                          {r.uploaded ? (<>
                            <td>{r.uploaded.startTime}</td>
                            <td>{r.uploaded.endTime}</td>
                            <td>{r.uploaded.programName}</td>
                            <td>{r.uploaded.isRerun ? 'O' : ''}</td>
                          </>) : (<>
                            <td colSpan={4}></td>
                          </>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="upload-table-wrapper">
                <DataTable
                  columns={columns}
                  data={filtered}
                  loading={false}
                  emptyMessage="프로그램이 없습니다."
                  tableClassName="upload-table"
                />
              </div>
            )}
          </div>
        )}

        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={handleClose}>닫기</button>
        </div>

        {/* 재배정 모달 */}
        {showReassign && (
          <div className="reassign-overlay" onClick={handleReassignCancel}>
            <div className="reassign-modal" onClick={(e) => e.stopPropagation()}>
              <h3>작업자 재배정</h3>
              <p className="reassign-desc">
                삭제되는 프로그램에 배정된 작업자가 있습니다.<br />
                새로 추가되는 프로그램에 재배정하거나, 배정 해제를 선택해주세요.
              </p>

              {Object.entries(reassignMap).map(([schedId, entry]) => (
                <div key={schedId} className="reassign-group">
                  <div className="reassign-group-title">
                    삭제: {entry.schedule.program_name} ({entry.schedule.broadcast_date} {entry.schedule.start_time})
                  </div>
                  {entry.workers.map((w, wi) => (
                    <div key={wi} className="reassign-row">
                      <span className="reassign-worker-name">{w.display_name || w.name || `작업자 ${w.id}`}</span>
                      <span className="reassign-arrow">→</span>
                      <select
                        value={w.targetRef ?? ''}
                        onChange={(e) => {
                          const val = e.target.value
                          updateReassignTarget(
                            schedId,
                            wi,
                            val === '' ? null : val === 'unassign' ? 'unassign' : parseInt(val),
                          )
                        }}
                      >
                        <option value="">선택 안함</option>
                        <option value="unassign">배정 해제</option>
                        {newItems.map((item, idx) => (
                          <option key={idx} value={idx}>
                            {item.uploaded.programName} ({item.uploaded.date} {item.uploaded.startTime})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              ))}

              <div className="reassign-actions">
                <button className="btn btn-secondary" onClick={handleReassignCancel}>취소</button>
                <button className="btn btn-primary" onClick={handleReassignConfirm} disabled={saving}>
                  {saving ? '적용 중...' : '확인 및 적용'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default ScheduleUploadModal
