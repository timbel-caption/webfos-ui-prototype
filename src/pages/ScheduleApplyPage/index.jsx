import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useSchedules } from '../../hooks/userView/useSchedules'
import { listPublicChannels, listPublicCodes, applySchedule } from '../../api/scheduleApi'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../../components/UserView/Toast'
import Modal from '../../components/UserView/Modal'
import DataTable from '../../components/UserView/DataTable'
import './styles.css'

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']

const STATUS_MAP = {
  scheduled: { label: '예정', className: 'uv-status-scheduled' },
  on_air: { label: '방송중', className: 'uv-status-onair' },
  completed: { label: '완료', className: 'uv-status-completed' },
}

// 날짜 프리셋 헬퍼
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

function ScheduleApplyPage() {
  const { schedules, loading, page, total, pageSize, goToPage, filters, updateFilters, refresh, cooldownRemaining, error } = useSchedules()
  const { user } = useAuth()
  const { showToast } = useToast()
  const [pendingScheduleId, setPendingScheduleId] = useState(null)
  const [applyingId, setApplyingId] = useState(null)
  const [channels, setChannels] = useState([])
  const [programInput, setProgramInput] = useState('')
  const [activePreset, setActivePreset] = useState(null)
  const debounceRef = useRef(null)
  const [requestTypes, setRequestTypes] = useState([])
  const [applicationGrades, setApplicationGrades] = useState([])
  const [broadcastTypes, setBroadcastTypes] = useState([])

  // 채널 목록 + 공통코드 로드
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

  // 프로그램명 debounce
  const handleProgramNameChange = useCallback((e) => {
    const value = e.target.value
    setProgramInput(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      updateFilters({ programName: value || null })
    }, 300)
  }, [updateFilters])

  // 프리셋 클릭
  const handlePreset = useCallback((key) => {
    if (activePreset === key) {
      // 같은 프리셋 다시 누르면 해제
      setActivePreset(null)
      updateFilters({ dateFrom: null, dateTo: null })
    } else {
      setActivePreset(key)
      const range = getPresetRange(key)
      updateFilters(range)
    }
  }, [activePreset, updateFilters])

  // date input 직접 변경 시 프리셋 해제
  const handleDateFromChange = useCallback((e) => {
    setActivePreset(null)
    updateFilters({ dateFrom: e.target.value || null })
  }, [updateFilters])

  const handleDateToChange = useCallback((e) => {
    setActivePreset(null)
    updateFilters({ dateTo: e.target.value || null })
  }, [updateFilters])

  const handleApplyClick = useCallback((scheduleId) => {
    setPendingScheduleId(scheduleId)
  }, [])

  const handleApplyConfirm = useCallback(async () => {
    if (!pendingScheduleId) return
    const id = pendingScheduleId
    setApplyingId(id)
    setPendingScheduleId(null)
    try {
      await applySchedule(id)
      showToast({ message: '신청이 완료되었습니다.', type: 'success' })
      refresh()
    } catch (err) {
      showToast({ message: err.message, type: 'error' })
    } finally {
      setApplyingId(null)
    }
  }, [pendingScheduleId, refresh, showToast])

  const handleApplyCancel = useCallback(() => {
    setPendingScheduleId(null)
  }, [])

  const requestTypeMap = useMemo(() => new Map(requestTypes.map(r => [r.code_value, r.code_label])), [requestTypes])
  const gradeMap = useMemo(() => new Map(applicationGrades.map(g => [g.code_value, g.code_label])), [applicationGrades])
  const broadcastTypeMap = useMemo(() => new Map(broadcastTypes.map(t => [t.code_value, t.code_label])), [broadcastTypes])

  // 테이블 컬럼 정의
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
      id: 'apply',
      header: '',
      size: 80,
      enableSorting: false,
      meta: { pinned: 'right' },
      cell: ({ row }) => {
        const { id, assigned_count = 0, worker_count = 0, status_code, assigned_workers } = row.original
        const isFull = worker_count > 0 && assigned_count >= worker_count
        const isClosed = status_code === 'completed'
        const isAlreadyApplied = assigned_workers?.some(w => w.user_id === user?.id)
        const isApplying = applyingId === id
        const disabled = isFull || isClosed || isAlreadyApplied || isApplying
        const label = isApplying ? '...' : isAlreadyApplied ? '신청완료' : isFull ? '마감' : '신청'
        return (
          <button
            className={`uv-apply-btn${disabled ? ' disabled' : ''}`}
            disabled={disabled}
            onClick={() => handleApplyClick(id)}
          >
            {label}
          </button>
        )
      },
    },
  ], [requestTypeMap, gradeMap, broadcastTypeMap, user, applyingId, handleApplyClick])

  return (
    <div className="uv-schedule-apply-page">
      <div className="uv-page-header">
        <h2 className="uv-page-title">신청하기</h2>
        <p className="uv-page-desc">발행된 편성표를 확인하고 신청하세요.</p>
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
        emptyMessage="발행된 편성표가 없습니다."
      />

      <Modal
        open={!!pendingScheduleId}
        title="스케쥴 신청"
        onConfirm={handleApplyConfirm}
        onCancel={handleApplyCancel}
        confirmText="신청"
        cancelText="취소"
      >
        해당 스케쥴에 신청하시겠습니까?
      </Modal>
    </div>
  )
}

export default ScheduleApplyPage
