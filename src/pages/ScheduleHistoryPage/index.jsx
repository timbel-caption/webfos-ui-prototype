import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useMyAssignments } from '../../hooks/userView/useMyAssignments'
import { listPublicChannels, listPublicCodes, cancelMyApply } from '../../api/scheduleApi'
import { useToast } from '../../components/UserView/Toast'
import Modal from '../../components/UserView/Modal'
import DataTable from '../../components/UserView/DataTable'
import '../ScheduleApplyPage/styles.css'

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']

const STATUS_MAP = {
  scheduled: { label: '예정', className: 'uv-status-scheduled' },
  on_air: { label: '방송중', className: 'uv-status-onair' },
  completed: { label: '완료', className: 'uv-status-completed' },
}

function fmt(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

function getPresetRange(preset) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  switch (preset) {
    case 'today':
      return { dateFrom: fmt(today), dateTo: fmt(today) }
    case 'thisWeek': {
      const day = today.getDay()
      const mon = new Date(today)
      mon.setDate(today.getDate() - (day === 0 ? 6 : day - 1))
      const sun = new Date(mon)
      sun.setDate(mon.getDate() + 6)
      return { dateFrom: fmt(mon), dateTo: fmt(sun) }
    }
    case 'nextWeek': {
      const day = today.getDay()
      const nextMon = new Date(today)
      nextMon.setDate(today.getDate() + (day === 0 ? 1 : 8 - day))
      const nextSun = new Date(nextMon)
      nextSun.setDate(nextMon.getDate() + 6)
      return { dateFrom: fmt(nextMon), dateTo: fmt(nextSun) }
    }
    case 'thisMonth': {
      const first = new Date(today.getFullYear(), today.getMonth(), 1)
      const last = new Date(today.getFullYear(), today.getMonth() + 1, 0)
      return { dateFrom: fmt(first), dateTo: fmt(last) }
    }
    case 'nextMonth': {
      const first = new Date(today.getFullYear(), today.getMonth() + 1, 1)
      const last = new Date(today.getFullYear(), today.getMonth() + 2, 0)
      return { dateFrom: fmt(first), dateTo: fmt(last) }
    }
    default:
      return { dateFrom: null, dateTo: null }
  }
}

const PRESETS = [
  { key: 'today', label: '오늘' },
  { key: 'thisWeek', label: '이번주' },
  { key: 'nextWeek', label: '다음주' },
  { key: 'thisMonth', label: '이번달' },
  { key: 'nextMonth', label: '다음달' },
]

function ScheduleHistoryPage() {
  const { schedules, loading, page, total, pageSize, goToPage, filters, updateFilters, refresh, cooldownRemaining, error } = useMyAssignments()
  const { showToast } = useToast()
  const [pendingCancelId, setPendingCancelId] = useState(null)
  const [cancellingId, setCancellingId] = useState(null)
  const [channels, setChannels] = useState([])
  const [programInput, setProgramInput] = useState('')
  const [activePreset, setActivePreset] = useState(null)
  const debounceRef = useRef(null)
  const [requestTypes, setRequestTypes] = useState([])
  const [applicationGrades, setApplicationGrades] = useState([])
  const [broadcastTypes, setBroadcastTypes] = useState([])

  useEffect(() => {
    listPublicChannels()
      .then(data => setChannels(data || []))
      .catch(() => {})
    listPublicCodes('REQUEST_TYPE')
      .then(data => setRequestTypes(data.codes || []))
      .catch(() => {})
    listPublicCodes('APPLICATION_GRADE')
      .then(data => setApplicationGrades(data.codes || []))
      .catch(() => {})
    listPublicCodes('BROADCAST_TYPE')
      .then(data => setBroadcastTypes(data.codes || []))
      .catch(() => {})
  }, [])

  const handleProgramNameChange = useCallback((e) => {
    const value = e.target.value
    setProgramInput(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      updateFilters({ programName: value || null })
    }, 300)
  }, [updateFilters])

  const handlePreset = useCallback((key) => {
    if (activePreset === key) {
      setActivePreset(null)
      updateFilters({ dateFrom: null, dateTo: null })
    } else {
      setActivePreset(key)
      const range = getPresetRange(key)
      updateFilters(range)
    }
  }, [activePreset, updateFilters])

  const handleDateFromChange = useCallback((e) => {
    setActivePreset(null)
    updateFilters({ dateFrom: e.target.value || null })
  }, [updateFilters])

  const handleDateToChange = useCallback((e) => {
    setActivePreset(null)
    updateFilters({ dateTo: e.target.value || null })
  }, [updateFilters])

  const handleCancelClick = useCallback((scheduleId) => {
    setPendingCancelId(scheduleId)
  }, [])

  const handleCancelConfirm = useCallback(async () => {
    if (!pendingCancelId) return
    const id = pendingCancelId
    setCancellingId(id)
    setPendingCancelId(null)
    try {
      await cancelMyApply(id)
      showToast({ message: '신청이 취소되었습니다.', type: 'success' })
      refresh()
    } catch (err) {
      showToast({ message: err.message, type: 'error' })
    } finally {
      setCancellingId(null)
    }
  }, [pendingCancelId, refresh, showToast])

  const handleCancelDismiss = useCallback(() => {
    setPendingCancelId(null)
  }, [])

  const requestTypeMap = useMemo(() => new Map(requestTypes.map(r => [r.code_value, r.code_label])), [requestTypes])
  const gradeMap = useMemo(() => new Map(applicationGrades.map(g => [g.code_value, g.code_label])), [applicationGrades])
  const broadcastTypeMap = useMemo(() => new Map(broadcastTypes.map(t => [t.code_value, t.code_label])), [broadcastTypes])

  const columns = useMemo(() => [
    { accessorKey: 'broadcast_date', header: '방송일', size: 100, meta: { pinned: 'left' }, cell: ({ getValue }) => getValue() || '-' },
    {
      id: 'day_of_week',
      header: '요일',
      size: 50,
      meta: { pinned: 'left' },
      accessorFn: (row) => row.broadcast_date ? DAY_LABELS[new Date(row.broadcast_date + 'T00:00:00').getDay()] : '-',
    },
    { accessorKey: 'start_time', header: '시작', size: 60, meta: { pinned: 'left' }, cell: ({ getValue }) => getValue() || '-' },
    { accessorKey: 'end_time', header: '종료', size: 60, meta: { pinned: 'left' }, cell: ({ getValue }) => getValue() || '-' },
    {
      accessorKey: 'duration_minutes',
      header: '길이(분)',
      size: 80,
      meta: { pinned: 'left' },
      cell: ({ getValue }) => getValue() != null ? getValue() + '분' : '-',
    },
    { accessorKey: 'channel_name', header: '채널', size: 120, meta: { pinned: 'left' } },
    {
      accessorKey: 'program_name',
      header: '프로그램명',
      size: 220,
      meta: { pinned: 'left' },
      cell: ({ getValue }) => (
        <div className="uv-program-name-cell">{getValue() || '-'}</div>
      ),
    },
    {
      accessorKey: 'broadcast_type',
      header: '방송형태',
      size: 90,
      cell: ({ getValue }) => {
        const v = getValue()
        return v ? (broadcastTypeMap.get(v) || v) : '-'
      },
    },
    {
      accessorKey: 'is_end_undetermined',
      header: '종료미정',
      size: 70,
      cell: ({ getValue }) => getValue() ? '미정' : '-',
    },
    { accessorKey: 'rating_label', header: '방송등급', size: 90, cell: ({ getValue }) => getValue() || '-' },
    { accessorKey: 'sub_rating_label', header: '세부등급', size: 90, cell: ({ getValue }) => getValue() || '-' },
    {
      accessorKey: 'request_type',
      header: '신청유형',
      size: 90,
      cell: ({ getValue }) => {
        const v = getValue()
        return v ? (requestTypeMap.get(v) || v) : '-'
      },
    },
    {
      accessorKey: 'per_minute_rate',
      header: '분당단가',
      size: 100,
      cell: ({ getValue }) => {
        const v = getValue()
        return v != null ? v.toLocaleString('ko-KR') + '원' : '-'
      },
    },
    {
      accessorKey: 'surcharge_rates',
      header: '할증비율',
      size: 80,
      cell: ({ getValue }) => getValue() || '-',
    },
    {
      accessorKey: 'surcharge_amount',
      header: '할증금액',
      size: 100,
      cell: ({ getValue }) => {
        const v = getValue()
        return v != null ? v.toLocaleString('ko-KR') + '원' : '-'
      },
    },
    {
      accessorKey: 'total_amount',
      header: '최종금액',
      size: 100,
      cell: ({ getValue }) => {
        const v = getValue()
        return v != null ? v.toLocaleString('ko-KR') + '원' : '-'
      },
    },
    {
      id: 'worker_info',
      header: '인원',
      size: 80,
      cell: ({ row }) => {
        const assigned = row.original.assigned_count || 0
        const total = row.original.worker_count || 0
        return total > 0 ? `${assigned} / ${total}` : '-'
      },
    },
    {
      accessorKey: 'application_grade',
      header: '신청등급',
      size: 90,
      cell: ({ getValue }) => {
        const v = getValue()
        if (!v) return '-'
        if (v === 'MIXED') return '혼합'
        return gradeMap.get(v) || v
      },
    },
    {
      accessorKey: 'status_code',
      header: '상태',
      size: 80,
      cell: ({ getValue }) => {
        const code = getValue()
        const s = STATUS_MAP[code] || { label: code, className: '' }
        return <span className={`uv-status-badge ${s.className}`}>{s.label}</span>
      },
    },
    {
      id: 'cancel',
      header: '',
      size: 80,
      enableSorting: false,
      meta: { pinned: 'right' },
      cell: ({ row }) => {
        const { id, status_code } = row.original
        const canCancel = status_code === 'scheduled'
        const isCancelling = cancellingId === id
        const disabled = !canCancel || isCancelling
        const label = isCancelling
          ? '...'
          : !canCancel
            ? (STATUS_MAP[status_code]?.label || '-')
            : '취소'
        return (
          <button
            className={`uv-apply-btn${disabled ? ' disabled' : ''}`}
            disabled={disabled}
            onClick={() => handleCancelClick(id)}
          >
            {label}
          </button>
        )
      },
    },
  ], [requestTypeMap, gradeMap, broadcastTypeMap, cancellingId, handleCancelClick])

  return (
    <div className="uv-schedule-apply-page">
      <div className="uv-page-header">
        <h2 className="uv-page-title">신청내역</h2>
        <p className="uv-page-desc">내가 신청한 스케쥴을 확인하고 취소할 수 있습니다.</p>
      </div>

      <div className="uv-filter-bar">
        <div className="uv-filter-group">
          <label className="uv-filter-label">채널</label>
          <select
            className="uv-filter-select"
            value={filters.channelId || ''}
            onChange={e => updateFilters({ channelId: e.target.value || null })}
          >
            <option value="">전체</option>
            {channels.map(ch => (
              <option key={ch.id} value={ch.id}>{ch.name}</option>
            ))}
          </select>
        </div>

        <div className="uv-filter-group">
          <label className="uv-filter-label">방송일</label>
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
                type="date"
                className="uv-filter-input"
                value={filters.dateFrom || ''}
                onChange={handleDateFromChange}
              />
              <span className="uv-filter-date-sep">~</span>
              <input
                type="date"
                className="uv-filter-input"
                value={filters.dateTo || ''}
                onChange={handleDateToChange}
              />
            </div>
          </div>
        </div>

        <div className="uv-filter-group">
          <label className="uv-filter-label">프로그램명</label>
          <input
            type="text"
            className="uv-filter-input"
            placeholder="검색..."
            value={programInput}
            onChange={handleProgramNameChange}
          />
        </div>

        <button
          className="uv-refresh-btn"
          onClick={refresh}
          disabled={loading || cooldownRemaining > 0}
          title="새로고침"
        >
          {cooldownRemaining > 0 ? `새로고침 (${cooldownRemaining}s)` : '새로고침'}
        </button>
      </div>

      {error && (
        <div className="uv-error-banner">{error}</div>
      )}

      <DataTable
        columns={columns}
        data={schedules}
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={goToPage}
        loading={loading}
        emptyMessage="신청한 스케쥴이 없습니다."
      />

      <Modal
        open={!!pendingCancelId}
        title="신청 취소"
        onConfirm={handleCancelConfirm}
        onCancel={handleCancelDismiss}
        confirmText="취소하기"
        cancelText="닫기"
      >
        이 스케쥴 신청을 취소하시겠습니까?
      </Modal>
    </div>
  )
}

export default ScheduleHistoryPage
