import { useState, useEffect, useCallback, useMemo } from 'react'
import { fetchMySchedules, fetchScheduleLogs, downloadScheduleText, saveCaptionLog, saveCaptionLogBulk } from '../../api/captionLogApi'
import DataTable from '../../components/UserView/DataTable'
import './styles.css'

const FAILED_KEY = 'user-client-failed-caption-logs'

// datetime-local input value 포맷: 'YYYY-MM-DDTHH:mm' (브라우저 로컬 TZ).
function toLocalInput(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${d}T${hh}:${mm}`
}

// preset → datetime-local 두 값 계산. 운영 TZ 가 KST 라 브라우저 로컬과 동일하다고 가정.
function getRangePreset(key) {
  const end = new Date()
  end.setHours(23, 59, 59, 999)
  const start = new Date(end)
  start.setHours(0, 0, 0, 0)
  switch (key) {
    case 'today':
      break
    case 'last7':
      start.setDate(start.getDate() - 6)
      break
    case 'last30':
      start.setDate(start.getDate() - 29)
      break
    case 'last90':
      start.setDate(start.getDate() - 89)
      break
    default:
      break
  }
  return { from: toLocalInput(start), to: toLocalInput(end) }
}

const PRESETS = [
  { key: 'today', label: '오늘' },
  { key: 'last7', label: '지난 7일' },
  { key: 'last30', label: '지난 30일' },
  { key: 'last90', label: '지난 90일' },
]

function getFailedLogs() {
  try { return JSON.parse(localStorage.getItem(FAILED_KEY)) || [] }
  catch { return [] }
}

function setFailedLogs(logs) {
  localStorage.setItem(FAILED_KEY, JSON.stringify(logs))
}

function formatTime(dt) {
  if (!dt) return '-'
  const d = new Date(dt)
  return d.toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function CaptionLogPage() {
  const [tab, setTab] = useState('logs')
  const [dateFrom, setDateFrom] = useState(() => getRangePreset('last30').from)
  const [dateTo, setDateTo] = useState(() => getRangePreset('last30').to)
  const [activePreset, setActivePreset] = useState('last30')
  const [schedules, setSchedules] = useState([])
  const [schedulesTotal, setSchedulesTotal] = useState(0)
  const [schedulesPage, setSchedulesPage] = useState(1)
  const [loading, setLoading] = useState(false)

  // Detail view
  const [selectedSchedule, setSelectedSchedule] = useState(null)
  const [logs, setLogs] = useState([])
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsPage, setLogsPage] = useState(1)
  const [logsLoading, setLogsLoading] = useState(false)

  // Failed
  const [failedLogs, setFailedLogsState] = useState(getFailedLogs)
  const [retrying, setRetrying] = useState(false)

  const scheduleColumns = useMemo(() => [
    {
      accessorKey: 'program_name',
      header: '프로그램명',
    },
    {
      accessorKey: 'broadcast_date',
      header: '방송일',
    },
    {
      id: 'broadcast_time',
      header: '방송 시간',
      cell: ({ row }) => {
        const s = row.original
        return s.start_time && s.end_time ? `${s.start_time} ~ ${s.end_time}` : '-'
      },
      enableSorting: false,
    },
    {
      accessorKey: 'log_count',
      header: '건수',
      cell: ({ getValue }) => `${getValue()}건`,
    },
    {
      accessorKey: 'last_log_at',
      header: '최종 시간',
      cell: ({ getValue }) => formatTime(getValue()),
    },
  ], [])

  const loadSchedules = useCallback(async (page = 1) => {
    setLoading(true)
    try {
      const data = await fetchMySchedules(page, 20, dateFrom, dateTo)
      setSchedules(data.schedules || [])
      setSchedulesTotal(data.total || 0)
      setSchedulesPage(data.page || 1)
    } catch {
      setSchedules([])
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo])

  useEffect(() => {
    if (tab === 'logs') loadSchedules(1)
    if (tab === 'failed') setFailedLogsState(getFailedLogs())
  }, [tab, loadSchedules])

  const handlePreset = useCallback((key) => {
    const range = getRangePreset(key)
    setActivePreset(key)
    setDateFrom(range.from)
    setDateTo(range.to)
  }, [])

  const handleDateFromChange = useCallback((e) => {
    setActivePreset(null)
    setDateFrom(e.target.value)
  }, [])

  const handleDateToChange = useCallback((e) => {
    setActivePreset(null)
    setDateTo(e.target.value)
  }, [])

  const handleScheduleClick = async (schedule) => {
    setSelectedSchedule(schedule)
    setLogsPage(1)
    await loadLogs(schedule.schedule_id, 1)
  }

  const loadLogs = async (scheduleId, page = 1) => {
    setLogsLoading(true)
    try {
      const data = await fetchScheduleLogs(scheduleId, page)
      setLogs(data.logs || [])
      setLogsTotal(data.total || 0)
      setLogsPage(data.page || 1)
    } catch {
      setLogs([])
    } finally {
      setLogsLoading(false)
    }
  }

  const handleBackToList = () => {
    setSelectedSchedule(null)
    setLogs([])
  }

  const handleDownload = async () => {
    if (!selectedSchedule) return
    try {
      const text = await downloadScheduleText(selectedSchedule.schedule_id)
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `caption_${selectedSchedule.program_name || selectedSchedule.schedule_id}.txt`
      a.click()
      URL.revokeObjectURL(url)
    } catch { /* ignore */ }
  }

  const handleRetryAll = async () => {
    if (failedLogs.length === 0) return
    setRetrying(true)
    try {
      const items = failedLogs.map(l => ({ ...l, source: 'retry' }))
      await saveCaptionLogBulk(items)
      setFailedLogs([])
      setFailedLogsState([])
    } catch { /* keep in localStorage */ }
    finally { setRetrying(false) }
  }

  const handleRetrySingle = async (idx) => {
    const item = failedLogs[idx]
    if (!item) return
    try {
      await saveCaptionLog({ ...item, source: 'retry' })
      const next = [...failedLogs]
      next.splice(idx, 1)
      setFailedLogs(next)
      setFailedLogsState(next)
    } catch { /* keep */ }
  }

  const schedulesPageSize = 20
  const logsPageSize = 100
  const logsTotalPages = Math.max(1, Math.ceil(logsTotal / logsPageSize))

  return (
    <div className="caption-log-page">
      <div className="uv-page-header">
        <h2 className="uv-page-title">송출 이력</h2>
        <p className="uv-page-desc">송출 시간 외에 입력된 자막은 통계에 포함되지 않습니다.</p>
      </div>
      <div className="uv-filter-bar cl-filter-bar">
        <div className="uv-filter-group">
          <label className="uv-filter-label">기간</label>
          <div className="uv-date-filter-row">
            <div className="uv-date-presets">
              {PRESETS.map(p => (
                <button
                  key={p.key}
                  className={`uv-date-preset-btn${activePreset === p.key ? ' active' : ''}`}
                  onClick={() => handlePreset(p.key)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="uv-filter-date-range">
              <input
                type="datetime-local"
                className="uv-filter-input"
                value={dateFrom}
                onChange={handleDateFromChange}
              />
              <span className="uv-filter-date-sep">~</span>
              <input
                type="datetime-local"
                className="uv-filter-input"
                value={dateTo}
                onChange={handleDateToChange}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="cl-tabs">
        <button className={`cl-tab${tab === 'logs' ? ' active' : ''}`} onClick={() => setTab('logs')}>
          송출 이력
        </button>
        <button className={`cl-tab${tab === 'failed' ? ' active' : ''}`} onClick={() => setTab('failed')}>
          실패 이력
          {failedLogs.length > 0 && <span className="cl-badge">{failedLogs.length}</span>}
        </button>
      </div>

      {tab === 'logs' && !selectedSchedule && (
        <DataTable
          columns={scheduleColumns}
          data={schedules}
          page={schedulesPage}
          pageSize={schedulesPageSize}
          total={schedulesTotal}
          onPageChange={loadSchedules}
          loading={loading}
          emptyMessage="송출 이력이 없습니다."
          onRowClick={handleScheduleClick}
        />
      )}

      {tab === 'logs' && selectedSchedule && (
        <>
          <div className="cl-detail-header">
            <button className="cl-back-btn" onClick={handleBackToList}>← 목록</button>
            <span className="cl-detail-title">{selectedSchedule.program_name}</span>
            <div className="cl-detail-actions">
              <button className="cl-download-btn" onClick={handleDownload}>TXT 다운로드</button>
            </div>
          </div>

          {logsLoading ? (
            <div className="cl-loading">불러오는 중...</div>
          ) : logs.length === 0 ? (
            <div className="cl-empty">송출 이력이 없습니다</div>
          ) : (
            <>
              <table className="cl-log-table">
                <thead>
                  <tr>
                    <th>순서</th>
                    <th>작업자</th>
                    <th>텍스트</th>
                    <th>구분</th>
                    <th>시간</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map(l => (
                    <tr key={l.id}>
                      <td>{l.order_index}</td>
                      <td>{l.worker_name || '-'}</td>
                      <td className="cl-log-text">{l.text}</td>
                      <td>
                        <span className={`cl-source-badge ${l.source}`}>
                          {l.source === 'realtime' ? '실시간' : '재요청'}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatTime(l.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {logsTotalPages > 1 && (
                <div className="cl-pagination">
                  <button className="cl-page-btn" disabled={logsPage <= 1} onClick={() => loadLogs(selectedSchedule.schedule_id, logsPage - 1)}>이전</button>
                  <span className="cl-page-info">{logsPage} / {logsTotalPages}</span>
                  <button className="cl-page-btn" disabled={logsPage >= logsTotalPages} onClick={() => loadLogs(selectedSchedule.schedule_id, logsPage + 1)}>다음</button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {tab === 'failed' && (
        <>
          {failedLogs.length === 0 ? (
            <div className="cl-empty">실패한 송출 이력이 없습니다</div>
          ) : (
            <>
              <div className="cl-failed-actions">
                <button className="cl-retry-all-btn" onClick={handleRetryAll} disabled={retrying}>
                  {retrying ? '재요청 중...' : `전체 재요청 (${failedLogs.length}건)`}
                </button>
              </div>
              <table className="cl-log-table">
                <thead>
                  <tr>
                    <th>순서</th>
                    <th>채널 ID</th>
                    <th>텍스트</th>
                    <th>클라이언트 시간</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {failedLogs.map((l, idx) => (
                    <tr key={idx}>
                      <td>{l.sequence}</td>
                      <td style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{String(l.channel_id || '').slice(0, 8)}...</td>
                      <td className="cl-log-text">{l.text}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatTime(l.client_timestamp)}</td>
                      <td>
                        <button className="cl-retry-btn" onClick={() => handleRetrySingle(idx)}>재요청</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </div>
  )
}

export default CaptionLogPage
