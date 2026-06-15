import { useEffect, useMemo, useState, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  fetchUserById,
  fetchUserCaptionSchedules,
  fetchUserCaptionLogs,
  downloadUserCaptionText,
  fetchUserAssignments,
} from '../../api/userDetailApi'
import { fetchCodesByGroup } from '../../services/adminApi'
import DataTable from '../../components/DataTable'
import './styles.css'

// datetime-local 'YYYY-MM-DDTHH:mm' (브라우저 로컬).
function toLocalInput(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${d}T${hh}:${mm}`
}

function getCaptionRangePreset(key) {
  const end = new Date()
  end.setHours(23, 59, 59, 999)
  const start = new Date(end)
  start.setHours(0, 0, 0, 0)
  switch (key) {
    case 'today': break
    case 'last7': start.setDate(start.getDate() - 6); break
    case 'last30': start.setDate(start.getDate() - 29); break
    case 'last90': start.setDate(start.getDate() - 89); break
    default: break
  }
  return { from: toLocalInput(start), to: toLocalInput(end) }
}

const CAPTION_PRESETS = [
  { key: 'today', label: '오늘' },
  { key: 'last7', label: '지난 7일' },
  { key: 'last30', label: '지난 30일' },
  { key: 'last90', label: '지난 90일' },
]

// 'YYYY-MM-DD'.
function toDateString(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

function getAssignRangePreset(key) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  switch (key) {
    case 'today':
      return { from: toDateString(today), to: toDateString(today) }
    case 'thisWeek': {
      const day = today.getDay()
      const mon = new Date(today); mon.setDate(today.getDate() - (day === 0 ? 6 : day - 1))
      const sun = new Date(mon); sun.setDate(mon.getDate() + 6)
      return { from: toDateString(mon), to: toDateString(sun) }
    }
    case 'nextWeek': {
      const day = today.getDay()
      const nextMon = new Date(today); nextMon.setDate(today.getDate() + (day === 0 ? 1 : 8 - day))
      const nextSun = new Date(nextMon); nextSun.setDate(nextMon.getDate() + 6)
      return { from: toDateString(nextMon), to: toDateString(nextSun) }
    }
    case 'thisMonth': {
      const first = new Date(today.getFullYear(), today.getMonth(), 1)
      const last = new Date(today.getFullYear(), today.getMonth() + 1, 0)
      return { from: toDateString(first), to: toDateString(last) }
    }
    case 'nextMonth': {
      const first = new Date(today.getFullYear(), today.getMonth() + 1, 1)
      const last = new Date(today.getFullYear(), today.getMonth() + 2, 0)
      return { from: toDateString(first), to: toDateString(last) }
    }
    default:
      return { from: null, to: null }
  }
}

const ASSIGN_PRESETS = [
  { key: 'today', label: '오늘' },
  { key: 'thisWeek', label: '이번주' },
  { key: 'nextWeek', label: '다음주' },
  { key: 'thisMonth', label: '이번달' },
  { key: 'nextMonth', label: '다음달' },
]

const STATUS_MAP = {
  scheduled: { label: '예정', className: 'uv-status-scheduled' },
  on_air: { label: '방송중', className: 'uv-status-onair' },
  completed: { label: '완료', className: 'uv-status-completed' },
}

const ROLE_LABELS = { admin: '관리자', worker: '속기사', reviewer: '감수자' }

function formatDate(dt) {
  if (!dt) return '-'
  return new Date(dt).toLocaleString('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

function UserDetailPage() {
  const { userId } = useParams()
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [error, setError] = useState(null)
  const [gradeLabels, setGradeLabels] = useState({})

  const [tab, setTab] = useState('caption')

  // caption tab state
  const [capFrom, setCapFrom] = useState(() => getCaptionRangePreset('last30').from)
  const [capTo, setCapTo] = useState(() => getCaptionRangePreset('last30').to)
  const [capPreset, setCapPreset] = useState('last30')
  const [capSchedules, setCapSchedules] = useState([])
  const [capTotal, setCapTotal] = useState(0)
  const [capPage, setCapPage] = useState(1)
  const [capLoading, setCapLoading] = useState(false)
  const [capSelected, setCapSelected] = useState(null)
  const [capLogs, setCapLogs] = useState([])
  const [capLogsTotal, setCapLogsTotal] = useState(0)
  const [capLogsPage, setCapLogsPage] = useState(1)
  const [capLogsLoading, setCapLogsLoading] = useState(false)

  useEffect(() => {
    if (!userId) return
    fetchUserById(userId)
      .then(setUser)
      .catch((e) => setError(e.message || '사용자 정보를 불러올 수 없습니다'))
    fetchCodesByGroup('APPLICATION_GRADE')
      .then((data) => {
        const map = {}
        ;(data.codes || []).forEach((c) => { map[c.code_value] = c.code_label })
        setGradeLabels(map)
      })
      .catch(() => {})
  }, [userId])

  const loadCapSchedules = useCallback(async (page = 1) => {
    if (!userId) return
    setCapLoading(true)
    try {
      const data = await fetchUserCaptionSchedules(userId, page, 20, capFrom, capTo)
      setCapSchedules(data.schedules || [])
      setCapTotal(data.total || 0)
      setCapPage(data.page || 1)
    } catch {
      setCapSchedules([])
    } finally {
      setCapLoading(false)
    }
  }, [userId, capFrom, capTo])

  useEffect(() => {
    if (tab === 'caption') loadCapSchedules(1)
  }, [tab, loadCapSchedules])

  const handleCapPreset = useCallback((key) => {
    const range = getCaptionRangePreset(key)
    setCapPreset(key)
    setCapFrom(range.from)
    setCapTo(range.to)
  }, [])

  const handleCapFromChange = useCallback((e) => { setCapPreset(null); setCapFrom(e.target.value) }, [])
  const handleCapToChange = useCallback((e) => { setCapPreset(null); setCapTo(e.target.value) }, [])

  const loadCapLogs = useCallback(async (scheduleId, page = 1) => {
    setCapLogsLoading(true)
    try {
      const data = await fetchUserCaptionLogs(userId, scheduleId, page)
      setCapLogs(data.logs || [])
      setCapLogsTotal(data.total || 0)
      setCapLogsPage(data.page || 1)
    } catch {
      setCapLogs([])
    } finally {
      setCapLogsLoading(false)
    }
  }, [userId])

  const handleCapScheduleClick = useCallback((schedule) => {
    setCapSelected(schedule)
    setCapLogsPage(1)
    loadCapLogs(schedule.schedule_id, 1)
  }, [loadCapLogs])

  const handleCapDownload = useCallback(async () => {
    if (!capSelected) return
    try {
      const text = await downloadUserCaptionText(userId, capSelected.schedule_id)
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `caption_${capSelected.program_name || capSelected.schedule_id}.txt`
      a.click()
      URL.revokeObjectURL(url)
    } catch { /* ignore */ }
  }, [userId, capSelected])

  const capScheduleColumns = useMemo(() => [
    { accessorKey: 'program_name', header: '프로그램명' },
    { accessorKey: 'broadcast_date', header: '방송일' },
    {
      id: 'broadcast_time',
      header: '방송 시간',
      cell: ({ row }) => {
        const s = row.original
        return s.start_time && s.end_time ? `${s.start_time} ~ ${s.end_time}` : '-'
      },
      enableSorting: false,
    },
    { accessorKey: 'log_count', header: '건수', cell: ({ getValue }) => `${getValue()}건` },
    { accessorKey: 'last_log_at', header: '최종 시간', cell: ({ getValue }) => formatDate(getValue()) },
  ], [])

  // assignment tab state
  const [asgFrom, setAsgFrom] = useState(() => getAssignRangePreset('thisMonth').from)
  const [asgTo, setAsgTo] = useState(() => getAssignRangePreset('thisMonth').to)
  const [asgPreset, setAsgPreset] = useState('thisMonth')
  const [asgSchedules, setAsgSchedules] = useState([])
  const [asgTotal, setAsgTotal] = useState(0)
  const [asgPage, setAsgPage] = useState(1)
  const [asgLoading, setAsgLoading] = useState(false)

  const loadAsgSchedules = useCallback(async (page = 1) => {
    if (!userId) return
    setAsgLoading(true)
    try {
      const data = await fetchUserAssignments(userId, page, 20, asgFrom, asgTo)
      setAsgSchedules(data.schedules || [])
      setAsgTotal(data.total || 0)
      setAsgPage(data.page || 1)
    } catch {
      setAsgSchedules([])
    } finally {
      setAsgLoading(false)
    }
  }, [userId, asgFrom, asgTo])

  useEffect(() => {
    if (tab === 'assign') loadAsgSchedules(1)
  }, [tab, loadAsgSchedules])

  const handleAsgPreset = useCallback((key) => {
    const range = getAssignRangePreset(key)
    setAsgPreset(key)
    setAsgFrom(range.from)
    setAsgTo(range.to)
  }, [])

  const handleAsgFromChange = useCallback((e) => { setAsgPreset(null); setAsgFrom(e.target.value || null) }, [])
  const handleAsgToChange = useCallback((e) => { setAsgPreset(null); setAsgTo(e.target.value || null) }, [])

  const asgScheduleColumns = useMemo(() => [
    { accessorKey: 'broadcast_date', header: '방송일' },
    { accessorKey: 'start_time', header: '시작', cell: ({ getValue }) => getValue() || '-' },
    { accessorKey: 'end_time', header: '종료', cell: ({ getValue }) => getValue() || '-' },
    { accessorKey: 'channel_name', header: '채널' },
    { accessorKey: 'program_name', header: '프로그램명' },
    {
      accessorKey: 'status_code',
      header: '상태',
      cell: ({ getValue }) => {
        const code = getValue()
        const s = STATUS_MAP[code] || { label: code, className: '' }
        return <span className={`uv-status-badge ${s.className}`}>{s.label}</span>
      },
    },
  ], [])

  const gradeLabel = user?.application_grade
    ? (gradeLabels[user.application_grade] || user.application_grade)
    : '-'

  return (
    <div className="user-detail-page">
      <div className="uv-page-header">
        <button className="udp-back-btn" onClick={() => navigate('/users')}>← 사용자 관리</button>
        <h2 className="uv-page-title">
          {user ? `${user.name} (${user.login_id})` : '사용자 상세'}
        </h2>
      </div>

      {error && <div className="udp-error-banner">{error}</div>}

      {user && (
        <div className="udp-info-card">
          <div className="udp-info-row"><span className="udp-info-label">아이디</span><span className="udp-info-value">{user.login_id}</span></div>
          <div className="udp-info-row"><span className="udp-info-label">이름</span><span className="udp-info-value">{user.name}</span></div>
          <div className="udp-info-row"><span className="udp-info-label">역할</span><span className="udp-info-value">{ROLE_LABELS[user.role_code] || user.role_code}</span></div>
          <div className="udp-info-row"><span className="udp-info-label">상태</span><span className="udp-info-value">{user.is_active ? '활성' : '비활성'}</span></div>
          <div className="udp-info-row"><span className="udp-info-label">신청등급</span><span className="udp-info-value">{gradeLabel}</span></div>
          <div className="udp-info-row"><span className="udp-info-label">이메일</span><span className="udp-info-value">{user.email || '-'}</span></div>
          <div className="udp-info-row"><span className="udp-info-label">전화</span><span className="udp-info-value">{user.phone || '-'}</span></div>
          <div className="udp-info-row"><span className="udp-info-label">마지막 로그인</span><span className="udp-info-value">{formatDate(user.last_login_at)}</span></div>
          <div className="udp-info-row"><span className="udp-info-label">가입일</span><span className="udp-info-value">{formatDate(user.created_at)}</span></div>
        </div>
      )}

      {user && (
        <>
          <div className="cl-tabs">
            <button
              className={`cl-tab${tab === 'caption' ? ' active' : ''}`}
              onClick={() => setTab('caption')}
            >
              자막 송출이력
            </button>
            <button
              className={`cl-tab${tab === 'assign' ? ' active' : ''}`}
              onClick={() => setTab('assign')}
            >
              스케줄 배정 내역
            </button>
          </div>

          <div className="udp-tab-content">
            {tab === 'caption' && !capSelected && (
              <>
                <div className="uv-filter-bar">
                  <div className="uv-filter-group">
                    <label className="uv-filter-label">기간</label>
                    <div className="uv-date-filter-row">
                      <div className="uv-date-presets">
                        {CAPTION_PRESETS.map(p => (
                          <button
                            key={p.key}
                            className={`uv-date-preset-btn${capPreset === p.key ? ' active' : ''}`}
                            onClick={() => handleCapPreset(p.key)}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <div className="uv-filter-date-range">
                        <input type="datetime-local" className="uv-filter-input" value={capFrom} onChange={handleCapFromChange} />
                        <span className="uv-filter-date-sep">~</span>
                        <input type="datetime-local" className="uv-filter-input" value={capTo} onChange={handleCapToChange} />
                      </div>
                    </div>
                  </div>
                </div>

                <DataTable
                  columns={capScheduleColumns}
                  data={capSchedules}
                  page={capPage}
                  pageSize={20}
                  total={capTotal}
                  onPageChange={loadCapSchedules}
                  loading={capLoading}
                  emptyMessage="송출 이력이 없습니다."
                  onRowClick={handleCapScheduleClick}
                />
              </>
            )}

            {tab === 'caption' && capSelected && (
              <>
                <div className="cl-detail-header">
                  <button className="cl-back-btn" onClick={() => { setCapSelected(null); setCapLogs([]) }}>← 목록</button>
                  <span className="cl-detail-title">{capSelected.program_name}</span>
                  <div className="cl-detail-actions">
                    <button className="cl-download-btn" onClick={handleCapDownload}>TXT 다운로드</button>
                  </div>
                </div>
                {capLogsLoading ? (
                  <div className="cl-loading">불러오는 중...</div>
                ) : capLogs.length === 0 ? (
                  <div className="cl-empty">송출 이력이 없습니다</div>
                ) : (
                  <table className="cl-log-table">
                    <thead>
                      <tr>
                        <th>순서</th>
                        <th>텍스트</th>
                        <th>구분</th>
                        <th>시간</th>
                      </tr>
                    </thead>
                    <tbody>
                      {capLogs.map(l => (
                        <tr key={l.id}>
                          <td>{l.order_index}</td>
                          <td className="cl-log-text">{l.text}</td>
                          <td>
                            <span className={`cl-source-badge ${l.source}`}>
                              {l.source === 'realtime' ? '실시간' : '재요청'}
                            </span>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatDate(l.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {capLogsTotal > 100 && (
                  <div className="cl-pagination">
                    <button className="cl-page-btn" disabled={capLogsPage <= 1} onClick={() => loadCapLogs(capSelected.schedule_id, capLogsPage - 1)}>이전</button>
                    <span className="cl-page-info">{capLogsPage} / {Math.max(1, Math.ceil(capLogsTotal / 100))}</span>
                    <button className="cl-page-btn" disabled={capLogsPage >= Math.ceil(capLogsTotal / 100)} onClick={() => loadCapLogs(capSelected.schedule_id, capLogsPage + 1)}>다음</button>
                  </div>
                )}
              </>
            )}

            {tab === 'assign' && (
              <>
                <div className="uv-filter-bar">
                  <div className="uv-filter-group">
                    <label className="uv-filter-label">방송일</label>
                    <div className="uv-date-filter-row">
                      <div className="uv-date-presets">
                        {ASSIGN_PRESETS.map(p => (
                          <button
                            key={p.key}
                            className={`uv-date-preset-btn${asgPreset === p.key ? ' active' : ''}`}
                            onClick={() => handleAsgPreset(p.key)}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <div className="uv-filter-date-range">
                        <input type="date" className="uv-filter-input" value={asgFrom || ''} onChange={handleAsgFromChange} />
                        <span className="uv-filter-date-sep">~</span>
                        <input type="date" className="uv-filter-input" value={asgTo || ''} onChange={handleAsgToChange} />
                      </div>
                    </div>
                  </div>
                </div>

                <DataTable
                  columns={asgScheduleColumns}
                  data={asgSchedules}
                  page={asgPage}
                  pageSize={20}
                  total={asgTotal}
                  onPageChange={loadAsgSchedules}
                  loading={asgLoading}
                  emptyMessage="배정된 스케줄이 없습니다."
                />
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default UserDetailPage
